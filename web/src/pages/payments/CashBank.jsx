import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Banknote,
  Smartphone,
  Sliders,
  Building,
  Calendar,
} from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectFinancialSummary, selectActiveShopId, isDateInRange } from '../../features/reports/reportSelectors';
import { selectAllCashAdjustments } from '../../features/cash/cashSlice';
import { selectActiveShop } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { hasPermission } from '../../utils/permissionUtils';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';

export const CashBank = () => {
  const navigate = useNavigate();
  const activeShop = useAppSelector(selectActiveShop);
  const activeShopId = useAppSelector(selectActiveShopId);
  const [dateFilter, setDateFilter] = useState('all');
  const [customStart, setCustomStart] = useState(new Date().toISOString().split('T')[0]);
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().split('T')[0]);

  const summary = useAppSelector((state) => selectFinancialSummary(state, dateFilter, customStart, customEnd));
  const cashAdjustments = useAppSelector(selectAllCashAdjustments);
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);

  const canAdjustCash = hasPermission(currentUser, 'cash_adjustment', rolesPermissions);

  // Shop + Date filtered adjustments
  const filteredAdjustments = cashAdjustments.filter(
    (ca) =>
      (activeShopId === 'all' || ca.shopId === activeShopId) &&
      isDateInRange(ca.date, dateFilter, customStart, customEnd)
  );

  return (
    <div className="space-y-6">
      {/* Header + Date Range Filters (matching Dashboard) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Cash &amp; Bank Accounts</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Liquid balances, cash till reconciliations, and bank balances for <span className="font-semibold text-indigo-600">{activeShop.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs shadow-2xs">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'custom', label: 'Custom' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  dateFilter === tab.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {dateFilter === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white p-1 px-2.5 rounded-lg border border-slate-200 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-slate-700 font-medium focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-slate-700 font-medium focus:outline-none"
              />
            </div>
          )}

          {canAdjustCash && (
            <Button
              icon={Sliders}
              variant="primary"
              size="sm"
              onClick={() => navigate('/payments/cash-adjustment')}
            >
              Adjust Cash Balance (Admin)
            </Button>
          )}
        </div>
      </div>

      {/* Main Liquid Balances Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Net Cash Till / Counter */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-800 text-white p-5 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Physical Cash in Till</span>
            <Banknote className="w-5 h-5 text-emerald-200" />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-3">
            {formatCurrency(summary.cashReport.netCashBalance)}
          </p>
          <div className="mt-4 pt-3 border-t border-emerald-400/40 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-emerald-100">Total Cash Received:</span>
              <span className="font-bold">+{formatCurrency(summary.cashReport.totalCashReceived, false)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Total Cash Paid:</span>
              <span className="font-bold">-{formatCurrency(summary.cashReport.totalCashPaid, false)}</span>
            </div>
          </div>
        </div>

        {/* Bank Current Account */}
        <div className="bg-gradient-to-br from-indigo-600 to-blue-800 text-white p-5 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100">Bank Accounts (NEFT/RTGS)</span>
            <Building className="w-5 h-5 text-indigo-200" />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-3">
            {formatCurrency(summary.cashReport.netOnlineBalance * 0.65)}
          </p>
          <div className="mt-4 pt-3 border-t border-indigo-400/40 text-xs space-y-1">
            <p className="text-indigo-100">Primary: HDFC Bank Current A/C #009214</p>
            <p className="text-indigo-200 font-mono text-[10px]">IFSC: HDFC0000092 • RTGS Ready</p>
          </div>
        </div>

        {/* UPI & Digital Merchant QR */}
        <div className="bg-gradient-to-br from-purple-600 to-indigo-900 text-white p-5 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-100">UPI & QR Merchant Till</span>
            <Smartphone className="w-5 h-5 text-purple-200" />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-3">
            {formatCurrency(summary.cashReport.netOnlineBalance * 0.35)}
          </p>
          <div className="mt-4 pt-3 border-t border-purple-400/40 text-xs space-y-1">
            <p className="text-purple-100">ICICI Merchant VPA: vyaparix@icici</p>
            <p className="text-purple-200 text-[10px]">Instant 24/7 settlement via UPI</p>
          </div>
        </div>
      </div>

      {/* Comprehensive Cash Ledger Breakdown (Section 16 requirement) */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <h3 className="font-bold text-slate-900 text-sm mb-4">Cash Till Reconciliation Ledger</h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-400">1. Opening Float</span>
            <p className="text-base font-bold text-slate-900 mt-1">
              {formatCurrency(summary.cashReport.openingCash || 0)}
            </p>
          </div>
          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
            <span className="text-[10px] font-bold uppercase text-emerald-700">2. Cash Inflow</span>
            <p className="text-base font-bold text-emerald-800 mt-1">
              +{formatCurrency(summary.cashReport.totalCashReceived, false)}
            </p>
          </div>
          <div className="p-3 bg-rose-50 rounded-lg border border-rose-200">
            <span className="text-[10px] font-bold uppercase text-rose-700">3. Cash Outflow</span>
            <p className="text-base font-bold text-rose-800 mt-1">
              -{formatCurrency(summary.cashReport.totalCashPaid, false)}
            </p>
          </div>
          <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
            <span className="text-[10px] font-bold uppercase text-indigo-700">4. Cash Adjustments</span>
            <p className={`text-base font-bold mt-1 ${summary.cashReport.cashAdjustmentsNet >= 0 ? 'text-indigo-800' : 'text-rose-700'}`}>
              {summary.cashReport.cashAdjustmentsNet >= 0 ? '+' : ''}{formatCurrency(summary.cashReport.cashAdjustmentsNet, false)}
            </p>
          </div>
          <div className="p-3 bg-slate-900 text-white rounded-lg col-span-2 sm:col-span-1 lg:col-span-2">
            <span className="text-[10px] font-bold uppercase text-slate-300">5. Closing Cash Balance</span>
            <p className="text-lg font-black text-emerald-400 mt-1">
              {formatCurrency(summary.cashReport.netCashBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* Cash Adjustments History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Recent Cash Adjustment Ledger</h3>
            <p className="text-xs text-slate-400">Admin-authorized cash injections and till withdrawals</p>
          </div>
          {canAdjustCash && (
            <Button size="sm" variant="outline" onClick={() => navigate('/payments/cash-adjustment')}>
              Manage Adjustments
            </Button>
          )}
        </div>

        <div className="overflow-x-auto vy-table-scroll-compact">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-3 px-4 font-mono">Adjustment #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Authorized By</th>
                <th className="py-3 px-4 text-right">Adjustment Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAdjustments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    No cash adjustments recorded.
                  </td>
                </tr>
              ) : (
                filteredAdjustments.map((ca) => (
                  <tr key={ca.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{ca.adjustmentNumber}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(ca.date)}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        ca.type === 'Increase' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {ca.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{ca.reason}</td>
                    <td className="py-3 px-4 text-slate-600">{ca.adjustedBy}</td>
                    <td className={`py-3 px-4 text-right font-bold text-sm ${
                      ca.type === 'Increase' ? 'text-emerald-600' : 'text-rose-600'
                    }`}>
                      {ca.type === 'Increase' ? '+' : '-'}{formatCurrency(ca.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
