import React, { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllSalesOrders,
  selectAllSalesReturns,
  selectAllDeliveryChallans,
  addSalesOrder,
  updateSalesOrderStatus,
  addSalesReturn,
  addDeliveryChallan,
} from '../../features/sales/salesSlice';
import { selectAllCustomers } from '../../features/customers/customerSlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

const SALE_ORDER_STATUSES = ['Pending', 'Confirmed', 'In Progress', 'Ready for Delivery', 'Delivered', 'Cancelled'];

export const SalesWorkflows = ({ initialTab = 'orders' }) => {
  const dispatch = useAppDispatch();
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const salesOrders = useAppSelector(selectAllSalesOrders);
  const salesReturns = useAppSelector(selectAllSalesReturns);
  const challans = useAppSelector(selectAllDeliveryChallans);
  const customers = useAppSelector(selectAllCustomers);
  const items = useAppSelector(selectAllItems);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);

  const isShopMatch = (shopId) => activeShopId === 'all' || (shopId || 'shop-1') === activeShopId;
  const scopedOrders = salesOrders.filter((so) => isShopMatch(so.shopId));
  const scopedReturns = salesReturns.filter((sr) => isShopMatch(sr.shopId));
  const scopedChallans = challans.filter((dc) => isShopMatch(dc.shopId));

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    customerId: customers[0]?.id || '',
    itemId: items[0]?.id || '',
    quantity: '1',
    status: 'Pending',
    notes: '',
  });

  const handleOrderStatusChange = (so, newStatus) => {
    dispatch(updateSalesOrderStatus({ id: so.id, status: newStatus }));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Staff',
        action: `Updated Sale Order ${so.orderNumber} status to ${newStatus}`,
        details: `Customer: ${so.customerName}`,
        type: 'sales',
      })
    );
    toast.success(`Order ${so.orderNumber} status updated to ${newStatus}`);
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === formData.customerId);
    const item = items.find((i) => i.id === formData.itemId);
    const qty = Number(formData.quantity) || 1;
    const total = qty * (Number(item?.salePrice) || 1000);

    const targetShopId = activeShopId === 'all' ? 'shop-1' : activeShopId;

    if (activeTab === 'orders') {
      dispatch(
        addSalesOrder({
          shopId: targetShopId,
          customerId: cust?.id,
          customerName: cust?.name,
          grandTotal: total,
          deliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
          advancePaid: total * 0.2,
          status: formData.status || 'Pending',
          items: [{ itemId: item?.id, itemName: item?.name, quantity: qty, salePrice: item?.salePrice, total }],
        })
      );
    } else if (activeTab === 'returns') {
      dispatch(
        addSalesReturn({
          shopId: targetShopId,
          customerId: cust?.id,
          customerName: cust?.name,
          invoiceNumber: 'INV-2026-0099',
          totalRefund: total,
          items: [{ itemId: item?.id, itemName: item?.name, quantity: qty, refundAmount: total, reason: formData.notes || 'Customer return' }],
        })
      );
    } else if (activeTab === 'challans') {
      dispatch(
        addDeliveryChallan({
          shopId: targetShopId,
          customerId: cust?.id,
          customerName: cust?.name,
          transporter: 'Delhivery Express Logistics',
          lrNumber: `DEL-${Date.now().toString().slice(-5)}`,
          items: [{ itemId: item?.id, itemName: item?.name, quantity: qty }],
        })
      );
    }

    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Sales Workflow Operations</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage advance bookings, delivery notes, and sales return credit adjustments
          </p>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          Create {activeTab === 'orders' ? 'Sales Order' : activeTab === 'returns' ? 'Sales Return' : 'Delivery Challan'}
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-semibold text-slate-500 overflow-x-auto">
        {[
          { id: 'orders', label: `Sales Orders (${scopedOrders.length})` },
          { id: 'returns', label: `Sales Returns (${scopedReturns.length})` },
          { id: 'challans', label: `Delivery Challans (${scopedChallans.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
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

      {/* 1. SALES ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="p-3 font-mono">Order #</th>
                <th className="p-3">Order Date</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Delivery Date</th>
                <th className="p-3 text-right">Order Amount</th>
                <th className="p-3 text-right">Advance Paid</th>
                <th className="p-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedOrders.map((so) => (
                <tr key={so.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono font-bold text-slate-900">{so.orderNumber}</td>
                  <td className="p-3 text-slate-500">{formatDate(so.date)}</td>
                  <td className="p-3 font-semibold text-slate-800">{so.customerName}</td>
                  <td className="p-3 text-slate-600">{formatDate(so.deliveryDate)}</td>
                  <td className="p-3 text-right font-bold text-slate-900">{formatCurrency(so.grandTotal)}</td>
                  <td className="p-3 text-right text-emerald-600 font-medium">{formatCurrency(so.advancePaid)}</td>
                  <td className="p-3 text-center">
                    <select
                      value={so.status}
                      onChange={(e) => handleOrderStatusChange(so, e.target.value)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer focus:outline-none ${
                        so.status === 'Delivered'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : so.status === 'Cancelled'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : so.status === 'Ready for Delivery'
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      }`}
                    >
                      {SALE_ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. SALES RETURNS TAB */}
      {activeTab === 'returns' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="p-3 font-mono">Return #</th>
                <th className="p-3">Date</th>
                <th className="p-3">Original Invoice</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Return Reason</th>
                <th className="p-3 text-right">Refund / Credit</th>
                <th className="p-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedReturns.map((sr) => (
                <tr key={sr.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono font-bold text-slate-900">{sr.returnNumber}</td>
                  <td className="p-3 text-slate-500">{formatDate(sr.date)}</td>
                  <td className="p-3 font-mono text-slate-600">{sr.invoiceNumber}</td>
                  <td className="p-3 font-semibold text-slate-800">{sr.customerName}</td>
                  <td className="p-3 text-slate-500">{sr.items?.[0]?.reason || 'Customer return'}</td>
                  <td className="p-3 text-right font-bold text-rose-600">{formatCurrency(sr.totalRefund)}</td>
                  <td className="p-3 text-center">
                    <Badge size="xs" variant="success">{sr.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. DELIVERY CHALLANS TAB */}
      {activeTab === 'challans' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="p-3 font-mono">Challan #</th>
                <th className="p-3">Dispatch Date</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Transporter</th>
                <th className="p-3 font-mono">LR Number</th>
                <th className="p-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedChallans.map((dc) => (
                <tr key={dc.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono font-bold text-slate-900">{dc.challanNumber}</td>
                  <td className="p-3 text-slate-500">{formatDate(dc.date)}</td>
                  <td className="p-3 font-semibold text-slate-800">{dc.customerName}</td>
                  <td className="p-3 text-slate-600">{dc.transporter}</td>
                  <td className="p-3 font-mono text-slate-700">{dc.lrNumber}</td>
                  <td className="p-3 text-center">
                    <Badge size="xs" variant="secondary">{dc.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`Create ${activeTab === 'orders' ? 'Sales Order' : activeTab === 'returns' ? 'Sales Return' : 'Delivery Challan'}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate}>
              Submit Record
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Customer *</label>
            <SearchableCombobox
              options={customers.map((c) => ({
                id: c.id,
                label: c.name,
                sublabel: `${c.phone || 'No mobile'} • ${c.customerType || 'Customer'}`,
                raw: c,
              }))}
              value={formData.customerId}
              onSelect={(opt) => opt && setFormData({ ...formData, customerId: opt.id })}
              placeholder="Type customer name..."
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Item *</label>
            <SearchableCombobox
              options={items.map((i) => ({
                id: i.id,
                label: i.name,
                sublabel: `BC: ${i.barcode || '—'} • Rate: ₹${i.salePrice}`,
                raw: i,
              }))}
              value={formData.itemId}
              onSelect={(opt) => opt && setFormData({ ...formData, itemId: opt.id })}
              placeholder="Type item name or barcode..."
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Quantity</label>
            <input
              type="number"
              min="1"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          {activeTab === 'orders' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Initial Order Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {SALE_ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'returns' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Return Reason</label>
              <input
                type="text"
                placeholder="Reason for item return"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
};
