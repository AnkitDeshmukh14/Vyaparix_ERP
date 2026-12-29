import express from 'express';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

router.get('/bills', requirePermission('view_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const params = [tenantId];
    let sql = 'SELECT * FROM purchase_bills WHERE tenant_id = ?';
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    sql += ' ORDER BY created_at DESC';
    const [bills] = await pool.query(sql, params);
    return sendSuccess(res, bills);
  } catch (err) {
    next(err);
  }
});

router.post('/bills', requirePermission('create_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const shopId = req.user.role === 'Staff' ? req.user.assignedShopId || 'shop-1' : b.shopId || 'shop-1';
    if (!b.items || !Array.isArray(b.items) || b.items.length === 0) {
      return sendError(res, 'At least one purchase item is required.', 400);
    }

    const bill = await withTransaction(async (conn) => {
      let supplierId = b.supplierId || null;
      let supplierName = (b.supplierName || 'Supplier').trim();

      // Inline supplier creation if supplierId missing (scoped to tenant)
      if (!supplierId && supplierName) {
        const [match] = await conn.query(
          'SELECT id, name FROM suppliers WHERE tenant_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
          [tenantId, supplierName]
        );
        if (match[0]) {
          supplierId = match[0].id;
          supplierName = match[0].name;
        } else {
          supplierId = `supp-${Date.now()}`;
          await conn.query(
            `INSERT INTO suppliers (id, tenant_id, name, phone, address, payment_terms, opening_balance) VALUES (?, ?, ?, ?, ?, '15 Days Net', 0)`,
            [supplierId, tenantId, supplierName, b.supplierPhone || '', b.supplierAddress || '']
          );
        }
      }

      const [cntRows] = await conn.query('SELECT COUNT(*) AS cnt FROM purchase_bills WHERE tenant_id = ?', [tenantId]);
      const serial = String((Number(cntRows[0].cnt) || 0) + 101).padStart(4, '0');
      const billId = b.id || `pur-${Date.now()}`;
      const billNumber = b.billNumber || `PUR-2026-${serial}`;

      let grandTotal = 0;
      for (const l of b.items) {
        grandTotal += Math.max(0, Number(l.purchasePrice) || 0) * Math.max(1, Number(l.quantity) || 1);
      }

      const cashPaid = Math.max(0, Number(b.paymentBreakdown?.cash) || 0);
      const upiPaid = Math.max(0, Number(b.paymentBreakdown?.upi) || 0);
      const bankPaid = Math.max(0, Number(b.paymentBreakdown?.bank) || 0);
      const cardPaid = Math.max(0, Number(b.paymentBreakdown?.card) || 0);
      const chequePaid = Math.max(0, Number(b.paymentBreakdown?.cheque) || 0);
      const splitTotal = cashPaid + upiPaid + bankPaid + cardPaid + chequePaid;
      const paidAmount = b.paymentBreakdown ? splitTotal : Math.max(0, Number(b.paidAmount) || 0);
      const pendingAmount = Math.max(0, grandTotal - paidAmount);
      const paymentStatus = pendingAmount <= 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';

      await conn.query(
        `INSERT INTO purchase_bills (id, tenant_id, bill_number, bill_date, shop_id, supplier_id, supplier_name, grand_total, cash_paid, upi_paid, bank_paid, card_paid, cheque_paid, paid_amount, pending_amount, payment_method, payment_status, notes, created_by)
         VALUES (?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [billId, tenantId, billNumber, b.billDate || null, shopId, supplierId, supplierName, grandTotal, cashPaid, upiPaid, bankPaid, cardPaid, chequePaid, paidAmount, pendingAmount, b.paymentMethod || 'Split', paymentStatus, b.notes || '', req.user.id]
      );

      for (const l of b.items) {
        const qty = Math.max(1, Number(l.quantity) || 1);
        const rate = Math.max(0, Number(l.purchasePrice) || 0);
        const lineTotal = qty * rate;

        await conn.query(
          `INSERT INTO purchase_bill_items (purchase_bill_id, item_id, item_name, quantity, purchase_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [billId, l.itemId, l.itemName || 'Item', qty, rate, lineTotal]
        );

        await conn.query(
          `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
          [shopId, l.itemId, qty]
        );

        await conn.query(
          `INSERT INTO purchase_batches (id, tenant_id, batch_code, item_id, shop_id, supplier_id, bill_number, purchase_date, purchase_time, quantity, purchase_price)
           VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURDATE()), TIME_FORMAT(NOW(), '%h:%i %p'), ?, ?)`,
          [`batch-${Date.now()}-${Math.floor(Math.random() * 1000)}`, tenantId, `BATCH-${Date.now().toString().slice(-6)}`, l.itemId, shopId, supplierId, billNumber, b.billDate || null, qty, rate]
        );
      }

      return { id: billId, billNumber, grandTotal, paidAmount, pendingAmount, paymentStatus };
    });

    return sendSuccess(res, bill, 'Purchase bill recorded & batches added', 201);
  } catch (err) {
    next(err);
  }
});

router.post('/bills/:id/cancel', requirePermission('delete_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM purchase_bills WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const bill = rows[0];
      if (!bill || bill.status === 'Cancelled') return;
      const [items] = await conn.query('SELECT item_id, quantity FROM purchase_bill_items WHERE purchase_bill_id = ?', [bill.id]);
      for (const l of items) {
        await conn.query('UPDATE shop_inventory SET quantity = GREATEST(0, quantity - ?) WHERE shop_id = ? AND item_id = ?', [l.quantity, bill.shop_id, l.item_id]);
      }
      await conn.query("UPDATE purchase_bills SET status = 'Cancelled', pending_amount = 0 WHERE id = ?", [bill.id]);
    });
    return sendSuccess(res, null, 'Purchase bill cancelled & stock reversed');
  } catch (err) {
    next(err);
  }
});

// Purchase Orders
router.post('/orders', requirePermission('create_purchases'), async (req, res, next) => {
  try {
    const b = req.body;
    const id = b.id || `po-${Date.now()}`;
    const orderNumber = b.orderNumber || `PO-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO purchase_orders (id, tenant_id, order_number, order_date, expected_date, supplier_id, supplier_name, shop_id, items_json, grand_total, status, is_received, notes)
       VALUES (?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?, ?, FALSE, ?)`,
      [id, req.tenantId || 'tenant-1', orderNumber, b.date || null, b.expectedDate || null, b.supplierId || null, b.supplierName || 'Supplier', b.shopId || 'shop-1', JSON.stringify(b.items || []), Number(b.grandTotal) || 0, b.status || 'Pending', b.notes || '']
    );
    return sendSuccess(res, { id, orderNumber }, 'Purchase order created', 201);
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', requirePermission('edit_purchases'), async (req, res, next) => {
  try {
    await pool.query('UPDATE purchase_orders SET status = ? WHERE id = ? AND tenant_id = ?', [req.body.status, req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, { id: req.params.id, status: req.body.status }, 'PO status updated');
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/receive', requirePermission('edit_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const po = rows[0];
      if (!po || po.is_received) return;
      const items = Array.isArray(po.items_json) ? po.items_json : JSON.parse(po.items_json || '[]');
      for (const l of items) {
        if (!l.itemId) continue;
        const qty = Number(l.quantity) || 0;
        const price = Number(l.purchasePrice) || 0;
        await conn.query(
          `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
          [po.shop_id, l.itemId, qty]
        );
        await conn.query(
          `INSERT INTO purchase_batches (id, tenant_id, batch_code, item_id, shop_id, supplier_id, bill_number, purchase_date, purchase_time, quantity, purchase_price)
           VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), TIME_FORMAT(NOW(), '%h:%i %p'), ?, ?)`,
          [`batch-${Date.now()}-${Math.floor(Math.random() * 1000)}`, tenantId, `BATCH-${Date.now().toString().slice(-6)}`, l.itemId, po.shop_id, po.supplier_id, po.order_number, qty, price]
        );
      }
      await conn.query("UPDATE purchase_orders SET status = 'Completed', is_received = TRUE WHERE id = ?", [po.id]);
    });
    return sendSuccess(res, null, 'Purchase order received into shop stock');
  } catch (err) {
    next(err);
  }
});

export default router;
