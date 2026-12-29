import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck, Plus, Search, Eye, Filter } from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectAllPurchaseBills } from '../../features/purchases/purchaseSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';

export const PurchaseBills = () => {
  const navigate = useNavigate();
  const bills = useAppSelector(selectAllPurchaseBills);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);

  const [search, setSearch] = useState('');
  const [viewingBill, setViewingBill] = useState(null);

  const filteredBills = bills.filter((b) => {
    const matchesShop = activeShopId === 'all' || b.shopId === activeShopId;
    const matchesSearch =
      b.billNumber.toLowerCase().includes(search.toLowerCase()) ||
      b.supplierName.toLowerCase().includes(search.toLowerCase());
    return matchesShop && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Purchase Bills</h1>
          <p className="text-xs text-slate-500 mt-0.5">Manage stock procurement bills, payment terms, and vendor payables</p>
        </div>
        <Button icon={Plus} onClick={() => navigate('/purchases/bills/new')}>
          Record Purchase Bill
        </Button>
      </div>

      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by supplier or bill number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Bill Number</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Supplier Firm</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4 text-right">Amount Paid</th>
                <th className="py-3 px-4 text-right">Pending Balance</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-12 text-center text-slate-400">
                    No purchase bills found.
                  </td>
                </tr>
              ) : (
                filteredBills.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{b.billNumber}</td>
                    <td className="py-3 px-4 text-slate-500">
                      <p>{formatDate(b.billDate)}</p>
                      <p className="text-[10px] text-slate-400">{b.billTime}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{b.supplierName}</td>
                    <td className="py-3 px-4 text-slate-600">{b.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatCurrency(b.grandTotal, false)}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-emerald-600">
                      {formatCurrency(b.paidAmount, false)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-rose-600">
                      {formatCurrency(b.pendingAmount, false)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge size="xs">{b.status}</Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setViewingBill(b)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(viewingBill)}
        onClose={() => setViewingBill(null)}
        title={`Purchase Bill ${viewingBill?.billNumber}`}
        subtitle={`Supplier: ${viewingBill?.supplierName}`}
        maxWidth="max-w-2xl"
        footer={
          <Button variant="secondary" onClick={() => setViewingBill(null)}>
            Close
          </Button>
        }
      >
        {viewingBill && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div>
                <p className="text-slate-400 text-[10px] uppercase font-bold">Inward Bill Details</p>
                <p className="font-semibold text-slate-800 mt-1">Date: {formatDate(viewingBill.billDate)} at {viewingBill.billTime}</p>
                <p className="text-slate-600">Settlement: {viewingBill.paymentMethod}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-[10px] uppercase font-bold">Total Bill Amount</p>
                <p className="text-lg font-black text-indigo-700 mt-0.5">{formatCurrency(viewingBill.grandTotal)}</p>
                <p className="text-emerald-600 font-bold">Paid: {formatCurrency(viewingBill.paidAmount)}</p>
              </div>
            </div>

            <h4 className="font-bold text-slate-900 pt-2">Purchased Items & Batches</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Item</th>
                    <th className="p-2.5 font-mono">Batch ID</th>
                    <th className="p-2.5 text-center">Qty</th>
                    <th className="p-2.5 text-right">Rate</th>
                    <th className="p-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingBill.items?.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-semibold text-slate-800">{item.itemName}</td>
                      <td className="p-2.5 font-mono font-bold text-indigo-700">{item.batchId}</td>
                      <td className="p-2.5 text-center font-bold text-emerald-700">{item.quantity} {item.unit || 'Pcs'}</td>
                      <td className="p-2.5 text-right">₹{item.purchasePrice}</td>
                      <td className="p-2.5 text-right font-bold text-slate-900">{formatCurrency(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {viewingBill.attachment?.dataUrl && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <p className="font-bold text-slate-800">Attached Supplier Bill: {viewingBill.attachment.name}</p>
                {viewingBill.attachment.type?.startsWith('image/') ? (
                  <img
                    src={viewingBill.attachment.dataUrl}
                    alt={viewingBill.attachment.name}
                    className="max-h-64 rounded-lg border border-slate-200 object-contain"
                  />
                ) : (
                  <a
                    href={viewingBill.attachment.dataUrl}
                    download={viewingBill.attachment.name}
                    className="inline-block px-3 py-1.5 bg-indigo-600 text-white rounded-md font-bold"
                  >
                    Download Attached Bill
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
