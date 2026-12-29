import React, { useState } from 'react';
import { CreditCard, Plus, Search, DollarSign, UserCheck, CheckCircle } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectAllPayments, addPayment } from '../../features/payments/paymentSlice';
import { selectAllCustomers } from '../../features/customers/customerSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const PaymentsIn = () => {
  const dispatch = useAppDispatch();
  const payments = useAppSelector(selectAllPayments);
  const customers = useAppSelector(selectAllCustomers);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);

  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    customerId: customers[0]?.id || '',
    amount: '',
    paymentMethod: 'Cash',
    shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
    date: new Date().toISOString().split('T')[0],
    reference: '',
    notes: '',
  });

  const paymentsIn = payments.filter((p) => p.type === 'Payment In');

  const filtered = paymentsIn.filter((p) => {
    const matchesShop = activeShopId === 'all' || p.shopId === activeShopId;
    const matchesSearch =
      p.partyName.toLowerCase().includes(search.toLowerCase()) ||
      p.receiptNo.toLowerCase().includes(search.toLowerCase());
    return matchesShop && matchesSearch;
  });

  const handleSave = (e) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === formData.customerId);
    if (!cust || !formData.amount || Number(formData.amount) <= 0) {
      toast.error('Please select a customer and enter a valid positive amount.');
      return;
    }

    const amountNum = Math.max(0, Number(formData.amount) || 0);

    dispatch(
      addPayment({
        type: 'Payment In',
        partyType: 'Customer',
        partyId: cust.id,
        partyName: cust.name,
        amount: amountNum,
        paymentMethod: formData.paymentMethod,
        shopId: formData.shopId,
        date: formData.date,
        reference: formData.reference,
        notes: formData.notes,
      })
    );

    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Recorded Payment In of ${formatCurrency(amountNum)}`,
        details: `Received ${formData.paymentMethod} payment from ${cust.name}`,
        type: 'payment',
      })
    );

    setIsModalOpen(false);
    setFormData({
      customerId: customers[0]?.id || '',
      amount: '',
      paymentMethod: 'Cash',
      shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
      date: new Date().toISOString().split('T')[0],
      reference: '',
      notes: '',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Payment In (Receipts)</h1>
          <p className="text-xs text-slate-500 mt-0.5">Record customer collections to reduce outstanding balances</p>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          Record Payment In
        </Button>
      </div>

      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search receipts by customer or receipt #..."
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
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Receipt #</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Payment Tender</th>
                <th className="py-3 px-4">Reference &amp; Notes</th>
                <th className="py-3 px-4 text-right">Amount Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-12 text-center text-slate-400">
                    No payment in receipts found.
                  </td>
                </tr>
              ) : (
                filtered.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{pay.receiptNo}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(pay.date)} at {pay.time}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{pay.partyName}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        pay.paymentMethod === 'Cash' ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {pay.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="font-mono text-slate-700 block">{pay.reference || '-'}</span>
                      {pay.notes && (
                        <span className="text-[11px] text-slate-500 italic block mt-0.5">
                          Note: {pay.notes}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 text-sm">
                      +{formatCurrency(pay.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record Customer Payment In"
        subtitle="Receipt updates customer ledger and cash/bank balance immediately"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Record Receipt</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Customer *</label>
            <SearchableCombobox
              options={customers.map((c) => ({
                id: c.id,
                label: c.name,
                sublabel: c.phone || 'No phone',
                badge: c.customerType,
              }))}
              value={formData.customerId}
              onSelect={(opt) => setFormData((prev) => ({ ...prev, customerId: opt?.id || '' }))}
              placeholder="Type customer name or mobile..."
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount Received (₹) *</label>
              <input
                type="number"
                min="0"
                required
                placeholder="e.g. 15000"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-indigo-700 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI / QR Code</option>
                <option value="Bank Transfer">Bank Transfer / NEFT</option>
                <option value="Card">Card</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Branch / Shop</label>
              <select
                value={formData.shopId}
                onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Date</label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payment Reference / UTR</label>
            <input
              type="text"
              placeholder="e.g. UPI-9840192841 or Cheque #49102"
              value={formData.reference}
              onChange={(e) => setFormData({ ...formData, reference: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              placeholder="e.g. Part payment against invoice"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
