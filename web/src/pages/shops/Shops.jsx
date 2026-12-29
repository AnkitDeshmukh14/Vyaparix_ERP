import React, { useState } from 'react';
import { Building2, Plus, Edit2, CheckCircle, MapPin, Phone, Mail, FileText } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllShops,
  selectActiveShopId,
  setActiveShop,
  addShop,
  updateShop,
} from '../../features/shops/shopSlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllInvoices } from '../../features/sales/salesSlice';
import { selectAllPurchaseBills } from '../../features/purchases/purchaseSlice';
import { formatCurrency } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';

export const Shops = () => {
  const dispatch = useAppDispatch();
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const items = useAppSelector(selectAllItems);
  const invoices = useAppSelector(selectAllInvoices);
  const purchases = useAppSelector(selectAllPurchaseBills);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShop, setEditingShop] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    address: '',
    phone: '',
    email: '',
    city: '',
    openingCash: '25000',
    openingBank: '100000',
    openingUpi: '30000',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      address: '',
      phone: '',
      email: '',
      city: '',
      openingCash: '25000',
      openingBank: '100000',
      openingUpi: '30000',
    });
    setEditingShop(null);
  };

  const getShopStats = (shopId) => {
    const shopInvoices = invoices.filter((i) => i.shopId === shopId && i.status !== 'Cancelled');
    const totalSales = shopInvoices.reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);

    const shopPurchases = purchases.filter((p) => p.shopId === shopId && p.status !== 'Cancelled');
    const totalPurchases = shopPurchases.reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);

    let stockCount = 0;
    let stockValue = 0;
    items.forEach((item) => {
      const q = Number(item.stockByShop?.[shopId] || 0);
      stockCount += q;
      stockValue += q * (Number(item.purchasePrice) || 0);
    });

    return { totalSales, totalPurchases, stockCount, stockValue };
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) return;

    if (editingShop) {
      dispatch(
        updateShop({
          id: editingShop.id,
          ...formData,
          openingCash: Number(formData.openingCash) || 0,
          openingBank: Number(formData.openingBank) || 0,
          openingUpi: Number(formData.openingUpi) || 0,
        })
      );
    } else {
      dispatch(
        addShop({
          ...formData,
          openingCash: Number(formData.openingCash) || 0,
          openingBank: Number(formData.openingBank) || 0,
          openingUpi: Number(formData.openingUpi) || 0,
        })
      );
    }

    setIsModalOpen(false);
    resetForm();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Shops & Branch Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure multi-location warehouses, billing branches, and individual shop accounts
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
        >
          Add New Branch
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {shops.map((shop) => {
          const stats = getShopStats(shop.id);
          const isActive = activeShopId === shop.id;

          return (
            <div
              key={shop.id}
              className={`bg-white rounded-xl border p-5 shadow-2xs space-y-4 transition-all ${
                isActive ? 'border-indigo-600 ring-2 ring-indigo-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-base">{shop.name}</h3>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                      {shop.code}
                    </span>
                    {isActive && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Active Branch
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {shop.address}
                  </p>
                </div>

                <button
                  onClick={() => {
                    setEditingShop(shop);
                    setFormData({
                      name: shop.name,
                      code: shop.code,
                      address: shop.address,
                      phone: shop.phone,
                      email: shop.email,
                      city: shop.city || '',
                      openingCash: (shop.openingCash || 0).toString(),
                      openingBank: (shop.openingBank || 0).toString(),
                      openingUpi: (shop.openingUpi || 0).toString(),
                    });
                    setIsModalOpen(true);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-xs">
                <div className="p-2 bg-slate-50 rounded-lg">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Total Sales</span>
                  <p className="font-bold text-slate-900 mt-0.5">{formatCurrency(stats.totalSales, false)}</p>
                </div>
                <div className="p-2 bg-slate-50 rounded-lg">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Inward Procured</span>
                  <p className="font-bold text-slate-900 mt-0.5">{formatCurrency(stats.totalPurchases, false)}</p>
                </div>
                <div className="p-2 bg-slate-50 rounded-lg">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Stock In Hand</span>
                  <p className="font-bold text-indigo-700 mt-0.5">{stats.stockCount} units</p>
                </div>
                <div className="p-2 bg-slate-50 rounded-lg">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Stock Valuation</span>
                  <p className="font-bold text-slate-900 mt-0.5">{formatCurrency(stats.stockValue, false)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">Branch Code: <strong className="font-mono text-slate-700">{shop.code}</strong></span>
                {!isActive ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => dispatch(setActiveShop(shop.id))}
                  >
                    Switch to this Shop
                  </Button>
                ) : (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle className="w-4 h-4" /> Active Context
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          resetForm();
        }}
        title={editingShop ? 'Edit Shop Information' : 'Add New Branch / Shop'}
        maxWidth="max-w-xl"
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
              {editingShop ? 'Save Branch' : 'Create Branch'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Branch Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Pune Tech Hub Branch"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Branch Code *</label>
              <input
                type="text"
                required
                placeholder="e.g. PUN-02"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                placeholder="Branch contact"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">City / Region</label>
              <input
                type="text"
                placeholder="e.g. Pune"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Full Address</label>
            <textarea
              rows="2"
              placeholder="Shop address, street, city and pin code"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
