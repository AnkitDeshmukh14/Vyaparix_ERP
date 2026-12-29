import express from 'express';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();

const ALL_PERM_KEYS = [
  'view_dashboard',
  'view_customers',
  'create_customers',
  'add_customer',
  'edit_customers',
  'edit_customer',
  'delete_customers',
  'delete_customer',
  'view_customer_history',
  'send_reminders',
  'view_inventory',
  'create_inventory',
  'add_item',
  'edit_inventory',
  'edit_item',
  'delete_inventory',
  'delete_item',
  'view_purchase_history',
  'stock_adjustment',
  'stock_transfer',
  'view_sales',
  'create_sales',
  'create_invoice',
  'edit_sales',
  'edit_invoice',
  'delete_sales',
  'cancel_invoice',
  'view_purchases',
  'create_purchases',
  'create_purchase',
  'edit_purchases',
  'edit_purchase',
  'delete_purchases',
  'cancel_purchase',
  'view_supplier_history',
  'view_payments',
  'create_payments',
  'receive_payment',
  'make_payment',
  'view_cash',
  'view_cash_bank',
  'cash_adjustment',
  'view_repairs',
  'create_repairs',
  'edit_repairs',
  'manage_repair_customers',
  'bill_repairs',
  'view_reports',
  'view_sales_report',
  'view_purchase_report',
  'view_stock_report',
  'view_outstanding_report',
  'view_profit_loss',
  'view_activity_report',
  'view_employees',
  'add_employee',
  'edit_employee',
  'manage_permissions',
  'view_shops',
  'manage_shops',
];

const savePermissionsForEmployee = async (conn, empId, role, permissionsInput) => {
  const allowedSet = new Set(
    role === 'Admin'
      ? ALL_PERM_KEYS
      : Array.isArray(permissionsInput)
        ? permissionsInput
        : Object.entries(permissionsInput || {})
          .filter(([, allowed]) => Boolean(allowed))
          .map(([k]) => k)
  );

  for (const key of ALL_PERM_KEYS) {
    await conn.query(
      `INSERT INTO employee_permissions (employee_id, permission_key, allowed) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE allowed = VALUES(allowed)`,
      [empId, key, allowedSet.has(key)]
    );
  }
};

router.get('/', authenticate, requireActiveSubscription, requirePermission('view_employees'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const [emps] = await pool.query(
      'SELECT id, name, mobile, email, username, role, assigned_shop_id AS assignedShopId, status, notes, created_at FROM employees WHERE tenant_id = ? ORDER BY created_at ASC',
      [tenantId]
    );
    const [perms] = await pool.query(
      'SELECT ep.employee_id, ep.permission_key FROM employee_permissions ep JOIN employees e ON e.id = ep.employee_id WHERE e.tenant_id = ? AND ep.allowed = TRUE',
      [tenantId]
    );
    const permMap = {};
    for (const p of perms) {
      if (!permMap[p.employee_id]) permMap[p.employee_id] = [];
      permMap[p.employee_id].push(p.permission_key);
    }
    return sendSuccess(
      res,
      emps.map((e) => ({
        ...e,
        phone: e.mobile,
        permissions: permMap[e.id] || [],
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireActiveSubscription, requirePermission('manage_permissions'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    /* [SAAS PLAN LIMIT COMMENTED FOR SINGLE-OWNER MODE]
    const maxEmployees = Number(req.subscription?.capabilities?.maxEmployees) || 10;
    if (!req.subscription?.isExempt && req.subscription?.status !== 'Trial') {
      const [[cntRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM employees WHERE tenant_id = ?', [tenantId]);
      if ((Number(cntRow?.cnt) || 0) >= maxEmployees) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_LIMIT_REACHED',
          message: `Your current plan allows up to ${maxEmployees} staff/user account(s). Please upgrade your plan to add more employees.`,
        });
      }
    }
    */
    const b = req.body;
    const rawPassword = b.password || b.pin || '1234';
    if (!b.name?.trim() || !b.username?.trim()) {
      return sendError(res, 'Name and username are required.', 400);
    }
    const role = b.role === 'Admin' ? 'Admin' : 'Staff';
    const hash = await bcrypt.hash(String(rawPassword), 10);
    const id = b.id || `emp-${Date.now()}`;

    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT IGNORE INTO employees (id, tenant_id, name, mobile, email, username, password_hash, role, assigned_shop_id, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          tenantId,
          b.name.trim(),
          b.mobile || b.phone || '',
          b.email || '',
          b.username.trim().toLowerCase(),
          hash,
          role,
          b.assignedShopId || 'shop-1',
          b.status || 'Active',
          b.notes || '',
        ]
      );
      await savePermissionsForEmployee(conn, id, role, b.permissions);
    });

    return sendSuccess(res, { id, name: b.name.trim(), username: b.username.trim(), role }, 'Employee created', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireActiveSubscription, requirePermission('manage_permissions'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const role = b.role === 'Admin' ? 'Admin' : 'Staff';
    await withTransaction(async (conn) => {
      await conn.query(
        `UPDATE employees SET name = COALESCE(?, name), mobile = COALESCE(?, mobile), email = COALESCE(?, email), role = ?, assigned_shop_id = COALESCE(?, assigned_shop_id), status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ? AND tenant_id = ?`,
        [b.name ?? null, b.mobile ?? b.phone ?? null, b.email ?? null, role, b.assignedShopId ?? null, b.status ?? null, b.notes ?? null, req.params.id, tenantId]
      );
      const nextPass = b.password || b.pin;
      if (nextPass && String(nextPass).length >= 4) {
        const hash = await bcrypt.hash(String(nextPass), 10);
        await conn.query('UPDATE employees SET password_hash = ? WHERE id = ? AND tenant_id = ?', [hash, req.params.id, tenantId]);
      }
      if (b.permissions) {
        await savePermissionsForEmployee(conn, req.params.id, role, b.permissions);
      }
    });
    return sendSuccess(res, { id: req.params.id }, 'Employee & permissions updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireActiveSubscription, requirePermission('manage_permissions'), async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return sendError(res, 'You cannot delete your own active admin account.', 400);
    }
    await pool.query('DELETE FROM employees WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Employee deleted');
  } catch (err) {
    next(err);
  }
});

export default router;
