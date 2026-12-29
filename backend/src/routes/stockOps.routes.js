import express from 'express';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription, requirePlanFeature } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

// Stock Transfers
router.get('/transfers', requirePermission('view_inventory'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const [rows] = await pool.query('SELECT * FROM stock_transfers WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]);
    const [items] = await pool.query(
      `SELECT sti.*, i.name AS itemName, i.sku, i.unit FROM stock_transfer_items sti JOIN items i ON i.id = sti.item_id WHERE i.tenant_id = ?`,
      [tenantId]
    );
    const byTransfer = {};
    for (const it of items) {
      if (!byTransfer[it.transfer_id]) byTransfer[it.transfer_id] = [];
      byTransfer[it.transfer_id].push(it);
    }
    return sendSuccess(res, rows.map((r) => ({ ...r, items: byTransfer[r.id] || [] })));
  } catch (err) {
    next(err);
  }
});

router.post('/transfers', requirePermission('stock_transfer'), requirePlanFeature('stockTransfer', 'Inter-Shop Stock Transfer'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { id: clientId, fromShopId, toShopId, items, notes, transferNumber: clientNum } = req.body;
    if (!fromShopId || !toShopId || fromShopId === toShopId) {
      return sendError(res, 'Source and destination shops must be different.', 400);
    }
    if (!items?.length) {
      return sendError(res, 'Please select at least one item to transfer.', 400);
    }

    const trf = await withTransaction(async (conn) => {
      const [cntRows] = await conn.query('SELECT COUNT(*) AS cnt FROM stock_transfers WHERE tenant_id = ?', [tenantId]);
      const serial = String((Number(cntRows[0].cnt) || 0) + 1).padStart(3, '0');
      const trfId = clientId || `trf-${Date.now()}`;
      const transferNumber = clientNum || `TRF-2026-${serial}`;

      await conn.query(
        `INSERT INTO stock_transfers (id, tenant_id, transfer_number, from_shop_id, to_shop_id, transfer_date, status, notes, created_by)
         VALUES (?, ?, ?, ?, ?, CURDATE(), 'In Transit', ?, ?)`,
        [trfId, tenantId, transferNumber, fromShopId, toShopId, notes || '', req.user.id]
      );

      for (const l of items) {
        const qty = Number(l.quantity) || 0;
        if (qty <= 0) continue;

        const [itemRows] = await conn.query('SELECT name, barcode FROM items WHERE id = ? AND tenant_id = ?', [l.itemId, tenantId]);
        if (!itemRows[0]) {
          const err = new Error('Selected item not found.');
          err.statusCode = 404;
          throw err;
        }

        const [invRows] = await conn.query(
          'SELECT quantity FROM shop_inventory WHERE shop_id = ? AND item_id = ? FOR UPDATE',
          [fromShopId, l.itemId]
        );
        const avail = invRows[0] ? Number(invRows[0].quantity) : 0;
        if (avail < qty) {
          const err = new Error(`Insufficient stock for "${itemRows[0].name}" in source shop. Available: ${avail}`);
          err.statusCode = 409;
          throw err;
        }

        await conn.query(
          'UPDATE shop_inventory SET quantity = quantity - ? WHERE shop_id = ? AND item_id = ?',
          [qty, fromShopId, l.itemId]
        );

        // Preserve original global product barcode across shops
        await conn.query(
          'INSERT INTO stock_transfer_items (transfer_id, item_id, barcode, quantity) VALUES (?, ?, ?, ?)',
          [trfId, l.itemId, itemRows[0].barcode, qty]
        );
      }

      return { id: trfId, transferNumber, status: 'In Transit' };
    });

    return sendSuccess(res, trf, 'Stock transfer dispatched (In Transit)', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/transfers/:id/receive', requirePermission('stock_transfer'), requirePlanFeature('stockTransfer', 'Inter-Shop Stock Transfer'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM stock_transfers WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const trf = rows[0];
      if (!trf) {
        const err = new Error('Transfer record not found');
        err.statusCode = 404;
        throw err;
      }
      if (trf.status === 'Completed') {
        const err = new Error('Transfer already received');
        err.statusCode = 409;
        throw err;
      }

      const [items] = await conn.query('SELECT item_id, quantity FROM stock_transfer_items WHERE transfer_id = ?', [trf.id]);
      for (const it of items) {
        await conn.query(
          `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
          [trf.to_shop_id, it.item_id, it.quantity]
        );
      }
      await conn.query("UPDATE stock_transfers SET status = 'Completed', received_at = NOW() WHERE id = ?", [trf.id]);
    });

    return sendSuccess(res, null, 'Transfer consignment received in destination shop');
  } catch (err) {
    next(err);
  }
});

router.put('/transfers/:id/cancel', requirePermission('stock_transfer'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM stock_transfers WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const trf = rows[0];
      if (!trf || trf.status !== 'In Transit') return;
      const [items] = await conn.query('SELECT item_id, quantity FROM stock_transfer_items WHERE transfer_id = ?', [trf.id]);
      for (const it of items) {
        await conn.query('UPDATE shop_inventory SET quantity = quantity + ? WHERE shop_id = ? AND item_id = ?', [it.quantity, trf.from_shop_id, it.item_id]);
      }
      await conn.query("UPDATE stock_transfers SET status = 'Cancelled' WHERE id = ?", [trf.id]);
    });
    return sendSuccess(res, null, 'Transfer cancelled & stock restored to source shop');
  } catch (err) {
    next(err);
  }
});

// Stock Adjustments (Admin / stock_adjustment permission guarded)
router.get('/adjustments', requirePermission('stock_adjustment'), async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT sa.*, i.name AS itemName, i.sku FROM stock_adjustments sa JOIN items i ON i.id = sa.item_id WHERE sa.tenant_id = ? ORDER BY sa.created_at DESC`,
      [req.tenantId || 'tenant-1']
    );
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/adjustments', requirePermission('stock_adjustment'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { id: clientId, shopId, itemId, type, quantity, reason, notes, adjustmentNumber: clientNum } = req.body;
    const qty = Number(quantity) || 0;
    if (!shopId || !itemId || qty <= 0) {
      return sendError(res, 'Shop, item, and positive quantity are required.', 400);
    }

    const adj = await withTransaction(async (conn) => {
      const adjId = clientId || `adj-${Date.now()}`;
      const adjNum = clientNum || `ADJ-2026-${Date.now().toString().slice(-4)}`;

      await conn.query(
        `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE quantity = quantity`,
        [shopId, itemId]
      );

      if (type === 'Increase') {
        await conn.query('UPDATE shop_inventory SET quantity = quantity + ? WHERE shop_id = ? AND item_id = ?', [qty, shopId, itemId]);
      } else {
        await conn.query('UPDATE shop_inventory SET quantity = GREATEST(0, quantity - ?) WHERE shop_id = ? AND item_id = ?', [qty, shopId, itemId]);
      }

      await conn.query(
        `INSERT INTO stock_adjustments (id, tenant_id, adjustment_number, shop_id, item_id, adjustment_type, quantity, reason, notes, adjusted_by, adjusted_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE())`,
        [adjId, tenantId, adjNum, shopId, itemId, type === 'Increase' ? 'Increase' : 'Decrease', qty, reason || 'Physical Stock Correction', notes || '', req.user.name]
      );

      return { id: adjId, adjustmentNumber: adjNum };
    });

    return sendSuccess(res, adj, 'Stock adjustment recorded', 201);
  } catch (err) {
    next(err);
  }
});

export default router;
