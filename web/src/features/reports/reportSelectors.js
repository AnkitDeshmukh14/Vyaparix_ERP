import { createSelector } from '@reduxjs/toolkit';

// Deterministic date range matching using YYYY-MM-DD to avoid timezone distortion
export const isDateInRange = (dateStr, rangeType = 'all', customStart = null, customEnd = null) => {
  if (!dateStr || rangeType === 'all') return true;
  const dStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;

  // Format current local date as YYYY-MM-DD
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;

  if (rangeType === 'today') {
    return dStr === todayStr;
  }

  if (rangeType === 'this_week') {
    // 7-day window ending today
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    const wsYear = weekStart.getFullYear();
    const wsMonth = String(weekStart.getMonth() + 1).padStart(2, '0');
    const wsDay = String(weekStart.getDate()).padStart(2, '0');
    const weekStartStr = `${wsYear}-${wsMonth}-${wsDay}`;
    return dStr >= weekStartStr && dStr <= todayStr;
  }

  if (rangeType === 'this_month') {
    const monthStartStr = `${year}-${month}-01`;
    return dStr >= monthStartStr && dStr <= todayStr;
  }

  if (rangeType === 'custom') {
    if (customStart && customEnd) {
      const cStart = customStart.includes('T') ? customStart.split('T')[0] : customStart;
      const cEnd = customEnd.includes('T') ? customEnd.split('T')[0] : customEnd;
      return dStr >= cStart && dStr <= cEnd;
    }
    if (customStart) {
      return dStr >= (customStart.includes('T') ? customStart.split('T')[0] : customStart);
    }
    if (customEnd) {
      return dStr <= (customEnd.includes('T') ? customEnd.split('T')[0] : customEnd);
    }
    return true;
  }

  return true;
};

// Base state selectors
export const selectInvoices = (state) => state.sales.invoices;
export const selectPurchaseBills = (state) => state.purchases.purchaseBills;
export const selectPayments = (state) => state.payments.payments;
export const selectExpenses = (state) => state.expenses.expenses;
export const selectItems = (state) => state.inventory.items;
export const selectCustomers = (state) => state.customers.customers;
export const selectSuppliers = (state) => state.suppliers.suppliers;
export const selectCashAdjustments = (state) => state.cash?.cashAdjustments || [];
export const selectShops = (state) => state.shops.shops;
export const selectActiveShopId = (state) => state.shops.activeShopId;

// Comprehensive Financial Summary Selector
// Comprehensive Financial Summary Selector with EXACT COGS calculation
export const selectFinancialSummary = createSelector(
  [
    selectInvoices,
    selectPurchaseBills,
    selectPayments,
    selectExpenses,
    selectItems,
    selectCustomers,
    selectSuppliers,
    selectCashAdjustments,
    selectShops,
    selectActiveShopId,
    (state, dateRange, customStart, customEnd) => ({ dateRange: dateRange || 'all', customStart, customEnd }),
  ],
  (
    invoices,
    purchases,
    payments,
    expenses,
    items,
    customers,
    suppliers,
    cashAdjustments,
    shops,
    activeShopId,
    { dateRange, customStart, customEnd }
  ) => {
    const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;

    // Filtered lists for the chosen date range and shop
    const filteredInvoices = invoices.filter(
      (inv) => inv.status !== 'Cancelled' && isShopMatch(inv.shopId) && isDateInRange(inv.invoiceDate, dateRange, customStart, customEnd)
    );

    const filteredPurchases = purchases.filter(
      (p) => p.status !== 'Cancelled' && isShopMatch(p.shopId) && isDateInRange(p.billDate, dateRange, customStart, customEnd)
    );

    const filteredPayments = payments.filter(
      (pay) => isShopMatch(pay.shopId) && isDateInRange(pay.date, dateRange, customStart, customEnd)
    );

    const filteredExpenses = expenses.filter(
      (exp) => isShopMatch(exp.shopId) && isDateInRange(exp.date, dateRange, customStart, customEnd)
    );

    const filteredCashAdj = cashAdjustments.filter(
      (ca) => isShopMatch(ca.shopId) && isDateInRange(ca.date, dateRange, customStart, customEnd)
    );

    // Sales calculations
    const totalSales = filteredInvoices.reduce((sum, inv) => sum + Number(inv.grandTotal || 0), 0);
    const totalPurchases = filteredPurchases.reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);
    const totalExpenses = filteredExpenses.reduce((sum, exp) => sum + Number(exp.amount || 0), 0);

    // Inventory Valuation
    let totalInventoryValue = 0;
    let lowStockCount = 0;
    items.forEach((item) => {
      const shopStock =
        activeShopId === 'all'
          ? Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0)
          : Number(item.stockByShop?.[activeShopId] || 0);

      totalInventoryValue += shopStock * (Number(item.purchasePrice) || 0);
      if (shopStock <= (Number(item.minStock) || 5)) {
        lowStockCount++;
      }
    });

    // Cash vs Online Received from invoices in this period
    // Inflow calculations
    let cashReceivedFromInvoices = 0;
    let onlineReceivedFromInvoices = 0;
    filteredInvoices.forEach((inv) => {
      if (inv.paymentBreakdown) {
        cashReceivedFromInvoices += Number(inv.paymentBreakdown.cash || 0);
        onlineReceivedFromInvoices +=
          Number(inv.paymentBreakdown.upi || 0) +
          Number(inv.paymentBreakdown.bank || 0) +
          Number(inv.paymentBreakdown.card || 0);
      } else {
        cashReceivedFromInvoices += Number(inv.paidAmount || 0);
      }
    });

    // Cash vs Online Received from Payment In vouchers
    let cashReceivedFromPaymentsIn = 0;
    let onlineReceivedFromPaymentsIn = 0;
    filteredPayments
      .filter((p) => p.type === 'Payment In' || p.type === 'IN')
      .forEach((p) => {
        const pm = p.paymentMethod || p.method || 'Cash';
        if (!p.isOnline && pm === 'Cash') {
          cashReceivedFromPaymentsIn += Number(p.amount || 0);
        } else {
          onlineReceivedFromPaymentsIn += Number(p.amount || 0);
        }
      });

    const totalCashReceived = cashReceivedFromInvoices + cashReceivedFromPaymentsIn;
    const totalOnlineReceived = onlineReceivedFromInvoices + onlineReceivedFromPaymentsIn;
    const grandTotalReceived = totalCashReceived + totalOnlineReceived;

    // Cash vs Online Paid for purchases (supports Split payments!)
    let cashPaidPurchases = 0;
    let onlinePaidPurchases = 0;
    filteredPurchases.forEach((p) => {
      if (p.paymentBreakdown) {
        cashPaidPurchases += Number(p.paymentBreakdown.cash || 0);
        onlinePaidPurchases +=
          Number(p.paymentBreakdown.upi || 0) +
          Number(p.paymentBreakdown.bank || 0) +
          Number(p.paymentBreakdown.card || 0) +
          Number(p.paymentBreakdown.cheque || 0);
      } else if (p.paymentMethod === 'Cash') {
        cashPaidPurchases += Number(p.paidAmount || 0);
      } else {
        onlinePaidPurchases += Number(p.paidAmount || 0);
      }
    });

    // Cash vs Online Paid for Payment Out vouchers
    let cashPaidPaymentsOut = 0;
    let onlinePaidPaymentsOut = 0;
    filteredPayments
      .filter((p) => p.type === 'Payment Out' || p.type === 'OUT')
      .forEach((p) => {
        const pm = p.paymentMethod || p.method || 'Cash';
        if (!p.isOnline && pm === 'Cash') {
          cashPaidPaymentsOut += Number(p.amount || 0);
        } else {
          onlinePaidPaymentsOut += Number(p.amount || 0);
        }
      });

    // Cash vs Online for expenses
    let cashExpenses = 0;
    let onlineExpenses = 0;
    filteredExpenses.forEach((exp) => {
      if (!exp.isOnline && exp.paymentMethod === 'Cash') {
        cashExpenses += Number(exp.amount || 0);
      } else {
        onlineExpenses += Number(exp.amount || 0);
      }
    });

    const totalCashPaid = cashPaidPurchases + cashPaidPaymentsOut + cashExpenses;
    const totalOnlinePaid = onlinePaidPurchases + onlinePaidPaymentsOut + onlineExpenses;
    const grandTotalPaid = totalCashPaid + totalOnlinePaid;

    // Cash Adjustments effect
    let cashAdjustmentsNet = 0;
    filteredCashAdj.forEach((ca) => {
      if (ca.type === 'Increase') {
        cashAdjustmentsNet += Number(ca.amount || 0);
      } else {
        cashAdjustmentsNet -= Number(ca.amount || 0);
      }
    });

    // Opening balances for active shops
    let shopOpeningCash = 0;
    let shopOpeningBank = 0;
    let shopOpeningUpi = 0;
    shops.forEach((s) => {
      if (isShopMatch(s.id)) {
        shopOpeningCash += Number(s.openingCash || 0);
        shopOpeningBank += Number(s.openingBank || 0);
        shopOpeningUpi += Number(s.openingUpi || 0);
      }
    });

    const netCashBalance = shopOpeningCash + totalCashReceived - totalCashPaid + cashAdjustmentsNet;
    const netOnlineBalance = shopOpeningBank + shopOpeningUpi + totalOnlineReceived - totalOnlinePaid;
    const totalLiquidFunds = netCashBalance + netOnlineBalance;

    // Total Receivables: Pending from active shop invoices
    const totalReceivables = filteredInvoices.reduce((sum, inv) => sum + Number(inv.pendingAmount || 0), 0);

    // Total Payables: Pending from active shop purchases
    const totalPayables = filteredPurchases.reduce((sum, p) => sum + Number(p.pendingAmount || 0), 0);

    // EXACT COGS (Cost of Goods Sold) based on actual unit purchase costs of sold inventory
    let exactCOGS = 0;
    filteredInvoices.forEach((inv) => {
      (inv.items || []).forEach((line) => {
        const item = items.find((i) => i.id === line.itemId);
        const unitCost = Number(line.purchasePrice || item?.purchasePrice || 0);
        exactCOGS += unitCost * Number(line.quantity || 1);
      });
    });

    const grossProfit = Math.max(0, totalSales - exactCOGS);
    const netProfit = Math.max(0, grossProfit - totalExpenses);

    return {
      totalSales,
      totalPurchases,
      totalExpenses,
      totalInventoryValue,
      lowStockCount,
      totalReceivables,
      totalPayables,
      cogs: exactCOGS,
      grossProfit,
      netProfit,
      cashReport: {
        openingCash: shopOpeningCash,
        openingOnline: shopOpeningBank + shopOpeningUpi,
        totalCashReceived,
        totalOnlineReceived,
        grandTotalReceived,
        totalCashPaid,
        totalOnlinePaid,
        grandTotalPaid,
        cashAdjustmentsNet,
        netCashBalance,
        netOnlineBalance,
        totalLiquidFunds,
      },
    };
  }
);

// Dynamic Weekly Trend Selector derived strictly from actual Redux transactions
export const selectSalesVsPurchaseTrend = createSelector(
  [selectInvoices, selectPurchaseBills, selectActiveShopId],
  (invoices, purchases, activeShopId) => {
    const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;

    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dt = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dt}`;
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      days.push({ dateStr, label: `${dayName} (${dt}/${m})`, dayName });
    }

    return days.map(({ dateStr, label, dayName }) => {
      const daySales = invoices
        .filter((inv) => inv.status !== 'Cancelled' && isShopMatch(inv.shopId) && inv.invoiceDate === dateStr)
        .reduce((sum, inv) => sum + Number(inv.grandTotal || 0), 0);

      const dayPurchases = purchases
        .filter((p) => p.status !== 'Cancelled' && isShopMatch(p.shopId) && p.billDate === dateStr)
        .reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);

      return {
        period: dayName,
        date: dateStr,
        label,
        sales: daySales,
        purchases: dayPurchases,
      };
    });
  }
);
