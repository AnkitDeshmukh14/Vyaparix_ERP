import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requireAdmin, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();

router.get('/', authenticate, requireActiveSubscription, async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    if (req.user.role === 'Staff' && req.user.assignedShopId) {
      const [rows] = await pool.query('SELECT * FROM shops WHERE id = ? AND tenant_id = ?', [req.user.assignedShopId, tenantId]);
      return sendSuccess(res, rows);
    }
    const [rows] = await pool.query('SELECT * FROM shops WHERE tenant_id = ? ORDER BY is_primary DESC, created_at ASC', [tenantId]);
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireActiveSubscription, requireAdmin, async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    /* [SAAS PLAN LIMIT COMMENTED FOR SINGLE-OWNER MODE]
    const maxShops = Number(req.subscription?.capabilities?.maxShops) || 2;
    if (!req.subscription?.isExempt && req.subscription?.status !== 'Trial') {
      const [[cntRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM shops WHERE tenant_id = ?', [tenantId]);
      if ((Number(cntRow?.cnt) || 0) >= maxShops) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_LIMIT_REACHED',
          message: `Your current plan allows up to ${maxShops} shop(s)/branch(es). Please upgrade your plan to add more branches.`,
        });
      }
    }
    */
    const { code, name, city, address, phone, email, openingCash, openingBank, openingUpi } = req.body;
    if (!code || !name) {
      return sendError(res, 'Shop code and name are required.', 400);
    }
    const id = `shop-${Date.now()}`;
    await pool.query(
      `INSERT INTO shops (id, tenant_id, code, name, city, address, phone, email, opening_cash, opening_bank, opening_upi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, code.trim(), name.trim(), city || '', address || '', phone || '', email || '', Number(openingCash) || 0, Number(openingBank) || 0, Number(openingUpi) || 0]
    );
    const [created] = await pool.query('SELECT * FROM shops WHERE id = ?', [id]);
    return sendSuccess(res, created[0], 'Shop created successfully', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireActiveSubscription, requireAdmin, async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { name, city, address, phone, email, status } = req.body;
    await pool.query(
      'UPDATE shops SET name = COALESCE(?, name), city = COALESCE(?, city), address = COALESCE(?, address), phone = COALESCE(?, phone), email = COALESCE(?, email), status = COALESCE(?, status) WHERE id = ? AND tenant_id = ?',
      [name ?? null, city ?? null, address ?? null, phone ?? null, email ?? null, status ?? null, req.params.id, tenantId]
    );
    const [updated] = await pool.query('SELECT * FROM shops WHERE id = ? AND tenant_id = ?', [req.params.id, tenantId]);
    return sendSuccess(res, updated[0], 'Shop updated successfully');
  } catch (err) {
    next(err);
  }
});

export default router;
