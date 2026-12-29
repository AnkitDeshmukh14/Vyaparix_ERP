import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  Barcode as BarcodeIcon,
  Search,
  CheckCircle,
  Printer,
  MessageSquare,
  ArrowLeft,
  UserPlus,
  Building2,
  Sparkles,
  AlertTriangle,
  ScanBarcode,
  Upload,
  Paperclip,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { addInvoice, selectAllInvoices } from '../../features/sales/salesSlice';
import { markRepairBilled } from '../../features/repairs/repairSlice';
import { selectAllCustomers, addCustomer } from '../../features/customers/customerSlice';
import { selectAllItems, deductStockForSale } from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { formatCurrency, formatDate, getWholesalePrice, getRetailPrice } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { PrintableInvoice } from '../../components/invoices/PrintableInvoice';

export const CreateInvoice = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const sourceRepairJob = location.state?.repairJob || null;

  const customers = useAppSelector(selectAllCustomers);
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const invoices = useAppSelector(selectAllInvoices);
  const currentUser = useAppSelector(selectCurrentUser);

  // Customer Field State (Keep Repair Customers strictly isolated from Sales Customers)
  const repairMatchedCust = null;

  const [customerNameInput, setCustomerNameInput] = useState(
    sourceRepairJob?.customerName || customers[0]?.name || ''
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    sourceRepairJob ? (sourceRepairJob.customerId || '') : (customers[0]?.id || '')
  );
  const [newCustomerPhone, setNewCustomerPhone] = useState(
    sourceRepairJob ? (sourceRepairJob.customerPhone || '') : ''
  );
  const [newCustomerAddress, setNewCustomerAddress] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);

  // Shop & Date State
  const [selectedShopId, setSelectedShopId] = useState(
    sourceRepairJob?.shopId || (activeShopId === 'all' ? (shops[0]?.id || '') : activeShopId)
  );
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState(
    sourceRepairJob
      ? `Repair Job ${sourceRepairJob.ticketNumber}${sourceRepairJob.advancePaid ? ` (Advance Adjusted: ₹${sourceRepairJob.advancePaid})` : ''}`
      : ''
  );
  const [priceMode, setPriceMode] = useState(sourceRepairJob ? 'Retail' : 'Wholesale');

  const getRateForMode = (item, mode = priceMode) => {
    if (!item) return 0;
    return mode === 'Retail' ? getRetailPrice(item) : getWholesalePrice(item);
  };

  // Build initial invoice lines (supports prefill from Repair Desk)
  const buildInitialLines = () => {
    if (sourceRepairJob) {
      const lines = [];
      const partsList = Array.isArray(sourceRepairJob.selectedParts) ? sourceRepairJob.selectedParts : [];
      let partsCostSum = 0;
      partsList.forEach((p) => {
        const invItem = items.find((i) => i.id === p.itemId);
        const qty = Math.max(1, Number(p.quantity) || 1);
        const rate = Math.max(0, Number(p.price ?? p.salePrice ?? getRetailPrice(invItem)) || 0);
        partsCostSum += qty * rate;
        lines.push({
          itemId: invItem?.id || p.itemId || '',
          customName: invItem ? '' : p.itemName || 'Spare Part',
          quantity: qty,
          salePrice: rate,
          mrp: invItem?.mrp || rate,
          discountPercent: 0,
        });
      });
      const estTotal = Math.max(0, Number(sourceRepairJob.estimatedCost) || 0);
      const laborAmt = Math.max(0, estTotal - partsCostSum);
      if (laborAmt > 0 || lines.length === 0) {
        const deviceLabel = [sourceRepairJob.brand, sourceRepairJob.deviceModel].filter(Boolean).join(' ') || 'Device';
        lines.unshift({
          itemId: '',
          customName: `Repair Service — ${deviceLabel} (${sourceRepairJob.ticketNumber})`,
          quantity: 1,
          salePrice: laborAmt > 0 ? laborAmt : estTotal,
          mrp: laborAmt > 0 ? laborAmt : estTotal,
          discountPercent: 0,
          unit: 'Job',
        });
      }
      return lines;
    }
    return [
      {
        itemId: items[0]?.id || '',
        quantity: 1,
        salePrice: getWholesalePrice(items[0]),
        mrp: items[0]?.mrp || 0,
        discountPercent: 0,
      },
    ];
  };

  // Selected Line Items (Tax removed completely)
  const [invoiceLines, setInvoiceLines] = useState(buildInitialLines);

  const handlePriceModeChange = (nextMode) => {
    setPriceMode(nextMode);
    setInvoiceLines((prevLines) =>
      prevLines.map((line) => {
        const item = items.find((i) => i.id === line.itemId);
        if (!item) return line;
        return {
          ...line,
          salePrice: getRateForMode(item, nextMode),
        };
      })
    );
  };

  // Extra Discount, Advance Adjusted & Split Payment Settlement (Collected Now)
  const [extraDiscount, setExtraDiscount] = useState('');
  const [advancePaidInput, setAdvancePaidInput] = useState(
    sourceRepairJob?.advancePaid ? String(Math.max(0, Number(sourceRepairJob.advancePaid))) : ''
  );
  const [splitPayments, setSplitPayments] = useState({
    cash: '',
    upi: '',
    bank: '',
    card: '',
  });

  // Barcode Scanning & Bill Attachment State
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState(null);
  const [isScannerArmed, setIsScannerArmed] = useState(false);
  const scanInputRef = useRef(null);
  const billFileInputRef = useRef(null);
  const [attachedBill, setAttachedBill] = useState(null); // { name, type, size, dataUrl }

  // Modal states
  const [createdInvoice, setCreatedInvoice] = useState(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [lowPriceWarning, setLowPriceWarning] = useState(null); // { mode: 'blur' | 'submit', rows: [{ idx, itemName, salePrice, purchasePrice }] }
  const [stockWarning, setStockWarning] = useState(null); // [{ itemName, available, requested, unit }]
  const priceInputRefs = useRef({});
  const qtyInputRefs = useRef({});

  // Barcode Scanner Handler
  const handleScanBarcode = (rawCode) => {
    const code = (rawCode || '').trim();
    if (!code) return;

    // Search globally by barcode or SKU
    const foundItem = items.find(
      (i) => i.barcode === code || i.sku.toLowerCase() === code.toLowerCase()
    );

    if (!foundItem) {
      setScanFeedback({ type: 'error', message: `No product found for barcode "${code}".` });
      setTimeout(() => setScanFeedback(null), 3500);
      return;
    }

    const availableStock = foundItem.stockByShop?.[selectedShopId] || 0;

    // Check if item is already in invoice lines
    const existingIdx = invoiceLines.findIndex((l) => l.itemId === foundItem.id);
    if (existingIdx !== -1) {
      const updated = [...invoiceLines];
      updated[existingIdx] = {
        ...updated[existingIdx],
        quantity: Number(updated[existingIdx].quantity || 0) + 1,
      };
      setInvoiceLines(updated);
    } else {
      // If invoice currently has 1 line with first item unedited, replace it
      if (invoiceLines.length === 1 && invoiceLines[0].itemId === items[0]?.id && invoiceLines[0].quantity === 1 && !invoiceLines[0].discountPercent) {
        setInvoiceLines([
          {
            itemId: foundItem.id,
            quantity: 1,
            salePrice: getRateForMode(foundItem),
            mrp: foundItem.mrp,
            discountPercent: 0,
          },
        ]);
      } else {
        setInvoiceLines([
          ...invoiceLines,
          {
            itemId: foundItem.id,
            quantity: 1,
            salePrice: getRateForMode(foundItem),
            mrp: foundItem.mrp,
            discountPercent: 0,
          },
        ]);
      }
    }

    setScanFeedback({
      type: 'success',
      message: `Scanned: ${foundItem.name} [Barcode: ${foundItem.barcode}] (Stock: ${availableStock})`,
    });
    setTimeout(() => setScanFeedback(null), 3500);
    setBarcodeInput('');
  };

  const handleScanButtonClick = () => {
    const code = (barcodeInput || '').trim();
    if (!code) {
      setIsScannerArmed(true);
      scanInputRef.current?.focus();
      toast.info('Scanner ready — scan barcode or type code/SKU & press Enter.');
      return;
    }
    handleScanBarcode(code);
    setIsScannerArmed(false);
  };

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
      toast.success(`Attached bill: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBarcodeKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleScanBarcode(barcodeInput);
    }
  };

  // Sync shop when active shop changes in header
  useEffect(() => {
    if (activeShopId !== 'all') {
      setSelectedShopId(activeShopId);
    }
  }, [activeShopId]);

  // Determine if typed customer exists in Redux (case-insensitive)
  const trimmedName = customerNameInput.trim();
  const matchedCustomer = customers.find(
    (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
  );
  const isNewCustomer = Boolean(trimmedName && !matchedCustomer);

  // Handle customer input change
  const handleCustomerInputChange = (value) => {
    setCustomerNameInput(value);
    const match = customers.find(
      (c) => c.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) {
      setSelectedCustomerId(match.id);
      setNewCustomerPhone('');
      setNewCustomerAddress('');
    } else {
      setSelectedCustomerId('');
    }
  };

  // Select existing customer from list
  const handleSelectExistingCustomer = (c) => {
    setCustomerNameInput(c.name);
    setSelectedCustomerId(c.id);
    setNewCustomerPhone('');
    setNewCustomerAddress('');
    setIsCustomerDropdownOpen(false);
    if (c.customerType === 'Consumer') {
      handlePriceModeChange('Retail');
    } else if (c.customerType === 'Wholesaler') {
      handlePriceModeChange('Wholesale');
    }
  };

  // Line item change helper
  const handleItemSelect = (index, itemId) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;
    const updated = [...invoiceLines];
    updated[index] = {
      ...updated[index],
      itemId: item.id,
      salePrice: getRateForMode(item),
      mrp: item.mrp,
    };
    setInvoiceLines(updated);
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
    const updated = [...invoiceLines];
    updated[index] = { ...updated[index], [field]: cleaned };
    setInvoiceLines(updated);
  };

  const handleLineBlur = (index, field) => {
    const updated = [...invoiceLines];
    const line = updated[index];
    if (!line) return;
    const rawNum = Number(line[field]);
    const finalNum =
      field === 'quantity'
        ? Math.max(1, rawNum || 1)
        : field === 'discountPercent'
        ? Math.min(100, Math.max(0, rawNum || 0))
        : Math.max(0, rawNum || 0);
    updated[index] = { ...line, [field]: finalNum };
    setInvoiceLines(updated);

    if (field === 'salePrice') {
      const item = items.find((i) => i.id === line.itemId);
      const cost = Number(item?.purchasePrice) || 0;
      if (item && cost > 0 && finalNum < cost) {
        setLowPriceWarning({
          mode: 'blur',
          rows: [{ idx: index, itemName: item.name, salePrice: finalNum, purchasePrice: cost }],
        });
      }
    }
  };

  const addLine = () => {
    const defaultItem = items[0];
    setInvoiceLines([
      ...invoiceLines,
      {
        itemId: defaultItem?.id || '',
        quantity: 1,
        salePrice: getRateForMode(defaultItem),
        mrp: defaultItem?.mrp || 0,
        discountPercent: 0,
      },
    ]);
  };

  const removeLine = (index) => {
    if (invoiceLines.length === 1) return;
    setInvoiceLines(invoiceLines.filter((_, idx) => idx !== index));
  };

  // Tax-Free Calculations (Additions - Discounts = Grand Total; Grand Total - Advance = Net Payable)
  let itemsSubtotal = 0;
  let serviceSubtotal = 0;
  let lineDiscountTotal = 0;

  const calculatedLines = invoiceLines.map((line) => {
    const item = items.find((i) => i.id === line.itemId);
    const lineGross = Math.max(0, Number(line.salePrice) || 0) * Math.max(0, Number(line.quantity) || 0);
    const discountAmt = lineGross * (Math.max(0, Number(line.discountPercent) || 0) / 100);
    const lineTotal = lineGross - discountAmt;

    if (line.itemId) itemsSubtotal += lineGross;
    else serviceSubtotal += lineGross;
    lineDiscountTotal += discountAmt;

    return {
      ...line,
      itemName: item?.name || line.customName || 'Item',
      sku: item?.sku || (line.customName ? 'REPAIR' : ''),
      unit: item?.unit || line.unit || 'Pcs',
      discountAmount: discountAmt,
      total: lineTotal,
    };
  });

  const subtotal = itemsSubtotal + serviceSubtotal;
  const extraDiscountVal = Math.min(Math.max(0, subtotal - lineDiscountTotal), Math.max(0, Number(extraDiscount) || 0));
  const totalDiscount = lineDiscountTotal + extraDiscountVal;
  const grandTotal = Math.round(Math.max(0, subtotal - totalDiscount));
  const advanceAdjusted = Math.min(grandTotal, Math.max(0, Number(advancePaidInput) || 0));
  const netPayableAfterAdvance = Math.max(0, grandTotal - advanceAdjusted);

  // Split payment totals (collected NOW at delivery / billing)
  const cashPaid = Math.max(0, Number(splitPayments.cash) || 0);
  const upiPaid = Math.max(0, Number(splitPayments.upi) || 0);
  const bankPaid = Math.max(0, Number(splitPayments.bank) || 0);
  const cardPaid = Math.max(0, Number(splitPayments.card) || 0);
  const tenderCollectedNow = cashPaid + upiPaid + bankPaid + cardPaid;
  const totalPaid = Math.min(grandTotal, advanceAdjusted + tenderCollectedNow);
  const pendingAmount = Math.max(0, netPayableAfterAdvance - tenderCollectedNow);
  const excessTender = Math.max(0, tenderCollectedNow - netPayableAfterAdvance);

  // Fill remaining payable (after advance deduction) shortcut
  const handlePayFullCash = () => {
    setSplitPayments({ cash: netPayableAfterAdvance.toString(), upi: '', bank: '', card: '' });
  };
  const handlePayFullUpi = () => {
    setSplitPayments({ cash: '', upi: netPayableAfterAdvance.toString(), bank: '', card: '' });
  };

  const finalizeGenerateInvoice = () => {
    const validLines = calculatedLines.filter((l) => l.itemId || l.customName);
    const shop = shops.find((s) => s.id === selectedShopId) || shops[0];

    // Check if new customer needs to be created in Redux (Requirement 6)
    let finalCustomerId = selectedCustomerId;
    let finalCustomerName = trimmedName;
    let finalCustomerPhone = matchedCustomer?.phone || '';

    if (sourceRepairJob?.id) {
      // Repair bill: NEVER insert Repair Customer into Sales Retail/Wholesale Customers
      finalCustomerId = sourceRepairJob.customerId || selectedCustomerId || '';
      finalCustomerName = trimmedName || sourceRepairJob.customerName;
      finalCustomerPhone = newCustomerPhone.trim() || sourceRepairJob.customerPhone || '';
    } else if (isNewCustomer) {
      // Prevent duplicate check case-insensitively
      const existingMatch = customers.find(
        (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
      );

      if (existingMatch) {
        finalCustomerId = existingMatch.id;
        finalCustomerName = existingMatch.name;
        finalCustomerPhone = existingMatch.phone;
      } else {
        const generatedCustId = `cust-${Date.now()}`;
        const newCustomerObj = {
          id: generatedCustId,
          name: trimmedName,
          phone: newCustomerPhone.trim(),
          address: newCustomerAddress.trim(),
          customerType: priceMode === 'Retail' ? 'Retail' : 'Wholesale',
          openingBalance: 0,
          creditLimit: 50000,
        };

        dispatch(addCustomer(newCustomerObj));

        dispatch(
          logActivity({
            userName: currentUser?.name || 'Admin',
            action: `Added New Customer ${trimmedName}`,
            details: `Created customer record from sales invoice billing`,
            type: 'party',
          })
        );

        finalCustomerId = generatedCustId;
        finalCustomerName = trimmedName;
        finalCustomerPhone = newCustomerPhone.trim();
      }
    }

    const serial = (invoices.length + 101).toString();
    const invoiceNumber = `INV-2026-${serial}`;
    const barcodeNumber = `INV2026${serial}`;

    const newInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber,
      barcodeNumber,
      invoiceDate,
      invoiceTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      shopId: selectedShopId,
      shopName: shop?.name || 'Mumbai Central Flagship (HQ)',
      customerId: finalCustomerId,
      customerName: finalCustomerName,
      customerPhone: finalCustomerPhone,
      isRepairBill: Boolean(sourceRepairJob?.id),
      items: validLines.map((l) => ({
        ...l,
        quantity: Math.max(1, Number(l.quantity) || 1),
        salePrice: Math.max(0, Number(l.salePrice) || 0),
        discountPercent: Math.min(100, Math.max(0, Number(l.discountPercent) || 0)),
      })),
      subtotal,
      extraDiscount: extraDiscountVal,
      totalDiscount,
      grandTotal,
      advancePaid: advanceAdjusted,
      paymentBreakdown: {
        cash: cashPaid,
        upi: upiPaid,
        bank: bankPaid,
        card: cardPaid,
        advance: advanceAdjusted,
      },
      paidAmount: totalPaid,
      pendingAmount,
      paymentStatus: pendingAmount <= 0 ? 'Paid' : (totalPaid > 0 ? 'Partial' : 'Unpaid'),
      status: 'Active',
      priceMode,
      notes,
      attachment: attachedBill ? { name: attachedBill.name, type: attachedBill.type, dataUrl: attachedBill.dataUrl } : null,
    };

    // 1. Add invoice to Redux sales slice
    dispatch(addInvoice(newInvoice));

    // 2. Deduct inventory stock specifically for the shop where the sale occurred (inventory items only)
    const stockDeductions = newInvoice.items
      .filter((l) => Boolean(l.itemId))
      .map((l) => ({ itemId: l.itemId, quantity: l.quantity }));
    if (stockDeductions.length > 0) {
      dispatch(
        deductStockForSale({
          shopId: selectedShopId,
          items: stockDeductions,
        })
      );
    }

    // 2b. Link repair ticket to generated invoice if billed from Repairing Desk
    if (sourceRepairJob?.id) {
      dispatch(
        markRepairBilled({
          id: sourceRepairJob.id,
          finalAmount: grandTotal,
          billedInvoiceId: newInvoice.id,
          billedInvoiceNumber: invoiceNumber,
        })
      );
    }

    // 3. Log audit activity
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Generated Invoice ${invoiceNumber}`,
        details: `Invoice for ${formatCurrency(grandTotal)} created with Barcode ${barcodeNumber} for ${finalCustomerName}`,
        type: 'sales',
      })
    );

    setCreatedInvoice(newInvoice);
  };

  const handleGenerateInvoice = (e) => {
    e.preventDefault();

    if (!trimmedName) {
      toast.error('Please enter or select a customer name.');
      return;
    }

    if (isNewCustomer && !newCustomerPhone.trim()) {
      toast.error('Please enter the customer mobile number.');
      return;
    }

    const validLines = calculatedLines.filter((l) => l.itemId || l.customName);
    if (validLines.length === 0) {
      toast.error('Please add at least one valid product or repair service line.');
      return;
    }

    // Strict pre-check: prevent generating invoice when requested qty exceeds branch stock
    const requestedByItem = {};
    invoiceLines.forEach((l) => {
      if (!l.itemId) return;
      const qty = Math.max(1, Number(l.quantity) || 1);
      requestedByItem[l.itemId] = (requestedByItem[l.itemId] || 0) + qty;
    });
    const insufficientList = [];
    Object.entries(requestedByItem).forEach(([itemId, reqQty]) => {
      const item = items.find((i) => i.id === itemId);
      if (!item) return;
      const avail = Number(item.stockByShop?.[selectedShopId] || 0);
      if (reqQty > avail) {
        insufficientList.push({
          itemName: item.name,
          available: avail,
          requested: reqQty,
          unit: item.unit || 'Pcs',
        });
      }
    });
    if (insufficientList.length > 0) {
      setStockWarning(insufficientList);
      toast.error(`Insufficient stock for ${insufficientList[0].itemName} (Available: ${insufficientList[0].available})`);
      return;
    }

    const belowCostRows = [];
    invoiceLines.forEach((line, idx) => {
      const item = items.find((i) => i.id === line.itemId);
      const cost = Number(item?.purchasePrice) || 0;
      const entered = Math.max(0, Number(line.salePrice) || 0);
      if (item && cost > 0 && entered < cost) {
        belowCostRows.push({
          idx,
          itemName: item.name,
          salePrice: entered,
          purchasePrice: cost,
        });
      }
    });

    if (belowCostRows.length > 0) {
      setLowPriceWarning({ mode: 'submit', rows: belowCostRows });
      return;
    }

    finalizeGenerateInvoice();
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/sales/invoices')}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Create Sales Invoice</h1>
            <p className="text-xs text-slate-500">
              Tax-free billing, inline customer addition, split payments, and instant stock deduction
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleGenerateInvoice} className="space-y-6">
        {/* Customer & Branch Selection Box */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Customer Search / Inline Add Combobox (Requirement 6) */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                {isNewCustomer && (
                  <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 animate-in fade-in">
                    <UserPlus className="w-3 h-3" /> New Customer
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="Select or type new customer name..."
                  value={customerNameInput}
                  onChange={(e) => {
                    handleCustomerInputChange(e.target.value);
                    setIsCustomerDropdownOpen(true);
                  }}
                  onFocus={() => setIsCustomerDropdownOpen(true)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-medium"
                />
              </div>

              {/* Autocomplete Dropdown */}
              {isCustomerDropdownOpen && (
                <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white rounded-lg shadow-xl border border-slate-200 z-50 divide-y divide-slate-100">
                  {customers
                    .filter((c) =>
                      c.name.toLowerCase().includes(customerNameInput.toLowerCase()) ||
                      c.phone.includes(customerNameInput)
                    )
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectExistingCustomer(c)}
                        className="w-full p-2.5 text-left hover:bg-indigo-50 flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{c.name}</p>
                          <p className="text-[10px] text-slate-500">{c.phone} • {c.address || 'No address'}</p>
                        </div>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {c.customerType}
                        </span>
                      </button>
                    ))}

                  {isNewCustomer && (
                    <div className="p-2.5 bg-emerald-50 text-emerald-900 text-xs font-medium">
                      ➕ Will create new record for: <strong>"{trimmedName}"</strong>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Billing Shop / Branch</label>
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-medium"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Invoice Date</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-medium"
              />
            </div>
          </div>

          {/* New Customer Inline Detail Inputs (Mandatory Mobile, Optional Address) */}
          {isNewCustomer && (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in">
              <div>
                <label className="block font-bold text-emerald-950 mb-1">
                  Customer Mobile Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="10 digit phone number (e.g. 9820012345)"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  className="w-full p-2 bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-600 font-medium text-slate-900"
                />
                <span className="text-[10px] text-emerald-700 mt-0.5 block">
                  Mandatory for new customer creation in demo mode.
                </span>
              </div>

              <div>
                <label className="block font-bold text-emerald-950 mb-1">Billing Address (Optional)</label>
                <input
                  type="text"
                  placeholder="Shop number, street, city..."
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  className="w-full p-2 bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-600 font-medium text-slate-900"
                />
                <span className="text-[10px] text-emerald-700 mt-0.5 block">
                  Saved automatically to Customer directory on invoice generation.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Invoice Item Lines Table (With Global Barcode Scanner Support) */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Invoice Line Items</h3>
              <p className="text-[11px] text-slate-500">
                Scan product barcode or switch between Wholesale &amp; Retail price tiers
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Wholesale / Retail Price Tier Toggle */}
              <div className="inline-flex items-center bg-slate-200/80 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => handlePriceModeChange('Wholesale')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    priceMode === 'Wholesale'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Wholesale Rate
                </button>
                <button
                  type="button"
                  onClick={() => handlePriceModeChange('Retail')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    priceMode === 'Retail'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Retail Rate
                </button>
              </div>
              <Button size="sm" variant="outline" icon={Plus} onClick={addLine}>
                Add Product Line
              </Button>
            </div>
          </div>

          {/* Barcode Scanner & Attach Bill Bar */}
          <div className="p-3 bg-gradient-to-r from-indigo-50 to-sky-50 border-b border-indigo-100 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <BarcodeIcon className="w-5 h-5" />
                </div>
                <input
                  ref={scanInputRef}
                  type="text"
                  placeholder="Scan barcode or type SKU & press Enter..."
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={handleBarcodeKeyDown}
                  onBlur={() => setIsScannerArmed(false)}
                  className={`w-full sm:w-64 md:w-72 px-3 py-2 bg-white border rounded-lg text-xs font-mono font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 shadow-xs ${
                    isScannerArmed
                      ? 'border-emerald-500 ring-2 ring-emerald-400'
                      : 'border-indigo-300 focus:ring-indigo-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleScanButtonClick}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                  title="Attach invoice photo or PDF from desktop"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Add Bill</span>
                </button>
              </div>

              {scanFeedback && (
                <div
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border animate-in fade-in ${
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
              <div className="flex items-center justify-between gap-3 p-2 bg-white border border-emerald-200 rounded-lg text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-4 h-4 text-emerald-600 shrink-0" />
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
                  <th className="py-2.5 px-3 min-w-[280px]">Item / Product & Barcode</th>
                  <th className="py-2.5 px-3 text-right">MRP (₹)</th>
                  <th className="py-2.5 px-3 text-right">
                    {priceMode === 'Retail' ? 'Retail Price (₹)' : 'Wholesale Price (₹)'}
                  </th>
                  <th className="py-2.5 px-3 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Disc (%)</th>
                  <th className="py-2.5 px-3 text-right font-bold text-slate-900">Total (₹)</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calculatedLines.map((line, idx) => {
                  const currentItem = items.find((i) => i.id === line.itemId);
                  const availableStock = currentItem?.stockByShop?.[selectedShopId] || 0;

                  return (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3">
                        {line.customName && !line.itemId ? (
                          <input
                            type="text"
                            value={line.customName}
                            onChange={(e) => {
                              const updated = [...invoiceLines];
                              updated[idx] = { ...updated[idx], customName: e.target.value };
                              setInvoiceLines(updated);
                            }}
                            className="w-full p-2 bg-amber-50 border border-amber-200 rounded-lg text-xs font-semibold text-slate-900"
                          />
                        ) : (
                          <>
                            <SearchableCombobox
                              options={items.map((i) => ({
                                id: i.id,
                                label: i.name,
                                sublabel: `BC: ${i.barcode || '—'} • Stock: ${i.stockByShop?.[selectedShopId] || 0} ${i.unit || 'Pcs'}`,
                                badge: `₹${getRateForMode(i)}`,
                                raw: i,
                              }))}
                              value={line.itemId}
                              onSelect={(opt) => opt && handleItemSelect(idx, opt.id)}
                              placeholder="Type item name or scan barcode..."
                            />
                            {currentItem && (
                              <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-2">
                                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-bold">
                                  BC: {currentItem.barcode || '—'}
                                </span>
                                <span>SKU: {line.sku}</span>
                                <span>• In this branch: <strong className="text-indigo-600">{availableStock} {line.unit}</strong></span>
                              </p>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400 font-mono">
                        ₹{line.mrp}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          ref={(el) => {
                            priceInputRefs.current[idx] = el;
                          }}
                          type="number"
                          min="0"
                          value={line.salePrice}
                          onChange={(e) => handleLineChange(idx, 'salePrice', e.target.value)}
                          onBlur={() => handleLineBlur(idx, 'salePrice')}
                          className={`w-24 p-1 bg-slate-50 border rounded text-right text-xs font-bold ${
                            currentItem &&
                            Number(currentItem.purchasePrice) > 0 &&
                            line.salePrice !== '' &&
                            Number(line.salePrice) < Number(currentItem.purchasePrice)
                              ? 'border-amber-500 bg-amber-50 text-amber-800'
                              : `border-slate-200 ${priceMode === 'Retail' ? 'text-emerald-700' : 'text-indigo-700'}`
                          }`}
                        />
                        {currentItem &&
                          Number(currentItem.purchasePrice) > 0 &&
                          line.salePrice !== '' &&
                          Number(line.salePrice) < Number(currentItem.purchasePrice) && (
                            <div className="text-[10px] font-bold text-amber-700 mt-0.5 whitespace-nowrap">
                              ⚠ Below Cost (₹{currentItem.purchasePrice})
                            </div>
                          )}
                        {currentItem && (
                          <div className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">
                            W: ₹{getWholesalePrice(currentItem)} | R: ₹{getRetailPrice(currentItem)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          ref={(el) => {
                            qtyInputRefs.current[idx] = el;
                          }}
                          type="number"
                          min="1"
                          value={line.quantity}
                          onChange={(e) => handleLineChange(idx, 'quantity', e.target.value)}
                          onBlur={() => handleLineBlur(idx, 'quantity')}
                          className={`w-16 p-1 bg-slate-50 border rounded text-center text-xs font-bold ${
                            currentItem && Number(line.quantity) > availableStock
                              ? 'border-rose-500 bg-rose-50 text-rose-700'
                              : 'border-slate-200'
                          }`}
                        />
                        {currentItem && Number(line.quantity) > availableStock && (
                          <div className="text-[10px] font-bold text-rose-600 mt-0.5 whitespace-nowrap">
                            Max: {availableStock}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={line.discountPercent}
                          onChange={(e) => handleLineChange(idx, 'discountPercent', e.target.value)}
                          onBlur={() => handleLineBlur(idx, 'discountPercent')}
                          className="w-14 p-1 bg-slate-50 border border-slate-200 rounded text-right text-xs"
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
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Section: Split Payments & Grand Total Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Split Payment Section */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Payment Tender Settlement</h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handlePayFullCash}
                  className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
                >
                  Full Cash
                </button>
                <button
                  type="button"
                  onClick={handlePayFullUpi}
                  className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded cursor-pointer"
                >
                  Full UPI
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Record payments across multiple tenders (e.g. ₹4,000 Cash + remainder via UPI or credit):
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cash Tender (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={splitPayments.cash}
                  onChange={(e) => setSplitPayments({ ...splitPayments, cash: normalizeNumInput(e.target.value) })}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">UPI / QR Code (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={splitPayments.upi}
                  onChange={(e) => setSplitPayments({ ...splitPayments, upi: normalizeNumInput(e.target.value) })}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bank / NEFT (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={splitPayments.bank}
                  onChange={(e) => setSplitPayments({ ...splitPayments, bank: normalizeNumInput(e.target.value) })}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Credit / Debit Card (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={splitPayments.card}
                  onChange={(e) => setSplitPayments({ ...splitPayments, card: normalizeNumInput(e.target.value) })}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Collected Now (Tender)</span>
                  <p className="text-base font-bold text-emerald-600">{formatCurrency(tenderCollectedNow)}</p>
                </div>
                {advanceAdjusted > 0 && (
                  <div className="text-center">
                    <span className="text-[10px] uppercase font-bold text-indigo-500">Advance Adjusted</span>
                    <p className="text-base font-bold text-indigo-700">{formatCurrency(advanceAdjusted)}</p>
                  </div>
                )}
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Balance Pending / Credit</span>
                  <p className={`text-base font-bold ${pendingAmount > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                    {formatCurrency(pendingAmount)}
                  </p>
                </div>
              </div>
              {excessTender > 0 && (
                <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex justify-between">
                  <span>⚠ Collected tender exceeds Net Payable ({formatCurrency(netPayableAfterAdvance)})!</span>
                  <span>Excess / Return: {formatCurrency(excessTender)}</span>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Invoice Notes / Remarks</label>
              <input
                type="text"
                placeholder="Optional delivery terms or split payment reference details"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Complete Step-by-Step Billing Calculation Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between text-xs">
            <div>
              <h3 className="font-bold text-slate-900 pb-2 border-b border-slate-100">Billing Calculation Breakdown</h3>

              <div className="space-y-2.5 py-3 border-b border-slate-100 text-slate-600">
                {itemsSubtotal > 0 && (
                  <div className="flex justify-between">
                    <span>Products / Parts ({calculatedLines.filter((l) => l.itemId).length} items):</span>
                    <span className="font-semibold text-slate-800">{formatCurrency(itemsSubtotal)}</span>
                  </div>
                )}
                {serviceSubtotal > 0 && (
                  <div className="flex justify-between">
                    <span>Repair / Service Charges:</span>
                    <span className="font-semibold text-slate-800">{formatCurrency(serviceSubtotal)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 border-t border-dashed border-slate-200 font-semibold text-slate-800">
                  <span>Gross Subtotal (Items + Service):</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex justify-between text-emerald-700">
                  <span>Item Line Discounts (-):</span>
                  <span className="font-semibold">-{formatCurrency(lineDiscountTotal)}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="text-slate-600 font-medium">Extra Bill Discount (₹):</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={extraDiscount}
                      onChange={(e) => setExtraDiscount(normalizeNumInput(e.target.value))}
                      className="w-24 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-emerald-700 focus:outline-none focus:border-indigo-500"
                    />
                    <span className="font-semibold text-emerald-700 w-20 text-right">-{formatCurrency(extraDiscountVal)}</span>
                  </div>
                </div>

                {totalDiscount > 0 && (
                  <div className="flex justify-between font-bold text-emerald-700 pt-1 border-t border-dashed border-slate-200">
                    <span>Total Discount Deducted (-):</span>
                    <span>-{formatCurrency(totalDiscount)}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center py-3 border-b border-slate-100">
                <span className="text-sm font-bold text-slate-900">Grand Total (Bill Value):</span>
                <span className="text-xl font-black text-indigo-600">{formatCurrency(grandTotal)}</span>
              </div>

              <div className="space-y-2 py-3 border-b border-slate-100">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-slate-700 font-semibold">
                    Less: Advance Paid (-){sourceRepairJob ? ` (${sourceRepairJob.ticketNumber})` : ''}:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={advancePaidInput}
                      onChange={(e) => setAdvancePaidInput(normalizeNumInput(e.target.value))}
                      className="w-24 p-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-right font-bold text-emerald-700 focus:outline-none focus:border-emerald-500"
                    />
                    <span className="font-bold text-emerald-700 w-20 text-right">-{formatCurrency(advanceAdjusted)}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-sm font-extrabold text-slate-900">Net Payable After Advance:</span>
                  <span className="text-xl font-black text-slate-900">{formatCurrency(netPayableAfterAdvance)}</span>
                </div>

                <div className="flex justify-between text-slate-600 text-[11px]">
                  <span>Paid Now (Cash / UPI / Bank / Card):</span>
                  <span className="font-bold text-emerald-700">-{formatCurrency(tenderCollectedNow)}</span>
                </div>

                <div className="flex justify-between items-center pt-1.5 border-t border-dashed border-slate-200">
                  <span className="font-bold text-slate-700">Final Balance Due:</span>
                  <span className={`text-base font-black ${pendingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {formatCurrency(pendingAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              size="lg"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 text-sm shadow-md mt-3"
            >
              Generate Invoice & Create Barcode
            </Button>
          </div>
        </div>
      </form>

      {/* Invoice Generated Success Modal */}
      <Modal
        isOpen={Boolean(createdInvoice)}
        onClose={() => {
          setCreatedInvoice(null);
          navigate('/sales/invoices');
        }}
        title="Invoice Generated Successfully!"
        subtitle={`Invoice ${createdInvoice?.invoiceNumber} registered with unique Barcode`}
        maxWidth="max-w-lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              variant="secondary"
              onClick={() => {
                setCreatedInvoice(null);
                navigate('/sales/invoices');
              }}
            >
              Go to Invoices
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                icon={Printer}
                onClick={() => setShowPrintModal(true)}
              >
                View Printable
              </Button>
              <Button
                variant="success"
                icon={MessageSquare}
                onClick={() => {
                  const cleanPhone = (createdInvoice?.customerPhone || '').replace(/\D/g, '');
                  const text = `Hello ${createdInvoice?.customerName}, your invoice ${createdInvoice?.invoiceNumber} of ${formatCurrency(createdInvoice?.grandTotal)} has been generated successfully at Vyaparix. Thank you for your business!`;
                  window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
                }}
              >
                WhatsApp Share
              </Button>
            </div>
          </div>
        }
      >
        {createdInvoice && (
          <div className="space-y-4 text-center text-xs">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-7 h-7" />
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900">{createdInvoice.customerName}</p>
              <p className="text-lg font-black text-indigo-700 mt-1">
                {formatCurrency(createdInvoice.grandTotal)}
              </p>
              <p className="text-[11px] text-slate-500">
                Paid: {formatCurrency(createdInvoice.paidAmount)} • Pending:{' '}
                <span className="font-bold text-rose-600">{formatCurrency(createdInvoice.pendingAmount)}</span>
              </p>
            </div>

            {/* Generated Barcode Display */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Generated Invoice Barcode</p>
              <p className="font-mono font-bold text-sm text-slate-800">{createdInvoice.barcodeNumber}</p>
            </div>

            <div className="p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-lg text-indigo-900 text-[11px] text-left">
              ✨ <strong>Vyapar Workflow:</strong> Stock quantities were instantly deducted from{' '}
              <strong>{createdInvoice.shopName}</strong>, customer outstanding balance updated, and unique barcode generated!
            </div>
          </div>
        )}
      </Modal>

      {/* Insufficient Stock Blocking Modal */}
      <Modal
        isOpen={Boolean(stockWarning)}
        onClose={() => setStockWarning(null)}
        title="Insufficient Stock in Branch!"
        subtitle="Invoice cannot be generated when quantity exceeds available stock"
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end w-full">
            <Button onClick={() => setStockWarning(null)}>Fix Quantity</Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-start gap-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-950">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Available stock se zyada quantity select ki gayi hai!</p>
              <p className="text-[11px] text-rose-800 mt-0.5">
                Pehle quantity kam karein ya doosri branch se stock transfer karein.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {(stockWarning || []).map((row, idx) => (
              <div key={idx} className="p-3 bg-white flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">{row.itemName}</p>
                  <p className="text-[11px] text-slate-500">
                    Available: <strong className="text-emerald-700">{row.available} {row.unit}</strong>
                  </p>
                </div>
                <span className="font-black text-rose-600">
                  Requested: {row.requested} {row.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Below Purchase Price Warning Modal */}
      <Modal
        isOpen={Boolean(lowPriceWarning)}
        onClose={() => setLowPriceWarning(null)}
        title="Sale Price Below Purchase Price!"
        subtitle="Warning: Entered billing rate is lower than item purchase cost"
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              variant="secondary"
              onClick={() => setLowPriceWarning(null)}
            >
              Close
            </Button>
            {lowPriceWarning?.mode === 'submit' && (
              <Button
                variant="outline"
                onClick={() => {
                  setLowPriceWarning(null);
                  finalizeGenerateInvoice();
                }}
              >
                Continue Anyway
              </Button>
            )}
            <Button
              onClick={() => {
                const targetIdx = lowPriceWarning?.rows?.[0]?.idx;
                setLowPriceWarning(null);
                requestAnimationFrame(() => {
                  const el = priceInputRefs.current?.[targetIdx];
                  if (el) {
                    el.focus();
                    try { el.select(); } catch {}
                  }
                });
              }}
            >
              Edit Price
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Purchase price se kam rate enter hua hai!</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Aap edit karke rate theek kar sakte hain ya warning close kar sakte hain.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {(lowPriceWarning?.rows || []).map((r, i) => (
              <div key={i} className="p-3 bg-white flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{r.itemName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Purchase Price: <strong className="text-slate-800">{formatCurrency(r.purchasePrice)}</strong>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-black text-rose-600">Entered: {formatCurrency(r.salePrice)}</p>
                  <p className="text-[10px] font-bold text-amber-700">
                    Loss: {formatCurrency(r.purchasePrice - r.salePrice)}/unit
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Printable Invoice Modal Sheet */}
      {showPrintModal && createdInvoice && (
        <PrintableInvoice
          invoice={createdInvoice}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
};
