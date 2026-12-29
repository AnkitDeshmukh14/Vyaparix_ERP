import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Share,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api/client';
import { Card, Badge, formatINR, formatDateShort, hasPerm } from '../components/UI';

const ALL_REPORTS = [
  { id: 'sale', label: '1. Sale Report', perm: 'view_reports' },
  { id: 'purchase', label: '2. Purchase Report', perm: 'view_reports' },
  { id: 'transactions', label: '3. All Transactions', perm: 'view_reports' },
  { id: 'pnl', label: '4. Profit & Loss', perm: 'view_profit_loss' },
  { id: 'bill-profit', label: '5. Bill Wise Profit', perm: 'view_profit_loss' },
  { id: 'cashflow', label: '6. Cash Flow', perm: 'view_reports' },
  { id: 'party-pnl', label: '7. Party Wise P&L', perm: 'view_reports' },
  { id: 'all-parties', label: '8. All Parties', perm: 'view_reports' },
  { id: 'party-item', label: '9. Party by Item', perm: 'view_reports' },
  { id: 'profit-item', label: '10. P & L by Item', perm: 'view_profit_loss' },
];

const DATE_PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'custom', label: 'Custom' },
];

const isDateMatch = (dateStr, preset, fromDate, toDate) => {
  if (!dateStr || preset === 'all') return true;
  const d = String(dateStr).slice(0, 10);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const today = `${y}-${m}-${day}`;

  if (preset === 'today') return d === today;
  if (preset === 'this_week') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const sStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    return d >= sStr && d <= today;
  }
  if (preset === 'this_month') return d >= `${y}-${m}-01` && d <= today;
  if (preset === 'custom') {
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
  }
  return true;
};

export default function ReportsPanel({ user, activeShopId }) {
  const canViewProfit = hasPerm(user, 'view_profit_loss');
  const visibleReports = ALL_REPORTS.filter(
    (r) => r.perm !== 'view_profit_loss' || canViewProfit
  );

  const [reportTab, setReportTab] = useState(visibleReports[0]?.id || 'sale');
  const [dateFilter, setDateFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [itemPnLFilter, setItemPnLFilter] = useState('all'); // 'all' | 'profit' | 'loss'
  const [loading, setLoading] = useState(false);

  const [boot, setBoot] = useState(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const b = await mobileApi.getBootstrap(activeShopId).catch(() => null);
      setBoot(b);
    } finally {
      setLoading(false);
    }
  }, [activeShopId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const matchShop = (row) =>
    activeShopId === 'all' || (row.shopId || row.shop_id || 'shop-1') === activeShopId;

  const invoices = (boot?.salesInvoices || []).filter(
    (inv) =>
      matchShop(inv) &&
      inv.status !== 'Cancelled' &&
      isDateMatch(inv.invoiceDate || inv.invoice_date, dateFilter, fromDate, toDate)
  );
  const purchases = (boot?.purchaseBills || []).filter(
    (pb) =>
      matchShop(pb) &&
      pb.status !== 'Cancelled' &&
      isDateMatch(pb.billDate || pb.bill_date, dateFilter, fromDate, toDate)
  );
  const payments = (boot?.payments || []).filter(
    (p) => matchShop(p) && isDateMatch(p.date || p.payment_date, dateFilter, fromDate, toDate)
  );
  const expenses = (boot?.expenses || []).filter(
    (e) => matchShop(e) && isDateMatch(e.date || e.expense_date, dateFilter, fromDate, toDate)
  );
  const cashAdjustments = (boot?.cashAdjustments || []).filter(
    (ca) => matchShop(ca) && isDateMatch(ca.date || ca.adjusted_date, dateFilter, fromDate, toDate)
  );
  const customers = boot?.customers || [];
  const suppliers = boot?.suppliers || [];
  const items = boot?.items || [];
  const costMap = Object.fromEntries(items.map((i) => [i.id, Number(i.purchasePrice) || 0]));

  const q = search.trim().toLowerCase();

  // Detailed Cash Flow computation (consistent with Web selectFinancialSummary)
  let cashSales = 0;
  let onlineSales = 0;
  invoices.forEach((inv) => {
    if (inv.paymentBreakdown) {
      cashSales += Number(inv.paymentBreakdown.cash || 0);
      onlineSales +=
        Number(inv.paymentBreakdown.upi || 0) +
        Number(inv.paymentBreakdown.bank || 0) +
        Number(inv.paymentBreakdown.card || 0);
    } else {
      cashSales += Number(inv.cash_paid ?? inv.paidAmount ?? 0);
      onlineSales += Number(inv.upi_paid ?? 0) + Number(inv.bank_paid ?? 0) + Number(inv.card_paid ?? 0);
    }
  });
  let cashPayIn = 0;
  let onlinePayIn = 0;
  payments
    .filter((p) => p.direction === 'IN' || p.type === 'Payment In' || p.type === 'IN')
    .forEach((p) => {
      const m = p.paymentMethod || p.payment_method || 'Cash';
      if (m === 'Cash') cashPayIn += Number(p.amount || 0);
      else onlinePayIn += Number(p.amount || 0);
    });

  let cashPurchases = 0;
  let onlinePurchases = 0;
  purchases.forEach((pb) => {
    if (pb.paymentBreakdown) {
      cashPurchases += Number(pb.paymentBreakdown.cash || 0);
      onlinePurchases +=
        Number(pb.paymentBreakdown.upi || 0) +
        Number(pb.paymentBreakdown.bank || 0) +
        Number(pb.paymentBreakdown.card || 0) +
        Number(pb.paymentBreakdown.cheque || 0);
    } else {
      cashPurchases += Number(pb.cash_paid ?? 0);
      onlinePurchases += Number(pb.upi_paid ?? 0) + Number(pb.bank_paid ?? 0) + Number(pb.card_paid ?? 0);
    }
  });
  let cashPayOut = 0;
  let onlinePayOut = 0;
  payments
    .filter((p) => p.direction === 'OUT' || p.type === 'Payment Out' || p.type === 'OUT')
    .forEach((p) => {
      const m = p.paymentMethod || p.payment_method || 'Cash';
      if (m === 'Cash') cashPayOut += Number(p.amount || 0);
      else onlinePayOut += Number(p.amount || 0);
    });
  let cashExpenses = 0;
  let onlineExpenses = 0;
  expenses.forEach((e) => {
    const m = e.paymentMethod || e.payment_method || 'Cash';
    if (m === 'Cash') cashExpenses += Number(e.amount || 0);
    else onlineExpenses += Number(e.amount || 0);
  });
  let cashAdjNet = 0;
  cashAdjustments.forEach((ca) => {
    const t = ca.type || ca.adjustment_type;
    if (t === 'Increase') cashAdjNet += Number(ca.amount || 0);
    else cashAdjNet -= Number(ca.amount || 0);
  });

  const cashIn = cashSales + cashPayIn;
  const cashOut = cashPurchases + cashPayOut + cashExpenses;
  const onlineIn = onlineSales + onlinePayIn;
  const onlineOut = onlinePurchases + onlinePayOut + onlineExpenses;
  const netCashFlow = cashIn - cashOut + cashAdjNet;
  const netOnlineFlow = onlineIn - onlineOut;
  const totalNetFlow = netCashFlow + netOnlineFlow;

  // Date & shop filtered P&L + Profit & Loss by Item (matches Web Reports.jsx)
  const totalSales = invoices.reduce((s, i) => s + Number(i.grandTotal ?? i.grand_total ?? 0), 0);
  let totalCogs = 0;
  const itemPnLMap = {};

  invoices.forEach((inv) => {
    (inv.items || []).forEach((l) => {
      const id = l.itemId || l.item_id || l.itemName || l.item_name;
      const qty = Math.max(1, Number(l.quantity || 1));
      const rev = Number(l.total ?? l.line_total ?? Number(l.salePrice ?? l.sale_price ?? 0) * qty);
      const unitCost = Number(l.costPrice ?? l.cost_price_snapshot ?? l.purchasePrice ?? costMap[l.itemId || l.item_id] ?? 0);
      const cost = unitCost * qty;
      totalCogs += cost;

      if (!itemPnLMap[id]) {
        itemPnLMap[id] = {
          id,
          itemName: l.itemName || l.item_name || 'Item',
          barcode: l.barcode || '',
          sku: l.sku || '',
          totalQtySold: 0,
          totalRevenue: 0,
          totalCost: 0,
        };
      }
      itemPnLMap[id].totalQtySold += qty;
      itemPnLMap[id].totalRevenue += rev;
      itemPnLMap[id].totalCost += cost;
    });
  });

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const grossProfit = Math.round(totalSales - totalCogs);
  const netProfit = Math.round(grossProfit - totalExpenses);
  const grossMargin = totalSales > 0 ? ((grossProfit / totalSales) * 100).toFixed(1) : '0.0';
  const netMargin = totalSales > 0 ? ((netProfit / totalSales) * 100).toFixed(1) : '0.0';

  const profitLossByItemList = Object.values(itemPnLMap)
    .map((entry) => {
      const profit = Math.round(entry.totalRevenue - entry.totalCost);
      const margin = entry.totalRevenue > 0 ? ((profit / entry.totalRevenue) * 100).toFixed(1) : '0.0';
      return { ...entry, grossProfit: profit, marginPercent: margin };
    })
    .filter((entry) => {
      const matchesSearch = !q || entry.itemName.toLowerCase().includes(q) || entry.barcode.includes(q);
      const matchesType =
        itemPnLFilter === 'all' ? true : itemPnLFilter === 'profit' ? entry.grossProfit >= 0 : entry.grossProfit < 0;
      return matchesSearch && matchesType;
    })
    .sort((a, b) => b.grossProfit - a.grossProfit);

  const handleShareReport = () => {
    const title = ALL_REPORTS.find((r) => r.id === reportTab)?.label || 'Report';
    let lines = [`*Vyaparix ${title}*`, `Filter: ${dateFilter} | Branch: ${activeShopId}`];
    if (reportTab === 'sale') {
      lines = lines.concat(
        invoices.slice(0, 25).map(
          (i) => `${i.invoiceNumber || i.invoice_number} | ${i.customerName || i.customer_name} | ${formatINR(i.grandTotal ?? i.grand_total)}`
        )
      );
    } else if (reportTab === 'purchase') {
      lines = lines.concat(
        purchases.slice(0, 25).map(
          (p) => `${p.billNumber || p.bill_number} | ${p.supplierName || p.supplier_name} | ${formatINR(p.grandTotal ?? p.grand_total)}`
        )
      );
    } else if (reportTab === 'cashflow') {
      lines.push(`Cash In: ${formatINR(cashIn)} | Cash Out: ${formatINR(cashOut)} | Cash Adj: ${formatINR(cashAdjNet)} | Net Cash: ${formatINR(netCashFlow)}`);
      lines.push(`Online In: ${formatINR(onlineIn)} | Online Out: ${formatINR(onlineOut)} | Net Online: ${formatINR(netOnlineFlow)}`);
      lines.push(`Total Net Flow: ${formatINR(totalNetFlow)}`);
    } else if (reportTab === 'pnl') {
      lines.push(`Total Sales: ${formatINR(totalSales)}\nCOGS: ${formatINR(totalCogs)}\nGross Profit: ${formatINR(grossProfit)}\nExpenses: ${formatINR(totalExpenses)}\n${netProfit >= 0 ? 'Net Profit' : 'Net Loss'}: ${formatINR(Math.abs(netProfit))}`);
    }
    Share.share({ message: lines.join('\n') }).catch(() => { });
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Report Tabs Bar (non-clipped horizontal pills) */}
      <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 6, alignItems: 'center' }}
        >
          {visibleReports.map((r) => (
            <TouchableOpacity
              key={r.id}
              onPress={() => {
                setReportTab(r.id);
                setSearch('');
              }}
              style={[styles.pill, reportTab === r.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: reportTab === r.id ? '#fff' : '#475569' }}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadReports} />}
      >
        {/* Web-Matching Date Range Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginBottom: 10 }}
          contentContainerStyle={{ gap: 6, alignItems: 'center' }}
        >
          {DATE_PRESETS.map((dp) => (
            <TouchableOpacity
              key={dp.id}
              onPress={() => setDateFilter(dp.id)}
              style={[
                styles.datePill,
                dateFilter === dp.id && { backgroundColor: '#0f172a', borderColor: '#0f172a' },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: dateFilter === dp.id ? '#fff' : '#475569' }}>
                {dp.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity onPress={handleShareReport} style={styles.sharePill}>
            <Ionicons name="share-outline" size={13} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Share</Text>
          </TouchableOpacity>
        </ScrollView>

        {dateFilter === 'custom' ? (
          <Card>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="From (YYYY-MM-DD)"
                value={fromDate}
                onChangeText={setFromDate}
              />
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="To (YYYY-MM-DD)"
                value={toDate}
                onChangeText={setToDate}
              />
            </View>
          </Card>
        ) : null}

        {['sale', 'purchase', 'transactions', 'party-pnl', 'all-parties', 'party-item', 'profit-item'].includes(reportTab) ? (
          <View style={styles.searchBar}>
            <Ionicons name="search" size={15} color="#64748b" />
            <TextInput
              style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 12 }}
              placeholder="Search party, invoice # or item..."
              value={search}
              onChangeText={setSearch}
            />
          </View>
        ) : null}

        {/* 1. SALE REPORT */}
        {reportTab === 'sale' && (
          <>
            <Card>
              <Text style={styles.heading}>Sale Report ({invoices.length} Bills)</Text>
              <Text style={styles.metric}>
                Total Sales: {formatINR(totalSales)} | Paid:{' '}
                {formatINR(invoices.reduce((s, i) => s + Number(i.paidAmount ?? i.paid_amount ?? 0), 0))} | Pending:{' '}
                {formatINR(invoices.reduce((s, i) => s + Number(i.pendingAmount ?? i.pending_amount ?? 0), 0))}
              </Text>
            </Card>
            {invoices
              .filter((i) => !q || (i.customerName || i.customer_name || '').toLowerCase().includes(q) || (i.invoiceNumber || i.invoice_number || '').toLowerCase().includes(q))
              .map((inv) => (
                <Card key={inv.id}>
                  <View style={styles.between}>
                    <Text style={styles.code}>{inv.invoiceNumber || inv.invoice_number}</Text>
                    <Text style={styles.amt}>{formatINR(inv.grandTotal ?? inv.grand_total)}</Text>
                  </View>
                  <Text style={styles.sub}>
                    {inv.customerName || inv.customer_name} • {formatDateShort(inv.invoiceDate || inv.invoice_date)} • Paid {formatINR(inv.paidAmount ?? inv.paid_amount)}
                  </Text>
                </Card>
              ))}
          </>
        )}

        {/* 2. PURCHASE REPORT */}
        {reportTab === 'purchase' && (
          <>
            <Card>
              <Text style={styles.heading}>Purchase Report ({purchases.length} Bills)</Text>
              <Text style={styles.metric}>
                Total Purchases: {formatINR(purchases.reduce((s, p) => s + Number(p.grandTotal ?? p.grand_total ?? 0), 0))} | Payable:{' '}
                {formatINR(purchases.reduce((s, p) => s + Number(p.pendingAmount ?? p.pending_amount ?? 0), 0))}
              </Text>
            </Card>
            {purchases
              .filter((p) => !q || (p.supplierName || p.supplier_name || '').toLowerCase().includes(q) || (p.billNumber || p.bill_number || '').toLowerCase().includes(q))
              .map((pb) => (
                <Card key={pb.id}>
                  <View style={styles.between}>
                    <Text style={[styles.code, { color: '#0284c7' }]}>{pb.billNumber || pb.bill_number}</Text>
                    <Text style={styles.amt}>{formatINR(pb.grandTotal ?? pb.grand_total)}</Text>
                  </View>
                  <Text style={styles.sub}>
                    {pb.supplierName || pb.supplier_name} • {formatDateShort(pb.billDate || pb.bill_date)} • Paid {formatINR(pb.paidAmount ?? pb.paid_amount)}
                  </Text>
                </Card>
              ))}
          </>
        )}

        {/* 3. ALL TRANSACTIONS */}
        {reportTab === 'transactions' && (
          <>
            {[
              ...invoices.map((i) => ({ id: i.id, date: i.invoiceDate || i.invoice_date, type: 'Sale', party: i.customerName || i.customer_name, ref: i.invoiceNumber || i.invoice_number, amount: i.grandTotal ?? i.grand_total, variant: 'success' })),
              ...purchases.map((p) => ({ id: p.id, date: p.billDate || p.bill_date, type: 'Purchase', party: p.supplierName || p.supplier_name, ref: p.billNumber || p.bill_number, amount: p.grandTotal ?? p.grand_total, variant: 'primary' })),
              ...payments.map((p) => ({ id: p.id, date: p.date || p.payment_date, type: p.direction === 'OUT' ? 'Pay Out' : 'Pay In', party: p.partyName || p.party_name, ref: p.paymentMethod || p.payment_method, amount: p.amount, variant: p.direction === 'OUT' ? 'danger' : 'info' })),
              ...expenses.map((e) => ({ id: e.id, date: e.date || e.expense_date, type: 'Expense', party: e.category, ref: e.paymentMethod || e.payment_method, amount: e.amount, variant: 'warning' })),
              ...cashAdjustments.map((ca) => ({ id: ca.id, date: ca.date || ca.adjusted_date, type: `Cash ${ca.type || ca.adjustment_type}`, party: ca.reason, ref: ca.adjustmentNumber || ca.adjustment_number, amount: ca.amount, variant: 'neutral' })),
            ]
              .filter((t) => !q || (t.party || '').toLowerCase().includes(q) || (t.ref || '').toLowerCase().includes(q))
              .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
              .map((t, idx) => (
                <Card key={`${t.id}-${idx}`}>
                  <View style={styles.between}>
                    <Badge label={t.type} variant={t.variant} />
                    <Text style={styles.amt}>{formatINR(t.amount)}</Text>
                  </View>
                  <Text style={{ fontWeight: '700', marginTop: 4 }}>{t.party}</Text>
                  <Text style={styles.sub}>{formatDateShort(t.date)} • {t.ref}</Text>
                </Card>
              ))}
          </>
        )}

        {/* 4. PROFIT & LOSS (Clear Step-by-Step Accounting Statement) */}
        {reportTab === 'pnl' && canViewProfit && (
          <>
            <Card style={{ backgroundColor: netProfit >= 0 ? '#ecfdf5' : '#fff1f2', borderColor: netProfit >= 0 ? '#a7f3d0' : '#fecdd3' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: netProfit >= 0 ? '#047857' : '#be123c', textTransform: 'uppercase' }}>
                {netProfit >= 0 ? 'Overall Net Profit' : 'Overall Net Loss'} ({netMargin}% Margin)
              </Text>
              <Text style={{ fontSize: 24, fontWeight: '900', color: netProfit >= 0 ? '#047857' : '#be123c', marginTop: 4 }}>
                {formatINR(Math.abs(netProfit))}
              </Text>
              <Text style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                {netProfit >= 0
                  ? 'Aapke business ka Gross Profit kharchon (expenses) se zyada hai.'
                  : 'Operating expenses (jaise rent/bills) is period ke Gross Profit se zyada hain.'}
              </Text>
            </Card>

            <Card>
              <Text style={styles.heading}>Profit &amp; Loss Breakdown</Text>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>1. Total Sales Revenue (+)</Text>
                <Text style={[styles.stmtVal, { color: '#4338ca' }]}>{formatINR(totalSales)}</Text>
              </View>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>2. Less: Item Purchase Cost (COGS) (-)</Text>
                <Text style={[styles.stmtVal, { color: '#64748b' }]}>-{formatINR(totalCogs)}</Text>
              </View>
              <View style={[styles.stmtRow, { backgroundColor: '#f8fafc', paddingHorizontal: 8, borderRadius: 8 }]}>
                <Text style={{ fontWeight: '800', fontSize: 12, color: '#0f172a' }}>
                  = Gross {grossProfit >= 0 ? 'Profit' : 'Loss'} ({grossMargin}%)
                </Text>
                <Text style={[styles.stmtVal, { color: grossProfit >= 0 ? '#047857' : '#be123c' }]}>
                  {grossProfit < 0 ? `-${formatINR(Math.abs(grossProfit))}` : formatINR(grossProfit)}
                </Text>
              </View>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>3. Less: Shop Operating Expenses (-)</Text>
                <Text style={[styles.stmtVal, { color: '#be123c' }]}>-{formatINR(totalExpenses)}</Text>
              </View>
              <View style={[styles.stmtRow, { borderBottomWidth: 0, paddingTop: 10 }]}>
                <Text style={{ fontWeight: '900', fontSize: 13, color: '#0f172a' }}>
                  = Final {netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
                </Text>
                <Text style={{ fontWeight: '900', fontSize: 15, color: netProfit >= 0 ? '#047857' : '#be123c' }}>
                  {netProfit < 0 ? `-${formatINR(Math.abs(netProfit))}` : `+${formatINR(netProfit)}`}
                </Text>
              </View>
            </Card>
          </>
        )}

        {/* 5. BILL WISE PROFIT */}
        {reportTab === 'bill-profit' && canViewProfit && (
          <>
            {invoices.map((inv) => {
              const rev = Number(inv.grandTotal ?? inv.grand_total ?? 0);
              const cost = (inv.items || []).reduce((s, l) => s + (Number(l.costPrice ?? l.cost_price_snapshot ?? costMap[l.itemId || l.item_id] ?? 0) * Number(l.quantity || 1)), 0);
              const profit = rev - cost;
              const margin = rev > 0 ? ((profit / rev) * 100).toFixed(1) : '0.0';
              return (
                <Card key={inv.id}>
                  <View style={styles.between}>
                    <Text style={styles.code}>{inv.invoiceNumber || inv.invoice_number}</Text>
                    <Badge label={`${margin}% Margin`} variant={profit >= 0 ? 'success' : 'danger'} />
                  </View>
                  <Text style={styles.sub}>{inv.customerName || inv.customer_name} • Sale {formatINR(rev)} • Cost {formatINR(cost)}</Text>
                  <Text style={{ fontWeight: '900', color: profit >= 0 ? '#047857' : '#be123c', marginTop: 4 }}>
                    {profit >= 0 ? `Gross Profit: +${formatINR(profit)}` : `Gross Loss: -${formatINR(Math.abs(profit))}`}
                  </Text>
                </Card>
              );
            })}
          </>
        )}

        {/* 6. CASH FLOW (Detailed Cash vs Online Breakdown Cards) */}
        {reportTab === 'cashflow' && (
          <>
            <Card style={{ backgroundColor: '#0f172a' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase' }}>
                Combined Net Flow (Cash + Online)
              </Text>
              <Text style={{ fontSize: 22, fontWeight: '900', color: '#fff', marginTop: 4 }}>
                {formatINR(totalNetFlow)}
              </Text>
            </Card>

            <Card style={{ borderLeftWidth: 4, borderLeftColor: '#059669' }}>
              <View style={styles.between}>
                <Text style={styles.heading}>Physical Cash Flow</Text>
                <Badge label={`Net: ${formatINR(netCashFlow)}`} variant={netCashFlow >= 0 ? 'success' : 'danger'} />
              </View>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>Cash Sales + Payment In (+)</Text>
                <Text style={[styles.stmtVal, { color: '#047857' }]}>+{formatINR(cashIn)}</Text>
              </View>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>Cash Purchases + Pay Out + Expenses (-)</Text>
                <Text style={[styles.stmtVal, { color: '#be123c' }]}>-{formatINR(cashOut)}</Text>
              </View>
              <View style={[styles.stmtRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.stmtLbl}>Admin Cash Adjustments (Net)</Text>
                <Text style={[styles.stmtVal, { color: '#4338ca' }]}>{cashAdjNet >= 0 ? `+${formatINR(cashAdjNet)}` : formatINR(cashAdjNet)}</Text>
              </View>
            </Card>

            <Card style={{ borderLeftWidth: 4, borderLeftColor: '#4f46e5' }}>
              <View style={styles.between}>
                <Text style={styles.heading}>Online Flow (UPI / Bank / Card)</Text>
                <Badge label={`Net: ${formatINR(netOnlineFlow)}`} variant={netOnlineFlow >= 0 ? 'primary' : 'danger'} />
              </View>
              <View style={styles.stmtRow}>
                <Text style={styles.stmtLbl}>Online Sales + Receipts (+)</Text>
                <Text style={[styles.stmtVal, { color: '#047857' }]}>+{formatINR(onlineIn)}</Text>
              </View>
              <View style={[styles.stmtRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.stmtLbl}>Online Purchases + Pay Out + Expenses (-)</Text>
                <Text style={[styles.stmtVal, { color: '#be123c' }]}>-{formatINR(onlineOut)}</Text>
              </View>
            </Card>
          </>
        )}

        {/* 7. PARTY WISE P&L & 8. ALL PARTIES */}
        {(reportTab === 'party-pnl' || reportTab === 'all-parties') && (
          <>
            {[
              ...customers.map((c) => ({ id: c.id, name: c.name, type: c.customerType || 'Customer', phone: c.phone, primary: c.totalSales, balance: c.pendingAmount, label: 'Receivable' })),
              ...suppliers.map((s) => ({ id: s.id, name: s.name, type: 'Supplier', phone: s.phone, primary: s.totalPurchases, balance: s.payableBalance, label: 'Payable' })),
            ]
              .filter((p) => !q || (p.name || '').toLowerCase().includes(q) || (p.phone || '').includes(q))
              .map((p) => (
                <Card key={p.id}>
                  <View style={styles.between}>
                    <Text style={{ fontWeight: '800', flex: 1 }}>{p.name}</Text>
                    <Badge label={p.type} variant={p.type === 'Supplier' ? 'warning' : 'primary'} />
                  </View>
                  <Text style={styles.sub}>{p.phone} • Volume: {formatINR(p.primary)}</Text>
                  <Text style={{ fontWeight: '800', color: Number(p.balance) > 0 ? '#be123c' : '#047857', marginTop: 4 }}>
                    {p.label}: {formatINR(p.balance)}
                  </Text>
                </Card>
              ))}
          </>
        )}

        {/* 9. PARTY REPORT BY ITEM */}
        {reportTab === 'party-item' && (
          <>
            {[
              ...invoices.flatMap((inv) =>
                (inv.items || []).map((l) => ({
                  party: inv.customerName || inv.customer_name,
                  kind: 'Sold',
                  item: l.itemName || l.item_name,
                  qty: l.quantity,
                  total: l.total ?? l.line_total,
                  date: inv.invoiceDate || inv.invoice_date,
                }))
              ),
              ...purchases.flatMap((pb) =>
                (pb.items || []).map((l) => ({
                  party: pb.supplierName || pb.supplier_name,
                  kind: 'Purchased',
                  item: l.itemName || l.item_name,
                  qty: l.quantity,
                  total: l.total ?? l.line_total,
                  date: pb.billDate || pb.bill_date,
                }))
              ),
            ]
              .filter((r) => !q || (r.party || '').toLowerCase().includes(q) || (r.item || '').toLowerCase().includes(q))
              .map((r, idx) => (
                <Card key={idx}>
                  <View style={styles.between}>
                    <Text style={{ fontWeight: '800', flex: 1, fontSize: 13 }}>{r.item}</Text>
                    <Badge label={`${r.kind} ×${r.qty}`} variant={r.kind === 'Sold' ? 'success' : 'info'} />
                  </View>
                  <Text style={styles.sub}>{r.party} • {formatDateShort(r.date)} • {formatINR(r.total)}</Text>
                </Card>
              ))}
          </>
        )}

        {/* 10. PROFIT & LOSS BY ITEM */}
        {reportTab === 'profit-item' && canViewProfit && (
          <>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {[
                { id: 'all', label: 'All Items' },
                { id: 'profit', label: 'Profit Only' },
                { id: 'loss', label: 'Loss Only' },
              ].map((f) => (
                <TouchableOpacity
                  key={f.id}
                  onPress={() => setItemPnLFilter(f.id)}
                  style={[styles.datePill, itemPnLFilter === f.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: itemPnLFilter === f.id ? '#fff' : '#475569' }}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Card>
              <Text style={styles.heading}>P &amp; L by Item ({profitLossByItemList.length})</Text>
              {profitLossByItemList.length === 0 ? (
                <Text style={{ fontSize: 12, color: '#94a3b8' }}>No matching sold items in this period.</Text>
              ) : (
                profitLossByItemList.map((it, idx) => {
                  const isLoss = it.grossProfit < 0;
                  return (
                    <View key={idx} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                      <View style={styles.between}>
                        <Text style={{ flex: 1, fontWeight: '800', fontSize: 12, color: '#0f172a' }}>{it.itemName}</Text>
                        <Badge label={isLoss ? 'LOSS' : 'PROFIT'} variant={isLoss ? 'danger' : 'success'} />
                      </View>
                      <View style={[styles.between, { marginTop: 4 }]}>
                        <Text style={styles.sub}>
                          Sold: {it.totalQtySold} • Rev: {formatINR(it.totalRevenue)} • Cost: {formatINR(it.totalCost)}
                        </Text>
                        <Text style={{ fontWeight: '900', fontSize: 13, color: isLoss ? '#be123c' : '#047857' }}>
                          {isLoss ? `-${formatINR(Math.abs(it.grossProfit))}` : `+${formatINR(it.grossProfit)}`} ({it.marginPercent}%)
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1' },
  datePill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  sharePill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: '#0284c7', flexDirection: 'row', alignItems: 'center', gap: 4 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10, marginBottom: 10 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9, padding: 9, fontSize: 12, marginBottom: 8 },
  heading: { fontSize: 14, fontWeight: '900', color: '#0f172a', marginBottom: 6 },
  metric: { fontSize: 12, color: '#334155', marginBottom: 3 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontWeight: '800', color: '#4338ca', fontSize: 13 },
  amt: { fontWeight: '900', color: '#0f172a', fontSize: 14 },
  sub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  stmtRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  stmtLbl: { fontSize: 12, color: '#334155', fontWeight: '600', flex: 1 },
  stmtVal: { fontSize: 13, fontWeight: '800' },
});
