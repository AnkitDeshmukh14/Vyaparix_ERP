import React, { useState } from 'react';
import { Receipt, Plus, Search, Trash2, Edit2, TrendingDown, DollarSign } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllExpenses,
  selectExpenseCategories,
  addExpense,
  updateExpense,
  deleteExpense,
  addExpenseCategory,
} from '../../features/expenses/expenseSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { toast } from 'sonner';

export const Expenses = () => {
  const dispatch = useAppDispatch();
  const expenses = useAppSelector(selectAllExpenses);
  const rawCategories = useAppSelector(selectExpenseCategories);
  const categories = Array.isArray(rawCategories) && rawCategories.length > 0 ? rawCategories : ['Shop Rent & Maintenance'];
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const defaultShop = activeShopId === 'all' ? (shops[0]?.id || '') : activeShopId;

  const [formData, setFormData] = useState({
    category: categories[0] || 'Shop Rent & Maintenance',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    paymentMethod: 'Bank Transfer',
    shopId: defaultShop,
    description: '',
  });

  const resetForm = () => {
    setFormData({
      category: categories[0] || 'Shop Rent & Maintenance',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      paymentMethod: 'Bank Transfer',
      shopId: defaultShop,
      description: '',
    });
    setEditingExpense(null);
  };

  const filteredExpenses = expenses.filter((e) => {
    const matchesShop = activeShopId === 'all' || e.shopId === activeShopId;
    const matchesCat = selectedCat === 'All' || e.category === selectedCat;
    const matchesSearch =
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      e.category.toLowerCase().includes(search.toLowerCase()) ||
      e.expenseNumber.toLowerCase().includes(search.toLowerCase());
    return matchesShop && matchesCat && matchesSearch;
  });

  const totalExpenseAmount = filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalCashExpense = filteredExpenses.filter((e) => !e.isOnline).reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalOnlineExpense = filteredExpenses.filter((e) => e.isOnline).reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const handleSave = (e) => {
    e.preventDefault();
    if (!formData.amount || !formData.category.trim()) {
      toast.error('Please fill expense category and amount.');
      return;
    }

    const amt = Math.max(0, Number(formData.amount) || 0);
    if (!categories.includes(formData.category.trim())) {
      dispatch(addExpenseCategory(formData.category.trim()));
    }

    if (editingExpense) {
      dispatch(
        updateExpense({
          id: editingExpense.id,
          ...formData,
          category: formData.category.trim(),
          amount: amt,
        })
      );
      toast.success('Expense updated!');
    } else {
      dispatch(
        addExpense({
          ...formData,
          category: formData.category.trim(),
          amount: amt,
        })
      );
      toast.success('Expense recorded!');
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Recorded Expense of ${formatCurrency(amt)}`,
          details: `${formData.category}: ${formData.description || 'Operating expense'}`,
          type: 'expense',
        })
      );
    }

    setIsModalOpen(false);
    resetForm();
  };

  const handleDelete = (exp) => {
    setDeleteTarget(exp);
  };

  const confirmDeleteExpense = () => {
    if (!deleteTarget) return;
    dispatch(deleteExpense(deleteTarget.id));
    toast.success(`Deleted ${deleteTarget.expenseNumber}`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Operating Expenses</h1>
          <p className="text-xs text-slate-500 mt-0.5">Track rent, staff expenses, freight, and utility payments</p>
        </div>
        <Button
          icon={Plus}
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
        >
          Add Expense
        </Button>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Total Expenses</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{formatCurrency(totalExpenseAmount, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Across all categories</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Cash Expenses</span>
          <p className="text-2xl font-extrabold text-amber-600 mt-2">{formatCurrency(totalCashExpense, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Paid out of physical cash drawer</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Online / Bank Expenses</span>
          <p className="text-2xl font-extrabold text-indigo-600 mt-2">{formatCurrency(totalOnlineExpense, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Paid via Netbanking & UPI</p>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search description, number or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value)}
          className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
        >
          <option value="All">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll-compact">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Expense #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Payment Tender</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{exp.expenseNumber}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(exp.date)}</td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{exp.category}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-[250px] truncate">{exp.description || '-'}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      exp.paymentMethod === 'Cash' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
                    }`}>
                      {exp.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {shops.find((s) => s.id === exp.shopId)?.name || 'HQ'}
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900 text-sm">
                    {formatCurrency(exp.amount)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {activeShopId !== 'all' ? (
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingExpense(exp);
                            setFormData({
                              category: exp.category,
                              amount: exp.amount.toString(),
                              date: exp.date,
                              paymentMethod: exp.paymentMethod,
                              shopId: exp.shopId,
                              description: exp.description || '',
                            });
                            setIsModalOpen(true);
                          }}
                          className="p-1 text-slate-400 hover:text-indigo-600 rounded cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(exp)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-400">Select shop</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          resetForm();
        }}
        title={editingExpense ? 'Edit Expense' : 'Record Operating Expense'}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setIsModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleSave}>
              {editingExpense ? 'Save Changes' : 'Record Expense'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Expense Category *</label>
            <SearchableCombobox
              options={categories.map((c) => ({ id: c, label: c }))}
              value={formData.category}
              inputValue={formData.category}
              onInputChange={(val) => setFormData((prev) => ({ ...prev, category: val }))}
              onSelect={(opt) => opt && setFormData((prev) => ({ ...prev, category: opt.label }))}
              allowCreate
              createPrefix="Add Category"
              placeholder="Select or type custom expense category..."
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                min="0"
                required
                placeholder="e.g. 5000"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-rose-700 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="Bank Transfer">Bank Transfer / NEFT</option>
                <option value="UPI">UPI / QR Code</option>
                <option value="Cash">Cash Counter</option>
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
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expense Date</label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description / Bill Memo</label>
            <input
              type="text"
              placeholder="e.g. Monthly internet broadband static IP bill"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteExpense}
        title="Delete Expense"
        message={`Delete expense "${deleteTarget?.expenseNumber}" of ${formatCurrency(deleteTarget?.amount || 0)}?`}
        confirmLabel="Delete"
      />
    </div>
  );
};
