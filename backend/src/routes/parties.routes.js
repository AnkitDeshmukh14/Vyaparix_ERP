import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

// Customers
router.get('/customers', requirePermission('view_customers'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const { search = '', type } = req.query;
    let sql = `SELECT c.*,
      COALESCE((SELECT SUM(grand_total) FROM sales_invoices WHERE customer_id = c.id AND tenant_id = ? AND status = 'Active'), 0) AS totalSales,
      COALESCE((SELECT SUM(paid_amount) FROM sales_invoices WHERE customer_id = c.id AND tenant_id = ? AND status = 'Active'), 0) AS invoicePaid,
      COALESCE((SELECT SUM(pending_amount) FROM sales_invoices WHERE customer_id = c.id AND tenant_id = ? AND status = 'Active'), 0) AS invoicePending
      FROM customers c WHERE c.tenant_id = ?`;
    const params = [tenantId, tenantId, tenantId, tenantId];
    if (search) {
      sql += ` AND (c.name LIKE ? OR c.phone LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }
    if (type && type !== 'All') {
      sql += ` AND c.customer_type = ?`;
      params.push(type);
    }
    sql += ` ORDER BY c.created_at DESC`;
    const [rows] = await pool.query(sql, params);
    return sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        address: r.address,
        customerType: r.customer_type,
        openingBalance: Number(r.opening_balance) || 0,
        creditLimit: Number(r.credit_limit) || 0,
        notes: r.notes || '',
        totalSales: Number(r.totalSales) || 0,
        totalPaid: Number(r.invoicePaid) || 0,
        pendingAmount: (Number(r.opening_balance) || 0) + (Number(r.invoicePending) || 0),
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/customers', requirePermission('create_customers'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    if (!b.name?.trim()) return sendError(res, 'Customer name is required', 400);
    const rawType = String(b.customerType || 'Retail').trim();
    const normalizedType = ['Wholesaler', 'Wholesale', 'Corporate'].includes(rawType) ? 'Wholesale' : 'Retail';
    const id = b.id || `cust-${Date.now()}`;
    await pool.query(
      `INSERT IGNORE INTO customers (id, tenant_id, name, phone, email, address, customer_type, opening_balance, credit_limit, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, b.name.trim(), b.phone || '', b.email || '', b.address || '', normalizedType, Math.max(0, Number(b.openingBalance) || 0), Math.max(0, Number(b.creditLimit) || 50000), b.notes || '']
    );
    const [created] = await pool.query('SELECT * FROM customers WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    return sendSuccess(res, created[0], 'Customer added', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/customers/:id', requirePermission('edit_customers'), async (req, res, next) => {
  try {
    const b = req.body;
    const normalizedType = b.customerType
      ? ['Wholesaler', 'Wholesale', 'Corporate'].includes(b.customerType)
        ? 'Wholesale'
        : 'Retail'
      : null;
    await pool.query(
      `UPDATE customers SET name = COALESCE(?, name), phone = COALESCE(?, phone), email = COALESCE(?, email), address = COALESCE(?, address), customer_type = COALESCE(?, customer_type), credit_limit = COALESCE(?, credit_limit), notes = COALESCE(?, notes) WHERE id = ? AND tenant_id = ?`,
      [b.name ?? null, b.phone ?? null, b.email ?? null, b.address ?? null, normalizedType, b.creditLimit ?? null, b.notes ?? null, req.params.id, req.tenantId || 'tenant-1']
    );
    return sendSuccess(res, { id: req.params.id, ...b }, 'Customer updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/customers/:id', requirePermission('delete_customers'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM customers WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Customer deleted');
  } catch (err) {
    next(err);
  }
});

// Suppliers
router.get('/suppliers', requirePermission('view_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const [rows] = await pool.query(
      `SELECT s.*,
       COALESCE((SELECT SUM(grand_total) FROM purchase_bills WHERE supplier_id = s.id AND tenant_id = ? AND status = 'Active'), 0) AS totalPurchases,
       COALESCE((SELECT SUM(pending_amount) FROM purchase_bills WHERE supplier_id = s.id AND tenant_id = ? AND status = 'Active'), 0) AS billPending
       FROM suppliers s WHERE s.tenant_id = ? ORDER BY s.created_at DESC`,
      [tenantId, tenantId, tenantId]
    );
    return sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        address: r.address,
        paymentTerms: r.payment_terms,
        openingBalance: Number(r.opening_balance) || 0,
        notes: r.notes || '',
        totalPurchases: Number(r.totalPurchases) || 0,
        payableBalance: (Number(r.opening_balance) || 0) + (Number(r.billPending) || 0),
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/suppliers', requirePermission('create_purchases'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    if (!b.name?.trim()) return sendError(res, 'Supplier firm name is required', 400);
    const id = b.id || `supp-${Date.now()}`;
    await pool.query(
      `INSERT IGNORE INTO suppliers (id, tenant_id, name, phone, email, address, payment_terms, opening_balance, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, b.name.trim(), b.phone || '', b.email || '', b.address || '', b.paymentTerms || '15 Days Net', Math.max(0, Number(b.openingBalance) || 0), b.notes || '']
    );
    const [created] = await pool.query('SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    return sendSuccess(res, created[0], 'Supplier added', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/suppliers/:id', requirePermission('create_purchases'), async (req, res, next) => {
  try {
    const b = req.body;
    await pool.query(
      `UPDATE suppliers SET name = COALESCE(?, name), phone = COALESCE(?, phone), email = COALESCE(?, email), address = COALESCE(?, address), payment_terms = COALESCE(?, payment_terms), opening_balance = COALESCE(?, opening_balance), notes = COALESCE(?, notes) WHERE id = ? AND tenant_id = ?`,
      [b.name ?? null, b.phone ?? null, b.email ?? null, b.address ?? null, b.paymentTerms ?? null, b.openingBalance !== undefined ? Math.max(0, Number(b.openingBalance)) : null, b.notes ?? null, req.params.id, req.tenantId || 'tenant-1']
    );
    return sendSuccess(res, { id: req.params.id, ...b }, 'Supplier updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/suppliers/:id', requirePermission('delete_purchases'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM suppliers WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Supplier deleted');
  } catch (err) {
    next(err);
  }
});

export default router;
