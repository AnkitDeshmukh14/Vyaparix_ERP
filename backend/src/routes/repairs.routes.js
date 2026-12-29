import express from 'express';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.middleware.js';
import { ensureRepairSeparationReady } from '../services/repairSchema.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

// Repair Customers (Completely separate from Sales Retail / Wholesale Customers)
router.get('/customers', requirePermission('view_repairs', 'manage_repair_customers'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    const tenantId = req.tenantId || 'tenant-1';
    const { search = '' } = req.query;
    let sql = `SELECT rc.*,
      (SELECT COUNT(*) FROM repair_jobs rj WHERE rj.tenant_id = rc.tenant_id AND (rj.repair_customer_id = rc.id OR LOWER(rj.customer_name) = LOWER(rc.name))) AS totalJobs,
      COALESCE((SELECT SUM(COALESCE(rj.final_amount, rj.estimated_cost)) FROM repair_jobs rj WHERE rj.tenant_id = rc.tenant_id AND rj.status <> 'Cancelled' AND (rj.repair_customer_id = rc.id OR LOWER(rj.customer_name) = LOWER(rc.name))), 0) AS totalValue,
      COALESCE((SELECT SUM(rj.advance_paid) FROM repair_jobs rj WHERE rj.tenant_id = rc.tenant_id AND rj.status <> 'Cancelled' AND (rj.repair_customer_id = rc.id OR LOWER(rj.customer_name) = LOWER(rc.name))), 0) AS totalAdvance
      FROM repair_customers rc WHERE rc.tenant_id = ?`;
    const params = [tenantId];
    if (search.trim()) {
      sql += ` AND (rc.name LIKE ? OR rc.phone LIKE ?)`;
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }
    sql += ` ORDER BY rc.created_at DESC`;
    const [rows] = await pool.query(sql, params);
    return sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone || '',
        email: r.email || '',
        address: r.address || '',
        notes: r.notes || '',
        totalJobs: Number(r.totalJobs) || 0,
        totalValue: Number(r.totalValue) || 0,
        totalAdvance: Number(r.totalAdvance) || 0,
        createdAt: r.created_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/customers', requirePermission('manage_repair_customers', 'create_repairs'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    if (!b.name?.trim()) return sendError(res, 'Repair customer name is required.', 400);
    const id = b.id || `rcust-${Date.now()}`;
    await pool.query(
      `INSERT IGNORE INTO repair_customers (id, tenant_id, name, phone, email, address, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, b.name.trim(), (b.phone || '').trim(), (b.email || '').trim(), b.address || '', b.notes || '']
    );
    const [rows] = await pool.query('SELECT * FROM repair_customers WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    return sendSuccess(res, rows[0] || { id, name: b.name.trim(), phone: b.phone || '' }, 'Repair customer saved', 201);
  } catch (err) {
    next(err);
  }
});

router.put('/customers/:id', requirePermission('manage_repair_customers', 'edit_repairs'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    await pool.query(
      `UPDATE repair_customers SET name = COALESCE(?, name), phone = COALESCE(?, phone), email = COALESCE(?, email), address = COALESCE(?, address), notes = COALESCE(?, notes) WHERE id = ? AND tenant_id = ?`,
      [b.name ?? null, b.phone ?? null, b.email ?? null, b.address ?? null, b.notes ?? null, req.params.id, tenantId]
    );
    return sendSuccess(res, { id: req.params.id, ...b }, 'Repair customer updated');
  } catch (err) {
    next(err);
  }
});

router.delete('/customers/:id', requirePermission('manage_repair_customers'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    await pool.query('DELETE FROM repair_customers WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Repair customer deleted');
  } catch (err) {
    next(err);
  }
});

router.get('/', requirePermission('view_repairs'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const { status, search = '' } = req.query;
    const params = [tenantId];
    let sql = 'SELECT * FROM repair_jobs WHERE tenant_id = ?';
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    if (status && status !== 'All') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (ticket_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR device_model LIKE ?)';
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }
    sql += ' ORDER BY created_at DESC';
    const [rows] = await pool.query(sql, params);
    return sendSuccess(
      res,
      rows.map((r) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        date: r.job_date,
        shopId: r.shop_id,
        customerId: r.repair_customer_id || null,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        brand: r.brand || '',
        deviceModel: r.device_model,
        issueDescription: r.issue_description,
        selectedIssues: Array.isArray(r.issues_json) ? r.issues_json : (typeof r.issues_json === 'string' ? JSON.parse(r.issues_json || '[]') : []),
        selectedParts: Array.isArray(r.parts_json) ? r.parts_json : (typeof r.parts_json === 'string' ? JSON.parse(r.parts_json || '[]') : []),
        priority: r.priority || 'Normal',
        estimatedCost: Number(r.estimated_cost) || 0,
        advancePaid: Number(r.advance_paid) || 0,
        finalAmount: r.final_amount !== null ? Number(r.final_amount) : null,
        status: r.status,
        assignedTechnician: r.assigned_technician,
        deviceImage: r.device_image || '',
        billedInvoiceId: r.billed_invoice_id,
        billedInvoiceNumber: r.billed_invoice_number || '',
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('create_repairs'), async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    if (!b.customerName?.trim() || !b.deviceModel?.trim()) {
      return sendError(res, 'Customer name and device model are required.', 400);
    }
    const shopId = req.user.role === 'Staff' ? req.user.assignedShopId || 'shop-1' : b.shopId || 'shop-1';
    const id = b.id || `rep-${Date.now()}`;
    const [cntRows] = await pool.query('SELECT COUNT(*) AS cnt FROM repair_jobs WHERE tenant_id = ?', [tenantId]);
    const serial = String((Number(cntRows[0].cnt) || 0) + 1).padStart(3, '0');
    const ticketNumber = b.ticketNumber || `REP-2026-${serial}`;
    const issueSummary =
      b.issueDescription ||
      (Array.isArray(b.selectedIssues) ? b.selectedIssues.join(', ') : '') ||
      'Device Repair';

    // Ensure customer is linked ONLY in repair_customers (never in Sales customers!)
    let repairCustomerId = b.customerId || null;
    if (!repairCustomerId) {
      const cleanName = b.customerName.trim();
      const cleanPhone = (b.customerPhone || '').trim();
      const [match] = await pool.query(
        `SELECT id FROM repair_customers WHERE tenant_id = ? AND (LOWER(name) = LOWER(?) OR (? <> '' AND phone = ?)) LIMIT 1`,
        [tenantId, cleanName, cleanPhone, cleanPhone]
      );
      if (match[0]) {
        repairCustomerId = match[0].id;
      } else {
        repairCustomerId = `rcust-${Date.now()}`;
        await pool.query(
          `INSERT IGNORE INTO repair_customers (id, tenant_id, name, phone, notes) VALUES (?, ?, ?, ?, ?)`,
          [repairCustomerId, tenantId, cleanName, cleanPhone, `Auto-added from ${ticketNumber}`]
        );
      }
    }

    await pool.query(
      `INSERT INTO repair_jobs (id, tenant_id, ticket_number, job_date, shop_id, repair_customer_id, customer_name, customer_phone, brand, device_model, issue_description, issues_json, parts_json, priority, estimated_cost, advance_paid, assigned_technician, device_image)
       VALUES (?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        tenantId,
        ticketNumber,
        shopId,
        repairCustomerId,
        b.customerName.trim(),
        b.customerPhone || '',
        b.brand || '',
        b.deviceModel.trim(),
        issueSummary,
        JSON.stringify(b.selectedIssues || []),
        JSON.stringify(b.selectedParts || []),
        b.priority || 'Normal',
        Math.max(0, Number(b.estimatedCost) || 0),
        Math.max(0, Number(b.advancePaid) || 0),
        req.user.name,
        b.deviceImage || '',
      ]
    );
    return sendSuccess(res, { id, ticketNumber, customerId: repairCustomerId, status: 'Pending', brand: b.brand || '', priority: b.priority || 'Normal' }, 'Repair job ticket created', 201);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requirePermission('edit_repairs'), async (req, res, next) => {
  try {
    const { status } = req.body;
    await pool.query('UPDATE repair_jobs SET status = ? WHERE id = ? AND tenant_id = ?', [status, req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, { id: req.params.id, status }, 'Repair status updated');
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/billed', requirePermission('edit_repairs', 'bill_repairs', 'create_sales', 'create_invoice'), async (req, res, next) => {
  try {
    const { finalAmount, billedInvoiceId, billedInvoiceNumber } = req.body;
    await pool.query(
      'UPDATE repair_jobs SET final_amount = ?, billed_invoice_id = ?, billed_invoice_number = ? WHERE id = ? AND tenant_id = ?',
      [Number(finalAmount) || 0, billedInvoiceId || null, billedInvoiceNumber || '', req.params.id, req.tenantId || 'tenant-1']
    );
    return sendSuccess(res, { id: req.params.id }, 'Repair billing metadata linked');
  } catch (err) {
    next(err);
  }
});

// Generate Editable Repair Bill when status is Delivered
router.post('/:id/generate-bill', requirePermission('bill_repairs', 'create_sales', 'create_invoice'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    const result = await withTransaction(async (conn) => {
      const [jobs] = await conn.query('SELECT * FROM repair_jobs WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const job = jobs[0];
      if (!job) {
        const err = new Error('Repair job not found');
        err.statusCode = 404;
        throw err;
      }
      if (job.billed_invoice_id) {
        const err = new Error(`Bill ${job.billed_invoice_number} is already generated for this job.`);
        err.statusCode = 409;
        throw err;
      }

      const finalAmount = b.finalAmount !== undefined ? Number(b.finalAmount) : Number(job.estimated_cost);
      const discount = Math.max(0, Number(b.discount) || 0);
      const grandTotal = Math.max(0, finalAmount - discount);
      const advance = Number(job.advance_paid) || 0;
      const cashNow = Math.max(0, Number(b.paymentBreakdown?.cash) || 0);
      const upiNow = Math.max(0, Number(b.paymentBreakdown?.upi) || 0);
      const bankNow = Math.max(0, Number(b.paymentBreakdown?.bank) || 0);
      const cardNow = Math.max(0, Number(b.paymentBreakdown?.card) || 0);
      const paidAmount = Math.min(grandTotal, advance + cashNow + upiNow + bankNow + cardNow);
      const pendingAmount = Math.max(0, grandTotal - paidAmount);
      const paymentStatus = pendingAmount <= 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';

      const [cntRows] = await conn.query('SELECT COUNT(*) AS cnt FROM sales_invoices WHERE tenant_id = ?', [tenantId]);
      const serial = String((Number(cntRows[0].cnt) || 0) + 101).padStart(4, '0');
      const invoiceId = b.billedInvoiceId || `inv-${Date.now()}`;
      const invoiceNumber = b.billedInvoiceNumber || `INV-2026-${serial}`;
      const barcodeNumber = invoiceNumber.replace(/[^A-Za-z0-9]/g, '');

      await conn.query(
        `INSERT INTO sales_invoices (id, tenant_id, invoice_number, barcode_number, invoice_date, invoice_time, shop_id, customer_name, customer_phone, price_mode, subtotal, total_discount, grand_total, cash_paid, upi_paid, bank_paid, card_paid, paid_amount, pending_amount, payment_status, notes, created_by)
         VALUES (?, ?, ?, ?, CURDATE(), TIME_FORMAT(NOW(), '%h:%i %p'), ?, ?, ?, 'Retail', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          tenantId,
          invoiceNumber,
          barcodeNumber,
          job.shop_id,
          job.customer_name,
          job.customer_phone || '',
          finalAmount,
          discount,
          grandTotal,
          cashNow,
          upiNow,
          bankNow,
          cardNow,
          paidAmount,
          pendingAmount,
          paymentStatus,
          b.notes || `Repair Service (${job.ticket_number})`,
          req.user.id,
        ]
      );

      await conn.query(
        `INSERT INTO sales_invoice_items (invoice_id, item_id, item_name, sku, barcode, mrp, sale_price, cost_price_snapshot, quantity, unit, discount_percent, line_total)
         VALUES (?, NULL, ?, ?, ?, ?, ?, 0, 1, 'Job', 0, ?)`,
        [
          invoiceId,
          `Mobile Repair: ${job.device_model} (${job.issue_description})`,
          job.ticket_number,
          job.ticket_number,
          finalAmount,
          finalAmount,
          finalAmount,
        ]
      );

      await conn.query(
        `UPDATE repair_jobs SET status = 'Delivered', final_amount = ?, billed_invoice_id = ?, billed_invoice_number = ? WHERE id = ?`,
        [finalAmount, invoiceId, invoiceNumber, job.id]
      );

      return { invoiceId, invoiceNumber, barcodeNumber, grandTotal, paidAmount, pendingAmount, paymentStatus };
    });

    return sendSuccess(res, result, 'Repair bill generated successfully', 201);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('edit_repairs'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM repair_jobs WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, null, 'Repair ticket deleted');
  } catch (err) {
    next(err);
  }
});

export default router;
