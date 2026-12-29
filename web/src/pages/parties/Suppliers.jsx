import React, { useState } from 'react';
import {
  Truck,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Edit2,
  Trash2,
  Eye,
  Package,
  FileText,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllSuppliers,
  addSupplier,
  updateSupplier,
  deleteSupplier,
} from '../../features/suppliers/supplierSlice';
import { selectAllPurchaseBills } from '../../features/purchases/purchaseSlice';
import { selectAllPayments } from '../../features/payments/paymentSlice';
import { selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { hasPermission } from '../../utils/permissionUtils';
import { formatCurrency, formatDate, formatPhone } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { toast } from 'sonner';

export const Suppliers = () => {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector(selectCurrentUser);
  const activeShopId = useAppSelector(selectActiveShopId);
  const suppliers = useAppSelector(selectAllSuppliers);
  const purchases = useAppSelector(selectAllPurchaseBills);
  const payments = useAppSelector(selectAllPayments);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const canViewHistory = hasPermission(currentUser, 'view_supplier_history', rolesPermissions);

  const [search, setSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [viewingSupplier, setViewingSupplier] = useState(null);
  const [historyTab, setHistoryTab] = useState('items');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    openingBalance: '',
    paymentTerms: '30 Days Net',
    notes: '',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      address: '',
      openingBalance: '',
      paymentTerms: '30 Days Net',
      notes: '',
    });
    setEditingSupplier(null);
  };

  const getSupplierMetrics = (supplierId) => {
    const suppBills = purchases.filter(
      (p) =>
        p.supplierId === supplierId &&
        p.status !== 'Cancelled' &&
        (activeShopId === 'all' || p.shopId === activeShopId)
    );
    const totalPurchases = suppBills.reduce((sum, b) => sum + Number(b.grandTotal || 0), 0);
    const billPending = suppBills.reduce((sum, b) => sum + Number(b.pendingAmount || 0), 0);

    const supp = suppliers.find((s) => s.id === supplierId);
    const openingBal = Math.max(0, Number(supp?.openingBalance || 0));

    const totalDueToSupplier = openingBal + billPending;

    const suppPayments = payments.filter(
      (p) =>
        p.partyId === supplierId &&
        (p.type === 'Payment Out' || p.type === 'OUT') &&
        (activeShopId === 'all' || p.shopId === activeShopId)
    );
    const totalPaid = suppPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0) + (totalPurchases - billPending);

    return {
      totalPurchases,
      totalDueToSupplier,
      totalPaid,
      billCount: suppBills.length,
    };
  };

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search)
  );

  const handleSaveSupplier = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) {
      toast.error('Please fill supplier name and contact number.');
      return;
    }

    const safeOpening = Math.max(0, Number(formData.openingBalance) || 0);

    if (editingSupplier) {
      dispatch(
        updateSupplier({
          id: editingSupplier.id,
          ...formData,
          openingBalance: safeOpening,
        })
      );
      toast.success(`Updated supplier ${formData.name}`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Updated Supplier ${formData.name}`,
          details: `Supplier details updated for ${formData.name}`,
          type: 'supplier',
        })
      );
    } else {
      dispatch(
        addSupplier({
          ...formData,
          openingBalance: safeOpening,
        })
      );
      toast.success(`Added supplier ${formData.name}`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Added Supplier ${formData.name}`,
          details: `New vendor profile registered with opening balance ₹${safeOpening}`,
          type: 'supplier',
        })
      );
    }

    setIsAddModalOpen(false);
    resetForm();
  };

  const handleDelete = (supplier) => {
    setDeleteTarget(supplier);
  };

  const confirmDeleteSupplier = () => {
    if (!deleteTarget) return;
    dispatch(deleteSupplier(deleteTarget.id));
    toast.success(`Deleted supplier ${deleteTarget.name}`);
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Deleted Supplier ${deleteTarget.name}`,
        details: `Supplier profile removed from master records`,
        type: 'supplier',
      })
    );
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Vendors & Suppliers</h1>
          <p className="text-xs text-slate-500 mt-0.5">Manage distributor terms, bills payable, and purchase histories</p>
        </div>
        <Button
          icon={Plus}
          onClick={() => {
            resetForm();
            setIsAddModalOpen(true);
          }}
        >
          Add Supplier
        </Button>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search suppliers by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Supplier Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Supplier Firm Name</th>
                <th className="py-3 px-4">Contact & Phone</th>
                <th className="py-3 px-4">Address / City</th>
                <th className="py-3 px-4">Terms</th>
                <th className="py-3 px-4 text-right">Total Purchases</th>
                <th className="py-3 px-4 text-right">Payable Balance</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-slate-400">
                    No suppliers found matching your query.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((supp) => {
                  const metrics = getSupplierMetrics(supp.id);
                  const hasPayable = metrics.totalDueToSupplier > 0;

                  return (
                    <tr key={supp.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-sky-50 text-sky-700 flex items-center justify-center font-bold text-xs">
                            {supp.name.slice(0, 1)}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{supp.name}</p>
                            <p className="text-[10px] text-slate-400">{supp.email || '-'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{formatPhone(supp.phone)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-700 truncate max-w-[200px]">{supp.address}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                          {supp.paymentTerms || '30 Days Net'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800">
                        {formatCurrency(metrics.totalPurchases, false)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`font-bold ${hasPayable ? 'text-rose-600' : 'text-slate-500'}`}>
                          {formatCurrency(metrics.totalDueToSupplier, false)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {canViewHistory && (
                            <button
                              title="View Supplier Supply & Payment History"
                              onClick={() => {
                                setHistoryTab('items');
                                setViewingSupplier(supp);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            title="Edit Supplier"
                            onClick={() => {
                              setEditingSupplier(supp);
                              setFormData({
                                name: supp.name,
                                phone: supp.phone,
                                email: supp.email || '',
                                address: supp.address || '',
                                openingBalance: supp.openingBalance || '',
                                paymentTerms: supp.paymentTerms || '30 Days Net',
                                notes: supp.notes || '',
                              });
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Delete Supplier"
                            onClick={() => handleDelete(supp)}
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

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          resetForm();
        }}
        title={editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
        subtitle="Register master supplier details for inward purchase bills"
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
            <Button onClick={handleSaveSupplier}>
              {editingSupplier ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Supplier Firm Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Apex Global Distribution"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Contact Phone <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="10 digit number"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                placeholder="vendor@company.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Terms</label>
              <input
                type="text"
                placeholder="e.g. 30 Days Net, 15 Days Net, Immediate"
                value={formData.paymentTerms}
                onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Opening Payable Balance (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={formData.openingBalance}
                onChange={(e) => setFormData({ ...formData, openingBalance: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Warehouse / Office Address</label>
              <textarea
                rows="2"
                placeholder="Industrial area, city, PIN"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* View Supplier Supply & Ledger History Modal */}
      <Modal
        isOpen={Boolean(viewingSupplier)}
        onClose={() => setViewingSupplier(null)}
        title={viewingSupplier?.name}
        subtitle={`Supplier Supply History & Ledger • Terms: ${viewingSupplier?.paymentTerms || 'Net'}`}
        maxWidth="max-w-4xl"
        footer={
          <Button variant="secondary" onClick={() => setViewingSupplier(null)}>
            Close History
          </Button>
        }
      >
        {viewingSupplier && (() => {
          const isShopScoped = (sId) => activeShopId === 'all' || sId === activeShopId;
          const suppBills = purchases.filter(
            (p) =>
              p.status !== 'Cancelled' &&
              isShopScoped(p.shopId) &&
              (p.supplierId === viewingSupplier.id ||
                p.supplierName?.toLowerCase() === viewingSupplier.name?.toLowerCase())
          );
          const suppliedItemRows = suppBills.flatMap((bill) =>
            (bill.items || []).map((line, idx) => ({
              key: `${bill.id}-${idx}`,
              billNumber: bill.billNumber,
              date: bill.billDate,
              time: bill.billTime || '',
              itemName: line.itemName,
              quantity: line.quantity,
              purchasePrice: line.purchasePrice,
              total: line.total || Number(line.quantity || 0) * Number(line.purchasePrice || 0),
            }))
          );
          const suppPayments = payments.filter(
            (p) =>
              isShopScoped(p.shopId) &&
              (p.type === 'Payment Out' || p.type === 'OUT') &&
              (p.partyId === viewingSupplier.id || p.partyName === viewingSupplier.name)
          );
          const metrics = getSupplierMetrics(viewingSupplier.id);

          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Total Supplied</span>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{formatCurrency(metrics.totalPurchases)}</p>
                </div>
                <div>
                  <span className="text-emerald-700 uppercase text-[10px] font-bold">Total Paid</span>
                  <p className="text-base font-bold text-emerald-700 mt-0.5">{formatCurrency(metrics.totalPaid)}</p>
                </div>
                <div>
                  <span className="text-rose-700 uppercase text-[10px] font-bold">Payable Dues</span>
                  <p className="text-base font-bold text-rose-600 mt-0.5">{formatCurrency(metrics.totalDueToSupplier)}</p>
                </div>
                <div>
                  <span className="text-indigo-700 uppercase text-[10px] font-bold">Items / Bills</span>
                  <p className="text-base font-bold text-indigo-700 mt-0.5">
                    {suppliedItemRows.length} items • {suppBills.length} bills
                  </p>
                </div>
              </div>

              {/* History Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                {[
                  { id: 'items', label: `Supplied Items (${suppliedItemRows.length})`, icon: Package },
                  { id: 'bills', label: `Purchase Bills (${suppBills.length})`, icon: FileText },
                  { id: 'payments', label: `Payments Made (${suppPayments.length})`, icon: CreditCard },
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

              {historyTab === 'items' && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5">Date &amp; Time</th>
                        <th className="p-2.5">Bill #</th>
                        <th className="p-2.5">Supplied Product</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Purchase Rate</th>
                        <th className="p-2.5 text-right">Total Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {suppliedItemRows.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="p-6 text-center text-slate-400">
                            No items purchased from this supplier in selected branch.
                          </td>
                        </tr>
                      ) : (
                        suppliedItemRows.map((row) => (
                          <tr key={row.key} className="hover:bg-slate-50">
                            <td className="p-2.5 whitespace-nowrap text-slate-600">
                              <span className="font-medium text-slate-800">{formatDate(row.date)}</span>
                              {row.time && <span className="block text-[10px] text-slate-400">{row.time}</span>}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-indigo-700">{row.billNumber}</td>
                            <td className="p-2.5 font-semibold text-slate-900">{row.itemName}</td>
                            <td className="p-2.5 text-center font-bold">{row.quantity}</td>
                            <td className="p-2.5 text-right">{formatCurrency(row.purchasePrice)}</td>
                            <td className="p-2.5 text-right font-bold text-slate-900">{formatCurrency(row.total)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {historyTab === 'bills' && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5">Bill Number</th>
                        <th className="p-2.5">Date &amp; Time</th>
                        <th className="p-2.5">Method</th>
                        <th className="p-2.5 text-right">Grand Total</th>
                        <th className="p-2.5 text-right">Paid</th>
                        <th className="p-2.5 text-right">Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {suppBills.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="p-6 text-center text-slate-400">No purchase bills found.</td>
                        </tr>
                      ) : (
                        suppBills.map((p) => (
                          <tr key={p.id}>
                            <td className="p-2.5 font-mono font-bold text-slate-800">{p.billNumber}</td>
                            <td className="p-2.5 text-slate-500">
                              {formatDate(p.billDate)} {p.billTime ? `• ${p.billTime}` : ''}
                            </td>
                            <td className="p-2.5">{p.paymentMethod}</td>
                            <td className="p-2.5 text-right font-bold">{formatCurrency(p.grandTotal)}</td>
                            <td className="p-2.5 text-right text-emerald-600 font-semibold">{formatCurrency(p.paidAmount)}</td>
                            <td className="p-2.5 text-right text-rose-600 font-semibold">{formatCurrency(p.pendingAmount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {historyTab === 'payments' && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5">Voucher #</th>
                        <th className="p-2.5">Date</th>
                        <th className="p-2.5">Method</th>
                        <th className="p-2.5">Reference &amp; Notes</th>
                        <th className="p-2.5 text-right">Amount Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {suppPayments.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="p-6 text-center text-slate-400">No direct Payment Out vouchers recorded.</td>
                        </tr>
                      ) : (
                        suppPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="p-2.5 font-mono font-bold text-slate-800">{p.receiptNo || p.voucherNumber}</td>
                            <td className="p-2.5 text-slate-500">{formatDate(p.date)}</td>
                            <td className="p-2.5">{p.paymentMethod || p.method}</td>
                            <td className="p-2.5 text-slate-600">{p.reference || p.notes || '—'}</td>
                            <td className="p-2.5 text-right font-bold text-rose-600">{formatCurrency(p.amount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteSupplier}
        title="Delete Supplier"
        message={`Are you sure you want to delete supplier "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
};
