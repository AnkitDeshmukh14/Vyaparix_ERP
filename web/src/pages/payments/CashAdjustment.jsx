import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sliders, Plus, ArrowLeft, ShieldAlert, CheckCircle, Lock } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllCashAdjustments,
  selectCashAdjustmentReasons,
  addCashAdjustment,
} from '../../features/cash/cashSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { hasPermission } from '../../utils/permissionUtils';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { toast } from 'sonner';

export const CashAdjustment = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const adjustments = useAppSelector(selectAllCashAdjustments);
  const reasons = useAppSelector(selectCashAdjustmentReasons);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);

  // Check critical permission: Staff cannot adjust cash by default!
  const isAuthorized = hasPermission(currentUser, 'cash_adjustment', rolesPermissions);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    type: 'Increase',
    amount: '',
    reason: reasons[0] || 'Partner Capital Infusion',
    shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const handleSave = (e) => {
    e.preventDefault();
    if (!isAuthorized) {
      toast.error('Access Denied: You do not have permission to adjust cash balance.');
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      toast.error('Please enter a valid positive amount.');
      return;
    }

    const amountNum = Math.max(0, Number(formData.amount) || 0);

    dispatch(
      addCashAdjustment({
        type: formData.type,
        amount: amountNum,
        reason: formData.reason,
        shopId: formData.shopId,
        date: formData.date,
        notes: formData.notes,
        adjustedBy: `${currentUser?.name} (${currentUser?.role})`,
        userRole: currentUser?.role,
      })
    );

    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Cash Till ${formData.type} of ${formatCurrency(amountNum)}`,
        details: `Reason: ${formData.reason} • Recorded by ${currentUser?.name}`,
        type: 'cash',
      })
    );

    setIsModalOpen(false);
    setFormData({
      type: 'Increase',
      amount: '',
      reason: reasons[0] || 'Partner Capital Infusion',
      shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
  };

  if (!isAuthorized) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
          <button
            onClick={() => navigate('/payments/cash-bank')}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl font-bold text-slate-900">Cash Balance Adjustment</h1>
        </div>

        <div className="bg-white p-8 rounded-xl border border-rose-200 shadow-2xs text-center max-w-xl mx-auto space-y-4">
          <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Access Restricted (Admin Only)</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your current account role is <span className="font-bold text-slate-800">{currentUser?.role || 'Staff'}</span>.
            Under business security controls, staff accounts are strictly prohibited from performing manual till cash
            adjustments without administrator elevation.
          </p>
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 text-left">
            💡 <strong>Testing Instructions:</strong> Click the role switcher in the top navigation bar and select{' '}
            <strong>Admin (Ankit Sharma)</strong> to unlock this page and test full functionality.
          </div>
          <Button onClick={() => navigate('/payments/cash-bank')}>Return to Cash & Bank</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/payments/cash-bank')}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Cash Till Adjustments</h1>
            <p className="text-xs text-slate-500 mt-0.5">Admin-authorized petty cash entries, withdrawals, and capital injections</p>
          </div>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          New Cash Adjustment
        </Button>
      </div>

      {/* Adjustments Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Adjustment #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Direction</th>
                <th className="py-3 px-4">Shop</th>
                <th className="py-3 px-4">Reason Category</th>
                <th className="py-3 px-4">Notes / Remarks</th>
                <th className="py-3 px-4">Authorized By</th>
                <th className="py-3 px-4 text-right">Adjustment Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adjustments.map((ca) => (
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
                  <td className="py-3 px-4 text-slate-700">{shops.find((s) => s.id === ca.shopId)?.name || 'HQ'}</td>
                  <td className="py-3 px-4 font-medium text-slate-800">{ca.reason}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-[200px] truncate">{ca.notes || '-'}</td>
                  <td className="py-3 px-4 text-slate-600">{ca.adjustedBy}</td>
                  <td className={`py-3 px-4 text-right font-bold text-sm ${
                    ca.type === 'Increase' ? 'text-emerald-600' : 'text-rose-600'
                  }`}>
                    {ca.type === 'Increase' ? '+' : '-'}{formatCurrency(ca.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record Cash Balance Adjustment"
        subtitle="This action modifies closing cash balances and logs an audit entry"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Confirm Adjustment</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Adjustment Type *</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
              >
                <option value="Increase">Increase (+) Cash Inflow</option>
                <option value="Decrease">Decrease (-) Cash Outflow</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                min="0"
                required
                placeholder="e.g. 10000"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-indigo-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reason Category</label>
              <select
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {reasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Shop / Till</label>
              <select
                value={formData.shopId}
                onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Date</label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Audit Notes / Explanation</label>
            <textarea
              rows="2"
              placeholder="e.g. Cash float added for weekend sale or bank cash withdrawal"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
