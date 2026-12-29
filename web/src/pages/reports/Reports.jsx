import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Printer,
  Calendar,
  Wallet,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Building,
  Smartphone,
  Banknote,
  Download,
  Users,
  Package,
  Search,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  Receipt,
  Truck,
  ShoppingCart,
  Eye,
  Sliders,
} from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import {
  selectFinancialSummary,
  selectActiveShopId,
  isDateInRange,
} from '../../features/reports/reportSelectors';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { selectAllInvoices } from '../../features/sales/salesSlice';
import { selectAllPurchaseBills } from '../../features/purchases/purchaseSlice';
import { selectAllPayments } from '../../features/payments/paymentSlice';
import { selectAllExpenses } from '../../features/expenses/expenseSlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllCustomers } from '../../features/customers/customerSlice';
import { selectAllSuppliers } from '../../features/suppliers/supplierSlice';
import { selectAllActivities } from '../../features/activity/activitySlice';
import { selectActiveShop, selectAllShops } from '../../features/shops/shopSlice';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { hasPermission } from '../../utils/permissionUtils';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';

export const Reports = ({ initialTab = 'sales' }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [dateFilter, setDateFilter] = useState('all');
  const [customStart, setCustomStart] = useState('2026-11-20');
  const [customEnd, setCustomEnd] = useState('2026-11-30');
  const [reportSearch, setReportSearch] = useState('');
  const [transactionTypeFilter, setTransactionTypeFilter] = useState('All');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [itemPnLFilter, setItemPnLFilter] = useState('all'); // 'all' | 'profit' | 'loss'
  const [viewingPartyDetail, setViewingPartyDetail] = useState(null);

  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const canViewProfitLoss = hasPermission(currentUser, 'view_profit_loss', rolesPermissions);

  const activeShop = useAppSelector(selectActiveShop);
  const activeShopId = useAppSelector(selectActiveShopId);
  const shops = useAppSelector(selectAllShops);
  const summary = useAppSelector((state) => selectFinancialSummary(state, dateFilter, customStart, customEnd));
  const invoices = useAppSelector(selectAllInvoices);
  const purchases = useAppSelector(selectAllPurchaseBills);
  const payments = useAppSelector(selectAllPayments);
  const expenses = useAppSelector(selectAllExpenses);
  const items = useAppSelector(selectAllItems);
  const customers = useAppSelector(selectAllCustomers);
  const suppliers = useAppSelector(selectAllSuppliers);
  const activities = useAppSelector(selectAllActivities);
  const cashAdjustments = useAppSelector((state) => state.cash?.cashAdjustments || []);

  const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;

  // Filtered lists for specific reports
  // Sync activeTab when initialTab prop changes
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Set default selected party for Party Report by Item
  useEffect(() => {
    if (!selectedPartyId && customers.length > 0) {
      setSelectedPartyId(customers[0].id);
    }
  }, [customers, selectedPartyId]);

  // If user lacks P&L permission and attempts profit-loss, bill-wise-profit, or profit-by-item, redirect to sales
  useEffect(() => {
    if (
      (activeTab === 'profit-loss' || activeTab === 'bill-wise-profit' || activeTab === 'profit-by-item') &&
      !canViewProfitLoss
    ) {
      setActiveTab('sales');
    }
  }, [activeTab, canViewProfitLoss]);

  // Filtered lists for chosen date range and active shop
  const searchLower = reportSearch.toLowerCase();
  const filteredInvoices = invoices.filter(
    (inv) =>
      inv.status !== 'Cancelled' &&
      isShopMatch(inv.shopId) &&
      isDateInRange(inv.invoiceDate, dateFilter, customStart, customEnd) &&
      ((inv.invoiceNumber || '').toLowerCase().includes(searchLower) ||
        (inv.customerName || '').toLowerCase().includes(searchLower))
  );

  const filteredPurchases = purchases.filter(
    (p) =>
      p.status !== 'Cancelled' &&
      isShopMatch(p.shopId) &&
      isDateInRange(p.billDate, dateFilter, customStart, customEnd) &&
      ((p.billNumber || '').toLowerCase().includes(searchLower) ||
        (p.supplierName || '').toLowerCase().includes(searchLower))
  );
  const filteredPayments = payments.filter(
    (pay) => isShopMatch(pay.shopId) && isDateInRange(pay.date, dateFilter, customStart, customEnd)
  );

  const filteredExpenses = expenses.filter(
    (exp) => isShopMatch(exp.shopId) && isDateInRange(exp.date, dateFilter, customStart, customEnd)
  );

  const filteredCashAdj = cashAdjustments.filter(
    (ca) => isShopMatch(ca.shopId) && isDateInRange(ca.date, dateFilter, customStart, customEnd)
  );

  const handleExportCSV = (filename, rows) => {
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  // Build All Transactions master array (Requirement 3C)
  const allTransactionsList = [
    ...filteredInvoices.map((inv) => ({
      id: inv.id,
      date: inv.invoiceDate,
      time: inv.invoiceTime || '10:00 AM',
      type: 'Sale',
      transactionId: inv.invoiceNumber || inv.id || 'INV',
      partyName: inv.customerName || 'Walk-in Customer',
      partyType: 'Customer',
      shopId: inv.shopId,
      paymentMethod:
        inv.paymentBreakdown?.cash > 0 && inv.paymentBreakdown?.upi > 0
          ? 'Split (Cash+UPI)'
          : inv.paymentBreakdown?.cash > 0
          ? 'Cash'
          : 'Online / UPI',
      amount: inv.grandTotal,
      reference: inv.barcodeNumber || inv.invoiceNumber || '',
    })),
    ...filteredPurchases.map((p) => ({
      id: p.id,
      date: p.billDate,
      time: p.billTime || '11:00 AM',
      type: 'Purchase',
      transactionId: p.billNumber || p.id || 'PUR',
      partyName: p.supplierName || 'Supplier',
      partyType: 'Supplier',
      shopId: p.shopId,
      paymentMethod: p.paymentMethod || 'Bank Transfer',
      amount: p.grandTotal,
      reference: p.billNumber || '',
    })),
    ...filteredPayments.map((pay) => {
      const isOut = pay.type === 'Payment Out' || pay.type === 'OUT';
      const normalizedType = isOut ? 'Payment Out' : 'Payment In';
      return {
        id: pay.id,
        date: pay.date,
        time: pay.time || '12:00 PM',
        type: normalizedType,
        transactionId: pay.receiptNo || pay.voucherNumber || pay.paymentNumber || pay.id || 'PAY',
        partyName: pay.partyName || 'Party',
        partyType: pay.partyType || (isOut ? 'Supplier' : 'Customer'),
        shopId: pay.shopId,
        paymentMethod: pay.paymentMethod || pay.method || 'Cash',
        amount: pay.amount,
        reference: pay.reference || pay.notes || pay.receiptNo || pay.voucherNumber || '',
      };
    }),
    ...filteredExpenses.map((exp) => ({
      id: exp.id,
      date: exp.date,
      time: '02:00 PM',
      type: 'Expense',
      transactionId: exp.expenseNumber || `EXP-${String(exp.id || '').slice(-4)}`,
      partyName: exp.description || exp.title || exp.category || 'Expense',
      partyType: 'Expense',
      shopId: exp.shopId,
      paymentMethod: exp.paymentMethod || 'Cash',
      amount: exp.amount,
      reference: exp.category || '',
    })),
    ...filteredCashAdj.map((ca) => ({
      id: ca.id,
      date: ca.date,
      time: '04:00 PM',
      type: 'Cash Adjustment',
      transactionId: ca.adjustmentNumber || ca.id || 'CADJ',
      partyName: ca.reason || 'Cash Adjustment',
      partyType: 'Adjustment',
      shopId: ca.shopId,
      paymentMethod: 'Cash',
      amount: ca.amount,
      reference: ca.adjustedBy || ca.performedBy || 'Admin',
    })),
  ]
    .filter((tx) => {
      const matchesType = transactionTypeFilter === 'All' || tx.type === transactionTypeFilter;
      const matchesSearch =
        String(tx.transactionId || '').toLowerCase().includes(searchLower) ||
        String(tx.partyName || '').toLowerCase().includes(searchLower) ||
        String(tx.reference || '').toLowerCase().includes(searchLower);
      return matchesType && matchesSearch;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  // Build Bill Wise Profit List (Requirement 3E)
  const billWiseProfitList = filteredInvoices.map((inv) => {
    let itemCost = 0;
    (inv.items || []).forEach((line) => {
      const item = items.find((i) => i.id === line.itemId);
      const unitCost = Number(line.costPrice ?? line.purchasePrice ?? item?.purchasePrice ?? 0);
      itemCost += unitCost * Number(line.quantity || 1);
    });
    const saleAmount = Number(inv.subtotal || inv.grandTotal || 0);
    const discount = Number(inv.totalDiscount || 0);
    const grossProfit = Math.round(Number(inv.grandTotal || 0) - itemCost);
    const profitMargin = Number(inv.grandTotal) > 0 ? ((grossProfit / Number(inv.grandTotal)) * 100).toFixed(1) : 0;

    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      date: inv.invoiceDate,
      customerName: inv.customerName,
      shopId: inv.shopId,
      saleAmount,
      itemCost,
      discount,
      grossProfit,
      profitMargin,
    };
  });

  // Build Cash Flow Segregation (Requirement 3F)
  const cashSalesInflow = filteredInvoices.reduce((sum, inv) => sum + Number(inv.paymentBreakdown?.cash || 0), 0);
  const customerPaymentsCashInflow = filteredPayments
    .filter((p) => (p.type === 'Payment In' || p.type === 'IN') && (p.paymentMethod || p.method) === 'Cash')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const otherCashReceiptsInflow = filteredCashAdj
    .filter((ca) => ca.type === 'Increase')
    .reduce((sum, ca) => sum + Number(ca.amount || 0), 0);
  const totalCashIn = cashSalesInflow + customerPaymentsCashInflow + otherCashReceiptsInflow;

  const cashPurchasesOutflow = filteredPurchases.reduce((sum, p) => {
    if (p.paymentBreakdown) return sum + Number(p.paymentBreakdown.cash || 0);
    return p.paymentMethod === 'Cash' ? sum + Number(p.paidAmount || 0) : sum;
  }, 0);
  const supplierPaymentsCashOutflow = filteredPayments
    .filter((p) => (p.type === 'Payment Out' || p.type === 'OUT') && (p.paymentMethod || p.method) === 'Cash')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const cashExpensesOutflow = filteredExpenses
    .filter((e) => !e.isOnline && e.paymentMethod === 'Cash')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const cashAdjustmentOutflow = filteredCashAdj
    .filter((ca) => ca.type === 'Decrease')
    .reduce((sum, ca) => sum + Number(ca.amount || 0), 0);
  const totalCashOut = cashPurchasesOutflow + supplierPaymentsCashOutflow + cashExpensesOutflow + cashAdjustmentOutflow;
  const netCashFlow = totalCashIn - totalCashOut;

  const upiReceiptsInflow =
    filteredInvoices.reduce((sum, inv) => sum + Number(inv.paymentBreakdown?.upi || 0), 0) +
    filteredPayments
      .filter((p) => (p.type === 'Payment In' || p.type === 'IN') && (p.paymentMethod || p.method) === 'UPI')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const bankReceiptsInflow =
    filteredInvoices.reduce((sum, inv) => sum + Number(inv.paymentBreakdown?.bank || 0), 0) +
    filteredPayments
      .filter((p) => (p.type === 'Payment In' || p.type === 'IN') && (p.paymentMethod || p.method) === 'Bank Transfer')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const cardReceiptsInflow = filteredInvoices.reduce((sum, inv) => sum + Number(inv.paymentBreakdown?.card || 0), 0);
  const totalOnlineIn = upiReceiptsInflow + bankReceiptsInflow + cardReceiptsInflow;

  const onlinePurchasesOutflow = filteredPurchases.reduce((sum, p) => {
    if (p.paymentBreakdown) {
      return (
        sum +
        Number(p.paymentBreakdown.upi || 0) +
        Number(p.paymentBreakdown.bank || 0) +
        Number(p.paymentBreakdown.card || 0) +
        Number(p.paymentBreakdown.cheque || 0)
      );
    }
    return p.paymentMethod !== 'Cash' ? sum + Number(p.paidAmount || 0) : sum;
  }, 0);
  const onlineSupplierPaymentsOutflow = filteredPayments
    .filter((p) => (p.type === 'Payment Out' || p.type === 'OUT') && (p.paymentMethod || p.method) !== 'Cash')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const onlineExpensesOutflow = filteredExpenses
    .filter((e) => e.isOnline || e.paymentMethod !== 'Cash')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalOnlineOut = onlinePurchasesOutflow + onlineSupplierPaymentsOutflow + onlineExpensesOutflow;
  const netOnlineFlow = totalOnlineIn - totalOnlineOut;
  const totalNetFlow = netCashFlow + netOnlineFlow;

  // Build Party Wise P&L (Requirement 3G)
  const partyWisePnLList = [
    ...customers.map((c) => {
      const cInvoices = invoices.filter((i) => i.customerId === c.id && i.status !== 'Cancelled' && isShopMatch(i.shopId));
      const totalSales = cInvoices.reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);
      let totalCost = 0;
      cInvoices.forEach((inv) => {
        (inv.items || []).forEach((l) => {
          const item = items.find((it) => it.id === l.itemId);
          totalCost += Number(l.costPrice ?? l.purchasePrice ?? item?.purchasePrice ?? 0) * Number(l.quantity || 1);
        });
      });
      const grossProfitContribution = Math.round(totalSales - totalCost);
      const totalPayments = payments
        .filter((p) => p.partyId === c.id && (p.type === 'Payment In' || p.type === 'IN') && isShopMatch(p.shopId))
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const outstanding = cInvoices.reduce((sum, i) => sum + Number(i.pendingAmount || 0), 0) + Number(c.openingBalance || 0);

      return {
        id: c.id,
        name: c.name || 'Customer',
        type: 'Customer',
        phone: c.phone || '',
        totalSales,
        totalPurchases: 0,
        totalPayments,
        outstanding,
        profitContribution: grossProfitContribution,
      };
    }),
    ...suppliers.map((s) => {
      const sPurchases = purchases.filter((p) => p.supplierId === s.id && p.status !== 'Cancelled' && isShopMatch(p.shopId));
      const totalPurchases = sPurchases.reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);
      const totalPayments = payments
        .filter((p) => p.partyId === s.id && (p.type === 'Payment Out' || p.type === 'OUT') && isShopMatch(p.shopId))
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const outstanding = sPurchases.reduce((sum, p) => sum + Number(p.pendingAmount || 0), 0) + Number(s.openingBalance || 0);

      return {
        id: s.id,
        name: s.name || 'Supplier',
        type: 'Supplier',
        phone: s.phone || '',
        totalSales: 0,
        totalPurchases,
        totalPayments,
        outstanding,
        profitContribution: 0,
      };
    }),
  ].filter((p) => (p.name || '').toLowerCase().includes(searchLower));

  // Build All Parties (Requirement 3H — strictly shop-isolated)
  const allPartiesList = [
    ...customers.map((c) => {
      const cInvoices = invoices.filter((i) => i.customerId === c.id && i.status !== 'Cancelled' && isShopMatch(i.shopId));
      const totalSales = cInvoices.reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);
      const receivable = cInvoices.reduce((sum, i) => sum + Number(i.pendingAmount || 0), 0) + Number(c.openingBalance || 0);
      return {
        id: c.id,
        name: c.name || 'Customer',
        type: 'Customer',
        phone: c.phone || '',
        totalSales,
        totalPurchases: 0,
        receivable,
        payable: 0,
        currentBalance: receivable,
      };
    }),
    ...suppliers.map((s) => {
      const sPurchases = purchases.filter((p) => p.supplierId === s.id && p.status !== 'Cancelled' && isShopMatch(p.shopId));
      const totalPurchases = sPurchases.reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);
      const payable = sPurchases.reduce((sum, p) => sum + Number(p.pendingAmount || 0), 0) + Number(s.openingBalance || 0);
      return {
        id: s.id,
        name: s.name || 'Supplier',
        type: 'Supplier',
        phone: s.phone || '',
        totalSales: 0,
        totalPurchases,
        receivable: 0,
        payable,
        currentBalance: -payable,
      };
    }),
  ].filter((p) => (p.name || '').toLowerCase().includes(searchLower));

  // Build Party Report by Item (Requirement 3I)
  const selectedCustomer = customers.find((c) => c.id === selectedPartyId);
  const selectedSupplier = suppliers.find((s) => s.id === selectedPartyId);

  const partyItemTransactions = items
    .map((item) => {
      let qtyPurchased = 0;
      let qtySold = 0;
      let totalPurchaseAmt = 0;
      let totalSaleAmt = 0;
      let lastDate = null;
      let transShopId = 'shop-1';

      if (selectedCustomer) {
        invoices
          .filter((inv) => inv.customerId === selectedCustomer.id && inv.status !== 'Cancelled' && isShopMatch(inv.shopId))
          .forEach((inv) => {
            (inv.items || []).forEach((line) => {
              if (line.itemId === item.id) {
                qtySold += Number(line.quantity || 0);
                totalSaleAmt += Number(line.total || line.salePrice * line.quantity || 0);
                if (!lastDate || inv.invoiceDate > lastDate) {
                  lastDate = inv.invoiceDate;
                  transShopId = inv.shopId;
                }
              }
            });
          });
      }

      if (selectedSupplier) {
        purchases
          .filter((p) => p.supplierId === selectedSupplier.id && p.status !== 'Cancelled' && isShopMatch(p.shopId))
          .forEach((p) => {
            (p.items || []).forEach((line) => {
              if (line.itemId === item.id) {
                qtyPurchased += Number(line.quantity || 0);
                totalPurchaseAmt += Number(line.total || line.purchasePrice * line.quantity || 0);
                if (!lastDate || p.billDate > lastDate) {
                  lastDate = p.billDate;
                  transShopId = p.shopId;
                }
              }
            });
          });
      }

      return {
        id: item.id,
        name: item.name,
        barcode: item.barcode,
        sku: item.sku,
        qtyPurchased,
        qtySold,
        totalPurchaseAmt,
        totalSaleAmt,
        lastDate,
        shopId: transShopId,
      };
    })
    .filter((row) => (row.qtyPurchased > 0 || row.qtySold > 0) && row.name.toLowerCase().includes(reportSearch.toLowerCase()));

  // Build Profit by Item List
  const profitByItemMap = {};
  filteredInvoices.forEach((inv) => {
    (inv.items || []).forEach((line) => {
      const catalogItem = items.find((i) => i.id === line.itemId);
      const qty = Number(line.quantity || 1);
      const revenue = Number(line.total ?? Number(line.salePrice || 0) * qty);
      const unitCost = Number(line.costPrice ?? line.purchasePrice ?? catalogItem?.purchasePrice ?? 0);
      const cost = unitCost * qty;

      if (!profitByItemMap[line.itemId]) {
        profitByItemMap[line.itemId] = {
          id: line.itemId,
          name: line.itemName || catalogItem?.name || 'Item',
          barcode: line.barcode || catalogItem?.barcode || '-',
          sku: line.sku || catalogItem?.sku || '-',
          qtySold: 0,
          totalRevenue: 0,
          totalCost: 0,
        };
      }

      profitByItemMap[line.itemId].qtySold += qty;
      profitByItemMap[line.itemId].totalRevenue += revenue;
      profitByItemMap[line.itemId].totalCost += cost;
    });
  });

  const profitByItemList = Object.values(profitByItemMap)
    .map((entry) => {
      const grossProfit = Math.round(entry.totalRevenue - entry.totalCost);
      const marginPercent = entry.totalRevenue > 0 ? ((grossProfit / entry.totalRevenue) * 100).toFixed(1) : '0.0';
      return {
        ...entry,
        grossProfit,
        marginPercent,
      };
    })
    .filter(
      (entry) =>
        (entry.name.toLowerCase().includes(reportSearch.toLowerCase()) ||
          entry.barcode.includes(reportSearch) ||
          entry.sku.toLowerCase().includes(reportSearch.toLowerCase())) &&
        (itemPnLFilter === 'all'
          ? true
          : itemPnLFilter === 'profit'
          ? entry.grossProfit >= 0
          : entry.grossProfit < 0)
    )
    .sort((a, b) => b.grossProfit - a.grossProfit);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Wholesale Reports & Audits</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit-grade reporting for <span className="font-semibold text-indigo-600">{activeShop.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Selector */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs shadow-2xs">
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
                className={`px-2.5 py-1 rounded font-semibold capitalize cursor-pointer transition-colors ${
                  dateFilter === tab.id ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {dateFilter === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200 text-xs shadow-2xs">
              <span className="text-slate-500 font-medium">From:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="border border-slate-300 rounded px-1.5 py-0.5 text-xs text-slate-800 focus:outline-indigo-500"
              />
              <span className="text-slate-500 font-medium">To:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="border border-slate-300 rounded px-1.5 py-0.5 text-xs text-slate-800 focus:outline-indigo-500"
              />
            </div>
          )}

          <Button variant="secondary" icon={Printer} onClick={handlePrint} size="sm">
            Print
          </Button>
        </div>
      </div>

      {/* Tabs navigation: 9 Working Reports (Requirement 3) */}
      <div className="flex border-b border-slate-200 gap-3 sm:gap-6 text-xs font-semibold text-slate-500 overflow-x-auto pb-0.5">
        {[
          { id: 'sales', label: '1. Sale Report' },
          { id: 'purchases', label: '2. Purchase Report' },
          { id: 'all-transactions', label: '3. All Transactions' },
          ...(canViewProfitLoss ? [{ id: 'profit-loss', label: '4. Profit & Loss' }] : []),
          ...(canViewProfitLoss ? [{ id: 'bill-wise-profit', label: '5. Bill Wise Profit' }] : []),
          { id: 'cash-flow', label: '6. Cash Flow' },
          { id: 'party-wise-pnl', label: '7. Party Wise P&L' },
          { id: 'all-parties', label: '8. All Parties' },
          { id: 'party-by-item', label: '9. Party Report by Item' },
          ...(canViewProfitLoss ? [{ id: 'profit-by-item', label: '10. Profit & Loss by Item' }] : []),
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setReportSearch('');
            }}
            className={`pb-2.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'text-indigo-600 border-b-2 border-indigo-600 font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. SALE REPORT */}
      {activeTab === 'sales' && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Invoices</span>
              <p className="text-xl font-bold text-slate-900 mt-1">{filteredInvoices.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Gross Sales Value</span>
              <p className="text-xl font-bold text-indigo-600 mt-1">
                {formatCurrency(filteredInvoices.reduce((s, i) => s + Number(i.grandTotal || 0), 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Paid (Collected)</span>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                {formatCurrency(filteredInvoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Pending Dues</span>
              <p className="text-xl font-bold text-rose-600 mt-1">
                {formatCurrency(filteredInvoices.reduce((s, i) => s + Number(i.pendingAmount || 0), 0))}
              </p>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search invoice # or customer..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('sale_report', [
                    ['Invoice Number', 'Invoice Date', 'Customer Name', 'Shop', 'Items', 'Quantity', 'Sale Amount', 'Paid Amount', 'Pending Amount', 'Payment Method'],
                    ...filteredInvoices.map((i) => [
                      i.invoiceNumber,
                      i.invoiceDate,
                      `"${i.customerName}"`,
                      shops.find((s) => s.id === i.shopId)?.name || i.shopId,
                      `"${(i.items || []).map((it) => it.itemName).join('; ')}"`,
                      (i.items || []).reduce((q, it) => q + Number(it.quantity || 1), 0),
                      i.grandTotal,
                      i.paidAmount,
                      i.pendingAmount,
                      i.paymentBreakdown?.cash > 0 ? 'Cash / Split' : 'Online / UPI',
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 font-mono">Invoice Number</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer Name</th>
                    <th className="py-2.5 px-3">Shop</th>
                    <th className="py-2.5 px-3">Items</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Sale Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Paid (₹)</th>
                    <th className="py-2.5 px-3 text-right">Pending (₹)</th>
                    <th className="py-2.5 px-3">Payment Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((inv) => {
                    const shop = shops.find((s) => s.id === inv.shopId);
                    const totalQty = (inv.items || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{inv.customerName}</td>
                        <td className="py-2.5 px-3 text-slate-500">{shop?.code || inv.shopId}</td>
                        <td className="py-2.5 px-3 max-w-[200px] truncate text-slate-600" title={(inv.items || []).map((i) => i.itemName).join(', ')}>
                          {(inv.items || []).map((i) => i.itemName).join(', ')}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-800">{totalQty}</td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(inv.grandTotal, false)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-600 font-semibold">{formatCurrency(inv.paidAmount, false)}</td>
                        <td className="py-2.5 px-3 text-right text-rose-600 font-bold">{formatCurrency(inv.pendingAmount, false)}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700">
                            {inv.paymentBreakdown?.cash > 0 && inv.paymentBreakdown?.upi > 0
                              ? 'Split'
                              : inv.paymentBreakdown?.cash > 0
                              ? 'Cash'
                              : 'Online'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. PURCHASE REPORT */}
      {activeTab === 'purchases' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Purchase Bills</span>
              <p className="text-xl font-bold text-slate-900 mt-1">{filteredPurchases.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Inward Value</span>
              <p className="text-xl font-bold text-sky-600 mt-1">
                {formatCurrency(filteredPurchases.reduce((s, p) => s + Number(p.grandTotal || 0), 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Amount Disbursed</span>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                {formatCurrency(filteredPurchases.reduce((s, p) => s + Number(p.paidAmount || 0), 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Pending Supplier Dues</span>
              <p className="text-xl font-bold text-rose-600 mt-1">
                {formatCurrency(filteredPurchases.reduce((s, p) => s + Number(p.pendingAmount || 0), 0))}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search bill # or supplier..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('purchase_report', [
                    ['Purchase Bill Number', 'Purchase Date', 'Supplier Name', 'Shop', 'Items', 'Quantity', 'Purchase Amount', 'Paid Amount', 'Pending Amount', 'Payment Method'],
                    ...filteredPurchases.map((p) => [
                      p.billNumber,
                      p.billDate,
                      `"${p.supplierName}"`,
                      shops.find((s) => s.id === p.shopId)?.name || p.shopId,
                      `"${(p.items || []).map((it) => it.itemName).join('; ')}"`,
                      (p.items || []).reduce((q, it) => q + Number(it.quantity || 1), 0),
                      p.grandTotal,
                      p.paidAmount,
                      p.pendingAmount,
                      p.paymentMethod,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 font-mono">Bill Number</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Supplier Name</th>
                    <th className="py-2.5 px-3">Shop</th>
                    <th className="py-2.5 px-3">Items</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Purchase Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Paid (₹)</th>
                    <th className="py-2.5 px-3 text-right">Pending (₹)</th>
                    <th className="py-2.5 px-3">Payment Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPurchases.map((bill) => {
                    const shop = shops.find((s) => s.id === bill.shopId);
                    const totalQty = (bill.items || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0);
                    return (
                      <tr key={bill.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{bill.billNumber}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDate(bill.billDate)}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{bill.supplierName}</td>
                        <td className="py-2.5 px-3 text-slate-500">{shop?.code || bill.shopId}</td>
                        <td className="py-2.5 px-3 max-w-[200px] truncate text-slate-600" title={(bill.items || []).map((i) => i.itemName).join(', ')}>
                          {(bill.items || []).map((i) => i.itemName).join(', ')}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-800">{totalQty}</td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(bill.grandTotal, false)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-600 font-semibold">{formatCurrency(bill.paidAmount, false)}</td>
                        <td className="py-2.5 px-3 text-right text-rose-600 font-bold">{formatCurrency(bill.pendingAmount, false)}</td>
                        <td className="py-2.5 px-3 text-slate-600">{bill.paymentMethod}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {/* 3. ALL TRANSACTIONS */}
      {activeTab === 'all-transactions' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Recorded Events</span>
              <p className="text-xl font-bold text-slate-900 mt-1">{allTransactionsList.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Gross Inflow Volume</span>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                {formatCurrency(summary.cashReport.grandTotalReceived)}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Gross Outflow Volume</span>
              <p className="text-xl font-bold text-rose-600 mt-1">
                {formatCurrency(summary.cashReport.grandTotalPaid)}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Net Closing Flow</span>
              <p className="text-xl font-bold text-indigo-600 mt-1">
                {formatCurrency(summary.cashReport.totalLiquidFunds)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search transaction, party or ref..."
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <select
                  value={transactionTypeFilter}
                  onChange={(e) => setTransactionTypeFilter(e.target.value)}
                  className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="All">All Types</option>
                  <option value="Sale">Sale</option>
                  <option value="Purchase">Purchase</option>
                  <option value="Payment In">Payment In</option>
                  <option value="Payment Out">Payment Out</option>
                  <option value="Expense">Expense</option>
                  <option value="Cash Adjustment">Cash Adjustment</option>
                </select>
              </div>

              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('all_transactions', [
                    ['Date', 'Transaction ID', 'Transaction Type', 'Party', 'Shop', 'Payment Method', 'Amount', 'Reference Number'],
                    ...allTransactionsList.map((tx) => [
                      tx.date,
                      tx.transactionId,
                      tx.type,
                      `"${tx.partyName}"`,
                      shops.find((s) => s.id === tx.shopId)?.name || tx.shopId,
                      tx.paymentMethod,
                      tx.amount,
                      tx.reference,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 font-mono">Transaction ID</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Party Name</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Payment Method</th>
                    <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-3">Reference #</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allTransactionsList.map((tx, idx) => {
                    const shop = shops.find((s) => s.id === tx.shopId);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 text-slate-500">{formatDate(tx.date)}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{tx.transactionId}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              tx.type === 'Sale'
                                ? 'bg-indigo-100 text-indigo-700'
                                : tx.type === 'Purchase'
                                ? 'bg-sky-100 text-sky-700'
                                : tx.type === 'Payment In'
                                ? 'bg-emerald-100 text-emerald-700'
                                : tx.type === 'Payment Out'
                                ? 'bg-rose-100 text-rose-700'
                                : tx.type === 'Expense'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{tx.partyName}</td>
                        <td className="py-2.5 px-3 text-slate-500">{shop?.code || tx.shopId}</td>
                        <td className="py-2.5 px-3 text-slate-600">{tx.paymentMethod}</td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(tx.amount, false)}</td>
                        <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{tx.reference}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. PROFIT & LOSS (Requirement 3D) */}
      {activeTab === 'profit-loss' && canViewProfitLoss && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6 max-w-2xl mx-auto">
          <div className="border-b border-slate-200 pb-4 text-center">
            <h3 className="text-lg font-bold text-slate-900">Profit & Loss Statement</h3>
            <p className="text-xs text-slate-500">
              Calculated using actual item purchase cost of sold inventory (COGS)
            </p>
          </div>

          <div className="space-y-3.5 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="font-semibold text-slate-800 text-sm">Total Sales Revenue</span>
              <span className="font-bold text-slate-900 text-sm">{formatCurrency(summary.totalSales)}</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100 text-slate-600">
              <div>
                <span className="font-medium text-rose-700">Less: Cost of Goods Sold (COGS)</span>
                <p className="text-[10px] text-slate-400">Actual procurement cost of sold mobile inventory</p>
              </div>
              <span className="font-bold text-rose-600">-{formatCurrency(summary.cogs)}</span>
            </div>

            <div className="flex justify-between py-2.5 border-b-2 border-slate-300 font-bold text-sm bg-slate-50 px-3 rounded-lg">
              <span className="text-slate-900">Gross Profit</span>
              <span className="text-emerald-700 font-extrabold">{formatCurrency(summary.grossProfit)}</span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100 text-slate-600">
              <div>
                <span className="font-medium text-rose-700">Less: Operating & Shop Expenses</span>
                <p className="text-[10px] text-slate-400">Rent, electricity, courier, and telecom bills</p>
              </div>
              <span className="font-bold text-rose-600">-{formatCurrency(summary.totalExpenses)}</span>
            </div>

            <div className="flex justify-between py-3.5 border-t-2 border-slate-900 text-base font-black bg-indigo-50/50 px-3 rounded-lg">
              <span className="text-slate-900">Net Business Profit</span>
              <span className="text-emerald-600 text-lg">{formatCurrency(summary.netProfit)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 5. BILL WISE PROFIT (Requirement 3E) */}
      {activeTab === 'bill-wise-profit' && canViewProfitLoss && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Billed Invoices</span>
              <p className="text-xl font-bold text-slate-900 mt-1">{billWiseProfitList.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Billed Volume</span>
              <p className="text-xl font-bold text-indigo-600 mt-1">
                {formatCurrency(billWiseProfitList.reduce((s, b) => s + b.saleAmount, 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Inventory Cost</span>
              <p className="text-xl font-bold text-slate-700 mt-1">
                {formatCurrency(billWiseProfitList.reduce((s, b) => s + b.itemCost, 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Gross Margin</span>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                {formatCurrency(billWiseProfitList.reduce((s, b) => s + b.grossProfit, 0))}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search invoice or customer..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('bill_wise_profit', [
                    ['Invoice Number', 'Date', 'Customer', 'Shop', 'Sale Amount', 'Item Cost', 'Discount', 'Gross Profit', 'Profit Margin (%)'],
                    ...billWiseProfitList.map((b) => [
                      b.invoiceNumber,
                      b.date,
                      `"${b.customerName}"`,
                      shops.find((s) => s.id === b.shopId)?.name || b.shopId,
                      b.saleAmount,
                      b.itemCost,
                      b.discount,
                      b.grossProfit,
                      `${b.profitMargin}%`,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 font-mono">Invoice Number</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Shop</th>
                    <th className="py-2.5 px-3 text-right">Sale Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Item Cost (₹)</th>
                    <th className="py-2.5 px-3 text-right">Discount (₹)</th>
                    <th className="py-2.5 px-3 text-right font-bold text-emerald-700">Gross Profit (₹)</th>
                    <th className="py-2.5 px-3 text-right">Margin (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {billWiseProfitList.map((b) => {
                    const shop = shops.find((s) => s.id === b.shopId);
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{b.invoiceNumber}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDate(b.date)}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{b.customerName}</td>
                        <td className="py-2.5 px-3 text-slate-500">{shop?.code || b.shopId}</td>
                        <td className="py-2.5 px-3 text-right">{formatCurrency(b.saleAmount, false)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(b.itemCost, false)}</td>
                        <td className="py-2.5 px-3 text-right text-rose-500">{formatCurrency(b.discount, false)}</td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-600">
                          {formatCurrency(b.grossProfit, false)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[11px]">
                            {b.profitMargin}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. CASH FLOW (Requirement 3F) */}
      {activeTab === 'cash-flow' && (
        <div className="space-y-6">
          {/* Top 3 Summary Highlight Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">Physical Cash Flow</span>
              <p className="text-2xl font-black text-emerald-600 mt-2">{formatCurrency(netCashFlow)}</p>
              <div className="flex justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
                <span>In: {formatCurrency(totalCashIn, false)}</span>
                <span>Out: {formatCurrency(totalCashOut, false)}</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">Digital & Bank Flow</span>
              <p className="text-2xl font-black text-indigo-600 mt-2">{formatCurrency(netOnlineFlow)}</p>
              <div className="flex justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
                <span>In: {formatCurrency(totalOnlineIn, false)}</span>
                <span>Out: {formatCurrency(totalOnlineOut, false)}</span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-4 rounded-xl shadow-xs">
              <span className="text-xs text-indigo-300 font-bold uppercase tracking-wider">Total Net Flow</span>
              <p className="text-2xl font-black text-emerald-400 mt-2">{formatCurrency(totalNetFlow)}</p>
              <div className="text-[11px] text-slate-300 mt-2 pt-2 border-t border-slate-800">
                Combined cash counter & online settlements
              </div>
            </div>
          </div>

          {/* Breakdown Grid: Cash vs Online Segregation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Cash Section */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-600" /> Physical Cash Counter Flow
              </h3>
              <div className="space-y-2 text-xs">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Cash In (Inflow)</p>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Cash Sales (Invoices)</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(cashSalesInflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Customer Payments In</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(customerPaymentsCashInflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Other Cash Receipts (Till Topup)</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(otherCashReceiptsInflow)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-700 pt-1">
                  <span>Total Cash In</span>
                  <span>{formatCurrency(totalCashIn)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs pt-3 border-t border-slate-200">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Cash Out (Outflow)</p>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Cash Purchases</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(cashPurchasesOutflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Supplier Payments Out</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(supplierPaymentsCashOutflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Cash Operating Expenses</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(cashExpensesOutflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Cash Withdrawals / Drops</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(cashAdjustmentOutflow)}</span>
                </div>
                <div className="flex justify-between font-bold text-rose-700 pt-1">
                  <span>Total Cash Out</span>
                  <span>-{formatCurrency(totalCashOut)}</span>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-lg flex justify-between font-black text-sm text-emerald-900">
                <span>Net Cash Flow</span>
                <span>{formatCurrency(netCashFlow)}</span>
              </div>
            </div>

            {/* Online Section */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Wallet className="w-4 h-4 text-indigo-600" /> Digital, UPI & Bank Flow
              </h3>
              <div className="space-y-2 text-xs">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Online In (Inflow)</p>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">UPI QR Code Receipts</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(upiReceiptsInflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Bank Transfer / NEFT / RTGS</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(bankReceiptsInflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Card POS Settlements</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(cardReceiptsInflow)}</span>
                </div>
                <div className="flex justify-between font-bold text-indigo-700 pt-1">
                  <span>Total Online In</span>
                  <span>{formatCurrency(totalOnlineIn)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs pt-3 border-t border-slate-200">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Online Out (Outflow)</p>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Online Purchases (Vendor Bills)</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(onlinePurchasesOutflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Online Supplier Payouts</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(onlineSupplierPaymentsOutflow)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Online Utilities / Expenses</span>
                  <span className="font-semibold text-rose-600">-{formatCurrency(onlineExpensesOutflow)}</span>
                </div>
                <div className="flex justify-between font-bold text-rose-700 pt-1">
                  <span>Total Online Out</span>
                  <span>-{formatCurrency(totalOnlineOut)}</span>
                </div>
              </div>

              <div className="p-3 bg-indigo-50 rounded-lg flex justify-between font-black text-sm text-indigo-900">
                <span>Net Online Flow</span>
                <span>{formatCurrency(netOnlineFlow)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. PARTY WISE P&L (Requirement 3G) */}
      {activeTab === 'party-wise-pnl' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search customer or supplier..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('party_wise_pnl', [
                    ['Party Name', 'Party Type', 'Total Sales', 'Total Purchases', 'Total Payments', 'Outstanding Balance', 'Gross Profit Contribution'],
                    ...partyWisePnLList.map((p) => [
                      `"${p.name}"`,
                      p.type,
                      p.totalSales,
                      p.totalPurchases,
                      p.totalPayments,
                      p.outstanding,
                      p.profitContribution,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Party Name</th>
                    <th className="py-2.5 px-3">Party Type</th>
                    <th className="py-2.5 px-3 text-right">Total Sales (₹)</th>
                    <th className="py-2.5 px-3 text-right">Total Purchases (₹)</th>
                    <th className="py-2.5 px-3 text-right">Total Payments (₹)</th>
                    <th className="py-2.5 px-3 text-right">Outstanding (₹)</th>
                    {canViewProfitLoss && <th className="py-2.5 px-3 text-right">Gross Profit Contribution (₹)</th>}
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {partyWisePnLList.map((party) => (
                    <tr key={party.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{party.name}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            party.type === 'Customer' ? 'bg-indigo-100 text-indigo-700' : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {party.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium">{formatCurrency(party.totalSales, false)}</td>
                      <td className="py-2.5 px-3 text-right font-medium">{formatCurrency(party.totalPurchases, false)}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-600 font-semibold">
                        {formatCurrency(party.totalPayments, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-600">
                        {formatCurrency(party.outstanding, false)}
                      </td>
                      {canViewProfitLoss && (
                        <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">
                          {party.type === 'Customer' ? formatCurrency(party.profitContribution, false) : '-'}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => setViewingPartyDetail(party)}
                          className="px-2 py-1 text-indigo-600 hover:text-indigo-800 text-[11px] font-bold cursor-pointer"
                        >
                          View Ledger
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 8. ALL PARTIES (Requirement 3H) */}
      {activeTab === 'all-parties' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search customer or supplier name..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('all_parties', [
                    ['Party Name', 'Party Type', 'Mobile Number', 'Total Sales', 'Total Purchases', 'Receivable', 'Payable', 'Current Balance'],
                    ...allPartiesList.map((p) => [
                      `"${p.name}"`,
                      p.type,
                      p.phone,
                      p.totalSales,
                      p.totalPurchases,
                      p.receivable,
                      p.payable,
                      p.currentBalance,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Party Name</th>
                    <th className="py-2.5 px-3">Party Type</th>
                    <th className="py-2.5 px-3 font-mono">Mobile Number</th>
                    <th className="py-2.5 px-3 text-right">Total Sales (₹)</th>
                    <th className="py-2.5 px-3 text-right">Total Purchases (₹)</th>
                    <th className="py-2.5 px-3 text-right text-emerald-700">Receivable (₹)</th>
                    <th className="py-2.5 px-3 text-right text-rose-700">Payable (₹)</th>
                    <th className="py-2.5 px-3 text-right font-black text-slate-900">Current Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allPartiesList.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            p.type === 'Customer' ? 'bg-indigo-100 text-indigo-700' : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {p.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{p.phone}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(p.totalSales, false)}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(p.totalPurchases, false)}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-emerald-600">{formatCurrency(p.receivable, false)}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-rose-600">{formatCurrency(p.payable, false)}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-black ${
                          p.currentBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatCurrency(Math.abs(p.currentBalance), false)} {p.currentBalance >= 0 ? '(Dr)' : '(Cr)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 9. PARTY REPORT BY ITEM (Requirement 3I - Wholesale Mobile Focus) */}
      {activeTab === 'party-by-item' && (
        <div className="space-y-4">
          {/* Party Selector Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1">
              <label className="text-xs font-bold text-slate-700 shrink-0">Select B2B Client / Supplier:</label>
              <select
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className="flex-1 max-w-md p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
              >
                <optgroup label="Customers (B2B Wholesale Buyers)">
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Suppliers (Master Importers & Distro)">
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.phone})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <Button
              size="sm"
              variant="secondary"
              icon={Download}
              onClick={() =>
                handleExportCSV(`party_report_item_${selectedPartyId}`, [
                  ['Item Name', 'Barcode', 'SKU', 'Quantity Purchased', 'Quantity Sold', 'Total Purchase Amount', 'Total Sale Amount', 'Last Transaction Date', 'Shop'],
                  ...partyItemTransactions.map((r) => [
                    `"${r.name}"`,
                    `"${r.barcode}"`,
                    r.sku,
                    r.qtyPurchased,
                    r.qtySold,
                    r.totalPurchaseAmt,
                    r.totalSaleAmt,
                    r.lastDate || 'N/A',
                    shops.find((s) => s.id === r.shopId)?.name || r.shopId,
                  ]),
                ])
              }
            >
              Export CSV
            </Button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
              Showing item-wise transaction ledger for{' '}
              <span className="text-indigo-600 font-extrabold">
                {selectedCustomer?.name || selectedSupplier?.name}
              </span>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-3 font-mono">Global Barcode</th>
                    <th className="py-2.5 px-3 font-mono">SKU</th>
                    {selectedSupplier && <th className="py-2.5 px-3 text-center">Qty Purchased</th>}
                    {selectedCustomer && <th className="py-2.5 px-3 text-center">Qty Sold</th>}
                    {selectedSupplier && <th className="py-2.5 px-3 text-right">Purchase Amount (₹)</th>}
                    {selectedCustomer && <th className="py-2.5 px-3 text-right">Sale Amount (₹)</th>}
                    <th className="py-2.5 px-3">Last Transaction</th>
                    <th className="py-2.5 px-3">Branch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {partyItemTransactions.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-8 text-center text-slate-400">
                        No product transactions found for this party in the selected filter period.
                      </td>
                    </tr>
                  ) : (
                    partyItemTransactions.map((tx) => {
                      const shop = shops.find((s) => s.id === tx.shopId);
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-medium text-slate-900">{tx.name}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px]">{tx.barcode}</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{tx.sku}</td>
                          {selectedSupplier && <td className="py-2.5 px-3 text-center font-bold">{tx.qtyPurchased}</td>}
                          {selectedCustomer && <td className="py-2.5 px-3 text-center font-bold text-indigo-700">{tx.qtySold}</td>}
                          {selectedSupplier && (
                            <td className="py-2.5 px-3 text-right font-black">{formatCurrency(tx.totalPurchaseAmt, false)}</td>
                          )}
                          {selectedCustomer && (
                            <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(tx.totalSaleAmt, false)}</td>
                          )}
                          <td className="py-2.5 px-3 text-slate-500">{tx.lastDate ? formatDate(tx.lastDate) : '-'}</td>
                          <td className="py-2.5 px-3 text-slate-600">{shop?.code || tx.shopId}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 10. PROFIT & LOSS BY ITEM */}
      {activeTab === 'profit-by-item' && canViewProfitLoss && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Products Sold</span>
              <p className="text-xl font-bold text-slate-900 mt-1">{profitByItemList.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Item Revenue</span>
              <p className="text-xl font-bold text-indigo-600 mt-1">
                {formatCurrency(profitByItemList.reduce((s, r) => s + r.totalRevenue, 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Total Purchase Cost</span>
              <p className="text-xl font-bold text-slate-700 mt-1">
                {formatCurrency(profitByItemList.reduce((s, r) => s + r.totalCost, 0))}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs text-slate-500 font-medium">Net Item Profit / Loss</span>
              {(() => {
                const netItem = profitByItemList.reduce((s, r) => s + r.grossProfit, 0);
                return (
                  <p className={`text-xl font-bold mt-1 ${netItem >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {netItem < 0 ? `-${formatCurrency(Math.abs(netItem))} (Loss)` : formatCurrency(netItem)}
                  </p>
                );
              })()}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search item name, barcode or SKU..."
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'profit', label: 'Profit Only' },
                    { id: 'loss', label: 'Loss Only' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setItemPnLFilter(f.id)}
                      className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                        itemPnLFilter === f.id ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                onClick={() =>
                  handleExportCSV('profit_loss_by_item', [
                    ['Item Name', 'Barcode', 'SKU', 'Qty Sold', 'Total Revenue', 'Total Cost', 'Profit / Loss', 'Status', 'Margin (%)'],
                    ...profitByItemList.map((r) => [
                      `"${r.name}"`,
                      `"${r.barcode}"`,
                      r.sku,
                      r.qtySold,
                      r.totalRevenue,
                      r.totalCost,
                      r.grossProfit,
                      r.grossProfit >= 0 ? 'Profit' : 'Loss',
                      `${r.marginPercent}%`,
                    ]),
                  ])
                }
              >
                Export CSV
              </Button>
            </div>

            <div className="overflow-x-auto vy-table-scroll-compact">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-3 font-mono">Barcode / SKU</th>
                    <th className="py-2.5 px-3 text-center">Qty Sold</th>
                    <th className="py-2.5 px-3 text-right">Sale Revenue (₹)</th>
                    <th className="py-2.5 px-3 text-right">Purchase Cost (₹)</th>
                    <th className="py-2.5 px-3 text-right font-bold">Profit / Loss (₹)</th>
                    <th className="py-2.5 px-3 text-right">Margin (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profitByItemList.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-8 text-center text-slate-400">
                        No sold items recorded for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    profitByItemList.map((r) => {
                      const isLoss = r.grossProfit < 0;
                      return (
                        <tr key={r.id} className={`hover:bg-slate-50/70 ${isLoss ? 'bg-rose-50/40' : ''}`}>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {r.name}
                            <span
                              className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isLoss ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {isLoss ? 'LOSS' : 'PROFIT'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[11px]">
                              {r.barcode}
                            </span>
                            <span className="ml-1.5 text-[10px]">{r.sku}</span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-indigo-700">{r.qtySold}</td>
                          <td className="py-2.5 px-3 text-right font-medium">{formatCurrency(r.totalRevenue, false)}</td>
                          <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(r.totalCost, false)}</td>
                          <td className={`py-2.5 px-3 text-right font-black ${isLoss ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {isLoss ? `-${formatCurrency(Math.abs(r.grossProfit), false)}` : `+${formatCurrency(r.grossProfit, false)}`}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] ${
                                isLoss ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {r.marginPercent}%
                            </span>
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
      )}

      {/* Modal: Viewing Party Detail */}
      {viewingPartyDetail && (
        <Modal
          isOpen={Boolean(viewingPartyDetail)}
          onClose={() => setViewingPartyDetail(null)}
          title={`Party Audit - ${viewingPartyDetail.name}`}
          footer={
            <Button variant="secondary" onClick={() => setViewingPartyDetail(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Party Classification</span>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{viewingPartyDetail.type}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Mobile Number</span>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{viewingPartyDetail.phone}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Outstanding Dues</span>
                <p className="font-bold text-rose-600 text-sm mt-0.5">{formatCurrency(viewingPartyDetail.outstanding)}</p>
              </div>
              {canViewProfitLoss && viewingPartyDetail.type === 'Customer' && (
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Gross Profit Contribution</span>
                  <p className="font-bold text-emerald-600 text-sm mt-0.5">
                    {formatCurrency(viewingPartyDetail.profitContribution)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
