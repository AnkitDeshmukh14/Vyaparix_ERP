import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  CheckCircle,
  Clock,
  Ban,
  Package,
  Building2,
  Trash2,
  AlertTriangle,
  ArrowRight,
  Truck,
  Eye,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllPurchaseOrders,
  addPurchaseOrder,
  updatePurchaseOrderStatus,
  markPurchaseOrderReceived,
} from '../../features/purchases/purchaseSlice';
import { addPurchaseStockAndBatch, selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllSuppliers } from '../../features/suppliers/supplierSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const PurchaseOrders = () => {
  const dispatch = useAppDispatch();
  const purchaseOrders = useAppSelector(selectAllPurchaseOrders);
  const items = useAppSelector(selectAllItems);
  const suppliers = useAppSelector(selectAllSuppliers);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [confirmReceiveOrder, setConfirmReceiveOrder] = useState(null);

  // Form State for creating a new purchase order
  const [formData, setFormData] = useState({
    supplierId: suppliers[0]?.id || '',
    shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
    expectedDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    status: 'Pending',
    notes: '',
  });

  const [orderLines, setOrderLines] = useState([
    {
      itemId: items[0]?.id || '',
      quantity: 10,
      purchasePrice: items[0]?.purchasePrice || 14800,
    },
  ]);

  const addLine = () => {
    const defaultItem = items[0];
    setOrderLines([
      ...orderLines,
      {
        itemId: defaultItem?.id || '',
        quantity: 5,
        purchasePrice: defaultItem?.purchasePrice || 1000,
      },
    ]);
  };

  const removeLine = (idx) => {
    if (orderLines.length === 1) return;
    setOrderLines(orderLines.filter((_, i) => i !== idx));
  };

  const handleLineChange = (index, field, value) => {
    const updated = [...orderLines];
    if (field === 'itemId') {
      const selected = items.find((i) => i.id === value);
      updated[index] = {
        ...updated[index],
        itemId: value,
        purchasePrice: selected?.purchasePrice || 0,
      };
    } else {
      const cleaned = String(value ?? '').replace(/[^0-9.]/g, '');
      const normalized =
        cleaned.length > 1 && cleaned.startsWith('0') && !cleaned.startsWith('0.')
          ? cleaned.replace(/^0+/, '') || '0'
          : cleaned;
      updated[index] = { ...updated[index], [field]: normalized };
    }
    setOrderLines(updated);
  };

  // Filter orders
  const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;
  const filteredOrders = purchaseOrders.filter((po) => {
    const matchesShop = isShopMatch(po.shopId);
    const matchesStatus = statusFilter === 'All' || po.status === statusFilter;
    const matchesSearch =
      po.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      po.supplierName.toLowerCase().includes(search.toLowerCase());
    return matchesShop && matchesStatus && matchesSearch;
  });

  // Calculate stats
  const totalOrdersCount = purchaseOrders.filter((po) => isShopMatch(po.shopId)).length;
  const pendingCount = purchaseOrders.filter(
    (po) => isShopMatch(po.shopId) && (po.status === 'Pending' || po.status === 'Partially Received' || po.status === 'Draft')
  ).length;
  const completedCount = purchaseOrders.filter((po) => isShopMatch(po.shopId) && po.status === 'Completed').length;
  const totalValue = purchaseOrders
    .filter((po) => isShopMatch(po.shopId))
    .reduce((sum, po) => sum + Number(po.grandTotal || 0), 0);

  // Submit Order Creation
  const handleCreateOrder = (e) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === formData.supplierId);
    const shop = shops.find((s) => s.id === formData.shopId);

    if (!supplier) {
      toast.error('Please select a valid supplier.');
      return;
    }

    if (orderLines.some((l) => !items.find((i) => i.id === l.itemId))) {
      toast.error('Please select a valid item on every order line.');
      return;
    }

    let subtotal = 0;
    const calculatedLines = orderLines.map((line) => {
      const item = items.find((i) => i.id === line.itemId);
      const total = Number(line.quantity) * Number(line.purchasePrice);
      subtotal += total;
      return {
        ...line,
        itemName: item?.name || 'Product',
        sku: item?.sku || '',
        barcode: item?.barcode || '',
        unit: item?.unit || 'Pcs',
        total,
      };
    });

    const newOrderPayload = {
      expectedDate: formData.expectedDate,
      supplierId: supplier.id,
      supplierName: supplier.name,
      shopId: formData.shopId,
      shopName: shop?.name || 'Branch',
      items: calculatedLines,
      grandTotal: subtotal,
      status: formData.status,
      notes: formData.notes,
    };

    dispatch(addPurchaseOrder(newOrderPayload));

    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Created Purchase Order for ${supplier.name}`,
        details: `Procurement order for ${formatCurrency(subtotal)} for ${shop?.name}`,
        type: 'purchase',
      })
    );

    setIsModalOpen(false);
    setOrderLines([
      {
        itemId: items[0]?.id || '',
        quantity: 10,
        purchasePrice: items[0]?.purchasePrice || 14800,
      },
    ]);
  };

  // Receive Purchase Order (Updates inventory without duplicate stock)
  const handleReceiveOrder = (order) => {
    if (order.isReceived) {
      toast.info('This order has already been received into stock.');
      return;
    }
    setConfirmReceiveOrder(order);
  };

  const executeReceiveOrder = () => {
    const order = confirmReceiveOrder;
    if (!order || order.isReceived) return;
    setConfirmReceiveOrder(null);

    // 1. Mark order as received in purchaseSlice
    dispatch(markPurchaseOrderReceived(order.id));

    // 2. Add stock and batches in inventorySlice
    dispatch(
      addPurchaseStockAndBatch({
        shopId: order.shopId,
        invoiceNo: order.orderNumber,
        purchaseDate: new Date().toISOString().split('T')[0],
        purchaseTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        supplierId: order.supplierId,
        supplierName: order.supplierName,
        items: (order.items || []).map((l, idx) => ({
          ...l,
          batchId: `BATCH-PO-${order.orderNumber.replace(/[^A-Za-z0-9]/g, '')}-${idx + 1}`,
        })),
      })
    );

    // 3. Log audit activity
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Goods Received for PO ${order.orderNumber}`,
        details: `Inventory stock replenished without duplicates. Value: ${formatCurrency(order.grandTotal)}`,
        type: 'purchase',
      })
    );
    toast.success(`Goods received for ${order.orderNumber} into store inventory!`);
  };

  // Change status
  const handleStatusChange = (orderId, newStatus) => {
    dispatch(updatePurchaseOrderStatus({ id: orderId, status: newStatus }));
  };

  const getStatusBadgeVariant = (status) => {
    switch (status) {
      case 'Completed':
        return 'success';
      case 'Pending':
        return 'warning';
      case 'Partially Received':
        return 'primary';
      case 'Draft':
        return 'neutral';
      case 'Cancelled':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Purchase Orders</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage wholesale procurement orders, supplier lead times, and receiving batches
          </p>
        </div>

        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          New Purchase Order
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500">Total Orders</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalOrdersCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-amber-600">Pending Delivery</span>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{pendingCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-600">Completed & Inwarded</span>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{completedCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-indigo-600">Total Order Volume</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatCurrency(totalValue, false)}</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search PO number or supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {['All', 'Draft', 'Pending', 'Partially Received', 'Completed', 'Cancelled'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll-compact">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">PO Number</th>
                <th className="py-3 px-4">Order Date</th>
                <th className="py-3 px-4">Expected</th>
                <th className="py-3 px-4">Supplier Name</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-right">Order Value (₹)</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">
                    No purchase orders found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((po) => {
                  const shop = shops.find((s) => s.id === po.shopId);
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{po.orderNumber}</td>
                      <td className="py-3 px-4 text-slate-500">{formatDate(po.date)}</td>
                      <td className="py-3 px-4 text-slate-500 font-medium">{formatDate(po.expectedDate)}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{po.supplierName}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium">
                          {shop?.code || po.shopId}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900">
                        {formatCurrency(po.grandTotal)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          <Badge variant={getStatusBadgeVariant(po.status)} size="xs">
                            {po.status}
                          </Badge>
                          {po.isReceived && (
                            <span title="Goods inward completed" className="text-emerald-600">
                              ✓
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Receive Order button if not completed */}
                          {po.status !== 'Completed' && po.status !== 'Cancelled' ? (
                            <button
                              onClick={() => handleReceiveOrder(po)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
                              title="Inward stock to inventory"
                            >
                              <CheckCircle className="w-3 h-3" />
                              <span>Receive</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">Inwarded</span>
                          )}

                          {/* Quick status dropdown */}
                          <select
                            value={po.status}
                            onChange={(e) => handleStatusChange(po.id, e.target.value)}
                            className="p-1 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 focus:outline-none cursor-pointer"
                          >
                            <option value="Draft">Draft</option>
                            <option value="Pending">Pending</option>
                            <option value="Partially Received">Partially Received</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>

                          {/* View details */}
                          <button
                            onClick={() => setViewingOrder(po)}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                            title="View PO Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: New Purchase Order */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Wholesale Purchase Order"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateOrder}>Generate Purchase Order</Button>
          </>
        }
      >
        <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Supplier *</label>
              <SearchableCombobox
                options={suppliers.map((s) => ({
                  id: s.id,
                  label: s.name,
                  sublabel: s.phone || 'No mobile',
                  raw: s,
                }))}
                value={formData.supplierId}
                onSelect={(opt) => opt && setFormData({ ...formData, supplierId: opt.id })}
                placeholder="Type supplier name..."
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Destination Branch *</label>
              <select
                value={formData.shopId}
                onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={formData.expectedDate}
                onChange={(e) => setFormData({ ...formData, expectedDate: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Initial Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
              >
                <option value="Draft">Draft</option>
                <option value="Pending">Pending</option>
                <option value="Partially Received">Partially Received</option>
              </select>
            </div>
          </div>

          {/* Line items */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-slate-900">Ordered Mobile Units</label>
              <Button size="xs" variant="outline" icon={Plus} onClick={addLine}>
                Add Item
              </Button>
            </div>

            <div className="space-y-2">
              {orderLines.map((line, idx) => {
                const item = items.find((i) => i.id === line.itemId);
                return (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex-1 min-w-0">
                      <SearchableCombobox
                        options={items.map((i) => ({
                          id: i.id,
                          label: i.name,
                          sublabel: `BC: ${i.barcode || '—'} • Cost: ₹${i.purchasePrice}`,
                          raw: i,
                        }))}
                        value={line.itemId}
                        onSelect={(opt) => opt && handleLineChange(idx, 'itemId', opt.id)}
                        placeholder="Search item or scan barcode..."
                      />
                    </div>

                    <div className="w-24">
                      <label className="text-[10px] text-slate-400 block">Unit Cost</label>
                      <input
                        type="number"
                        min="0"
                        value={line.purchasePrice}
                        onChange={(e) => handleLineChange(idx, 'purchasePrice', e.target.value)}
                        className="w-full p-1 bg-white border border-slate-200 rounded text-right text-xs font-bold"
                      />
                    </div>

                    <div className="w-20">
                      <label className="text-[10px] text-slate-400 block">Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) => handleLineChange(idx, 'quantity', e.target.value)}
                        className="w-full p-1 bg-white border border-slate-200 rounded text-center text-xs font-bold text-indigo-700"
                      />
                    </div>

                    <div className="w-28 text-right font-bold text-slate-900 pt-3">
                      ₹{(Number(line.quantity) * Number(line.purchasePrice)).toLocaleString('en-IN')}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      disabled={orderLines.length === 1}
                      className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer pt-3"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Procurement Notes / Terms</label>
            <textarea
              rows="2"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Advance payment terms, shipment tracking, transporter details..."
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* Modal: View Order Details */}
      {viewingOrder && (
        <Modal
          isOpen={Boolean(viewingOrder)}
          onClose={() => setViewingOrder(null)}
          title={`Purchase Order Details - ${viewingOrder.orderNumber}`}
          footer={
            <Button variant="secondary" onClick={() => setViewingOrder(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Supplier</span>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{viewingOrder.supplierName}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Destination Branch</span>
                <p className="font-bold text-slate-900 text-sm mt-0.5">
                  {shops.find((s) => s.id === viewingOrder.shopId)?.name || viewingOrder.shopId}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">PO Date</span>
                <p className="font-medium text-slate-700 mt-0.5">{formatDate(viewingOrder.date)}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold">Expected Inward Date</span>
                <p className="font-medium text-slate-700 mt-0.5">{formatDate(viewingOrder.expectedDate)}</p>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Ordered Products</h4>
              <table className="w-full text-left border-collapse border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 text-slate-700 font-semibold">
                  <tr>
                    <th className="p-2">Item</th>
                    <th className="p-2 font-mono">Barcode</th>
                    <th className="p-2 text-right">Unit Rate</th>
                    <th className="p-2 text-center">Qty</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(viewingOrder.items || []).map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium">{item.itemName}</td>
                      <td className="p-2 font-mono text-slate-500">{item.barcode || '-'}</td>
                      <td className="p-2 text-right">₹{item.purchasePrice}</td>
                      <td className="p-2 text-center font-bold">{item.quantity}</td>
                      <td className="p-2 text-right font-black">₹{item.total?.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 font-bold text-sm">
              <span>Total Estimated Order Value:</span>
              <span className="text-indigo-600 text-base">{formatCurrency(viewingOrder.grandTotal)}</span>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmReceiveOrder)}
        onClose={() => setConfirmReceiveOrder(null)}
        onConfirm={executeReceiveOrder}
        title={`Receive Goods (${confirmReceiveOrder?.orderNumber})`}
        message={`Confirm receipt of ${confirmReceiveOrder?.items?.length || 0} product batch(es) into ${
          shops.find((s) => s.id === confirmReceiveOrder?.shopId)?.name || 'store'
        } inventory?`}
        confirmLabel="Confirm Goods Receipt"
        variant="primary"
      />
    </div>
  );
};
