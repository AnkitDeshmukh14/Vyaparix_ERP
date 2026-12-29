import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requirePermission, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess } from '../utils/response.js';

const router = express.Router();

router.get('/profit-loss', authenticate, requireActiveSubscription, requirePermission('view_profit_loss'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const filter = shopId !== 'all' ? ' AND shop_id = ?' : '';
    const params = shopId !== 'all' ? [tenantId, shopId] : [tenantId];

    const [sales] = await pool.query(
      `SELECT COALESCE(SUM(grand_total), 0) AS totalSales FROM sales_invoices WHERE tenant_id = ? AND status = 'Active'${filter}`,
      params
    );
    const [cogs] = await pool.query(
      `SELECT COALESCE(SUM(sii.cost_price_snapshot * sii.quantity), 0) AS totalCogs
       FROM sales_invoice_items sii JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.tenant_id = ? AND si.status = 'Active'${shopId !== 'all' ? ' AND si.shop_id = ?' : ''}`,
      params
    );
    const [exp] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS totalExpenses FROM expenses WHERE tenant_id = ?${filter}`,
      params
    );

    const totalSales = Number(sales[0].totalSales) || 0;
    const totalCogs = Number(cogs[0].totalCogs) || 0;
    const totalExpenses = Number(exp[0].totalExpenses) || 0;
    const grossProfit = totalSales - totalCogs;
    const netProfit = grossProfit - totalExpenses;

    return sendSuccess(res, { totalSales, totalCogs, grossProfit, totalExpenses, netProfit });
  } catch (err) {
    next(err);
  }
});

router.get('/profit-by-item', authenticate, requireActiveSubscription, requirePermission('view_profit_loss'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const params = shopId !== 'all' ? [tenantId, shopId] : [tenantId];
    const [rows] = await pool.query(
      `SELECT COALESCE(sii.item_id, sii.sku) AS itemKey,
              sii.item_name AS itemName,
              sii.sku,
              SUM(sii.quantity) AS totalQtySold,
              SUM(sii.line_total) AS totalRevenue,
              SUM(sii.cost_price_snapshot * sii.quantity) AS totalCost,
              SUM(sii.line_total - (sii.cost_price_snapshot * sii.quantity)) AS grossProfit
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.tenant_id = ? AND si.status = 'Active'${shopId !== 'all' ? ' AND si.shop_id = ?' : ''}
       GROUP BY itemKey, sii.item_name, sii.sku
       ORDER BY grossProfit DESC`,
      params
    );
    return sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

router.get('/cash-flow', authenticate, requireActiveSubscription, requirePermission('view_reports'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId || 'tenant-1';
    const shopId = req.shopScope;
    const filter = shopId !== 'all' ? ' AND shop_id = ?' : '';
    const params = shopId !== 'all' ? [tenantId, shopId] : [tenantId];

    const [inv] = await pool.query(
      `SELECT COALESCE(SUM(cash_paid), 0) AS cashSales,
              COALESCE(SUM(upi_paid + bank_paid + card_paid), 0) AS onlineSales
       FROM sales_invoices WHERE tenant_id = ? AND status = 'Active'${filter}`,
      params
    );
    const [pur] = await pool.query(
      `SELECT COALESCE(SUM(cash_paid), 0) AS cashPurchases,
              COALESCE(SUM(upi_paid + bank_paid + card_paid + cheque_paid), 0) AS onlinePurchases
       FROM purchase_bills WHERE tenant_id = ? AND status != 'Cancelled'${filter}`,
      params
    );
    const [pay] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN direction='IN' AND payment_method='Cash' THEN amount ELSE 0 END),0) AS cashPayIn,
              COALESCE(SUM(CASE WHEN direction='IN' AND payment_method!='Cash' THEN amount ELSE 0 END),0) AS onlinePayIn,
              COALESCE(SUM(CASE WHEN direction='OUT' AND payment_method='Cash' THEN amount ELSE 0 END),0) AS cashPayOut,
              COALESCE(SUM(CASE WHEN direction='OUT' AND payment_method!='Cash' THEN amount ELSE 0 END),0) AS onlinePayOut
       FROM payments WHERE tenant_id = ?${filter}`,
      params
    );
    const [exp] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN payment_method='Cash' THEN amount ELSE 0 END),0) AS cashExp,
              COALESCE(SUM(CASE WHEN payment_method!='Cash' THEN amount ELSE 0 END),0) AS onlineExp
       FROM expenses WHERE tenant_id = ?${filter}`,
      params
    );
    const [cadj] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN adjustment_type='Increase' THEN amount ELSE -amount END), 0) AS cashAdjNet
       FROM cash_adjustments WHERE tenant_id = ?${filter}`,
      params
    );

    const cashIn = Number(inv[0].cashSales) + Number(pay[0].cashPayIn);
    const cashOut = Number(pur[0].cashPurchases) + Number(pay[0].cashPayOut) + Number(exp[0].cashExp);
    const cashAdjNet = Number(cadj[0].cashAdjNet) || 0;
    const onlineIn = Number(inv[0].onlineSales) + Number(pay[0].onlinePayIn);
    const onlineOut = Number(pur[0].onlinePurchases) + Number(pay[0].onlinePayOut) + Number(exp[0].onlineExp);

    return sendSuccess(res, {
      cashIn,
      cashOut,
      cashAdjNet,
      netCashFlow: cashIn - cashOut + cashAdjNet,
      onlineIn,
      onlineOut,
      netOnlineFlow: onlineIn - onlineOut,
      totalNetFlow: cashIn - cashOut + cashAdjNet + (onlineIn - onlineOut),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
