import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sliders, Plus, ArrowLeft, Lock, CheckCircle, ShieldAlert } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllAdjustments,
  selectAdjustmentReasons,
  addAdjustment,
} from '../../features/stockAdjustment/stockAdjustmentSlice';
import { selectAllItems, adjustStock } from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { hasPermission } from '../../utils/permissionUtils';
import { logActivity } from '../../features/activity/activitySlice';
import { formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const StockAdjustment = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const adjustments = useAppSelector(selectAllAdjustments);
  const reasons = useAppSelector(selectAdjustmentReasons);
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);

  // Critical permission guard: Staff cannot adjust stock by default!
  const isAuthorized = hasPermission(currentUser, 'stock_adjustment', rolesPermissions);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    itemId: items[0]?.id || '',
    shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
    type: 'Decrease',
    quantity: '1',
    reason: reasons[0] || 'Damaged',
    notes: '',
  });

  const handleSave = (e) => {
    e.preventDefault();
    if (!isAuthorized) {
      toast.error('Access Denied: You do not have permission to adjust inventory stock.');
      return;
    }

    const item = items.find((i) => i.id === formData.itemId);
    const qty = Math.max(0, Number(formData.quantity) || 0);

    if (!item || qty <= 0) {
      toast.error('Please select an item and enter valid positive quantity.');
      return;
    }

    // 1. Add adjustment record
    dispatch(
      addAdjustment({
        itemId: item.id,
        itemName: item.name,
        sku: item.sku,
        shopId: formData.shopId,
        type: formData.type,
        quantity: qty,
        reason: formData.reason,
        notes: formData.notes,
        adjustedBy: `${currentUser?.name} (${currentUser?.role})`,
        userRole: currentUser?.role,
      })
    );

    // 2. Adjust live stock in inventorySlice
    dispatch(
      adjustStock({
        itemId: item.id,
        shopId: formData.shopId,
        type: formData.type,
        quantity: qty,
      })
    );

    // 3. Log audit
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Stock Adjustment: ${formData.type} ${qty} ${item.unit} for ${item.name}`,
        details: `Reason: ${formData.reason} • Recorded by ${currentUser?.name}`,
        type: 'inventory',
      })
    );

    setIsModalOpen(false);
  };

  if (!isAuthorized) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
          <button
            onClick={() => navigate('/inventory/items')}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl font-bold text-slate-900">Inventory Stock Adjustment</h1>
        </div>

        <div className="bg-white p-8 rounded-xl border border-rose-200 shadow-2xs text-center max-w-xl mx-auto space-y-4">
          <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Access Restricted (Staff Blocked)</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your current role (<span className="font-bold">{currentUser?.role || 'Staff'}</span>) is not authorized to
            perform physical stock adjustments or write-offs. This prevents unauthorized inventory loss.
          </p>
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 text-left">
            💡 <strong>Testing Instructions:</strong> Switch to <strong>Admin (Ankit Sharma)</strong> using the top role
            switcher to unlock this screen and test stock adjustments!
          </div>
          <Button onClick={() => navigate('/inventory/items')}>Return to Inventory</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/inventory/items')}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Inventory Stock Adjustment</h1>
            <p className="text-xs text-slate-500 mt-0.5">Admin-controlled physical counts, damaged write-offs, and stock corrections</p>
          </div>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          New Stock Adjustment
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
                <th className="py-3 px-4">Item & SKU</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-center">Type</th>
                <th className="py-3 px-4 text-center">Adjusted Qty</th>
                <th className="py-3 px-4">Reason Category</th>
                <th className="py-3 px-4">Adjusted By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adjustments.map((adj) => (
                <tr key={adj.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{adj.adjustmentNumber}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(adj.date)}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{adj.itemName}</p>
                    <p className="text-[10px] text-slate-400 font-mono">{adj.sku}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {shops.find((s) => s.id === adj.shopId)?.name || 'HQ'}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      adj.type === 'Increase' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {adj.type}
                    </span>
                  </td>
                  <td className={`py-3 px-4 text-center font-bold text-sm ${
                    adj.type === 'Increase' ? 'text-emerald-600' : 'text-rose-600'
                  }`}>
                    {adj.type === 'Increase' ? '+' : '-'}{adj.quantity}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{adj.reason}</td>
                  <td className="py-3 px-4 text-slate-600">{adj.adjustedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record Stock Adjustment"
        subtitle="Modifies physical warehouse inventory levels and creates an audit record"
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
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Item *</label>
            <SearchableCombobox
              options={items.map((i) => ({
                id: i.id,
                label: i.name,
                sublabel: `SKU: ${i.sku} | BC: ${i.barcode}`,
                badge: `Stock: ${i.stockByShop?.[formData.shopId] || 0}`,
              }))}
              value={formData.itemId}
              onSelect={(opt) => setFormData((prev) => ({ ...prev, itemId: opt?.id || '' }))}
              placeholder="Type item name, SKU, or barcode..."
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Adjustment Type *</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
              >
                <option value="Decrease">Decrease (-) Write-off</option>
                <option value="Increase">Increase (+) Found / Correction</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-indigo-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reason Category *</label>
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
              <label className="block font-semibold text-slate-700 mb-1">Target Branch / Shop</label>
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
            <label className="block font-semibold text-slate-700 mb-1">Reason Description & Notes</label>
            <textarea
              rows="2"
              placeholder="e.g. Broken glass screen during rack rearrangement"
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
