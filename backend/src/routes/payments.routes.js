import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

// Payments (IN / OUT)
router.get('/', requirePermission('view_payments'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { direction } = req.query;
    const shopId = req.shopScope;
    const params = [tenantId];
    let sql = 'SELECT * FROM payments WHERE tenant_id = ?';
    if (direction) {
      sql += ' AND direction = ?';
      params.push(direction);
    }
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    sql += ' ORDER BY created_at DESC';
    const [rows] = await pool.query(sql, params);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('create_payments'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const shopId = req.user.role === 'Staff' ? req.user.assignedShopId || 'shop-1' : b.shopId || 'shop-1';
    const amount = Number(b.amount) || 0;
    if (!b.partyName || amount <= 0) {
      return sendError(res, 'Party name and positive amount are required.', 400);
    }
    const id = b.id || `pay-${Date.now()}`;
    const direction = b.direction === 'OUT' || b.type === 'Payment Out' ? 'OUT' : 'IN';
    const prefix = direction === 'OUT' ? 'VCH' : 'RCPT';
    const voucherNumber = b.receiptNo || `${prefix}-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO payments (id, tenant_id, voucher_number, direction, shop_id, party_id, party_name, payment_method, amount, reference_utr, payment_date, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURDATE()), ?, ?)`,
      [id, tenantId, voucherNumber, direction, shopId, b.partyId || null, b.partyName, b.paymentMethod || 'Cash', amount, b.referenceUtr || b.reference || '', b.paymentDate || b.date || null, b.notes || '', req.user.id]
    );
    const [created] = await pool.query('SELECT * FROM payments WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    return sendSuccess(res, created[0], 'Payment recorded', 201);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('create_payments'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM payments WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Payment deleted');
  } catch (err) {
    next(err);
  }
});

// Cash Adjustments (Admin / cash_adjustment permission guarded)
router.get('/cash-adjustments', requirePermission('view_cash'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const params = [tenantId];
    let sql = 'SELECT * FROM cash_adjustments WHERE tenant_id = ?';
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    sql += ' ORDER BY created_at DESC';
    const [rows] = await pool.query(sql, params);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/cash-adjustments', requirePermission('cash_adjustment'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { id: clientId, shopId = 'shop-1', type, amount, reason, notes, adjustmentNumber: clientNum } = req.body;
    const amt = Number(amount) || 0;
    if (amt <= 0) return sendError(res, 'Positive adjustment amount required.', 400);
    const id = clientId || `cadj-${Date.now()}`;
    const num = clientNum || `CADJ-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT INTO cash_adjustments (id, tenant_id, adjustment_number, shop_id, adjustment_type, amount, reason, notes, adjusted_by, adjusted_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE())`,
      [id, tenantId, num, shopId, type === 'Decrease' ? 'Decrease' : 'Increase', amt, reason || 'Till Adjustment', notes || '', req.user.name]
    );
    return sendSuccess(res, { id, adjustmentNumber: num }, 'Cash adjustment recorded', 201);
  } catch (err) {
    next(err);
  }
});

// Expenses
router.get('/expenses', async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const params = [tenantId];
    let sql = 'SELECT * FROM expenses WHERE tenant_id = ?';
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    sql += ' ORDER BY expense_date DESC, created_at DESC';
    const [rows] = await pool.query(sql, params);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const shopId = req.user.role === 'Staff' ? req.user.assignedShopId || 'shop-1' : b.shopId || 'shop-1';
    const amt = Number(b.amount) || 0;
    if (!b.category || amt <= 0) return sendError(res, 'Category and positive amount required.', 400);
    const id = b.id || `exp-${Date.now()}`;
    const num = b.expenseNumber || `EXP-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO expenses (id, tenant_id, expense_number, shop_id, category, amount, payment_method, expense_date, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURDATE()), ?, ?)`,
      [id, tenantId, num, shopId, b.category, amt, b.paymentMethod || 'Cash', b.expenseDate || b.date || null, b.description || '', req.user.id]
    );
    const [created] = await pool.query('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    return sendSuccess(res, created[0], 'Expense added', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/expenses/:id', async (req, res, next) => {
  try {
    const b = req.body;
    await pool.query(
      `UPDATE expenses SET category = COALESCE(?, category), amount = COALESCE(?, amount), payment_method = COALESCE(?, payment_method), expense_date = COALESCE(?, expense_date), description = COALESCE(?, description), shop_id = COALESCE(?, shop_id) WHERE id = ? AND tenant_id = ?`,
      [b.category ?? null, b.amount !== undefined ? Number(b.amount) : null, b.paymentMethod ?? null, b.date ?? b.expenseDate ?? null, b.description ?? null, b.shopId ?? null, req.params.id, req.tenantId || 'tenant-1']
    );
    return sendSuccess(res, { id: req.params.id, ...b }, 'Expense updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/expenses/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM expenses WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Expense deleted');
  } catch (err) {
    next(err);
  }
});

export default router;
