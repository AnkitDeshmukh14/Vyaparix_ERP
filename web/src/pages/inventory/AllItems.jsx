import React, { useState } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  Barcode as BarcodeIcon,
  Download,
  Edit2,
  Trash2,
  Eye,
  AlertTriangle,
  History,
  Layers,
  FileSpreadsheet,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllItems,
  selectAllCategories,
  selectAllUnits,
  addItem,
  updateItem,
  deleteItem,
  addCategory,
} from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import {
  formatCurrency,
  formatDate,
  formatNumber,
  getWholesalePrice,
  getRetailPrice,
} from '../../utils/formatters';
import { downloadBarcode } from '../../utils/barcodeGenerator';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { BarcodeDisplay } from '../../components/common/BarcodeDisplay';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const AllItems = () => {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector(selectCurrentUser);
  const items = useAppSelector(selectAllItems);
  const categories = useAppSelector(selectAllCategories);
  const units = useAppSelector(selectAllUnits);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [viewingBarcodeItem, setViewingBarcodeItem] = useState(null);
  const [viewingBatchesItem, setViewingBatchesItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [modalBarcodeLookup, setModalBarcodeLookup] = useState('');
  const [matchedGlobalItem, setMatchedGlobalItem] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    barcode: '',
    categoryId: categories[0]?.id || 'cat-1',
    categoryName: categories[0]?.name || 'Displays & Folders',
    brand: '',
    unit: 'Pcs',
    mrp: '',
    salePrice: '',
    retailPrice: '',
    purchasePrice: '',
    minWholesaleQty: '5',
    minStock: '5',
    openingStock: '10',
    initialShopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
    description: '',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      sku: '',
      barcode: '',
      categoryId: categories[0]?.id || 'cat-1',
      categoryName: categories[0]?.name || 'Displays & Folders',
      brand: '',
      unit: 'Pcs',
      mrp: '',
      salePrice: '',
      retailPrice: '',
      purchasePrice: '',
      minWholesaleQty: '5',
      minStock: '5',
      openingStock: '10',
      initialShopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
      description: '',
    });
    setEditingItem(null);
    setModalBarcodeLookup('');
    setMatchedGlobalItem(null);
  };

  const handleModalBarcodeScan = (raw) => {
    const code = (raw || modalBarcodeLookup || '').trim();
    if (!code) return;
    const found = items.find((i) => i.barcode === code || i.sku.toLowerCase() === code.toLowerCase());
    if (found) {
      setMatchedGlobalItem(found);
      setFormData((prev) => ({
        ...prev,
        name: found.name,
        sku: found.sku,
        barcode: found.barcode,
        categoryId: found.categoryId || prev.categoryId,
        categoryName: found.categoryName || prev.categoryName,
        brand: found.brand || '',
        unit: found.unit || 'Pcs',
        mrp: String(found.mrp || ''),
        salePrice: String(getWholesalePrice(found)),
        retailPrice: String(getRetailPrice(found)),
        purchasePrice: String(found.purchasePrice || ''),
        minWholesaleQty: String(found.minWholesaleQty || 1),
        minStock: String(found.minStock || 5),
        description: found.description || '',
      }));
      toast.success(`Global barcode matched: ${found.name}`);
    } else {
      setMatchedGlobalItem(null);
      setFormData((prev) => ({ ...prev, barcode: code }));
      toast.info(`New barcode "${code}" assigned — fill product details below.`);
    }
  };

  // Helper for item stock in current active shop or consolidated
  const getItemStock = (item) => {
    if (activeShopId === 'all') {
      return Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0);
    }
    return Number(item.stockByShop?.[activeShopId] || 0);
  };

  // Filtered items
  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.sku.toLowerCase().includes(search.toLowerCase()) ||
      item.barcode.includes(search) ||
      item.brand.toLowerCase().includes(search.toLowerCase());
    const matchesCat = selectedCategory === 'All' || item.categoryId === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const handleSaveItem = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.salePrice) {
      toast.error('Please fill product name and wholesale price.');
      return;
    }

    const typedCatName = (formData.categoryName || '').trim();
    let cat =
      categories.find((c) => c.id === formData.categoryId) ||
      (typedCatName ? categories.find((c) => c.name.toLowerCase() === typedCatName.toLowerCase()) : null);
    if (!cat && typedCatName) {
      const newCatId = `cat-${Date.now()}`;
      cat = { id: newCatId, name: typedCatName };
      dispatch(addCategory({ id: newCatId, name: typedCatName, description: 'Added from inventory form' }));
    }
    const finalCatId = cat?.id || categories[0]?.id || '';
    const finalCatName = cat?.name || typedCatName || 'General';

    const wholesaleVal = Math.max(0, Number(formData.salePrice) || 0);
    const retailVal = Math.max(0, Number(formData.retailPrice) || Math.round(wholesaleVal * 1.15));
    const mrpVal = Math.max(0, Number(formData.mrp) || Math.round(retailVal * 1.1));
    const purchaseVal = Math.max(0, Number(formData.purchasePrice) || 0);
    const minWholesaleQtyVal = Math.max(1, Number(formData.minWholesaleQty) || 1);
    const minStockVal = Math.max(0, Number(formData.minStock) || 5);
    const openingStockVal = Math.max(0, Number(formData.openingStock) || 0);

    if (editingItem) {
      dispatch(
        updateItem({
          id: editingItem.id,
          ...formData,
          categoryId: finalCatId,
          categoryName: finalCatName,
          mrp: mrpVal,
          salePrice: wholesaleVal,
          wholesalePrice: wholesaleVal,
          retailPrice: retailVal,
          purchasePrice: purchaseVal,
          minWholesaleQty: minWholesaleQtyVal,
          minStock: minStockVal,
        })
      );
      toast.success(`Updated product "${formData.name}"`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Updated Item ${formData.name}`,
          details: `Item details and pricing updated for SKU ${formData.sku || editingItem.sku}`,
          type: 'inventory',
        })
      );
    } else {
      dispatch(
        addItem({
          ...formData,
          categoryId: finalCatId,
          categoryName: finalCatName,
          mrp: mrpVal,
          salePrice: wholesaleVal,
          wholesalePrice: wholesaleVal,
          retailPrice: retailVal,
          purchasePrice: purchaseVal,
          minWholesaleQty: minWholesaleQtyVal,
          minStock: minStockVal,
          openingStock: openingStockVal,
        })
      );
      toast.success(`Saved product "${formData.name}"`);
      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Added Product ${formData.name}`,
          details: `New inventory SKU ${formData.sku || 'SKU'} added with opening stock ${formData.openingStock || 0} ${formData.unit}`,
          type: 'inventory',
        })
      );
    }

    setIsAddModalOpen(false);
    resetForm();
  };

  const handleDelete = (item) => {
    setDeleteTarget(item);
  };

  const confirmDeleteItem = () => {
    if (!deleteTarget) return;
    dispatch(deleteItem(deleteTarget.id));
    toast.success(`Deleted "${deleteTarget.name}"`);
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Deleted Item ${deleteTarget.name}`,
        details: `Product removed from inventory master records`,
        type: 'inventory',
      })
    );
    setDeleteTarget(null);
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = ['Item Name,SKU,Barcode,Category,Unit,MRP,Wholesale Price,Retail Price,Purchase Price,Available Stock,Stock Value'];
    const rows = filteredItems.map((i) => {
      const stock = getItemStock(i);
      const val = stock * (Number(i.purchasePrice) || 0);
      return `"${i.name}","${i.sku}","${i.barcode}","${i.categoryName}","${i.unit}",${i.mrp},${getWholesalePrice(i)},${getRetailPrice(i)},${i.purchasePrice},${stock},${val}`;
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `inventory_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Items & Inventory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Full stock catalogue with MRP, Barcodes, SKU codes, and Purchase Timestamps
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" icon={FileSpreadsheet} onClick={handleExportCSV}>
            Export CSV
          </Button>
          <Button
            icon={Plus}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs"
            onClick={() => {
              resetForm();
              setIsAddModalOpen(true);
            }}
          >
            Add Item
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, SKU, or scan barcode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500 font-sans"
          />
        </div>

        {/* Categories selector */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-semibold text-slate-500 shrink-0">Category:</span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="All">All Categories ({items.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-3.5">Product & Category</th>
                <th className="py-3 px-3.5 font-mono">SKU / Barcode</th>
                <th className="py-3 px-3.5 text-right">MRP (₹)</th>
                <th className="py-3 px-3.5 text-right">Wholesale</th>
                <th className="py-3 px-3.5 text-right">Retail</th>
                <th className="py-3 px-3.5 text-right">Purchase Price</th>
                <th className="py-3 px-3.5 text-center">Available Stock</th>
                <th className="py-3 px-3.5 text-right">Stock Value</th>
                <th className="py-3 px-3.5">Batches</th>
                <th className="py-3 px-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="10" className="py-8 text-center text-slate-400">
                    No items found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const stock = getItemStock(item);
                  const isLow = stock <= (Number(item.minStock) || 5);
                  const stockValue = stock * (Number(item.purchasePrice) || 0);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-3.5 max-w-[240px]">
                        <p className="font-semibold text-slate-900 truncate" title={item.name}>
                          {item.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {item.categoryName} • <span className="font-medium text-slate-600">{item.brand}</span>
                        </p>
                      </td>
                      <td className="py-3 px-3.5 font-mono">
                        <p className="text-slate-800 font-medium">{item.sku}</p>
                        <div className="flex items-center gap-1 text-[10px] text-slate-400">
                          <span>{item.barcode}</span>
                          <button
                            title="View / Download Barcode"
                            onClick={() => setViewingBarcodeItem(item)}
                            className="text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            <BarcodeIcon className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-medium text-slate-500 line-through">
                        ₹{item.mrp}
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold text-indigo-600">
                        <div>₹{getWholesalePrice(item)}</div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          Min Qty: {item.minWholesaleQty || 1}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold text-emerald-700">
                        ₹{getRetailPrice(item)}
                      </td>
                      <td className="py-3 px-3.5 text-right text-slate-700">
                        ₹{item.purchasePrice}
                      </td>
                      <td className="py-3 px-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-xs ${
                            isLow
                              ? 'bg-rose-100 text-rose-700 animate-pulse'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3" />}
                          {stock} {item.unit}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right font-semibold text-slate-800">
                        {formatCurrency(stockValue, false)}
                      </td>
                      <td className="py-3 px-3.5">
                        <button
                          onClick={() => setViewingBatchesItem(item)}
                          className="flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          title="View Inward Purchase Batches & Timestamps"
                        >
                          <History className="w-3 h-3" />
                          <span>{item.purchaseBatches?.length || 0} batches</span>
                        </button>
                      </td>
                      <td className="py-3 px-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            title="Barcode Card"
                            onClick={() => setViewingBarcodeItem(item)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <BarcodeIcon className="w-3.5 h-3.5" />
                          </button>
                          {activeShopId !== 'all' && (
                            <>
                              <button
                                title="Edit Item"
                                onClick={() => {
                                  setEditingItem(item);
                                  setFormData({
                                    name: item.name,
                                    sku: item.sku,
                                    barcode: item.barcode,
                                    categoryId: item.categoryId,
                                    categoryName: item.categoryName,
                                    brand: item.brand,
                                    unit: item.unit,
                                    mrp: item.mrp,
                                    salePrice: getWholesalePrice(item),
                                    retailPrice: getRetailPrice(item),
                                    purchasePrice: item.purchasePrice,
                                    minWholesaleQty: item.minWholesaleQty || 1,
                                    minStock: item.minStock,
                                    openingStock: '0',
                                    initialShopId: activeShopId,
                                    description: item.description || '',
                                  });
                                  setIsAddModalOpen(true);
                                }}
                                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                title="Delete Item"
                                onClick={() => handleDelete(item)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          resetForm();
        }}
        title={editingItem ? 'Edit Product' : 'Add New Inventory Product'}
        subtitle="Configure MRP, purchase & sale rates, stock threshold and barcodes"
        maxWidth="max-w-3xl"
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
            <Button onClick={handleSaveItem}>
              {editingItem ? 'Save Product' : 'Add Product to Inventory'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveItem} className="space-y-4 text-xs">
          {/* Quick Scan to Add / Match Existing Global Item */}
          {!editingItem && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 flex items-center gap-2">
                <BarcodeIcon className="w-4 h-4 text-sky-700 shrink-0" />
                <input
                  type="text"
                  placeholder="Scan barcode here to auto-fill existing product or assign new..."
                  value={modalBarcodeLookup}
                  onChange={(e) => setModalBarcodeLookup(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleModalBarcodeScan(modalBarcodeLookup);
                    }
                  }}
                  className="flex-1 p-1.5 bg-white border border-sky-200 rounded-lg font-mono text-xs"
                />
              </div>
              <Button size="sm" variant="secondary" onClick={() => handleModalBarcodeScan(modalBarcodeLookup)}>
                Scan / Check
              </Button>
            </div>
          )}

          {matchedGlobalItem && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-xs font-semibold">
              Global item matched ({matchedGlobalItem.barcode}) — saving will add opening stock to the selected shop without duplicating the product.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Item / Product Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Samsung OLED Full Display Assembly"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <SearchableCombobox
                options={categories.map((c) => ({ id: c.id, label: c.name }))}
                value={formData.categoryId}
                inputValue={formData.categoryName}
                allowCreate
                createPrefix="Add Category"
                placeholder="Type or select category..."
                onInputChange={(val) => {
                  const matched = categories.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
                  setFormData((prev) => ({
                    ...prev,
                    categoryName: val,
                    categoryId: matched ? matched.id : '',
                  }));
                }}
                onSelect={(opt) => {
                  if (!opt) {
                    setFormData((prev) => ({ ...prev, categoryId: '', categoryName: '' }));
                    return;
                  }
                  if (opt.isNew) {
                    const newCatId = `cat-${Date.now()}`;
                    dispatch(addCategory({ id: newCatId, name: opt.label, description: 'Added from inventory form' }));
                    setFormData((prev) => ({ ...prev, categoryId: newCatId, categoryName: opt.label }));
                    toast.success(`Category "${opt.label}" created`);
                    return;
                  }
                  setFormData((prev) => ({ ...prev, categoryId: opt.id, categoryName: opt.label }));
                }}
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Item Code / SKU</label>
              <input
                type="text"
                placeholder="DISP-SAM-S24"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Barcode (EAN-13 / Code128)</label>
              <input
                type="text"
                placeholder="Scan or leave blank to auto-generate"
                value={formData.barcode}
                onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Brand</label>
              <input
                type="text"
                placeholder="e.g. Samsung, VoltCraft, Apple"
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Unit of Measure</label>
              <select
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.shortName}>
                    {u.name} ({u.shortName})
                  </option>
                ))}
              </select>
            </div>

            {/* Pricing Section (MRP, Wholesale Price, Retail Price, Purchase Price) */}
            <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100 sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  MRP (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 3800"
                  value={formData.mrp}
                  onChange={(e) => setFormData({ ...formData, mrp: e.target.value.replace('-', '') })}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-600 font-bold"
                />
                <span className="text-[10px] text-indigo-700">Printed box MRP</span>
              </div>

              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  Wholesale Price (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="e.g. 2450"
                  value={formData.salePrice}
                  onChange={(e) => setFormData({ ...formData, salePrice: e.target.value.replace('-', '') })}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-600 font-bold text-indigo-600"
                />
                <span className="text-[10px] text-indigo-700">B2B / Bulk rate</span>
              </div>

              <div>
                <label className="block font-bold text-emerald-950 mb-1">
                  Retail Price (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="e.g. 3200"
                  value={formData.retailPrice}
                  onChange={(e) => setFormData({ ...formData, retailPrice: e.target.value.replace('-', '') })}
                  className="w-full p-2 bg-white border border-emerald-200 rounded-lg focus:outline-none focus:border-emerald-600 font-bold text-emerald-700"
                />
                <span className="text-[10px] text-emerald-700">Walk-in / Retail customer rate</span>
              </div>

              <div>
                <label className="block font-bold text-indigo-950 mb-1">
                  Purchase Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 1850"
                  value={formData.purchasePrice}
                  onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value.replace('-', '') })}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-600"
                />
                <span className="text-[10px] text-indigo-700">Cost price for valuation</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Minimum Wholesale Qty (MOQ)</label>
              <input
                type="number"
                min="1"
                placeholder="5"
                value={formData.minWholesaleQty}
                onChange={(e) => setFormData({ ...formData, minWholesaleQty: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Minimum Low-Stock Threshold</label>
              <input
                type="number"
                min="0"
                placeholder="5"
                value={formData.minStock}
                onChange={(e) => setFormData({ ...formData, minStock: e.target.value.replace('-', '') })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            {!editingItem && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Opening Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="10"
                    value={formData.openingStock}
                    onChange={(e) => setFormData({ ...formData, openingStock: e.target.value.replace('-', '') })}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Branch / Shop</label>
                  <select
                    value={formData.initialShopId}
                    onChange={(e) => setFormData({ ...formData, initialShopId: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  >
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Product Description / Warranty</label>
              <textarea
                rows="2"
                placeholder="Specifications, compatibility, and warranty info"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Barcode Display & Download Modal */}
      <Modal
        isOpen={Boolean(viewingBarcodeItem)}
        onClose={() => setViewingBarcodeItem(null)}
        title="Product Barcode Label"
        subtitle={viewingBarcodeItem?.name}
        maxWidth="max-w-md"
        footer={
          <Button variant="secondary" onClick={() => setViewingBarcodeItem(null)}>
            Close
          </Button>
        }
      >
        {viewingBarcodeItem && (
          <div className="space-y-4 text-center">
            <BarcodeDisplay
              value={viewingBarcodeItem.barcode}
              label={`${viewingBarcodeItem.name} • MRP: ₹${viewingBarcodeItem.mrp}`}
              height={55}
              width={2}
            />
            <div className="p-3 bg-slate-50 rounded-lg text-left text-xs border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">SKU Code:</span>
                <span className="font-mono font-bold">{viewingBarcodeItem.sku}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sale Price:</span>
                <span className="font-bold text-indigo-600">₹{viewingBarcodeItem.salePrice}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Purchase Batches & Timestamps Modal (CRITICAL SECTION 7) */}
      <Modal
        isOpen={Boolean(viewingBatchesItem)}
        onClose={() => setViewingBatchesItem(null)}
        title="Purchase Inward Batches & Timestamps"
        subtitle={`${viewingBatchesItem?.name} • SKU: ${viewingBatchesItem?.sku}`}
        maxWidth="max-w-3xl"
        footer={
          <Button variant="secondary" onClick={() => setViewingBatchesItem(null)}>
            Close
          </Button>
        }
      >
        {viewingBatchesItem && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-indigo-900 leading-relaxed">
              💡 <strong>Vyapar Purchase Batch Tracking:</strong> Each time a purchase bill is entered, separate stock
              batches are preserved with the exact purchase date, purchase time, supplier, and unit purchase cost.
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3 font-mono">Stock Batch ID</th>
                    <th className="p-3">Purchase Date & Time</th>
                    <th className="p-3">Supplier Firm</th>
                    <th className="p-3">Bill / Invoice #</th>
                    <th className="p-3 text-right">Batch Qty</th>
                    <th className="p-3 text-right">Purchase Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingBatchesItem.purchaseBatches?.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-6 text-center text-slate-400">
                        No inward purchase batches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    viewingBatchesItem.purchaseBatches.map((batch, idx) => (
                      <tr key={batch.batchId || idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-bold text-indigo-700">
                          {batch.batchId}
                        </td>
                        <td className="p-3">
                          <p className="font-medium text-slate-900">{formatDate(batch.purchaseDate)}</p>
                          <p className="text-[10px] text-slate-400 font-medium">🕒 {batch.purchaseTime}</p>
                        </td>
                        <td className="p-3 font-medium text-slate-800">{batch.supplierName}</td>
                        <td className="p-3 font-mono text-slate-600">{batch.invoiceNo}</td>
                        <td className="p-3 text-right font-bold text-emerald-700">
                          {batch.quantity} {viewingBatchesItem.unit}
                        </td>
                        <td className="p-3 text-right font-bold text-slate-900">
                          ₹{batch.purchasePrice}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteItem}
        title="Delete Product"
        message={`Are you sure you want to delete product "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
};
