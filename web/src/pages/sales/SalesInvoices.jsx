import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  Barcode as BarcodeIcon,
  Printer,
  MessageSquare,
  Ban,
  Eye,
  CheckCircle,
  AlertCircle,
  Filter,
  Paperclip,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllInvoices,
  cancelInvoice,
} from '../../features/sales/salesSlice';
import { restoreStockForInvoice } from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Modal } from '../../components/common/Modal';
import { PrintableInvoice } from '../../components/invoices/PrintableInvoice';
import { toast } from 'sonner';

export const SalesInvoices = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const invoices = useAppSelector(selectAllInvoices);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);

  const [search, setSearch] = useState('');
  const [barcodeSearch, setBarcodeSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewingInvoice, setViewingInvoice] = useState(null);
  const [viewingAttachment, setViewingAttachment] = useState(null);
  const [confirmCancelInv, setConfirmCancelInv] = useState(null);

  // Filter invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesShop = activeShopId === 'all' || inv.shopId === activeShopId;
    const matchesStatus = statusFilter === 'All' || inv.paymentStatus === statusFilter;
    
    // Normal text search
    const matchesSearch =
      inv.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      inv.customerName.toLowerCase().includes(search.toLowerCase()) ||
      (inv.customerPhone && inv.customerPhone.includes(search));

    // Barcode Lookup match (Section 12 feature)
    const matchesBarcode = !barcodeSearch.trim() ||
      inv.barcodeNumber.toLowerCase().includes(barcodeSearch.trim().toLowerCase()) ||
      inv.invoiceNumber.toLowerCase().includes(barcodeSearch.trim().toLowerCase());

    return matchesShop && matchesStatus && matchesSearch && matchesBarcode;
  });

  const handleCancelInvoice = (inv) => {
    if (inv.status === 'Cancelled') return;
    setConfirmCancelInv(inv);
  };

  const executeCancelInvoice = () => {
    const inv = confirmCancelInv;
    if (!inv || inv.status === 'Cancelled') return;
    setConfirmCancelInv(null);

    dispatch(cancelInvoice(inv.id));
    dispatch(
      restoreStockForInvoice({
        shopId: inv.shopId,
        items: inv.items.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
      })
    );
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Cancelled Invoice ${inv.invoiceNumber}`,
        details: `Invoice for ${formatCurrency(inv.grandTotal)} cancelled. Items restored to shop inventory.`,
        type: 'sales',
      })
    );
    toast.success(`Invoice ${inv.invoiceNumber} cancelled and stock restored.`);
  };

  const handleShareWhatsApp = (inv) => {
    const cleanPhone = (inv.customerPhone || '').replace(/\D/g, '');
    const text = `Hello ${inv.customerName}, here are your invoice details:
Invoice Number: ${inv.invoiceNumber}
Total Amount: ${formatCurrency(inv.grandTotal)}
Paid Amount: ${formatCurrency(inv.paidAmount)}
Pending: ${formatCurrency(inv.pendingAmount)}
Thank you for doing business with us!`;
    window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Sales Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage tax invoices, split payments, barcode tracking, and WhatsApp notifications
          </p>
        </div>
        <Button icon={Plus} onClick={() => navigate('/sales/invoices/new')}>
          Create Invoice
        </Button>
      </div>

      {/* Barcode Scanner & Search Toolbar (Section 12 feature) */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full md:w-auto flex-1">
          {/* General Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search customer, invoice #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500 font-sans"
            />
          </div>

          {/* Dedicated Barcode Scanner Lookup Input */}
          <div className="relative w-full sm:w-64">
            <BarcodeIcon className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Scan/Enter invoice barcode..."
              value={barcodeSearch}
              onChange={(e) => setBarcodeSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-indigo-50/50 text-xs rounded-lg border border-indigo-200 text-indigo-900 font-mono font-medium focus:outline-none focus:border-indigo-600 placeholder:text-indigo-400"
            />
          </div>
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 self-start md:self-auto overflow-x-auto w-full md:w-auto">
          {['All', 'Paid', 'Partial', 'Unpaid'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 bg-slate-50'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Invoice Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Invoice # & Barcode</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-12 text-center text-slate-400">
                    No sales invoices found matching your search.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isCancelled = inv.status === 'Cancelled';

                  return (
                    <tr
                      key={inv.id}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        isCancelled ? 'opacity-50 bg-slate-50/40 line-through' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{inv.invoiceNumber}</span>
                          {inv.barcodeNumber && (
                            <span className="text-[10px] text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded font-mono font-medium">
                              {inv.barcodeNumber}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{inv.customerName}</p>
                        <p className="text-[10px] text-slate-400">{inv.customerPhone || '-'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[11px] text-slate-600">{inv.shopName}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatCurrency(inv.grandTotal, false)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-emerald-600">
                        {formatCurrency(inv.paidAmount, false)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-rose-600">
                        {formatCurrency(inv.pendingAmount, false)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge size="xs">{isCancelled ? 'Cancelled' : inv.paymentStatus}</Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Attached Bill File (if uploaded) */}
                          {inv.attachment?.dataUrl && (
                            <button
                              title={`View Attached Bill (${inv.attachment.name})`}
                              onClick={() => setViewingAttachment(inv.attachment)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Printable preview */}
                          <button
                            title="Printable Invoice View"
                            onClick={() => setViewingInvoice(inv)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* WhatsApp sharing (Section 13) */}
                          <button
                            title="Share on WhatsApp (wa.me link)"
                            onClick={() => handleShareWhatsApp(inv)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>

                          {/* Cancel Invoice with stock restoration */}
                          {!isCancelled && (
                            <button
                              title="Cancel Invoice & Restore Stock"
                              onClick={() => handleCancelInvoice(inv)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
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

      {/* Printable Invoice Modal */}
      {viewingInvoice && (
        <PrintableInvoice
          invoice={viewingInvoice}
          onClose={() => setViewingInvoice(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmCancelInv)}
        onClose={() => setConfirmCancelInv(null)}
        onConfirm={executeCancelInvoice}
        title={`Cancel Invoice ${confirmCancelInv?.invoiceNumber}`}
        message={`Cancelling invoice ${confirmCancelInv?.invoiceNumber} will restore ${confirmCancelInv?.items?.length || 0} item(s) back to shop stock and reverse customer balance.`}
        confirmLabel="Cancel Invoice"
        variant="danger"
      />

      <Modal
        isOpen={Boolean(viewingAttachment)}
        onClose={() => setViewingAttachment(null)}
        title="Attached Bill File"
        subtitle={viewingAttachment?.name}
        maxWidth="max-w-lg"
        footer={
          <Button variant="secondary" onClick={() => setViewingAttachment(null)}>
            Close
          </Button>
        }
      >
        {viewingAttachment && (
          <div className="space-y-3 text-xs">
            {viewingAttachment.type?.startsWith('image/') ? (
              <img
                src={viewingAttachment.dataUrl}
                alt={viewingAttachment.name}
                className="max-h-80 mx-auto rounded-lg border border-slate-200 object-contain"
              />
            ) : (
              <a
                href={viewingAttachment.dataUrl}
                download={viewingAttachment.name}
                className="inline-block px-3 py-2 bg-indigo-600 text-white rounded-lg font-bold"
              >
                Download {viewingAttachment.name}
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
