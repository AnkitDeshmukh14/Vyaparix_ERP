import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Truck,
  ArrowRightLeft,
  Wrench,
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  Search,
  Package,
  TrendingUp,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from 'recharts';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import {
  selectFinancialSummary,
  selectActiveShopId,
  isDateInRange,
} from '../features/reports/reportSelectors';
import { selectCurrentUser } from '../features/auth/authSlice';
import { selectAllItems } from '../features/inventory/inventorySlice';
import { selectAllInvoices } from '../features/sales/salesSlice';
import { selectAllExpenses } from '../features/expenses/expenseSlice';
import { selectAllPayments } from '../features/payments/paymentSlice';
import { selectActiveShop, setActiveShop } from '../features/shops/shopSlice';
import {
  formatCurrency,
  formatDate,
  getWholesalePrice,
  getRetailPrice,
} from '../utils/formatters';

export const Dashboard = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [dateFilter, setDateFilter] = useState('all');
  const [customStart, setCustomStart] = useState(new Date().toISOString().split('T')[0]);
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().split('T')[0]);
  const [itemSearch, setItemSearch] = useState('');

  const currentUser = useAppSelector(selectCurrentUser);
  const activeShop = useAppSelector(selectActiveShop);
  const activeShopId = useAppSelector(selectActiveShopId);
  const summary = useAppSelector((state) => selectFinancialSummary(state, dateFilter, customStart, customEnd));
  const items = useAppSelector(selectAllItems);
  const invoices = useAppSelector(selectAllInvoices);
  const expenses = useAppSelector(selectAllExpenses);
  const payments = useAppSelector(selectAllPayments);

  const isAdmin = currentUser?.role === 'Admin';

  // Compact Right-Side Quick Action Buttons
  const renderQuickActions = () => (
    <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2">
      <button
        onClick={() => navigate('/sales/invoices/new')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
      >
        <ShoppingCart className="w-3.5 h-3.5" />
        <span>Sale</span>
      </button>

      <button
        onClick={() => navigate('/purchases/bills/new')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
      >
        <Truck className="w-3.5 h-3.5" />
        <span>Purchase</span>
      </button>

      <button
        onClick={() => navigate('/inventory/stock-transfer')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
      >
        <ArrowRightLeft className="w-3.5 h-3.5" />
        <span>Stock Transfer</span>
      </button>

    </div>
  );

  // ============================================================================
  // STAFF DASHBOARD: Item Sale Rates (Wholesale & Retail) + Assigned Shop Stock Only
  // ============================================================================
  if (!isAdmin) {
    const staffShopId = currentUser?.assignedShopId || activeShopId || 'shop-1';
    const filteredItems = items.filter((item) => {
      const q = itemSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.includes(q) ||
        (item.brand || '').toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Staff Counter Dashboard
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Branch: <span className="font-semibold text-indigo-600">{activeShop?.name}</span> • Wholesale &amp; Retail Rate Lookup
            </p>
          </div>
          {renderQuickActions()}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">Item Sale Prices &amp; Branch Stock</h2>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search item name, barcode, or SKU..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4 font-mono">Barcode / SKU</th>
                  <th className="py-3 px-4 text-center">Available Stock</th>
                  <th className="py-3 px-4 text-right">MRP (₹)</th>
                  <th className="py-3 px-4 text-right">Wholesale (₹)</th>
                  <th className="py-3 px-4 text-right">Retail (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-slate-400">
                      No products available in this branch yet.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const branchStock = Number(item.stockByShop?.[staffShopId] || 0);
                    const isLow = branchStock <= (Number(item.minStock) || 5);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{item.name}</p>
                          <p className="text-[10px] text-slate-400">{item.categoryName} • {item.brand}</p>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[11px]">
                            {item.barcode}
                          </span>
                          <span className="block text-[10px] text-slate-400 mt-0.5">{item.sku}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {branchStock} {item.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400 line-through">
                          {formatCurrency(item.mrp)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-indigo-700 text-sm">
                          {formatCurrency(getWholesalePrice(item))}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-emerald-700 text-sm">
                          {formatCurrency(getRetailPrice(item))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ADMIN DASHBOARD: Trend Graphs (Profit/Loss % Graph + Cash vs Online Graph)
  // ============================================================================
  const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;
  const totalSales = Number(summary.totalSales || 0);
  const totalCogs = Number(summary.cogs || 0);
  const totalExpenses = Number(summary.totalExpenses || 0);
  const rawGrossProfit = totalSales - totalCogs;
  const rawNetProfit = rawGrossProfit - totalExpenses;
  const pctOfSales = (val) => (totalSales > 0 ? Number(((val / totalSales) * 100).toFixed(1)) : 0);
  const grossProfitPct = pctOfSales(rawGrossProfit);
  const netProfitPct = pctOfSales(rawNetProfit);
  const isNetLoss = rawNetProfit < 0;

  // Build daily trend map for Graphs (Recharts AreaChart / LineChart)
  const dayMap = {};
  const ensureDay = (dateStr) => {
    const key = (dateStr || new Date().toISOString().split('T')[0]).slice(0, 10);
    if (!dayMap[key]) {
      dayMap[key] = {
        rawDate: key,
        label: formatDate(key),
        sales: 0,
        cogs: 0,
        expenses: 0,
        cashIn: 0,
        onlineIn: 0,
      };
    }
    return dayMap[key];
  };

  invoices
    .filter(
      (inv) =>
        inv.status !== 'Cancelled' &&
        isShopMatch(inv.shopId) &&
        isDateInRange(inv.invoiceDate, dateFilter, customStart, customEnd)
    )
    .forEach((inv) => {
      const bucket = ensureDay(inv.invoiceDate);
      bucket.sales += Number(inv.grandTotal || 0);
      (inv.items || []).forEach((line) => {
        const catalogItem = items.find((i) => i.id === line.itemId);
        const unitCost = Number(line.purchasePrice ?? catalogItem?.purchasePrice ?? 0);
        bucket.cogs += unitCost * Number(line.quantity || 0);
      });
      if (inv.paymentBreakdown) {
        bucket.cashIn += Number(inv.paymentBreakdown.cash || 0);
        bucket.onlineIn +=
          Number(inv.paymentBreakdown.upi || 0) +
          Number(inv.paymentBreakdown.bank || 0) +
          Number(inv.paymentBreakdown.card || 0);
      } else {
        bucket.cashIn += Number(inv.paidAmount || 0);
      }
    });

  expenses
    .filter((e) => isShopMatch(e.shopId) && isDateInRange(e.date, dateFilter, customStart, customEnd))
    .forEach((e) => {
      const bucket = ensureDay(e.date);
      bucket.expenses += Number(e.amount || 0);
    });

  payments
    .filter(
      (p) =>
        p.type === 'Payment In' &&
        isShopMatch(p.shopId) &&
        isDateInRange(p.date, dateFilter, customStart, customEnd)
    )
    .forEach((p) => {
      const bucket = ensureDay(p.date);
      if (!p.isOnline && p.paymentMethod === 'Cash') {
        bucket.cashIn += Number(p.amount || 0);
      } else {
        bucket.onlineIn += Number(p.amount || 0);
      }
    });

  const trendGraphData = Object.values(dayMap)
    .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
    .map((d) => {
      const gross = d.sales - d.cogs;
      const net = gross - d.expenses;
      const denom = d.sales > 0 ? d.sales : 1;
      return {
        label: d.label,
        grossPct: d.sales > 0 ? Number(((gross / denom) * 100).toFixed(1)) : 0,
        netPct: d.sales > 0 ? Number(((net / denom) * 100).toFixed(1)) : 0,
        netProfit: net,
        sales: d.sales,
        cashIn: d.cashIn,
        onlineIn: d.onlineIn,
      };
    });

  const totalCashIn = trendGraphData.reduce((s, d) => s + d.cashIn, 0);
  const totalOnlineIn = trendGraphData.reduce((s, d) => s + d.onlineIn, 0);
  const totalFlowReceived = totalCashIn + totalOnlineIn;

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Viewing: <span className="font-semibold text-indigo-600">{activeShop?.name}</span>
          </p>
        </div>

        {renderQuickActions()}
      </div>

      {/* Filters Row: Date Presets + Shop Combine Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 shadow-2xs">
          {[
            { id: 'all', label: 'All Time' },
            { id: 'today', label: 'Today' },
            { id: 'this_week', label: 'This Week' },
            { id: 'this_month', label: 'This Month' },
            { id: 'custom', label: 'Custom' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setDateFilter(tab.id)}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                dateFilter === tab.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white p-1 rounded-lg border border-slate-200 shadow-2xs text-xs">
            <button
              type="button"
              onClick={() => dispatch(setActiveShop(activeShopId === 'all' ? 'shop-1' : activeShopId))}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                activeShopId !== 'all' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Single Shop
            </button>
            <button
              type="button"
              onClick={() => dispatch(setActiveShop('all'))}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                activeShopId === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Combined (Both Shops)
            </button>
          </div>

          {dateFilter === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs text-xs">
              <span className="text-slate-500 font-medium">From:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="border border-slate-300 rounded px-1.5 py-0.5 text-xs text-slate-800"
              />
              <span className="text-slate-500 font-medium">To:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="border border-slate-300 rounded px-1.5 py-0.5 text-xs text-slate-800"
              />
            </div>
          )}
        </div>
      </div>

      {/* Simple 2-Card Summary: Total Receivable & Total Payable */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
        <div
          onClick={() => navigate('/payments/in')}
          className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Receivable
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowDownRight className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-4xl font-black text-emerald-600 mt-3 sm:mt-4">
            {formatCurrency(summary.totalReceivables)}
          </p>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Pending dues from customers</span>
            <span className="font-semibold text-emerald-700 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              Receive Payment <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>

        <div
          onClick={() => navigate('/payments/out')}
          className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs hover:border-rose-300 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Payable
            </span>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-4xl font-black text-rose-600 mt-3 sm:mt-4">
            {formatCurrency(summary.totalPayables)}
          </p>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Pending bills to suppliers</span>
            <span className="font-semibold text-rose-700 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              Pay Supplier <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>

      {/* Trend Graphs Row (Recharts AreaChart & LineChart) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Graph: Profit & Loss % Trend Graph */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                {isNetLoss ? (
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                )}
                Profit &amp; Loss Margin Graph (%)
              </h3>
              <p className="text-xs text-slate-400">Daily Gross Margin % vs Net Profit % trend</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                isNetLoss
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {isNetLoss ? 'Net Loss' : 'Net Profit'}: {netProfitPct > 0 ? '+' : ''}
              {netProfitPct}%
            </span>
          </div>

          <div className="h-60 w-full">
            {trendGraphData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                Record sales or expenses to view the Profit &amp; Loss graph.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendGraphData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="netProfitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="grossGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                  <ReferenceLine y={0} stroke="#cbd5e1" />
                  <Tooltip
                    formatter={(value, name) => [`${value}%`, name]}
                    contentStyle={{ backgroundColor: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area type="monotone" dataKey="grossPct" name="Gross Margin %" stroke="#6366f1" strokeWidth={2} fill="url(#grossGrad)" />
                  <Area type="monotone" dataKey="netPct" name="Net Profit %" stroke="#10b981" strokeWidth={2.5} fill="url(#netProfitGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-[11px] text-slate-400">Total Sales</span>
              <p className="font-bold text-slate-900">{formatCurrency(totalSales, false)}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-400">Gross Margin</span>
              <p className="font-bold text-indigo-600">{grossProfitPct}%</p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-400">{isNetLoss ? 'Net Loss' : 'Net Profit'}</span>
              <p className={`font-extrabold ${isNetLoss ? 'text-rose-600' : 'text-emerald-600'}`}>
                {formatCurrency(rawNetProfit, false)}
              </p>
            </div>
          </div>
        </div>

        {/* Right Graph: Cash vs Online Flow Line Graph */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-indigo-600" />
                Cash vs Online Collection Graph
              </h3>
              <p className="text-xs text-slate-400">Daily physical cash &amp; digital inflow trend</p>
            </div>
            <button
              onClick={() => navigate('/reports/cash-flow')}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer shrink-0"
            >
              Details
            </button>
          </div>

          <div className="h-60 w-full">
            {trendGraphData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No cash or online inflow recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendGraphData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value, name) => [formatCurrency(value), name]}
                    contentStyle={{ backgroundColor: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="cashIn" name="Cash In" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="onlineIn" name="Online (UPI/Bank)" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-[11px] text-slate-400">Cash Received</span>
              <p className="font-bold text-emerald-600">{formatCurrency(totalCashIn, false)}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-400">Online Received</span>
              <p className="font-bold text-indigo-600">{formatCurrency(totalOnlineIn, false)}</p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-400">Total Received</span>
              <p className="font-extrabold text-slate-900">{formatCurrency(totalFlowReceived, false)}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
