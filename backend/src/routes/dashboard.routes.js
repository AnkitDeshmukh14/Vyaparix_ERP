import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess } from '../utils/response.js';

const router = express.Router();

const buildDateClause = (column, preset, from, to, params) => {
  if (preset === 'today') return ` AND ${column} = CURDATE()`;
  if (preset === 'week') return ` AND ${column} >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`;
  if (preset === 'month') return ` AND YEAR(${column}) = YEAR(CURDATE()) AND MONTH(${column}) = MONTH(CURDATE())`;
  if (preset === 'custom' && from && to) {
    params.push(from, to);
    return ` AND ${column} BETWEEN ? AND ?`;
  }
  return '';
};

router.get('/summary', authenticate, requireActiveSubscription, async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const { preset = 'all', from, to } = req.query;

    // Staff Dashboard: Strictly Item Rates & Branch Stock only (no Payable/Receivable/Profit/Cost)
    if (req.user.role !== 'Admin') {
      const targetShop = req.user.assignedShopId || 'shop-1';
      const [items] = await pool.query(
        `SELECT i.id, i.name, i.sku, i.barcode, c.name AS categoryName, i.brand, i.unit,
                i.mrp, i.wholesale_price AS wholesalePrice, i.retail_price AS retailPrice,
                i.min_stock AS minStock, COALESCE(si.quantity, 0) AS availableStock
         FROM items i
         LEFT JOIN categories c ON c.id = i.category_id
         LEFT JOIN shop_inventory si ON si.item_id = i.id AND si.shop_id = ?
         WHERE i.tenant_id = ?
         ORDER BY i.name ASC`,
        [targetShop, tenantId]
      );
      return sendSuccess(res, {
        role: 'Staff',
        shopId: targetShop,
        items,
      });
    }

    // Admin Dashboard: Receivable, Payable, P&L % Breakdown, Cash vs Online Flow (strictly tenant-isolated)
    const shopFilter = shopId !== 'all' ? ' AND shop_id = ?' : '';

    const salesParams = [tenantId];
    if (shopId !== 'all') salesParams.push(shopId);
    const salesDateSql = buildDateClause('invoice_date', preset, from, to, salesParams);

    const [salesAgg] = await pool.query(
      `SELECT COALESCE(SUM(grand_total), 0) AS totalSales,
              COALESCE(SUM(pending_amount), 0) AS invoicePending,
              COALESCE(SUM(cash_paid), 0) AS salesCash,
              COALESCE(SUM(upi_paid), 0) AS salesUpi,
              COALESCE(SUM(bank_paid + card_paid), 0) AS salesBankCard
       FROM sales_invoices WHERE tenant_id = ? AND status = 'Active'${shopFilter}${salesDateSql}`,
      salesParams
    );

    const cogsParams = [tenantId];
    if (shopId !== 'all') cogsParams.push(shopId);
    const cogsDateSql = buildDateClause('si.invoice_date', preset, from, to, cogsParams);
    const [cogsAgg] = await pool.query(
      `SELECT COALESCE(SUM(sii.cost_price_snapshot * sii.quantity), 0) AS totalCogs
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.tenant_id = ? AND si.status = 'Active'${shopId !== 'all' ? ' AND si.shop_id = ?' : ''}${cogsDateSql}`,
      cogsParams
    );

    const purParams = [tenantId];
    if (shopId !== 'all') purParams.push(shopId);
    const purDateSql = buildDateClause('bill_date', preset, from, to, purParams);
    const [purAgg] = await pool.query(
      `SELECT COALESCE(SUM(pending_amount), 0) AS purchasePending
       FROM purchase_bills WHERE tenant_id = ? AND status = 'Active'${shopFilter}${purDateSql}`,
      purParams
    );

    const expParams = [tenantId];
    if (shopId !== 'all') expParams.push(shopId);
    const expDateSql = buildDateClause('expense_date', preset, from, to, expParams);
    const [expAgg] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS totalExpenses
       FROM expenses WHERE tenant_id = ?${shopFilter}${expDateSql}`,
      expParams
    );

    const payInParams = [tenantId];
    if (shopId !== 'all') payInParams.push(shopId);
    const payDateSql = buildDateClause('payment_date', preset, from, to, payInParams);
    const [payInAgg] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN payment_method = 'Cash' THEN amount ELSE 0 END), 0) AS cashIn,
              COALESCE(SUM(CASE WHEN payment_method = 'UPI' THEN amount ELSE 0 END), 0) AS upiIn,
              COALESCE(SUM(CASE WHEN payment_method IN ('Bank Transfer', 'Card', 'Cheque') THEN amount ELSE 0 END), 0) AS bankIn
       FROM payments WHERE tenant_id = ? AND direction = 'IN'${shopFilter}${payDateSql}`,
      payInParams
    );

    const totalSales = Number(salesAgg[0].totalSales) || 0;
    const totalCogs = Number(cogsAgg[0].totalCogs) || 0;
    const totalExpenses = Number(expAgg[0].totalExpenses) || 0;
    const grossProfit = totalSales - totalCogs;
    const netProfit = grossProfit - totalExpenses;

    return sendSuccess(res, {
      role: 'Admin',
      shopId,
      totalReceivable: Number(salesAgg[0].invoicePending) || 0,
      totalPayable: Number(purAgg[0].purchasePending) || 0,
      totalSales,
      totalCogs,
      totalExpenses,
      grossProfit,
      netProfit,
      cashFlow: {
        cash: Number(salesAgg[0].salesCash) + Number(payInAgg[0].cashIn),
        upi: Number(salesAgg[0].salesUpi) + Number(payInAgg[0].upiIn),
        bankCard: Number(salesAgg[0].salesBankCard) + Number(payInAgg[0].bankIn),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
