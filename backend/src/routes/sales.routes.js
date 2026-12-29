import express from 'express';
import { pool, withTransaction } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();
router.use(authenticate, requireActiveSubscription);

router.get('/invoices', requirePermission('view_sales'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const params = [tenantId];
    let sql = 'SELECT * FROM sales_invoices WHERE tenant_id = ?';
    if (shopId !== 'all') {
      sql += ' AND shop_id = ?';
      params.push(shopId);
    }
    sql += ' ORDER BY created_at DESC';
    const [invoices] = await pool.query(sql, params);
    const [lines] = await pool.query('SELECT sii.* FROM sales_invoice_items sii JOIN sales_invoices si ON si.id = sii.invoice_id WHERE si.tenant_id = ?', [tenantId]);
    const linesByInv = {};
    for (const l of lines) {
      if (!linesByInv[l.invoice_id]) linesByInv[l.invoice_id] = [];
      linesByInv[l.invoice_id].push(l);
    }
    return sendSuccess(
      res,
      invoices.map((inv) => ({
        ...inv,
        items: linesByInv[inv.id] || [],
      }))
    );
  } catch (err) {
    next(err);
  }
});

// Create Tax-Free Sales Invoice (Wholesale/Retail Rate + Split Payment + ACID Stock Lock)
router.post('/invoices', requirePermission('create_sales', 'create_invoice', 'bill_repairs'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const b = req.body;
    // Repair-only staff can generate invoices ONLY for repair jobs
    if (req.user.role !== 'Admin') {
      const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
      const hasSalesPerm = perms.includes('create_sales') || perms.includes('create_invoice');
      if (!hasSalesPerm && !b.isRepairBill) {
        return sendError(res, 'Permission denied: only repair bills are permitted.', 403);
      }
    }
    const shopId = req.user.role === 'Staff' ? req.user.assignedShopId || 'shop-1' : b.shopId || 'shop-1';
    if (!b.items || !Array.isArray(b.items) || b.items.length === 0) {
      return sendError(res, 'At least one invoice line item is required.', 400);
    }

    const result = await withTransaction(async (conn) => {
      let customerId = b.isRepairBill ? null : (b.customerId || null);
      let customerName = (b.customerName || 'Walk-in Customer').trim();
      let customerPhone = (b.customerPhone || '').trim();

      // Auto-create inline new Sales customer ONLY for regular Sales invoices (never mix Repair Customers into Sales Customers!)
      if (!b.isRepairBill && !customerId && customerName) {
        const [match] = await conn.query(
          'SELECT id, name, phone FROM customers WHERE tenant_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
          [tenantId, customerName]
        );
        if (match[0]) {
          customerId = match[0].id;
          customerName = match[0].name;
          customerPhone = match[0].phone || customerPhone;
        } else {
          customerId = `cust-${Date.now()}`;
          await conn.query(
            `INSERT INTO customers (id, tenant_id, name, phone, address, customer_type) VALUES (?, ?, ?, ?, ?, ?)`,
            [customerId, tenantId, customerName, customerPhone, b.customerAddress || '', b.priceMode === 'Retail' ? 'Retail' : 'Wholesale']
          );
        }
      }

      let subtotal = 0;
      let totalDiscount = 0;
      const computedLines = [];

      for (const line of b.items) {
        const qty = Number(line.quantity) || 1;
        const salePrice = Number(line.salePrice) || 0;
        const discPct = Number(line.discountPercent) || 0;
        let costSnapshot = 0;
        let sku = line.sku || '';
        let barcode = line.barcode || '';
        let itemName = line.itemName || 'Item';
        let mrp = Number(line.mrp) || salePrice;
        let unit = line.unit || 'Pcs';

        if (line.itemId && !line.isService) {
          const [itemRows] = await conn.query('SELECT * FROM items WHERE id = ? LIMIT 1', [line.itemId]);
          const dbItem = itemRows[0];
          if (dbItem) {
            costSnapshot = Number(dbItem.purchase_price) || 0;
            sku = dbItem.sku;
            barcode = dbItem.barcode;
            itemName = dbItem.name;
            mrp = Number(dbItem.mrp) || mrp;
            unit = dbItem.unit;

            // Lock shop stock row to prevent race conditions
            const [invRows] = await conn.query(
              'SELECT quantity FROM shop_inventory WHERE shop_id = ? AND item_id = ? FOR UPDATE',
              [shopId, line.itemId]
            );
            const available = invRows[0] ? Number(invRows[0].quantity) : 0;
            if (available < qty) {
              const err = new Error(`Insufficient stock for "${itemName}". Available: ${available}, Requested: ${qty}`);
              err.statusCode = 409;
              throw err;
            }
            await conn.query(
              'UPDATE shop_inventory SET quantity = quantity - ? WHERE shop_id = ? AND item_id = ?',
              [qty, shopId, line.itemId]
            );
          }
        }

        const gross = salePrice * qty;
        const discAmt = gross * (discPct / 100);
        const lineTotal = gross - discAmt;
        subtotal += gross;
        totalDiscount += discAmt;

        computedLines.push({
          itemId: line.itemId || null,
          itemName,
          sku,
          barcode,
          mrp,
          salePrice,
          costSnapshot,
          qty,
          unit,
          discPct,
          lineTotal,
        });
      }

      const extraDiscount = Math.max(0, Number(b.extraDiscount) || 0);
      totalDiscount = Math.min(subtotal, totalDiscount + extraDiscount);
      const grandTotal = Math.round(Math.max(0, subtotal - totalDiscount));
      const cashPaid = Math.max(0, Number(b.paymentBreakdown?.cash) || 0);
      const upiPaid = Math.max(0, Number(b.paymentBreakdown?.upi) || 0);
      const bankPaid = Math.max(0, Number(b.paymentBreakdown?.bank) || 0);
      const cardPaid = Math.max(0, Number(b.paymentBreakdown?.card) || 0);
      const advancePaid = Math.min(grandTotal, Math.max(0, Number(b.advancePaid ?? b.paymentBreakdown?.advance) || 0));
      const paidAmount = Math.min(grandTotal, cashPaid + upiPaid + bankPaid + cardPaid + advancePaid);
      const pendingAmount = Math.max(0, grandTotal - paidAmount);
      const paymentStatus = pendingAmount <= 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';

      const [cntRows] = await conn.query('SELECT COUNT(*) AS cnt FROM sales_invoices WHERE tenant_id = ?', [tenantId]);
      const serial = String((Number(cntRows[0].cnt) || 0) + 101).padStart(4, '0');
      const invoiceId = b.id || `inv-${Date.now()}`;
      const invoiceNumber = b.invoiceNumber || `INV-2026-${serial}`;
      const barcodeNumber = b.barcodeNumber || invoiceNumber.replace(/[^A-Za-z0-9]/g, '');

      await conn.query(
        `INSERT INTO sales_invoices (id, tenant_id, invoice_number, barcode_number, invoice_date, invoice_time, shop_id, customer_id, customer_name, customer_phone, price_mode, subtotal, total_discount, grand_total, cash_paid, upi_paid, bank_paid, card_paid, paid_amount, pending_amount, payment_status, notes, created_by)
         VALUES (?, ?, ?, ?, COALESCE(?, CURDATE()), TIME_FORMAT(NOW(), '%h:%i %p'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          tenantId,
          invoiceNumber,
          barcodeNumber,
          b.invoiceDate || null,
          shopId,
          customerId,
          customerName,
          customerPhone,
          b.priceMode || 'Wholesale',
          subtotal,
          totalDiscount,
          grandTotal,
          cashPaid,
          upiPaid,
          bankPaid,
          cardPaid,
          paidAmount,
          pendingAmount,
          paymentStatus,
          b.notes || '',
          req.user.id,
        ]
      );

      for (const l of computedLines) {
        await conn.query(
          `INSERT INTO sales_invoice_items (invoice_id, item_id, item_name, sku, barcode, mrp, sale_price, cost_price_snapshot, quantity, unit, discount_percent, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [invoiceId, l.itemId, l.itemName, l.sku, l.barcode, l.mrp, l.salePrice, l.costSnapshot, l.qty, l.unit, l.discPct, l.lineTotal]
        );
      }

      return { id: invoiceId, invoiceNumber, barcodeNumber, grandTotal, paidAmount, pendingAmount, paymentStatus, items: computedLines };
    });

    return sendSuccess(res, result, 'Sales invoice generated', 201);
  } catch (err) {
    next(err);
  }
});

// Cancel Invoice + Restore Stock
router.post('/invoices/:id/cancel', requirePermission('delete_sales'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    await withTransaction(async (conn) => {
      const [invRows] = await conn.query('SELECT * FROM sales_invoices WHERE id = ? AND tenant_id = ? FOR UPDATE', [req.params.id, tenantId]);
      const inv = invRows[0];
      if (!inv) {
        const err = new Error('Invoice not found');
        err.statusCode = 404;
        throw err;
      }
      if (inv.status === 'Cancelled') return;

      const [lines] = await conn.query('SELECT item_id, quantity FROM sales_invoice_items WHERE invoice_id = ?', [inv.id]);
      for (const l of lines) {
        if (l.item_id) {
          await conn.query(
            `INSERT INTO shop_inventory (shop_id, item_id, quantity) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
            [inv.shop_id, l.item_id, l.quantity]
          );
        }
      }

      await conn.query("UPDATE sales_invoices SET status = 'Cancelled', pending_amount = 0 WHERE id = ?", [inv.id]);
    });

    return sendSuccess(res, null, 'Invoice cancelled and stock restored');
  } catch (err) {
    next(err);
  }
});

// Sale Orders, Sale Returns, Delivery Challans
router.post('/orders', requirePermission('create_sales'), async (req, res, next) => {
  try {
    const b = req.body;
    const id = b.id || `so-${Date.now()}`;
    const orderNumber = b.orderNumber || `SO-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO sales_orders (id, tenant_id, order_number, order_date, delivery_date, customer_id, customer_name, shop_id, items_json, grand_total, advance_paid, status)
       VALUES (?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.tenantId || 'tenant-1', orderNumber, b.date || null, b.deliveryDate || null, b.customerId || null, b.customerName || 'Customer', b.shopId || req.shopScope || 'shop-1', JSON.stringify(b.items || []), Number(b.grandTotal) || 0, Number(b.advancePaid) || 0, b.status || 'Pending']
    );
    return sendSuccess(res, { id, orderNumber }, 'Sale order created', 201);
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', requirePermission('edit_sales'), async (req, res, next) => {
  try {
    await pool.query('UPDATE sales_orders SET status = ? WHERE id = ? AND tenant_id = ?', [req.body.status, req.params.id, req.tenantId || 'tenant-1']);
    return sendSuccess(res, { id: req.params.id, status: req.body.status }, 'Sale order status updated');
  } catch (err) {
    next(err);
  }
});

router.post('/returns', requirePermission('create_sales'), async (req, res, next) => {
  try {
    const b = req.body;
    const id = b.id || `sr-${Date.now()}`;
    const returnNumber = b.returnNumber || `SR-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO sales_returns (id, tenant_id, return_number, invoice_number, return_date, customer_id, customer_name, shop_id, items_json, total_refund, status)
       VALUES (?, ?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?)`,
      [id, req.tenantId || 'tenant-1', returnNumber, b.invoiceNumber || '', b.date || null, b.customerId || null, b.customerName || 'Customer', b.shopId || 'shop-1', JSON.stringify(b.items || []), Number(b.totalRefund) || 0, b.status || 'Approved']
    );
    return sendSuccess(res, { id, returnNumber }, 'Sale return recorded', 201);
  } catch (err) {
    next(err);
  }
});

router.post('/challans', requirePermission('create_sales'), async (req, res, next) => {
  try {
    const b = req.body;
    const id = b.id || `dc-${Date.now()}`;
    const challanNumber = b.challanNumber || `DC-2026-${Date.now().toString().slice(-4)}`;
    await pool.query(
      `INSERT IGNORE INTO delivery_challans (id, tenant_id, challan_number, challan_date, customer_id, customer_name, shop_id, transporter, lr_number, items_json, status)
       VALUES (?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.tenantId || 'tenant-1', challanNumber, b.date || null, b.customerId || null, b.customerName || 'Customer', b.shopId || 'shop-1', b.transporter || '', b.lrNumber || '', JSON.stringify(b.items || []), b.status || 'Dispatched']
    );
    return sendSuccess(res, { id, challanNumber }, 'Delivery challan created', 201);
  } catch (err) {
    next(err);
  }
});

export default router;
