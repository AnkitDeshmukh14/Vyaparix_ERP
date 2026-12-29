import express from 'express';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sanitizeItemForRole } from '../utils/privacyFilter.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();

// Helper to hydrate stockByShop map on items
const hydrateItems = async (items, role) => {
  if (!items.length) return [];
  const [invRows] = await pool.query('SELECT item_id, shop_id, quantity FROM shop_inventory');
  const stockMap = {};
  for (const r of invRows) {
    if (!stockMap[r.item_id]) stockMap[r.item_id] = {};
    stockMap[r.item_id][r.shop_id] = Number(r.quantity) || 0;
  }
  return items.map((it) =>
    sanitizeItemForRole(
      {
        id: it.id,
        name: it.name,
        sku: it.sku,
        barcode: it.barcode,
        categoryId: it.category_id,
        categoryName: it.categoryName || 'General',
        brand: it.brand,
        unit: it.unit,
        mrp: Number(it.mrp) || 0,
        salePrice: Number(it.wholesale_price) || 0,
        wholesalePrice: Number(it.wholesale_price) || 0,
        retailPrice: Number(it.retail_price) || 0,
        purchasePrice: Number(it.purchase_price) || 0,
        minWholesaleQty: Math.max(1, Number(it.min_wholesale_qty) || 1),
        minStock: Math.max(0, Number(it.min_stock) || 5),
        description: it.description || '',
        stockByShop: stockMap[it.id] || {},
      },
      role
    )
  );
};

router.use(authenticate, requireActiveSubscription);

router.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { search = '', categoryId } = req.query;
    const params = [tenantId];
    let sql = `SELECT i.*, c.name AS categoryName FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.tenant_id = ?`;
    if (search) {
      sql += ` AND (i.name LIKE ? OR i.sku LIKE ? OR i.barcode LIKE ? OR i.brand LIKE ?)`;
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }
    if (categoryId && categoryId !== 'All') {
      sql += ` AND i.category_id = ?`;
      params.push(categoryId);
    }
    sql += ` ORDER BY i.created_at DESC`;
    const [rows] = await pool.query(sql, params);
    const data = await hydrateItems(rows, req.user.role);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// Core POS & Mobile Scanner Endpoint: Global Barcode lookup (per tenant)
router.get('/barcode/:code', async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const code = String(req.params.code || '').trim();
    const [rows] = await pool.query(
      `SELECT i.*, c.name AS categoryName FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.tenant_id = ? AND (i.barcode = ? OR LOWER(i.sku) = LOWER(?)) LIMIT 1`,
      [tenantId, code, code]
    );
    if (!rows[0]) {
      return sendError(res, `No product found for barcode "${code}".`, 404);
    }
    const [hydrated] = await hydrateItems(rows, req.user.role);
    return sendSuccess(res, hydrated);
  } catch (err) {
    next(err);
  }
});

async function resolveCategoryId(conn, tenantId, categoryId, categoryName) {
  if (categoryId) {
    const [byId] = await conn.query(
      'SELECT id FROM categories WHERE id = ? AND tenant_id = ? LIMIT 1',
      [categoryId, tenantId]
    );
    if (byId[0]) return byId[0].id;
  }
  const cleanName = String(categoryName || '').trim();
  if (!cleanName) return null;
  const [byName] = await conn.query(
    'SELECT id FROM categories WHERE tenant_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
    [tenantId, cleanName]
  );
  if (byName[0]) return byName[0].id;
  const newCatId = categoryId || `cat-${Date.now()}`;
  await conn.query(
    'INSERT INTO categories (id, tenant_id, name, description) VALUES (?, ?, ?, ?)',
    [newCatId, tenantId, cleanName, 'Added from inventory product form']
  );
  return newCatId;
}

router.post('/', requirePermission('create_inventory'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    if (!b.name || (!b.wholesalePrice && !b.salePrice)) {
      return sendError(res, 'Item name and wholesale price are required.', 400);
    }

    const wholesale = Math.max(0, Number(b.wholesalePrice ?? b.salePrice) || 0);
    const retail = Math.max(0, Number(b.retailPrice) || Math.round(wholesale * 1.15));
    const mrp = Math.max(0, Number(b.mrp) || Math.round(retail * 1.1));
    const purchase = Math.max(0, Number(b.purchasePrice) || 0);
    const minWholesaleQty = Math.max(1, Number(b.minWholesaleQty) || 1);
    const openingStock = Math.max(0, Number(b.openingStock) || 0);
    const targetShop = b.initialShopId || 'shop-1';
    const barcode = b.barcode?.trim() || `${Math.floor(1000000000000 + Math.random() * 9000000000000)}`;
    const sku = b.sku?.trim() || `SKU-${Date.now().toString().slice(-6)}`;

    const savedId = await withTransaction(async (conn) => {
      // Check global barcode/SKU reuse rule within same tenant
      const [existing] = await conn.query(
        'SELECT id FROM items WHERE tenant_id = ? AND (barcode = ? OR LOWER(sku) = LOWER(?)) LIMIT 1',
        [tenantId, barcode, sku]
      );

      if (existing[0]) {
        const itemId = existing[0].id;
        await conn.query(
          `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
          [targetShop, itemId, openingStock]
        );
        return itemId;
      }

      const resolvedCategoryId = await resolveCategoryId(conn, tenantId, b.categoryId, b.categoryName);

      const newId = b.id || `item-${Date.now()}`;
      await conn.query(
        `INSERT INTO items (id, tenant_id, name, sku, barcode, category_id, brand, unit, mrp, wholesale_price, retail_price, purchase_price, min_wholesale_qty, min_stock, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId,
          tenantId,
          b.name.trim(),
          sku,
          barcode,
          resolvedCategoryId,
          b.brand || 'Generic',
          b.unit || 'Pcs',
          mrp,
          wholesale,
          retail,
          purchase,
          minWholesaleQty,
          Math.max(0, Number(b.minStock) || 5),
          b.description || '',
        ]
      );

      await conn.query(
        'INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?)',
        [targetShop, newId, openingStock]
      );

      if (openingStock > 0) {
        await conn.query(
          `INSERT INTO purchase_batches (id, tenant_id, batch_code, item_id, shop_id, bill_number, purchase_date, purchase_time, quantity, purchase_price)
           VALUES (?, ?, ?, ?, ?, 'OPENING-STOCK', CURDATE(), TIME_FORMAT(NOW(), '%h:%i %p'), ?, ?)`,
          [`batch-${Date.now()}`, tenantId, `BATCH-${Date.now().toString().slice(-6)}`, newId, targetShop, openingStock, purchase]
        );
      }

      return newId;
    });

    const [rows] = await pool.query(
      'SELECT i.*, c.name AS categoryName FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.id = ? AND i.tenant_id = ?',
      [savedId, tenantId]
    );
    const [hydrated] = await hydrateItems(rows, req.user.role);
    return sendSuccess(res, hydrated, 'Item saved with global barcode', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('edit_inventory'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const wholesale = b.wholesalePrice ?? b.salePrice;
    const resolvedCategoryId =
      b.categoryId || b.categoryName
        ? await withTransaction((conn) => resolveCategoryId(conn, tenantId, b.categoryId, b.categoryName))
        : null;
    await pool.query(
      `UPDATE items SET
        name = COALESCE(?, name),
        category_id = COALESCE(?, category_id),
        brand = COALESCE(?, brand),
        unit = COALESCE(?, unit),
        mrp = COALESCE(?, mrp),
        wholesale_price = COALESCE(?, wholesale_price),
        retail_price = COALESCE(?, retail_price),
        purchase_price = COALESCE(?, purchase_price),
        min_wholesale_qty = COALESCE(?, min_wholesale_qty),
        min_stock = COALESCE(?, min_stock),
        description = COALESCE(?, description)
       WHERE id = ? AND tenant_id = ?`,
      [
        b.name ?? null,
        resolvedCategoryId,
        b.brand ?? null,
        b.unit ?? null,
        b.mrp !== undefined ? Math.max(0, Number(b.mrp)) : null,
        wholesale !== undefined ? Math.max(0, Number(wholesale)) : null,
        b.retailPrice !== undefined ? Math.max(0, Number(b.retailPrice)) : null,
        b.purchasePrice !== undefined ? Math.max(0, Number(b.purchasePrice)) : null,
        b.minWholesaleQty !== undefined ? Math.max(1, Number(b.minWholesaleQty)) : null,
        b.minStock !== undefined ? Math.max(0, Number(b.minStock)) : null,
        b.description ?? null,
        req.params.id,
        tenantId,
      ]
    );
    const [rows] = await pool.query(
      'SELECT i.*, c.name AS categoryName FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.id = ? AND i.tenant_id = ?',
      [req.params.id, tenantId]
    );
    if (!rows[0]) return sendError(res, 'Item not found', 404);
    const [hydrated] = await hydrateItems(rows, req.user.role);
    return sendSuccess(res, hydrated, 'Item updated successfully');
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('delete_inventory'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM items WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Item deleted successfully');
  } catch (err) {
    next(err);
  }
});

// Categories
router.get('/meta/categories', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories WHERE tenant_id = ? ORDER BY name ASC', [req.tenantId || 'tenant-1']);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/meta/categories', requirePermission('create_inventory'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { id: clientId, name, description } = req.body;
    const cleanName = name?.trim();
    if (!cleanName) return sendError(res, 'Category name is required', 400);
    const [existing] = await pool.query(
      'SELECT id, name, description FROM categories WHERE tenant_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
      [tenantId, cleanName]
    );
    if (existing[0]) {
      return sendSuccess(res, existing[0], 'Category already exists', 200);
    }
    const id = clientId || `cat-${Date.now()}`;
    await pool.query('INSERT INTO categories (id, tenant_id, name, description) VALUES (?, ?, ?, ?)', [id, tenantId, cleanName, description || '']);
    return sendSuccess(res, { id, name: cleanName, description: description || '' }, 'Category added', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/meta/categories/:id', requirePermission('edit_inventory'), async (req, res, next) => {
  try {
    const { name, description } = req.body;
    await pool.query('UPDATE categories SET name = COALESCE(?, name), description = COALESCE(?, description) WHERE id = ? AND tenant_id = ?', [name ?? null, description ?? null, req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, { id: req.params.id, name }, 'Category updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/meta/categories/:id', requirePermission('delete_inventory'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM categories WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Category deleted');
  } catch (err) {
    next(err);
  }
});

// Units (with Delete support)
router.get('/meta/units', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, short_name AS shortName, precision_digits AS `precision` FROM units WHERE tenant_id = ? ORDER BY name ASC', [req.tenantId || 'tenant-1']);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/meta/units', requirePermission('create_inventory'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { id: clientId, name, shortName, precision = 0 } = req.body;
    if (!name?.trim() || !shortName?.trim()) return sendError(res, 'Unit name and short symbol are required', 400);
    const id = clientId || `unit-${Date.now()}`;
    await pool.query('INSERT IGNORE INTO units (id, tenant_id, name, short_name, precision_digits) VALUES (?, ?, ?, ?, ?)', [id, tenantId, name.trim(), shortName.trim(), Number(precision) || 0]);
    return sendSuccess(res, { id, name: name.trim(), shortName: shortName.trim(), precision: Number(precision) || 0 }, 'Unit created', 201);
  } catch (err) {
    next(err);
  }
});

router.delete('/meta/units/:id', requirePermission('create_inventory'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM units WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Unit deleted');
  } catch (err) {
    next(err);
  }
});

export default router;
