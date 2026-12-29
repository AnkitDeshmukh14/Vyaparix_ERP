import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  ArrowLeft,
  CheckCircle,
  Barcode as BarcodeIcon,
  ScanBarcode,
  AlertTriangle,
  UserPlus,
  Upload,
  Paperclip,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { addPurchaseBill, selectAllPurchaseBills } from '../../features/purchases/purchaseSlice';
import { addPurchaseStockAndBatch, selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllSuppliers, addSupplier } from '../../features/suppliers/supplierSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { toast } from 'sonner';

export const CreatePurchase = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const suppliers = useAppSelector(selectAllSuppliers);
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const purchaseBills = useAppSelector(selectAllPurchaseBills);
  const currentUser = useAppSelector(selectCurrentUser);

  // Searchable Supplier Input + Inline New Supplier support
  const [supplierNameInput, setSupplierNameInput] = useState(suppliers[0]?.name || '');
  const [selectedSupplierId, setSelectedSupplierId] = useState(suppliers[0]?.id || '');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [newSupplierAddress, setNewSupplierAddress] = useState('');

  const [selectedShopId, setSelectedShopId] = useState(activeShopId === 'all' ? 'shop-1' : activeShopId);
  const [billNumber, setBillNumber] = useState(`PUR-2026-${(purchaseBills.length + 101).toString()}`);
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [billTime, setBillTime] = useState(
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  );

  // Split Payment Inputs across all modes
  const [splitPayments, setSplitPayments] = useState({
    cash: '',
    upi: '',
    bank: '',
    card: '',
    cheque: '',
  });

  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState(null);
  const [isScannerArmed, setIsScannerArmed] = useState(false);
  const scanInputRef = useRef(null);
  const billFileInputRef = useRef(null);
  const [attachedBill, setAttachedBill] = useState(null); // { name, type, size, dataUrl }

  const [billLines, setBillLines] = useState([]);

  const trimmedSupplier = supplierNameInput.trim();
  const matchedSupplier = suppliers.find((s) => s.name.toLowerCase() === trimmedSupplier.toLowerCase());
  const isNewSupplier = Boolean(trimmedSupplier && !matchedSupplier);

  const supplierOptions = suppliers.map((s) => ({
    id: s.id,
    label: s.name,
    sublabel: `${s.phone || 'No phone'} • ${s.address || 'No address'}`,
    badge: s.paymentTerms || 'Supplier',
    raw: s,
  }));

  const itemOptions = items.map((i) => ({
    id: i.id,
    label: i.name,
    sublabel: `BC: ${i.barcode} | SKU: ${i.sku}`,
    badge: `₹${i.purchasePrice || 0}`,
    searchText: `${i.name} ${i.barcode} ${i.sku} ${i.brand}`,
    raw: i,
  }));

  const addFoundItemToBill = (foundItem) => {
    setBillLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.itemId === foundItem.id);
      if (existingIdx !== -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: Number(updated[existingIdx].quantity || 0) + 1,
        };
        return updated;
      }
      return [
        ...prev,
        {
          itemId: foundItem.id,
          quantity: 1,
          purchasePrice: Math.max(0, Number(foundItem.purchasePrice) || 0),
        },
      ];
    });

    setScanFeedback({
      type: 'success',
      message: `Added: ${foundItem.name} [BC: ${foundItem.barcode}]`,
    });
    toast.success(`Added ${foundItem.name}`);
    setTimeout(() => setScanFeedback(null), 3500);
    setBarcodeInput('');
    setIsScannerArmed(false);
  };

  // Button 1: SCAN — Focuses hardware scanner OR matches barcode/SKU/name
  const handleScanButtonClick = () => {
    const code = (barcodeInput || '').trim();
    if (!code) {
      setIsScannerArmed(true);
      scanInputRef.current?.focus();
      toast.info('Barcode scanner ready — scan product barcode or type code & press Enter.');
      return;
    }

    const foundItem = items.find(
      (i) =>
        i.barcode === code ||
        i.sku.toLowerCase() === code.toLowerCase() ||
        i.name.toLowerCase().includes(code.toLowerCase())
    );
    if (!foundItem) {
      setScanFeedback({ type: 'error', message: `No product found matching "${code}".` });
      toast.error(`No product found matching "${code}".`);
      setTimeout(() => setScanFeedback(null), 3500);
      return;
    }
    addFoundItemToBill(foundItem);
  };

  // Button 2: ADD — Upload / Attach Supplier Bill image or PDF from Desktop
  const handleBillFilePicked = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Please pick a bill file smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedBill({
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: reader.result,
      });
      toast.success(`Attached supplier bill: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBarcodeKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleScanButtonClick();
    }
  };

  const handleItemSelect = (index, opt) => {
    if (!opt) return;
    const item = opt.raw || items.find((i) => i.id === opt.id);
    if (!item) return;
    setBillLines((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        itemId: item.id,
        purchasePrice: Math.max(0, Number(item.purchasePrice) || 0),
      };
      return updated;
    });
  };

  const normalizeNumInput = (val) => {
    const cleaned = String(val ?? '').replace(/[^0-9.]/g, '');
    if (cleaned.length > 1 && cleaned.startsWith('0') && !cleaned.startsWith('0.')) {
      return cleaned.replace(/^0+/, '') || '0';
    }
    return cleaned;
  };

  const handleLineChange = (index, field, value) => {
    const cleaned = normalizeNumInput(value);
    setBillLines((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: cleaned };
      return updated;
    });
  };

  const handleLineBlur = (index, field) => {
    setBillLines((prev) => {
      const updated = [...prev];
      const val = Number(updated[index]?.[field]);
      updated[index] = {
        ...updated[index],
        [field]: field === 'quantity' ? Math.max(1, val || 1) : Math.max(0, val || 0),
      };
      return updated;
    });
  };

  const addLine = () => {
    setBillLines((prev) => [
      ...prev,
      {
        itemId: '',
        quantity: 1,
        purchasePrice: 0,
      },
    ]);
  };

  const removeLine = (index) => {
    setBillLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Calculations
  let subtotal = 0;
  const calculatedLines = billLines.map((line, idx) => {
    const item = items.find((i) => i.id === line.itemId);
    const qty = Math.max(0, Number(line.quantity) || 0);
    const rate = Math.max(0, Number(line.purchasePrice) || 0);
    const lineTotalCost = rate * qty;
    subtotal += lineTotalCost;

    return {
      ...line,
      batchId: `BATCH-2026-${Date.now().toString().slice(-4)}-${idx + 1}`,
      itemName: item?.name || 'Select Item',
      sku: item?.sku || '',
      barcode: item?.barcode || '',
      unit: item?.unit || 'Pcs',
      total: lineTotalCost,
    };
  });

  const grandTotal = Math.round(subtotal);
  const cashPaid = Math.max(0, Number(splitPayments.cash) || 0);
  const upiPaid = Math.max(0, Number(splitPayments.upi) || 0);
  const bankPaid = Math.max(0, Number(splitPayments.bank) || 0);
  const cardPaid = Math.max(0, Number(splitPayments.card) || 0);
  const chequePaid = Math.max(0, Number(splitPayments.cheque) || 0);
  const actualPaid = cashPaid + upiPaid + bankPaid + cardPaid + chequePaid;
  const pendingAmount = Math.max(0, grandTotal - actualPaid);

  const usedModes = [];
  if (cashPaid > 0) usedModes.push('Cash');
  if (upiPaid > 0) usedModes.push('UPI');
  if (bankPaid > 0) usedModes.push('Bank Transfer');
  if (cardPaid > 0) usedModes.push('Card');
  if (chequePaid > 0) usedModes.push('Cheque');
  const paymentMethodLabel = usedModes.length > 0 ? usedModes.join(' + ') : 'Credit Terms';

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!trimmedSupplier) {
      toast.error('Please enter or select a supplier name.');
      return;
    }

    if (isNewSupplier && !newSupplierPhone.trim()) {
      toast.error('Please enter contact phone for the new supplier.');
      return;
    }

    const validLines = calculatedLines.filter((l) => l.itemId && l.quantity > 0);
    if (validLines.length === 0) {
      toast.error('Please scan or add at least one valid product item.');
      return;
    }

    let finalSupplierId = selectedSupplierId;
    let finalSupplierName = trimmedSupplier;

    if (isNewSupplier) {
      const existing = suppliers.find((s) => s.name.toLowerCase() === trimmedSupplier.toLowerCase());
      if (existing) {
        finalSupplierId = existing.id;
        finalSupplierName = existing.name;
      } else {
        const createdSuppId = `supp-${Date.now()}`;
        dispatch(
          addSupplier({
            id: createdSuppId,
            name: trimmedSupplier,
            phone: newSupplierPhone.trim(),
            address: newSupplierAddress.trim(),
            paymentTerms: '15 Days Net',
            openingBalance: 0,
          })
        );
        finalSupplierId = createdSuppId;
        finalSupplierName = trimmedSupplier;
      }
    }

    const newBill = {
      billNumber,
      billDate,
      billTime,
      shopId: selectedShopId,
      supplierId: finalSupplierId,
      supplierName: finalSupplierName,
      supplierPhone: newSupplierPhone.trim(),
      supplierAddress: newSupplierAddress.trim(),
      items: validLines,
      subtotal,
      grandTotal,
      paymentBreakdown: {
        cash: cashPaid,
        upi: upiPaid,
        bank: bankPaid,
        card: cardPaid,
        cheque: chequePaid,
      },
      paymentMethod: paymentMethodLabel,
      paidAmount: actualPaid,
      pendingAmount,
      attachment: attachedBill ? { name: attachedBill.name, type: attachedBill.type, dataUrl: attachedBill.dataUrl } : null,
    };

    dispatch(addPurchaseBill(newBill));
    dispatch(
      addPurchaseStockAndBatch({
        shopId: selectedShopId,
        invoiceNo: billNumber,
        purchaseDate: billDate,
        purchaseTime: billTime,
        supplierId: finalSupplierId,
        supplierName: finalSupplierName,
        items: validLines,
      })
    );
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Recorded Purchase Bill ${billNumber}`,
        details: `Procured stock batches for ${formatCurrency(grandTotal)} from ${finalSupplierName}`,
        type: 'purchase',
      })
    );

    toast.success(`Purchase bill ${billNumber} saved!`);
    navigate('/purchases/bills');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/purchases/bills')}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Record Inward Purchase Bill</h1>
            <p className="text-xs text-slate-500">
              Search or add supplier, scan items, and record split vendor payments
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Supplier & Bill Metadata */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">Supplier Name *</label>
                {isNewSupplier && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    <UserPlus className="w-3 h-3" /> New Supplier
                  </span>
                )}
              </div>
              <SearchableCombobox
                options={supplierOptions}
                value={selectedSupplierId}
                inputValue={supplierNameInput}
                onInputChange={(txt) => {
                  setSupplierNameInput(txt);
                  const m = suppliers.find((s) => s.name.toLowerCase() === txt.trim().toLowerCase());
                  setSelectedSupplierId(m ? m.id : '');
                }}
                onSelect={(opt) => {
                  if (!opt) {
                    setSelectedSupplierId('');
                    return;
                  }
                  if (opt.isNew) {
                    setSelectedSupplierId('');
                  } else {
                    setSelectedSupplierId(opt.id);
                  }
                }}
                allowCreate
                createPrefix="Add New Supplier"
                placeholder="Type supplier name to search or add new..."
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Receiving Branch / Shop</label>
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-medium"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Bill Number &amp; Date</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  className="w-1/2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                />
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-1/2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {isNewSupplier && (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-emerald-950 mb-1">Supplier Mobile Number *</label>
                <input
                  type="text"
                  required
                  placeholder="10-digit supplier phone"
                  value={newSupplierPhone}
                  onChange={(e) => setNewSupplierPhone(e.target.value)}
                  className="w-full p-2 bg-white border border-emerald-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-emerald-950 mb-1">Address / City (Optional)</label>
                <input
                  type="text"
                  placeholder="Wholesale market / city"
                  value={newSupplierAddress}
                  onChange={(e) => setNewSupplierAddress(e.target.value)}
                  className="w-full p-2 bg-white border border-emerald-300 rounded-lg"
                />
              </div>
            </div>
          )}
        </div>

        {/* Scanned & Line Items Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-visible">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Purchased Items List ({calculatedLines.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Scan product barcode or search item name to add to this bill
              </p>
            </div>
            <Button size="sm" variant="outline" icon={Plus} onClick={addLine}>
              Add Product Row
            </Button>
          </div>

          {/* Compact Scan & Attach Bill Bar */}
          <div className="p-3 bg-gradient-to-r from-sky-50 to-indigo-50 border-b border-sky-100 space-y-2">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <BarcodeIcon className="w-5 h-5" />
                </div>
                <input
                  ref={scanInputRef}
                  type="text"
                  placeholder="Barcode, SKU or item name..."
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={handleBarcodeKeyDown}
                  onBlur={() => setIsScannerArmed(false)}
                  className={`w-full sm:w-64 md:w-72 px-3 py-2 bg-white border rounded-lg text-xs font-mono font-bold text-slate-900 placeholder:font-normal focus:outline-none focus:ring-2 ${
                    isScannerArmed
                      ? 'border-emerald-500 ring-2 ring-emerald-400'
                      : 'border-sky-300 focus:ring-sky-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleScanButtonClick}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                >
                  <ScanBarcode className="w-3.5 h-3.5" />
                  <span>Scan</span>
                </button>
                <input
                  ref={billFileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleBillFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => billFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                  title="Upload / Attach supplier bill from desktop"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Add Bill</span>
                </button>
              </div>

              {scanFeedback && (
                <div
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border ${
                    scanFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-rose-50 text-rose-800 border-rose-300'
                  }`}
                >
                  {scanFeedback.type === 'success' ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{scanFeedback.message}</span>
                </div>
              )}
            </div>

            {attachedBill && (
              <div className="flex items-center justify-between gap-3 p-2 bg-white border border-indigo-200 rounded-lg text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="font-bold text-slate-800 truncate">{attachedBill.name}</span>
                  <span className="text-[10px] text-slate-400">
                    ({Math.max(1, Math.round(attachedBill.size / 1024))} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedBill(null)}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Remove attached bill"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 min-w-[280px]">Item Description &amp; Barcode</th>
                  <th className="py-2.5 px-3 font-mono">Batch ID</th>
                  <th className="py-2.5 px-3 text-right">Purchase Rate (₹)</th>
                  <th className="py-2.5 px-3 text-center">Inward Qty</th>
                  <th className="py-2.5 px-3 text-right font-bold text-slate-900">Total (₹)</th>
                  <th className="py-2.5 px-3 text-center">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calculatedLines.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-slate-400">
                      Scan a barcode above or click &ldquo;Add Product Row&rdquo; to build this purchase bill.
                    </td>
                  </tr>
                ) : (
                  calculatedLines.map((line, idx) => {
                    const currentItem = items.find((i) => i.id === line.itemId);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3">
                          <SearchableCombobox
                            options={itemOptions}
                            value={line.itemId}
                            onSelect={(opt) => handleItemSelect(idx, opt)}
                            placeholder="Type product name, SKU or barcode..."
                          />
                          {currentItem && (
                            <p className="text-[10px] text-slate-500 mt-1 font-mono">
                              BC: {currentItem.barcode} • Unit: {currentItem.unit}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                          {line.batchId}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min="0"
                            value={line.purchasePrice}
                            onChange={(e) => handleLineChange(idx, 'purchasePrice', e.target.value)}
                            onBlur={() => handleLineBlur(idx, 'purchasePrice')}
                            className="w-24 p-1.5 bg-slate-50 border border-slate-200 rounded text-right text-xs font-bold"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min="1"
                            value={line.quantity}
                            onChange={(e) => handleLineChange(idx, 'quantity', e.target.value)}
                            onBlur={() => handleLineBlur(idx, 'quantity')}
                            className="w-20 p-1.5 bg-slate-50 border border-slate-200 rounded text-center text-xs font-bold text-emerald-700"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 text-sm">
                          {formatCurrency(line.total)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Split Payment Methods + Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Split Supplier Payment Methods</h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSplitPayments({ cash: String(grandTotal), upi: '', bank: '', card: '', cheque: '' })
                  }
                  className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded font-bold cursor-pointer"
                >
                  Full Cash
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSplitPayments({ cash: '', upi: String(grandTotal), bank: '', card: '', cheque: '' })
                  }
                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-bold cursor-pointer"
                >
                  Full UPI
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSplitPayments({ cash: '', upi: '', bank: String(grandTotal), card: '', cheque: '' })
                  }
                  className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded font-bold cursor-pointer"
                >
                  Full Bank
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { key: 'cash', label: 'Cash Paid (₹)' },
                { key: 'upi', label: 'UPI / QR (₹)' },
                { key: 'bank', label: 'Bank Transfer (₹)' },
                { key: 'card', label: 'Card (₹)' },
                { key: 'cheque', label: 'Cheque (₹)' },
              ].map((m) => (
                <div key={m.key}>
                  <label className="block font-semibold text-slate-700 mb-1">{m.label}</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={splitPayments[m.key]}
                    onChange={(e) =>
                      setSplitPayments((prev) => ({
                        ...prev,
                        [m.key]: e.target.value.replace('-', ''),
                      }))
                    }
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                  />
                </div>
              ))}
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Total Paid</span>
                <p className="text-base font-bold text-emerald-600">{formatCurrency(actualPaid)}</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Payable Due</span>
                <p className={`text-base font-bold ${pendingAmount > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                  {formatCurrency(pendingAmount)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between text-xs">
            <div>
              <h3 className="font-bold text-slate-900 pb-2 border-b border-slate-100">Consignment Summary</h3>
              <div className="space-y-2 py-4 border-b border-slate-100 text-slate-600">
                <div className="flex justify-between">
                  <span>Payment Modes Used:</span>
                  <span className="font-semibold text-slate-800">{paymentMethodLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span>Items Count:</span>
                  <span className="font-semibold text-slate-800">{calculatedLines.length} lines</span>
                </div>
              </div>
              <div className="flex justify-between items-center py-4">
                <span className="text-base font-bold text-slate-900">Total Purchase Bill:</span>
                <span className="text-2xl font-black text-indigo-600">{formatCurrency(grandTotal)}</span>
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3">
              Confirm Purchase &amp; Receive Stock Batches
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
