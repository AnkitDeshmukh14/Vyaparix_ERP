import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requireAdmin, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sanitizeItemForRole } from '../utils/privacyFilter.js';
import { sendSuccess } from '../utils/response.js';
import { runSeed } from '../scripts/initDb.js';
import { ensureRepairSeparationReady } from '../services/repairSchema.js';

const router = express.Router();

const safeJsonParse = (val, fallback = []) => {
  if (Array.isArray(val) || (val && typeof val === 'object')) return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
};

// Full Redux-compatible MySQL hydration snapshot for Web & Mobile (Tenant-isolated)
router.get('/', authenticate, requireActiveSubscription, async (req, res, next) => {
  try {
    await ensureRepairSeparationReady();
    if (req.user.role === 'SuperAdmin' || !req.tenantId) {
      return sendSuccess(res, { shops: [], items: [], customers: [], suppliers: [], invoices: [], repairs: [] });
    }
    const tenantId = req.tenantId;
    const isAdmin = req.user.role === 'Admin';
    const userShop = req.user.assignedShopId || 'shop-1';

    const [
      [shops],
      [settingsRows],
      [customers],
      [suppliers],
      [categories],
      [units],
      [itemRows],
      [invRows],
      [batchRows],
      [invoiceRows],
      [invoiceItemRows],
      [salesOrders],
      [salesReturns],
      [deliveryChallans],
      [purchaseBillRows],
      [purchaseBillItemRows],
      [purchaseOrders],
      [payments],
      [expenses],
      [stockTransfers],
      [stockTransferItems],
      [stockAdjustments],
      [cashAdjustments],
      [repairRows],
      [repairCustomerRows],
      [empRows],
      [empPermRows],
      [auditRows],
    ] = await Promise.all([
      pool.query('SELECT * FROM shops WHERE tenant_id = ? ORDER BY is_primary DESC, created_at ASC', [tenantId]),
      pool.query('SELECT * FROM app_settings WHERE id = 1'),
      pool.query('SELECT * FROM customers WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT * FROM suppliers WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT * FROM categories WHERE tenant_id = ? ORDER BY name ASC', [tenantId]),
      pool.query('SELECT id, name, short_name AS shortName, precision_digits AS `precision` FROM units WHERE tenant_id = ? ORDER BY name ASC', [tenantId]),
      pool.query('SELECT i.*, c.name AS categoryName FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.tenant_id = ? ORDER BY i.created_at DESC', [tenantId]),
      pool.query('SELECT si.item_id, si.shop_id, si.quantity FROM shop_inventory si JOIN items i ON i.id = si.item_id WHERE i.tenant_id = ?', [tenantId]),
      pool.query(
        `SELECT pb.*, s.name AS supplierName FROM purchase_batches pb LEFT JOIN suppliers s ON s.id = pb.supplier_id WHERE pb.tenant_id = ? ORDER BY pb.created_at DESC`,
        [tenantId]
      ),
      pool.query(
        isAdmin ? 'SELECT * FROM sales_invoices WHERE tenant_id = ? ORDER BY created_at DESC' : 'SELECT * FROM sales_invoices WHERE tenant_id = ? AND shop_id = ? ORDER BY created_at DESC',
        isAdmin ? [tenantId] : [tenantId, userShop]
      ),
      pool.query('SELECT sii.* FROM sales_invoice_items sii JOIN sales_invoices si ON si.id = sii.invoice_id WHERE si.tenant_id = ?', [tenantId]),
      pool.query('SELECT * FROM sales_orders WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT * FROM sales_returns WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT * FROM delivery_challans WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query(
        isAdmin ? 'SELECT * FROM purchase_bills WHERE tenant_id = ? ORDER BY created_at DESC' : 'SELECT * FROM purchase_bills WHERE tenant_id = ? AND shop_id = ? ORDER BY created_at DESC',
        isAdmin ? [tenantId] : [tenantId, userShop]
      ),
      pool.query('SELECT pbi.* FROM purchase_bill_items pbi JOIN purchase_bills pb ON pb.id = pbi.purchase_bill_id WHERE pb.tenant_id = ?', [tenantId]),
      pool.query('SELECT * FROM purchase_orders WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query(
        isAdmin ? 'SELECT * FROM payments WHERE tenant_id = ? ORDER BY created_at DESC' : 'SELECT * FROM payments WHERE tenant_id = ? AND shop_id = ? ORDER BY created_at DESC',
        isAdmin ? [tenantId] : [tenantId, userShop]
      ),
      pool.query(
        isAdmin ? 'SELECT * FROM expenses WHERE tenant_id = ? ORDER BY expense_date DESC, created_at DESC' : 'SELECT * FROM expenses WHERE tenant_id = ? AND shop_id = ? ORDER BY expense_date DESC, created_at DESC',
        isAdmin ? [tenantId] : [tenantId, userShop]
      ),
      pool.query('SELECT * FROM stock_transfers WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT sti.*, i.name AS itemName, i.sku, i.unit FROM stock_transfer_items sti LEFT JOIN items i ON i.id = sti.item_id WHERE i.tenant_id = ?', [tenantId]),
      pool.query('SELECT sa.*, i.name AS itemName, i.sku FROM stock_adjustments sa LEFT JOIN items i ON i.id = sa.item_id WHERE sa.tenant_id = ? ORDER BY sa.created_at DESC', [tenantId]),
      pool.query('SELECT * FROM cash_adjustments WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query(
        isAdmin ? 'SELECT * FROM repair_jobs WHERE tenant_id = ? ORDER BY created_at DESC' : 'SELECT * FROM repair_jobs WHERE tenant_id = ? AND shop_id = ? ORDER BY created_at DESC',
        isAdmin ? [tenantId] : [tenantId, userShop]
      ),
      pool.query('SELECT * FROM repair_customers WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]),
      pool.query('SELECT id, name, mobile, email, username, role, assigned_shop_id AS assignedShopId, avatar_url AS avatarUrl, status, notes, created_at FROM employees WHERE tenant_id = ? ORDER BY created_at ASC', [tenantId]),
      pool.query('SELECT ep.employee_id, ep.permission_key, ep.allowed FROM employee_permissions ep JOIN employees e ON e.id = ep.employee_id WHERE e.tenant_id = ? AND ep.allowed = TRUE', [tenantId]),
      pool.query('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY timestamp DESC LIMIT 100', [tenantId]),
    ]);

    const stockByItem = {};
    for (const r of invRows) {
      if (!stockByItem[r.item_id]) stockByItem[r.item_id] = {};
      stockByItem[r.item_id][r.shop_id] = Number(r.quantity) || 0;
    }

    const batchesByItem = {};
    for (const b of batchRows) {
      if (!batchesByItem[b.item_id]) batchesByItem[b.item_id] = [];
      batchesByItem[b.item_id].push({
        batchId: b.batch_code,
        supplierId: b.supplier_id,
        supplierName: b.supplierName || 'Supplier',
        invoiceNo: b.bill_number,
        purchaseDate: String(b.purchase_date).slice(0, 10),
        purchaseTime: b.purchase_time || '10:00 AM',
        quantity: Number(b.quantity) || 0,
        purchasePrice: isAdmin ? Number(b.purchase_price) || 0 : 0,
        shopId: b.shop_id,
      });
    }

    const items = itemRows.map((it) =>
      sanitizeItemForRole(
        {
          id: it.id,
          name: it.name,
          sku: it.sku,
          barcode: it.barcode,
          categoryId: it.category_id,
          categoryName: it.categoryName || 'General',
          brand: it.brand || 'Generic',
          unit: it.unit || 'Pcs',
          mrp: Number(it.mrp) || 0,
          salePrice: Number(it.wholesale_price) || 0,
          wholesalePrice: Number(it.wholesale_price) || 0,
          retailPrice: Number(it.retail_price) || 0,
          purchasePrice: Number(it.purchase_price) || 0,
          minWholesaleQty: Math.max(1, Number(it.min_wholesale_qty) || 1),
          minStock: Number(it.min_stock) || 5,
          description: it.description || '',
          stockByShop: stockByItem[it.id] || {},
          purchaseBatches: batchesByItem[it.id] || [],
        },
        req.user.role
      )
    );

    const invLinesByInv = {};
    for (const l of invoiceItemRows) {
      if (!invLinesByInv[l.invoice_id]) invLinesByInv[l.invoice_id] = [];
      invLinesByInv[l.invoice_id].push({
        itemId: l.item_id,
        itemName: l.item_name,
        sku: l.sku,
        barcode: l.barcode,
        mrp: Number(l.mrp) || 0,
        salePrice: Number(l.sale_price) || 0,
        purchasePrice: isAdmin ? Number(l.cost_price_snapshot) || 0 : 0,
        quantity: Number(l.quantity) || 1,
        unit: l.unit || 'Pcs',
        discountPercent: Number(l.discount_percent) || 0,
        total: Number(l.line_total) || 0,
      });
    }

    const shopNameMap = Object.fromEntries(shops.map((s) => [s.id, s.name]));

    const invoices = invoiceRows.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      barcodeNumber: inv.barcode_number,
      invoiceDate: String(inv.invoice_date).slice(0, 10),
      invoiceTime: inv.invoice_time || '12:00 PM',
      shopId: inv.shop_id,
      shopName: shopNameMap[inv.shop_id] || inv.shop_id,
      customerId: inv.customer_id,
      customerName: inv.customer_name,
      customerPhone: inv.customer_phone || '',
      priceMode: inv.price_mode || 'Wholesale',
      items: invLinesByInv[inv.id] || [],
      subtotal: Number(inv.subtotal) || 0,
      totalDiscount: Number(inv.total_discount) || 0,
      grandTotal: Number(inv.grand_total) || 0,
      paymentBreakdown: {
        cash: Number(inv.cash_paid) || 0,
        upi: Number(inv.upi_paid) || 0,
        bank: Number(inv.bank_paid) || 0,
        card: Number(inv.card_paid) || 0,
      },
      paidAmount: Number(inv.paid_amount) || 0,
      pendingAmount: Number(inv.pending_amount) || 0,
      paymentStatus: inv.payment_status,
      status: inv.status,
      notes: inv.notes || '',
    }));

    const pbItemsByBill = {};
    for (const l of purchaseBillItemRows) {
      if (!pbItemsByBill[l.purchase_bill_id]) pbItemsByBill[l.purchase_bill_id] = [];
      pbItemsByBill[l.purchase_bill_id].push({
        itemId: l.item_id,
        itemName: l.item_name,
        quantity: Number(l.quantity) || 0,
        purchasePrice: Number(l.purchase_price) || 0,
        total: Number(l.line_total) || 0,
      });
    }

    const trfItemsByTrf = {};
    for (const ti of stockTransferItems) {
      if (!trfItemsByTrf[ti.transfer_id]) trfItemsByTrf[ti.transfer_id] = [];
      trfItemsByTrf[ti.transfer_id].push({
        itemId: ti.item_id,
        itemName: ti.itemName || 'Item',
        sku: ti.sku || '',
        barcode: ti.barcode,
        quantity: Number(ti.quantity) || 0,
        unit: ti.unit || 'Pcs',
      });
    }

    const permArraysByEmp = {};
    for (const p of empPermRows) {
      if (!permArraysByEmp[p.employee_id]) permArraysByEmp[p.employee_id] = [];
      permArraysByEmp[p.employee_id].push(p.permission_key);
    }

    const sRow = settingsRows[0] || {};

    return sendSuccess(res, {
      shops: shops.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        city: s.city,
        address: s.address,
        phone: s.phone,
        email: s.email,
        isPrimary: Boolean(s.is_primary),
        openingCash: Number(s.opening_cash) || 0,
        openingBank: Number(s.opening_bank) || 0,
        openingUpi: Number(s.opening_upi) || 0,
        status: s.status,
      })),
      settings: {
        appName: sRow.app_name || 'Vyaparix',
        appBadge: sRow.app_badge || 'OS',
        appSubtitle: sRow.app_subtitle || 'Business & Inventory ERP',
        logoUrl: sRow.logo_url || '',
        businessName: sRow.business_name || 'Vyaparix Telecom Wholesale',
        tradeName: sRow.trade_name || 'Vyaparix Mobile ERP',
        tagline: sRow.tagline || '',
        phone: sRow.phone || '',
        email: sRow.email || '',
        website: sRow.website || '',
        address: sRow.address || '',
        invoicePrefix: sRow.invoice_prefix || 'INV-2026-',
        purchasePrefix: sRow.purchase_prefix || 'PUR-2026-',
        transferPrefix: sRow.transfer_prefix || 'TRF-2026-',
        enableSplitPayments: Boolean(sRow.enable_split_payments),
        enableWhatsAppAlerts: Boolean(sRow.enable_whatsapp_alerts),
      },
      customers: customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone || '',
        email: c.email || '',
        address: c.address || '',
        customerType: c.customer_type || 'Retailer',
        openingBalance: Number(c.opening_balance) || 0,
        creditLimit: Number(c.credit_limit) || 50000,
        notes: c.notes || '',
        createdAt: c.created_at,
      })),
      suppliers: suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        phone: s.phone || '',
        email: s.email || '',
        address: s.address || '',
        paymentTerms: s.payment_terms || '15 Days Net',
        openingBalance: Number(s.opening_balance) || 0,
        notes: s.notes || '',
        createdAt: s.created_at,
      })),
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description || '',
      })),
      units,
      items,
      invoices,
      salesOrders: salesOrders.map((so) => ({
        id: so.id,
        orderNumber: so.order_number,
        date: String(so.order_date).slice(0, 10),
        deliveryDate: so.delivery_date ? String(so.delivery_date).slice(0, 10) : '',
        customerId: so.customer_id,
        customerName: so.customer_name,
        shopId: so.shop_id,
        items: safeJsonParse(so.items_json, []),
        grandTotal: Number(so.grand_total) || 0,
        advancePaid: Number(so.advance_paid) || 0,
        status: so.status,
      })),
      salesReturns: salesReturns.map((sr) => ({
        id: sr.id,
        returnNumber: sr.return_number,
        invoiceNumber: sr.invoice_number,
        date: String(sr.return_date).slice(0, 10),
        customerId: sr.customer_id,
        customerName: sr.customer_name,
        shopId: sr.shop_id,
        items: safeJsonParse(sr.items_json, []),
        totalRefund: Number(sr.total_refund) || 0,
        status: sr.status,
      })),
      deliveryChallans: deliveryChallans.map((dc) => ({
        id: dc.id,
        challanNumber: dc.challan_number,
        date: String(dc.challan_date).slice(0, 10),
        customerId: dc.customer_id,
        customerName: dc.customer_name,
        shopId: dc.shop_id,
        transporter: dc.transporter,
        lrNumber: dc.lr_number,
        items: safeJsonParse(dc.items_json, []),
        status: dc.status,
      })),
      purchaseBills: purchaseBillRows.map((pb) => ({
        id: pb.id,
        billNumber: pb.bill_number,
        billDate: String(pb.bill_date).slice(0, 10),
        shopId: pb.shop_id,
        supplierId: pb.supplier_id,
        supplierName: pb.supplier_name,
        items: pbItemsByBill[pb.id] || [],
        subtotal: Number(pb.grand_total) || 0,
        grandTotal: Number(pb.grand_total) || 0,
        paymentBreakdown: {
          cash: Number(pb.cash_paid) || 0,
          upi: Number(pb.upi_paid) || 0,
          bank: Number(pb.bank_paid) || 0,
          card: Number(pb.card_paid) || 0,
          cheque: Number(pb.cheque_paid) || 0,
        },
        paidAmount: Number(pb.paid_amount) || 0,
        pendingAmount: Number(pb.pending_amount) || 0,
        paymentMethod: pb.payment_method,
        status: pb.status === 'Cancelled' ? 'Cancelled' : 'Received',
      })),
      purchaseOrders: purchaseOrders.map((po) => ({
        id: po.id,
        orderNumber: po.order_number,
        date: String(po.order_date).slice(0, 10),
        expectedDate: po.expected_date ? String(po.expected_date).slice(0, 10) : '',
        supplierId: po.supplier_id,
        supplierName: po.supplier_name,
        shopId: po.shop_id,
        items: safeJsonParse(po.items_json, []),
        grandTotal: Number(po.grand_total) || 0,
        status: po.status,
        isReceived: Boolean(po.is_received),
        notes: po.notes || '',
      })),
      payments: payments.map((p) => ({
        id: p.id,
        receiptNo: p.voucher_number,
        type: p.direction === 'OUT' ? 'Payment Out' : 'Payment In',
        date: String(p.payment_date).slice(0, 10),
        partyType: p.direction === 'OUT' ? 'Supplier' : 'Customer',
        partyId: p.party_id,
        partyName: p.party_name,
        amount: Number(p.amount) || 0,
        paymentMethod: p.payment_method,
        isOnline: ['UPI', 'Bank Transfer', 'Card', 'Cheque'].includes(p.payment_method),
        shopId: p.shop_id,
        reference: p.reference_utr || '',
        notes: p.notes || '',
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        expenseNumber: e.expense_number,
        category: e.category,
        amount: Number(e.amount) || 0,
        date: String(e.expense_date).slice(0, 10),
        paymentMethod: e.payment_method,
        isOnline: ['UPI', 'Bank Transfer', 'Card'].includes(e.payment_method),
        shopId: e.shop_id,
        description: e.description || '',
      })),
      stockTransfers: stockTransfers.map((t) => ({
        id: t.id,
        transferNumber: t.transfer_number,
        fromShopId: t.from_shop_id,
        fromShopName: shopNameMap[t.from_shop_id] || t.from_shop_id,
        toShopId: t.to_shop_id,
        toShopName: shopNameMap[t.to_shop_id] || t.to_shop_id,
        transferDate: String(t.transfer_date).slice(0, 10),
        status: t.status,
        notes: t.notes || '',
        items: trfItemsByTrf[t.id] || [],
        createdAt: t.created_at,
      })),
      stockAdjustments: stockAdjustments.map((a) => ({
        id: a.id,
        adjustmentNumber: a.adjustment_number,
        date: String(a.adjusted_date).slice(0, 10),
        itemId: a.item_id,
        itemName: a.itemName || 'Item',
        sku: a.sku || '',
        shopId: a.shop_id,
        type: a.adjustment_type,
        quantity: Number(a.quantity) || 0,
        reason: a.reason,
        notes: a.notes || '',
        adjustedBy: a.adjusted_by || 'Admin',
        createdAt: a.created_at,
      })),
      cashAdjustments: cashAdjustments.map((c) => ({
        id: c.id,
        adjustmentNumber: c.adjustment_number,
        date: String(c.adjusted_date).slice(0, 10),
        shopId: c.shop_id,
        type: c.adjustment_type,
        amount: Number(c.amount) || 0,
        reason: c.reason,
        notes: c.notes || '',
        adjustedBy: c.adjusted_by || 'Admin',
        createdAt: c.created_at,
      })),
      repairs: repairRows.map((r) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        date: String(r.job_date).slice(0, 10),
        shopId: r.shop_id,
        customerId: r.repair_customer_id || null,
        customerName: r.customer_name,
        customerPhone: r.customer_phone || '',
        brand: r.brand || '',
        deviceModel: r.device_model,
        issueDescription: r.issue_description,
        selectedIssues: safeJsonParse(r.issues_json, []),
        selectedParts: safeJsonParse(r.parts_json, []),
        priority: r.priority || 'Normal',
        estimatedCost: Number(r.estimated_cost) || 0,
        advancePaid: Number(r.advance_paid) || 0,
        finalAmount: r.final_amount !== null ? Number(r.final_amount) : null,
        status: r.status,
        assignedTechnician: r.assigned_technician || '',
        deviceImage: r.device_image || '',
        billedInvoiceId: r.billed_invoice_id,
        billedInvoiceNumber: r.billed_invoice_number || '',
      })),
      repairCustomers: (repairCustomerRows || []).map((rc) => ({
        id: rc.id,
        name: rc.name,
        phone: rc.phone || '',
        email: rc.email || '',
        address: rc.address || '',
        notes: rc.notes || '',
        createdAt: rc.created_at,
      })),
      employees: empRows.map((e) => ({
        ...e,
        phone: e.mobile,
        permissions: permArraysByEmp[e.id] || [],
      })),
      activities: auditRows,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/activity', authenticate, async (req, res, next) => {
  try {
    const b = req.body;
    const id = b.id || `act-${Date.now()}`;
    await pool.query(
      'INSERT IGNORE INTO audit_logs (id, tenant_id, user_name, action, details, type, shop_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, req.tenantId || 'tenant-1', b.userName || req.user.name, b.action || 'Action', b.details || '', b.type || 'general', b.shopId || req.shopScope]
    );
    return sendSuccess(res, { id }, 'Activity logged', 201);
  } catch (err) {
    next(err);
  }
});

router.post('/reset-demo', authenticate, requireAdmin, async (req, res, next) => {
  try {
    if (req.user?.role !== 'SuperAdmin' && req.tenantId !== 'tenant-1') {
      return res.status(403).json({
        success: false,
        message: 'Only the Software Owner or Founding Client can reset factory demo data.',
      });
    }
    await runSeed({ resetAll: true });
    return sendSuccess(res, null, 'MySQL demo dataset reset to factory defaults');
  } catch (err) {
    next(err);
  }
});

export default router;
