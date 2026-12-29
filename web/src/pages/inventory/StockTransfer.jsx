import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Plus,
  Search,
  CheckCircle,
  Clock,
  Ban,
  Building2,
  Trash2,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllTransfers,
  createTransfer,
  updateTransferStatus,
  cancelTransfer,
} from '../../features/stockTransfer/stockTransferSlice';
import {
  selectAllItems,
  transferStockBetweenShops,
  restoreStockForInvoice,
} from '../../features/inventory/inventorySlice';
import { selectAllShops } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const StockTransfer = () => {
  const dispatch = useAppDispatch();
  const transfers = useAppSelector(selectAllTransfers);
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const currentUser = useAppSelector(selectCurrentUser);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingTransfer, setViewingTransfer] = useState(null);

  const [formData, setFormData] = useState({
    fromShopId: 'shop-1',
    toShopId: 'shop-2',
    transferDate: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const [transferLines, setTransferLines] = useState([
    {
      itemId: items[0]?.id || '',
      quantity: 1,
    },
  ]);

  const addLine = () => {
    setTransferLines([...transferLines, { itemId: items[0]?.id || '', quantity: 1 }]);
  };

  const removeLine = (idx) => {
    if (transferLines.length === 1) return;
    setTransferLines(transferLines.filter((_, i) => i !== idx));
  };

  const handleLineChange = (index, field, value) => {
    const updated = [...transferLines];
    updated[index] = { ...updated[index], [field]: value };
    setTransferLines(updated);
  };

  const handleCreateTransfer = (e) => {
    e.preventDefault();

    if (formData.fromShopId === formData.toShopId) {
      toast.error('Source and Destination shop cannot be the same.');
      return;
    }

    const fromShop = shops.find((s) => s.id === formData.fromShopId);
    const toShop = shops.find((s) => s.id === formData.toShopId);

    // Validate quantities against available stock in source shop
    for (const line of transferLines) {
      const item = items.find((i) => i.id === line.itemId);
      if (!item) {
        toast.error('Please select a valid item on every transfer line.');
        return;
      }
      const available = item?.stockByShop?.[formData.fromShopId] || 0;
      const transferQty = Number(line.quantity) || 0;

      if (transferQty <= 0) {
        toast.error(`Transfer quantity for ${item?.name} must be greater than zero.`);
        return;
      }
      if (transferQty > available) {
        toast.error(
          `Cannot transfer ${transferQty} units of "${item?.name}". Only ${available} units available in ${fromShop?.name}!`
        );
        return;
      }
    }

    const calculatedLines = transferLines.map((line) => {
      const item = items.find((i) => i.id === line.itemId);
      return {
        itemId: item.id,
        itemName: item.name,
        sku: item.sku,
        unit: item.unit,
        quantity: Number(line.quantity),
      };
    });

    const serial = (transfers.length + 1).toString().padStart(3, '0');
    const transferNumber = `TRF-2026-${serial}`;

    // 1. Dispatch transfer creation in stockTransferSlice
    dispatch(
      createTransfer({
        transferNumber,
        fromShopId: formData.fromShopId,
        fromShopName: fromShop.name,
        toShopId: formData.toShopId,
        toShopName: toShop.name,
        transferDate: formData.transferDate,
        status: 'In Transit', // In Transit deducts from source immediately
        notes: formData.notes,
        items: calculatedLines,
      })
    );

    // 2. Reduce stock from source shop upon dispatch
    dispatch(
      transferStockBetweenShops({
        fromShopId: formData.fromShopId,
        toShopId: formData.toShopId,
        items: calculatedLines,
      })
    );

    // 3. Log audit
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Dispatched Transfer ${transferNumber}`,
        details: `Dispatched ${calculatedLines.length} item lines from ${fromShop.name} to ${toShop.name}`,
        type: 'transfer',
      })
    );

    setIsModalOpen(false);
  };

  const handleMarkReceived = (transfer) => {
    dispatch(updateTransferStatus({ id: transfer.id, status: 'Completed' }));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Received Stock Transfer ${transfer.transferNumber}`,
        details: `Consignment marked received and stock safely added to destination branch`,
        type: 'transfer',
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Inter-Shop Stock Transfer</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Safely dispatch and receive stock between branches with strict zero-duplication rules
          </p>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          New Stock Transfer
        </Button>
      </div>

      {/* Rules Notice */}
      <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-indigo-950 text-xs flex items-center justify-between">
        <div>
          <span className="font-bold">Transfer Safeguards Active:</span> Source stock is automatically validated,
          deducted on dispatch, and added cleanly to destination without duplicating stock.
        </div>
        <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-indigo-200 text-indigo-700 font-bold">
          Strict Rules Enforced
        </span>
      </div>

      {/* Transfers Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Transfer #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Source Branch (From)</th>
                <th className="py-3 px-4">Destination Branch (To)</th>
                <th className="py-3 px-4">Items / SKUs</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400">
                    No stock transfers recorded yet.
                  </td>
                </tr>
              ) : (
                transfers.map((trf) => (
                  <tr key={trf.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{trf.transferNumber}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(trf.transferDate)}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{trf.fromShopName}</td>
                    <td className="py-3 px-4 font-semibold text-indigo-700">{trf.toShopName}</td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-700">{trf.items?.length || 0} product types</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge size="xs">{trf.status}</Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => setViewingTransfer(trf)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {trf.status === 'In Transit' && (
                          <button
                            onClick={() => handleMarkReceived(trf)}
                            className="px-2 py-1 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-colors cursor-pointer"
                          >
                            Mark Received
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Transfer Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Inter-Shop Stock Transfer"
        subtitle="Move items safely between branches with validation"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateTransfer}>Dispatch Transfer</Button>
          </>
        }
      >
        <form onSubmit={handleCreateTransfer} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">From Source Branch *</label>
              <select
                value={formData.fromShopId}
                onChange={(e) => setFormData({ ...formData, fromShopId: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-medium"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">To Destination Branch *</label>
              <select
                value={formData.toShopId}
                onChange={(e) => setFormData({ ...formData, toShopId: e.target.value })}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-medium"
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
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-slate-800">Items to Transfer</label>
              <Button size="sm" variant="outline" icon={Plus} onClick={addLine}>
                Add Item
              </Button>
            </div>

            <div className="space-y-2">
              {transferLines.map((line, idx) => {
                const currentItem = items.find((i) => i.id === line.itemId);
                const sourceStock = currentItem?.stockByShop?.[formData.fromShopId] || 0;

                return (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex-1 min-w-0">
                      <SearchableCombobox
                        options={items.map((i) => ({
                          id: i.id,
                          label: i.name,
                          sublabel: `BC: ${i.barcode || '—'} • Avail: ${i.stockByShop?.[formData.fromShopId] || 0} ${i.unit || 'Pcs'}`,
                          badge: `${i.stockByShop?.[formData.fromShopId] || 0} stock`,
                          raw: i,
                        }))}
                        value={line.itemId}
                        onSelect={(opt) => opt && handleLineChange(idx, 'itemId', opt.id)}
                        placeholder="Type item name or scan barcode..."
                      />
                      {currentItem && (
                        <p className="text-[10px] text-slate-500 mt-1 font-mono">
                          Global Barcode: <strong className="text-slate-800">{currentItem.barcode || '—'}</strong> (Preserved across both branches)
                        </p>
                      )}
                    </div>

                    <div className="w-28 text-right">
                      <span className="text-[10px] text-slate-400 block">Avail: {sourceStock}</span>
                      <input
                        type="number"
                        min="1"
                        max={sourceStock}
                        value={line.quantity}
                        onChange={(e) => handleLineChange(idx, 'quantity', e.target.value)}
                        className="w-full p-1 bg-white border border-slate-200 rounded text-center text-xs font-bold text-indigo-700"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Transfer Notes & Consignment Reference</label>
            <input
              type="text"
              placeholder="e.g. Courier SafeXpress #99142 or driver name"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* View Transfer Details Modal */}
      <Modal
        isOpen={Boolean(viewingTransfer)}
        onClose={() => setViewingTransfer(null)}
        title={`Transfer Consignment ${viewingTransfer?.transferNumber}`}
        subtitle={`From: ${viewingTransfer?.fromShopName} ➔ To: ${viewingTransfer?.toShopName}`}
        footer={
          <Button variant="secondary" onClick={() => setViewingTransfer(null)}>
            Close
          </Button>
        }
      >
        {viewingTransfer && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <p>Date: {formatDate(viewingTransfer.transferDate)}</p>
              <p>Status: <Badge size="xs">{viewingTransfer.status}</Badge></p>
              <p className="text-slate-600">Notes: {viewingTransfer.notes || '-'}</p>
            </div>

            <h4 className="font-bold text-slate-900">Consigned Item Manifest</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-2.5">Item Name</th>
                    <th className="p-2.5 font-mono">SKU</th>
                    <th className="p-2.5 text-right">Transfer Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingTransfer.items?.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-semibold text-slate-800">{item.itemName}</td>
                      <td className="p-2.5 font-mono text-slate-500">{item.sku}</td>
                      <td className="p-2.5 text-right font-bold text-indigo-700">
                        {item.quantity} {item.unit || 'Pcs'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
