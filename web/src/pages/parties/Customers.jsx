import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  MessageSquare,
  Phone,
  Mail,
  MapPin,
  FileText,
  DollarSign,
  AlertCircle,
  ExternalLink,
  Edit2,
  Trash2,
  Send,
  Eye,
  Package,
  Wrench,
  CreditCard,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllCustomers,
  addCustomer,
  updateCustomer,
  deleteCustomer,
  recordReminder,
  selectReminderHistory,
} from '../../features/customers/customerSlice';
import { selectAllInvoices } from '../../features/sales/salesSlice';
import { selectAllPayments } from '../../features/payments/paymentSlice';
import { selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { hasPermission } from '../../utils/permissionUtils';
import { formatCurrency, formatDate, formatPhone } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { toast } from 'sonner';

export const Customers = ({ mode = 'retail' }) => {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector(selectCurrentUser);
  const activeShopId = useAppSelector(selectActiveShopId);
  const customers = useAppSelector(selectAllCustomers);
  const invoices = useAppSelector(selectAllInvoices);
  const payments = useAppSelector(selectAllPayments);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const reminderHistory = useAppSelector(selectReminderHistory);

  const canViewHistory = hasPermission(currentUser, 'view_customer_history', rolesPermissions);

  const isWholesalePage = mode === 'wholesale';
  const normalizeCustomerType = (t) =>
    t === 'Wholesale' || t === 'Wholesaler' || t === 'Corporate' ? 'Wholesale' : 'Retail';

  const [search, setSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [reminderModalCustomer, setReminderModalCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [historyTab, setHistoryTab] = useState('items');
  const [notificationMsg, setNotificationMsg] = useState('');

  const defaultCustType = isWholesalePage ? 'Wholesale' : 'Retail';

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    customerType: defaultCustType,
    openingBalance: '',
    creditLimit: '50000',
    notes: '',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      address: '',
      customerType: defaultCustType,
      openingBalance: '',
      creditLimit: '50000',
      notes: '',
    });
    setEditingCustomer(null);
  };

  // Helper to calculate shop-scoped financial figures for each customer
  const getCustomerMetrics = (customerId) => {
    const custInvoices = invoices.filter(
      (i) =>
        i.customerId === customerId &&
        i.status !== 'Cancelled' &&
        (activeShopId === 'all' || i.shopId === activeShopId)
    );
    const totalSales = custInvoices.reduce((sum, inv) => sum + Number(inv.grandTotal || 0), 0);
    const invoicePending = custInvoices.reduce((sum, inv) => sum + Number(inv.pendingAmount || 0), 0);

    const custPayments = payments.filter(
      (p) =>
        p.partyId === customerId &&
        p.type === 'Payment In' &&
        (activeShopId === 'all' || p.shopId === activeShopId)
    );
    const directPaid = custPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const customer = customers.find((c) => c.id === customerId);
    const openingBal = Math.max(0, Number(customer?.openingBalance || 0));

    const totalDue = openingBal + invoicePending;
    const totalPaid = totalSales - invoicePending + directPaid;

    return {
      totalSales,
      totalDue,
      totalPaid,
      invoiceCount: custInvoices.length,
      lastInvoice: custInvoices[0]?.invoiceDate || customer?.createdAt,
    };
  };

  // Filtered customer list separated cleanly by Retail vs Wholesale (strictly isolated from Repair Customers)
  const filteredCustomers = customers.filter((c) => {
    const normalizedType = normalizeCustomerType(c.customerType);
    const belongsToPage = isWholesalePage ? normalizedType === 'Wholesale' : normalizedType === 'Retail';
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone || '').includes(search);
    return belongsToPage && matchesSearch;
  });

  const handleSaveCustomer = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) {
      toast.error('Please fill customer name and phone number.');
      return;
    }

    const safeOpening = Math.max(0, Number(formData.openingBalance) || 0);
    const safeLimit = Math.max(0, Number(formData.creditLimit) || 50000);

    if (editingCustomer) {
      dispatch(
        updateCustomer({
          id: editingCustomer.id,
          ...formData,
          openingBalance: safeOpening,
          creditLimit: safeLimit,
        })
      );
      toast.success(`Updated customer ${formData.name}`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Updated Customer ${formData.name}`,
          details: `Updated details for customer ${formData.name} (${formData.phone})`,
          type: 'customer',
        })
      );
    } else {
      dispatch(
        addCustomer({
          ...formData,
          openingBalance: safeOpening,
          creditLimit: safeLimit,
        })
      );
      toast.success(`Added customer ${formData.name}`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Added Customer ${formData.name}`,
          details: `New ${formData.customerType} profile created with opening balance ₹${safeOpening}`,
          type: 'customer',
        })
      );
    }

    setIsAddModalOpen(false);
    resetForm();
  };

  const handleDelete = (customer) => {
    setDeleteTarget(customer);
  };

  const confirmDeleteCustomer = () => {
    if (!deleteTarget) return;
    dispatch(deleteCustomer(deleteTarget.id));
    toast.success(`Deleted customer ${deleteTarget.name}`);
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Deleted Customer ${deleteTarget.name}`,
        details: `Customer ${deleteTarget.name} was removed from records`,
        type: 'customer',
      })
    );
    setDeleteTarget(null);
  };

  // WhatsApp / SMS Reminder trigger
  const handleSendReminder = (channel) => {
    if (!reminderModalCustomer) return;
    const metrics = getCustomerMetrics(reminderModalCustomer.id);
    const amount = formatCurrency(metrics.totalDue);
    const message = `Hello ${reminderModalCustomer.name}, your pending payment of ${amount} is due at Vyaparix Enterprise. Please clear your outstanding balance. Thank you!`;

    // Record in Redux
    dispatch(
      recordReminder({
        customerId: reminderModalCustomer.id,
        customerName: reminderModalCustomer.name,
        phone: reminderModalCustomer.phone,
        channel,
        amountDue: metrics.totalDue,
        message,
      })
    );

    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Sent ${channel} Payment Reminder`,
        details: `Sent ${channel} reminder to ${reminderModalCustomer.name} (${reminderModalCustomer.phone}) for ${amount}`,
        type: 'reminder',
      })
    );

    if (channel === 'WhatsApp') {
      const cleanPhone = reminderModalCustomer.phone.replace(/\D/g, '');
      const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(message)}`;
      window.open(waUrl, '_blank');
    } else {
      // Simulate SMS
      setNotificationMsg(`SMS reminder sent successfully to ${reminderModalCustomer.name} (${reminderModalCustomer.phone})!`);
      setTimeout(() => setNotificationMsg(''), 4500);
    }

    setReminderModalCustomer(null);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notificationMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-semibold flex items-center justify-between animate-in slide-in-from-top">
          <span>{notificationMsg}</span>
          <button onClick={() => setNotificationMsg('')} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {isWholesalePage ? 'Wholesale Customers' : 'Retail Customers'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isWholesalePage
              ? 'Manage wholesale dealers, B2B credit limits & ledgers'
              : 'Manage retail buyers, purchase history & payment reminders'}
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={() => {
            resetForm();
            setIsAddModalOpen(true);
          }}
        >
          Add Customer
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="text-xs font-semibold text-slate-500 px-3 py-1 bg-slate-50 rounded-lg border border-slate-200">
          {filteredCustomers.length} {isWholesalePage ? 'Wholesale' : 'Retail'} Customer{filteredCustomers.length === 1 ? '' : 's'}
        </div>
      </div>

      {/* Customer Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll-compact">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Customer Name & Phone</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Address / City</th>
                <th className="py-3 px-4 text-right">Total Sales</th>
                <th className="py-3 px-4 text-right">Total Paid</th>
                <th className="py-3 px-4 text-right">Pending Amount</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-slate-400">
                    No customers found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((cust) => {
                  const metrics = getCustomerMetrics(cust.id);
                  const hasPending = metrics.totalDue > 0;

                  return (
                    <tr key={cust.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                            {cust.name.slice(0, 1)}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{cust.name}</p>
                            <p className="text-[11px] text-slate-500">{formatPhone(cust.phone)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge size="xs">{normalizeCustomerType(cust.customerType)}</Badge>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-700 truncate max-w-[200px]">{cust.address || '-'}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800">
                        {formatCurrency(metrics.totalSales, false)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-emerald-600">
                        {formatCurrency(metrics.totalPaid, false)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`font-bold ${hasPending ? 'text-rose-600' : 'text-slate-500'}`}>
                          {formatCurrency(metrics.totalDue, false)}
                        </span>
                        {cust.creditLimit > 0 && (
                          <p className="text-[10px] text-slate-400">Limit: ₹{cust.creditLimit/1000}k</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Send Reminder button */}
                          <button
                            title="Send WhatsApp or SMS Payment Reminder"
                            onClick={() => setReminderModalCustomer(cust)}
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              hasPending
                                ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                                : 'text-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {/* View details / Purchase History */}
                          {canViewHistory && (
                            <button
                              title="View Customer Purchase & Ledger History"
                              onClick={() => {
                                setHistoryTab('items');
                                setViewingCustomer(cust);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Edit */}
                          <button
                            title="Edit Customer"
                            onClick={() => {
                              setEditingCustomer(cust);
                              setFormData({
                                name: cust.name,
                                phone: cust.phone,
                                email: cust.email || '',
                                address: cust.address || '',
                                customerType: normalizeCustomerType(cust.customerType),
                                openingBalance: cust.openingBalance || '',
                                creditLimit: cust.creditLimit || '50000',
                                notes: cust.notes || '',
                              });
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            title="Delete Customer"
                            onClick={() => handleDelete(cust)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add / Edit Customer Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          resetForm();
        }}
        title={editingCustomer ? 'Edit Customer' : 'Add New Customer'}
        subtitle="Record party contact details, billing address, and credit terms"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setIsAddModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleSaveCustomer}>
              {editingCustomer ? 'Save Changes' : 'Create Customer'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Customer / Firm Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ramesh Patel (Ahmedabad Traders)"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="10 digit Indian number"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                placeholder="customer@gmail.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Customer Category</label>
              <select
                value={formData.customerType}
                onChange={(e) => setFormData({ ...formData, customerType: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              >
                <option value="Retail">Retail</option>
                <option value="Wholesale">Wholesale</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Credit Limit (₹)</label>
              <input
                type="number"
                placeholder="50000"
                value={formData.creditLimit}
                onChange={(e) => setFormData({ ...formData, creditLimit: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Opening Balance (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={formData.openingBalance}
                onChange={(e) => setFormData({ ...formData, openingBalance: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
              <span className="text-[10px] text-slate-400">Positive value means customer owes you money</span>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Billing & Shipping Address</label>
              <textarea
                rows="2"
                placeholder="Shop number, Street, City, State, PIN"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Internal Notes</label>
              <input
                type="text"
                placeholder="Payment terms, contact person, or discount agreement"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Reminder Modal (WhatsApp / SMS) */}
      <Modal
        isOpen={Boolean(reminderModalCustomer)}
        onClose={() => setReminderModalCustomer(null)}
        title="Send Payment Reminder"
        subtitle={`Remind ${reminderModalCustomer?.name} about due balance`}
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] text-slate-400">Demo mode: WhatsApp opens wa.me link directly</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setReminderModalCustomer(null)}>
                Cancel
              </Button>
              <Button
                variant="outline"
                icon={Mail}
                onClick={() => handleSendReminder('SMS')}
              >
                Simulate SMS
              </Button>
              <Button
                variant="success"
                icon={MessageSquare}
                onClick={() => handleSendReminder('WhatsApp')}
              >
                Send via WhatsApp
              </Button>
            </div>
          </div>
        }
      >
        {reminderModalCustomer && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between">
              <div>
                <p className="font-semibold text-amber-900">{reminderModalCustomer.name}</p>
                <p className="text-[11px] text-amber-700">Phone: {formatPhone(reminderModalCustomer.phone)}</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-amber-700">Pending Dues</span>
                <p className="text-lg font-extrabold text-rose-600">
                  {formatCurrency(getCustomerMetrics(reminderModalCustomer.id).totalDue)}
                </p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Prefilled Reminder Message</label>
              <div className="p-3 bg-slate-100 rounded-lg text-slate-700 text-xs border border-slate-200 italic font-sans leading-relaxed">
                "Hello {reminderModalCustomer.name}, your pending payment of{' '}
                <strong>{formatCurrency(getCustomerMetrics(reminderModalCustomer.id).totalDue)}</strong> is due at Vyaparix
                Enterprise. Please clear your outstanding balance. Thank you!"
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-500">
              💡 <strong>Vyapar Workflow:</strong> Clicking "Send via WhatsApp" will open a direct WhatsApp chat on{' '}
              <code className="text-indigo-600">wa.me/91{reminderModalCustomer.phone}</code> with the prefilled message so
              you can dispatch it in one click!
            </div>
          </div>
        )}
      </Modal>

      {/* View Customer Purchase & Ledger History Modal */}
      <Modal
        isOpen={Boolean(viewingCustomer)}
        onClose={() => setViewingCustomer(null)}
        title={viewingCustomer?.name}
        subtitle={`Customer History & Ledger • ${viewingCustomer?.customerType || 'Customer'} (${formatPhone(viewingCustomer?.phone || '')})`}
        maxWidth="max-w-4xl"
        footer={
          <Button variant="secondary" onClick={() => setViewingCustomer(null)}>
            Close History
          </Button>
        }
      >
        {viewingCustomer && (() => {
          const isShopScoped = (sId) => activeShopId === 'all' || sId === activeShopId;
          const custInvoices = invoices.filter(
            (inv) =>
              inv.status !== 'Cancelled' &&
              isShopScoped(inv.shopId) &&
              (inv.customerId === viewingCustomer.id ||
                (viewingCustomer.phone && inv.customerPhone === viewingCustomer.phone))
          );
          const purchasedItemRows = custInvoices.flatMap((inv) =>
            (inv.items || []).map((line, idx) => ({
              key: `${inv.id}-${idx}`,
              invoiceNumber: inv.invoiceNumber,
              date: inv.invoiceDate,
              time: inv.invoiceTime || '',
              itemName: line.itemName,
              barcode: line.barcode || line.sku || '—',
              quantity: line.quantity,
              unit: line.unit || 'Pcs',
              salePrice: line.salePrice,
              total: line.total,
            }))
          );
          const custPayments = payments.filter(
            (p) =>
              isShopScoped(p.shopId) &&
              (p.type === 'Payment In' || p.type === 'IN') &&
              (p.partyId === viewingCustomer.id || p.partyName === viewingCustomer.name)
          );
          const metrics = getCustomerMetrics(viewingCustomer.id);

          return (
            <div className="space-y-4 text-xs">
              {/* Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-400 text-[10px] uppercase font-bold">Total Purchased</span>
                  <p className="text-base font-bold text-slate-900 mt-1">{formatCurrency(metrics.totalSales)}</p>
                </div>
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <span className="text-emerald-700 text-[10px] uppercase font-bold">Total Paid</span>
                  <p className="text-base font-bold text-emerald-800 mt-1">{formatCurrency(metrics.totalPaid)}</p>
                </div>
                <div className="p-3 bg-rose-50 rounded-lg border border-rose-200">
                  <span className="text-rose-700 text-[10px] uppercase font-bold">Pending Due</span>
                  <p className="text-base font-bold text-rose-700 mt-1">{formatCurrency(metrics.totalDue)}</p>
                </div>
                <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                  <span className="text-indigo-700 text-[10px] uppercase font-bold">Items Bought</span>
                  <p className="text-base font-bold text-indigo-800 mt-1">
                    {purchasedItemRows.length} items • {custInvoices.length} bills
                  </p>
                </div>
              </div>

              {/* History Section Switcher */}
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                {[
                  { id: 'items', label: `Purchased Items (${purchasedItemRows.length})`, icon: Package },
                  { id: 'invoices', label: `Invoices (${custInvoices.length})`, icon: FileText },
                  { id: 'payments', label: `Payments & Reminders (${custPayments.length})`, icon: CreditCard },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHistoryTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      historyTab === t.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <t.icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              {/* Tab 1: Purchased Items History ("Kisne kya kharida, kab kharida") */}
              {historyTab === 'items' && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5">Date &amp; Time</th>
                        <th className="p-2.5">Invoice #</th>
                        <th className="p-2.5">Item / Product</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Rate (₹)</th>
                        <th className="p-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {purchasedItemRows.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="p-6 text-center text-slate-400">
                            No items purchased in selected branch.
                          </td>
                        </tr>
                      ) : (
                        purchasedItemRows.map((row) => (
                          <tr key={row.key} className="hover:bg-slate-50">
                            <td className="p-2.5 whitespace-nowrap text-slate-600">
                              <span className="font-medium text-slate-800">{formatDate(row.date)}</span>
                              {row.time && <span className="block text-[10px] text-slate-400">{row.time}</span>}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-indigo-700">{row.invoiceNumber}</td>
                            <td className="p-2.5">
                              <p className="font-semibold text-slate-900">{row.itemName}</p>
                              <p className="text-[10px] font-mono text-slate-400">{row.barcode}</p>
                            </td>
                            <td className="p-2.5 text-center font-bold">
                              {row.quantity} {row.unit}
                            </td>
                            <td className="p-2.5 text-right">{formatCurrency(row.salePrice)}</td>
                            <td className="p-2.5 text-right font-bold text-slate-900">{formatCurrency(row.total)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 2: Invoices History */}
              {historyTab === 'invoices' && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5">Invoice #</th>
                        <th className="p-2.5">Date &amp; Time</th>
                        <th className="p-2.5 text-right">Grand Total</th>
                        <th className="p-2.5 text-right">Paid</th>
                        <th className="p-2.5 text-right">Pending</th>
                        <th className="p-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {custInvoices.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="p-6 text-center text-slate-400">No invoices generated.</td>
                        </tr>
                      ) : (
                        custInvoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="p-2.5 font-mono font-bold text-slate-800">{inv.invoiceNumber}</td>
                            <td className="p-2.5 text-slate-500">
                              {formatDate(inv.invoiceDate)} {inv.invoiceTime ? `• ${inv.invoiceTime}` : ''}
                            </td>
                            <td className="p-2.5 text-right font-bold">{formatCurrency(inv.grandTotal)}</td>
                            <td className="p-2.5 text-right text-emerald-600 font-semibold">{formatCurrency(inv.paidAmount)}</td>
                            <td className="p-2.5 text-right text-rose-600 font-semibold">{formatCurrency(inv.pendingAmount)}</td>
                            <td className="p-2.5 text-center">
                              <Badge size="xs">{inv.paymentStatus}</Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 3: Payments & Reminders */}
              {historyTab === 'payments' && (
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="p-2.5">Receipt #</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Method</th>
                          <th className="p-2.5">Reference &amp; Notes</th>
                          <th className="p-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {custPayments.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="p-5 text-center text-slate-400">No direct Payment In vouchers recorded.</td>
                          </tr>
                        ) : (
                          custPayments.map((p) => (
                            <tr key={p.id}>
                              <td className="p-2.5 font-mono font-bold text-slate-800">{p.receiptNo || p.voucherNumber}</td>
                              <td className="p-2.5 text-slate-500">{formatDate(p.date)}</td>
                              <td className="p-2.5">{p.paymentMethod || p.method}</td>
                              <td className="p-2.5 text-slate-600">{p.reference || p.notes || '—'}</td>
                              <td className="p-2.5 text-right font-bold text-emerald-700">{formatCurrency(p.amount)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-2">Sent Payment Reminders</h4>
                    {reminderHistory.filter((r) => r.customerId === viewingCustomer.id).length === 0 ? (
                      <p className="text-slate-400 italic">No reminders sent yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {reminderHistory
                          .filter((r) => r.customerId === viewingCustomer.id)
                          .map((rem) => (
                            <div key={rem.id} className="p-2 bg-slate-50 border border-slate-200 rounded-md flex justify-between items-center text-[11px]">
                              <div>
                                <span className="font-bold text-indigo-600">[{rem.channel}]</span>{' '}
                                <span>{rem.message}</span>
                              </div>
                              <span className="text-slate-400 shrink-0 ml-2">{formatDate(rem.sentAt)}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteCustomer}
        title="Delete Customer"
        message={`Are you sure you want to delete customer "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
};
