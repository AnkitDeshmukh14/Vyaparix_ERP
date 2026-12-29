import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  FlatList,
  Modal,
  SafeAreaView,
  Alert,
  Linking,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api/client';
import {
  AppTopHeader,
  Card,
  Badge,
  PrimaryButton,
  SearchablePickerModal,
  cleanNumInput,
  formatINR,
  formatDateShort,
  hasPerm,
} from '../components/UI';
import CameraBarcodeScannerModal from '../components/CameraBarcodeScannerModal';
import BillAttachmentModal from '../components/BillAttachmentModal';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'In Progress', 'Ready for Delivery', 'Delivered', 'Cancelled'];

export default function BillingScreen({
  user,
  activeShopId,
  activeShopName,
  onOpenShopPicker,
  pendingAction,
  onClearPendingAction,
}) {
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'create'
  const [subTab, setSubTab] = useState('invoices'); // 'invoices' | 'orders' | 'returns' | 'challans'
  const [invoices, setInvoices] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [salesReturns, setSalesReturns] = useState([]);
  const [challans, setChallans] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [viewingInv, setViewingInv] = useState(null);
  const [lowPriceWarning, setLowPriceWarning] = useState(null); // { mode: 'blur' | 'submit', rows: [] }
  const [stockWarning, setStockWarning] = useState(null); // [{ itemName, available, requested, unit }]
  const [scannerOpen, setScannerOpen] = useState(false);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [attachedBill, setAttachedBill] = useState(null);
  const priceRefs = useRef({});

  // Workflow Create Screen (Order / Return / Challan)
  const [wfForm, setWfForm] = useState({
    customerId: '',
    customerName: '',
    itemId: '',
    itemName: '',
    quantity: '1',
    invoiceNumber: '',
    transporter: 'Delhivery Express',
    notes: '',
  });
  const [wfCustPicker, setWfCustPicker] = useState(false);
  const [wfItemPicker, setWfItemPicker] = useState(false);

  // Create Invoice State
  const [priceMode, setPriceMode] = useState('Wholesale');
  const [customerName, setCustomerName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [lines, setLines] = useState([]);
  const [barcodeText, setBarcodeText] = useState('');
  const [splitPay, setSplitPay] = useState({ cash: '', upi: '', bank: '', card: '' });
  const [extraDiscount, setExtraDiscount] = useState('');
  const [advancePaidInput, setAdvancePaidInput] = useState('');
  const [notes, setNotes] = useState('');
  const [sourceRepair, setSourceRepair] = useState(null);
  const [saving, setSaving] = useState(false);

  // Pickers
  const [custPickerOpen, setCustPickerOpen] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);

  const isAdmin = user?.role === 'Admin';
  const canCreate = hasPerm(user, 'create_sales') || hasPerm(user, 'create_invoice');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invList, custList, itemList, boot] = await Promise.all([
        mobileApi.getInvoices(),
        mobileApi.getCustomers().catch(() => []),
        mobileApi.getItems().catch(() => []),
        mobileApi.getBootstrap(activeShopId).catch(() => null),
      ]);
      setInvoices(Array.isArray(invList) ? invList : []);
      setCustomers(Array.isArray(custList) ? custList : []);
      setItems(Array.isArray(itemList) ? itemList : []);
      if (boot) {
        const matchShop = (row) => activeShopId === 'all' || (row.shopId || row.shop_id || 'shop-1') === activeShopId;
        setSalesOrders((boot.salesOrders || []).filter(matchShop));
        setSalesReturns((boot.salesReturns || []).filter(matchShop));
        setChallans((boot.deliveryChallans || []).filter(matchShop));
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [activeShopId]);

  useEffect(() => {
    loadData();
  }, [loadData, activeShopId]);

  // Handle Quick Action / Delivered Repair Billing prefill
  useEffect(() => {
    if (!pendingAction) return;
    if (pendingAction.type === 'create-invoice') {
      setSourceRepair(null);
      setPriceMode('Wholesale');
      setCustomerName('');
      setCustomerId('');
      setCustomerPhone('');
      setCustomerAddress('');
      setIsNewCustomer(false);
      setLines([]);
      setSplitPay({ cash: '', upi: '', bank: '', card: '' });
      setExtraDiscount('');
      setAdvancePaidInput('');
      setNotes('');
      setViewMode('create');
      onClearPendingAction?.();
    } else if (pendingAction.type === 'bill-repair' && pendingAction.repairJob) {
      const job = pendingAction.repairJob;
      setSourceRepair(job);
      setPriceMode('Retail');
      setCustomerName(job.customerName || '');
      const matched = customers.find(
        (c) =>
          c.name?.toLowerCase() === (job.customerName || '').toLowerCase() ||
          (job.customerPhone && c.phone === job.customerPhone)
      );
      setCustomerId(matched?.id || '');
      setCustomerPhone(matched ? matched.phone : job.customerPhone || '');
      setIsNewCustomer(!matched);

      const parts = Array.isArray(job.selectedParts) ? job.selectedParts : [];
      let partsTotal = 0;
      const prefilled = parts.map((p) => {
        const rate = Math.max(0, Number(p.price) || 0);
        const qty = Math.max(1, Number(p.quantity) || 1);
        partsTotal += rate * qty;
        return {
          itemId: p.itemId,
          itemName: p.itemName,
          barcode: p.barcode || '',
          quantity: String(qty),
          salePrice: String(rate),
          purchasePrice: Number(items.find((i) => i.id === p.itemId)?.purchasePrice || 0),
          discountPercent: '0',
          isService: false,
        };
      });
      const est = Math.max(0, Number(job.estimatedCost) || 0);
      const labor = Math.max(0, est - partsTotal);
      if (labor > 0 || prefilled.length === 0) {
        prefilled.unshift({
          itemId: null,
          itemName: `Repair Service: ${job.brand} ${job.deviceModel} (${job.ticketNumber})`,
          barcode: job.ticketNumber,
          quantity: '1',
          salePrice: String(labor > 0 ? labor : est),
          purchasePrice: 0,
          discountPercent: '0',
          isService: true,
        });
      }
      setLines(prefilled);
      setSplitPay({ cash: '', upi: '', bank: '', card: '' });
      setExtraDiscount('');
      setAdvancePaidInput(job.advancePaid ? String(Math.max(0, Number(job.advancePaid))) : '');
      setNotes(`Repair Ticket ${job.ticketNumber}${job.advancePaid ? ` (Advance: ₹${job.advancePaid})` : ''}`);
      setViewMode('create');
      onClearPendingAction?.();
    }
  }, [pendingAction, customers, onClearPendingAction]);

  const getRate = (item, mode = priceMode) =>
    mode === 'Retail' ? Number(item.retailPrice || item.salePrice || 0) : Number(item.wholesalePrice || item.salePrice || 0);

  const handleTogglePriceMode = (next) => {
    setPriceMode(next);
    setLines((prev) =>
      prev.map((l) => {
        if (l.isService) return l;
        const catalog = items.find((i) => i.id === l.itemId);
        return catalog
          ? {
              ...l,
              salePrice: String(getRate(catalog, next)),
              purchasePrice: Number(catalog.purchasePrice || 0),
            }
          : l;
      })
    );
  };

  const addItemLine = (item) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id && !l.isService);
      if (idx !== -1) {
        return prev.map((l, i) =>
          i === idx ? { ...l, quantity: String(Math.max(1, Number(l.quantity) || 1) + 1) } : l
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          itemName: item.name,
          barcode: item.barcode || '',
          quantity: '1',
          salePrice: String(getRate(item)),
          purchasePrice: Number(item.purchasePrice || 0),
          discountPercent: '0',
          isService: false,
        },
      ];
    });
  };

  const handleScanAdd = async (overrideCode) => {
    const code = (typeof overrideCode === 'string' ? overrideCode : barcodeText).trim();
    if (!code) return;
    try {
      const item = await mobileApi.scanBarcode(code);
      addItemLine(item);
      setBarcodeText('');
    } catch {
      const local = items.find(
        (i) =>
          i.barcode === code ||
          (i.sku || '').toLowerCase() === code.toLowerCase() ||
          i.name.toLowerCase().includes(code.toLowerCase())
      );
      if (local) {
        addItemLine(local);
        setBarcodeText('');
      } else {
        Alert.alert('Not Found', `No product found for "${code}".`);
      }
    }
  };

  const itemsSubtotal = lines
    .filter((l) => !l.isService)
    .reduce((s, l) => s + Math.max(0, Number(l.salePrice) || 0) * Math.max(1, Number(l.quantity) || 1), 0);
  const serviceSubtotal = lines
    .filter((l) => l.isService)
    .reduce((s, l) => s + Math.max(0, Number(l.salePrice) || 0) * Math.max(1, Number(l.quantity) || 1), 0);
  const subtotal = itemsSubtotal + serviceSubtotal;
  const lineDiscountTotal = lines.reduce((s, l) => {
    const gross = Math.max(0, Number(l.salePrice) || 0) * Math.max(1, Number(l.quantity) || 1);
    return s + gross * (Math.max(0, Number(l.discountPercent) || 0) / 100);
  }, 0);
  const extraDiscountVal = Math.min(Math.max(0, subtotal - lineDiscountTotal), Math.max(0, Number(extraDiscount) || 0));
  const totalDiscount = lineDiscountTotal + extraDiscountVal;
  const grandTotal = Math.round(Math.max(0, subtotal - totalDiscount));
  const advanceAdjusted = Math.min(grandTotal, Math.max(0, Number(advancePaidInput) || 0));
  const netPayableAfterAdvance = Math.max(0, grandTotal - advanceAdjusted);

  const cashVal = Math.max(0, Number(splitPay.cash) || 0);
  const upiVal = Math.max(0, Number(splitPay.upi) || 0);
  const bankVal = Math.max(0, Number(splitPay.bank) || 0);
  const cardVal = Math.max(0, Number(splitPay.card) || 0);
  const tenderCollectedNow = cashVal + upiVal + bankVal + cardVal;
  const totalPaid = Math.min(grandTotal, advanceAdjusted + tenderCollectedNow);
  const pendingDue = Math.max(0, netPayableAfterAdvance - tenderCollectedNow);
  const excessTender = Math.max(0, tenderCollectedNow - netPayableAfterAdvance);

  const finalizeGenerateInvoice = async () => {
    const targetShop = activeShopId === 'all' ? 'shop-1' : activeShopId;
    const normalizedItems = lines.map((l) => ({
      ...l,
      quantity: Math.max(1, Number(l.quantity) || 1),
      salePrice: Math.max(0, Number(l.salePrice) || 0),
      discountPercent: Math.min(100, Math.max(0, Number(l.discountPercent) || 0)),
    }));
    setSaving(true);
    try {
      const created = await mobileApi.createInvoice({
        shopId: targetShop,
        customerId: sourceRepair?.id ? null : (customerId || null),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        isRepairBill: Boolean(sourceRepair?.id),
        priceMode,
        extraDiscount: extraDiscountVal,
        advancePaid: advanceAdjusted,
        paymentBreakdown: { cash: cashVal, upi: upiVal, bank: bankVal, card: cardVal, advance: advanceAdjusted },
        notes: notes.trim(),
        items: normalizedItems,
      });

      if (sourceRepair?.id) {
        await mobileApi
          .linkRepairBill(sourceRepair.id, {
            finalAmount: created.grandTotal,
            billedInvoiceId: created.id,
            billedInvoiceNumber: created.invoiceNumber,
          })
          .catch(() => {});
      }

      Alert.alert('Invoice Generated', `${created.invoiceNumber} saved (${formatINR(created.grandTotal)})!`);
      setViewMode('list');
      setSourceRepair(null);
      setExtraDiscount('');
      setAdvancePaidInput('');
      setAttachedBill(null);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not generate invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateInvoice = async () => {
    if (!customerName.trim()) {
      Alert.alert('Required', 'Please select or enter Customer Name.');
      return;
    }
    if (isNewCustomer && !customerPhone.trim()) {
      Alert.alert('Required', 'Please enter Mobile Number for new customer.');
      return;
    }
    if (lines.length === 0) {
      Alert.alert('Required', 'Please add at least one product or service.');
      return;
    }

    const targetShop = activeShopId === 'all' ? 'shop-1' : activeShopId;
    const requestedByItem = {};
    lines.forEach((l) => {
      if (l.isService || !l.itemId) return;
      const qty = Math.max(1, Number(l.quantity) || 1);
      requestedByItem[l.itemId] = (requestedByItem[l.itemId] || 0) + qty;
    });
    const insufficientList = [];
    Object.entries(requestedByItem).forEach(([itemId, reqQty]) => {
      const catalog = items.find((i) => i.id === itemId);
      if (!catalog) return;
      const avail = Number(catalog.stockByShop?.[targetShop] || 0);
      if (reqQty > avail) {
        insufficientList.push({
          itemName: catalog.name,
          available: avail,
          requested: reqQty,
          unit: catalog.unit || 'Pcs',
        });
      }
    });
    if (insufficientList.length > 0) {
      setStockWarning(insufficientList);
      return;
    }

    const belowCostRows = [];
    lines.forEach((l, idx) => {
      if (l.isService) return;
      const catalog = items.find((i) => i.id === l.itemId);
      const cost = Number(l.purchasePrice ?? catalog?.purchasePrice ?? 0);
      const entered = Math.max(0, Number(l.salePrice) || 0);
      if (cost > 0 && entered < cost) {
        belowCostRows.push({ idx, itemName: l.itemName, salePrice: entered, purchasePrice: cost });
      }
    });

    if (belowCostRows.length > 0) {
      setLowPriceWarning({ mode: 'submit', rows: belowCostRows });
      return;
    }

    await finalizeGenerateInvoice();
  };

  const handleLineBlur = (idx, field) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const val = Number(l[field]);
        if (field === 'quantity') return { ...l, quantity: String(Math.max(1, val || 1)) };
        if (field === 'discountPercent') return { ...l, discountPercent: String(Math.min(100, Math.max(0, val || 0))) };
        return { ...l, salePrice: String(Math.max(0, val || 0)) };
      })
    );

    if (field === 'salePrice') {
      const l = lines[idx];
      if (!l || l.isService) return;
      const catalog = items.find((i) => i.id === l.itemId);
      const cost = Number(l.purchasePrice ?? catalog?.purchasePrice ?? 0);
      const entered = Math.max(0, Number(l.salePrice) || 0);
      if (cost > 0 && entered < cost) {
        setLowPriceWarning({
          mode: 'blur',
          rows: [{ idx, itemName: l.itemName, salePrice: entered, purchasePrice: cost }],
        });
      }
    }
  };

  const handleShareTextReceipt = async (inv) => {
    const itemsTxt = (inv.items || [])
      .map((l) => `• ${l.item_name || l.itemName} (×${l.quantity}) = ${formatINR(l.line_total ?? l.total)}`)
      .join('\n');
    const msg = `${inv.invoice_number || inv.invoiceNumber}\nCustomer: ${inv.customer_name || inv.customerName}\nDate: ${formatDateShort(inv.invoice_date || inv.invoiceDate)}\nBarcode: ${inv.barcode_number || inv.barcodeNumber}\n\n${itemsTxt}\n\nGrand Total: ${formatINR(inv.grand_total ?? inv.grandTotal)}\nPaid: ${formatINR(inv.paid_amount ?? inv.paidAmount)}\nBalance Due: ${formatINR(inv.pending_amount ?? inv.pendingAmount)}`;

    const matchedCust = customers.find(
      (c) =>
        (inv.customer_id && c.id === inv.customer_id) ||
        (inv.customerId && c.id === inv.customerId) ||
        ((c.name || '').toLowerCase() === (inv.customer_name || inv.customerName || '').toLowerCase())
    );
    const rawPhone = String(inv.customer_phone || inv.customerPhone || matchedCust?.phone || '').replace(/[^\d+]/g, '');
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const targetPhone = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;
    const smsUrl = targetPhone
      ? `sms:${targetPhone}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(msg)}`
      : `sms:?body=${encodeURIComponent(msg)}`;

    try {
      await Linking.openURL(smsUrl);
    } catch {
      Alert.alert('Messages App Unavailable', 'Could not open the SMS / Messages app on this device.');
    }
  };

  const handleCreateWorkflow = async () => {
    if (!wfForm.customerName.trim() || !wfForm.itemId) {
      Alert.alert('Required', 'Customer and Item are required.');
      return;
    }
    const item = items.find((i) => i.id === wfForm.itemId);
    const qty = Math.max(1, Number(wfForm.quantity) || 1);
    const total = qty * Number(item?.wholesalePrice || item?.salePrice || 0);
    const targetShop = activeShopId === 'all' ? 'shop-1' : activeShopId;
    try {
      if (subTab === 'orders') {
        await mobileApi.createSalesOrder({
          shopId: targetShop,
          customerId: wfForm.customerId || null,
          customerName: wfForm.customerName.trim(),
          grandTotal: total,
          items: [{ itemId: item.id, itemName: item.name, quantity: qty, salePrice: item.wholesalePrice, total }],
        });
      } else if (subTab === 'returns') {
        await mobileApi.createSalesReturn({
          shopId: targetShop,
          customerId: wfForm.customerId || null,
          customerName: wfForm.customerName.trim(),
          invoiceNumber: wfForm.invoiceNumber.trim(),
          totalRefund: total,
          items: [{ itemId: item.id, itemName: item.name, quantity: qty, refundAmount: total, reason: wfForm.notes || 'Return' }],
        });
      } else if (subTab === 'challans') {
        await mobileApi.createDeliveryChallan({
          shopId: targetShop,
          customerId: wfForm.customerId || null,
          customerName: wfForm.customerName.trim(),
          transporter: wfForm.transporter.trim() || 'Courier',
          lrNumber: `LR-${Date.now().toString().slice(-5)}`,
          items: [{ itemId: item.id, itemName: item.name, quantity: qty }],
        });
      }
      Alert.alert('Saved', 'Sales workflow record created.');
      setViewMode('list');
      setWfForm({ customerId: '', customerName: '', itemId: '', itemName: '', quantity: '1', invoiceNumber: '', transporter: 'Delhivery Express', notes: '' });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleUpdateOrderStatus = async (order, nextStatus) => {
    try {
      await mobileApi.updateSalesOrderStatus(order.id, nextStatus);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleWhatsAppShare = (inv) => {
    const cleanPhone = String(inv.customer_phone || inv.customerPhone || '').replace(/\D/g, '');
    const text = `Hello ${inv.customer_name || inv.customerName}, your invoice *${
      inv.invoice_number || inv.invoiceNumber
    }* for *${formatINR(inv.grand_total ?? inv.grandTotal)}* is ready. Paid: ${formatINR(
      inv.paid_amount ?? inv.paidAmount
    )}, Balance Due: ${formatINR(inv.pending_amount ?? inv.pendingAmount)}. Thank you!`;
    const url = cleanPhone
      ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open WhatsApp.'));
  };

  const handleCancelInv = (inv) => {
    Alert.alert(
      'Cancel Invoice?',
      `Cancel ${inv.invoice_number || inv.invoiceNumber} and restore stock back to branch?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              await mobileApi.cancelInvoice(inv.id);
              setViewingInv(null);
              loadData();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          },
        },
      ]
    );
  };

  const filteredInvoices = invoices.filter((inv) => {
    const num = (inv.invoice_number || inv.invoiceNumber || '').toLowerCase();
    const cname = (inv.customer_name || inv.customerName || '').toLowerCase();
    const bc = (inv.barcode_number || inv.barcodeNumber || '').toLowerCase();
    const q = search.trim().toLowerCase();
    return !q || num.includes(q) || cname.includes(q) || bc.includes(q);
  });

  if (viewMode === 'wf-create') {
    const wfTitle =
      subTab === 'orders' ? 'Create Sales Order' : subTab === 'returns' ? 'Create Sales Return' : 'Create Delivery Challan';
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <View style={styles.createHeader}>
          <TouchableOpacity onPress={() => setViewMode('list')} style={{ padding: 6 }}>
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.createTitle}>{wfTitle}</Text>
            <Text style={styles.createSub}>{activeShopName}</Text>
          </View>
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <Card>
              <Text style={styles.fieldLbl}>Customer *</Text>
              <TouchableOpacity onPress={() => setWfCustPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                <Text style={{ fontWeight: '700', color: wfForm.customerName ? '#0f172a' : '#94a3b8' }}>
                  {wfForm.customerName || 'Select Customer *'}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#64748b" />
              </TouchableOpacity>

              <Text style={styles.fieldLbl}>Product *</Text>
              <TouchableOpacity onPress={() => setWfItemPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                <Text style={{ fontWeight: '700', color: wfForm.itemName ? '#0f172a' : '#94a3b8' }}>
                  {wfForm.itemName || 'Select Product *'}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#64748b" />
              </TouchableOpacity>

              <Text style={styles.fieldLbl}>Quantity *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter quantity"
                keyboardType="numeric"
                selectTextOnFocus
                value={wfForm.quantity}
                onChangeText={(t) => setWfForm({ ...wfForm, quantity: cleanNumInput(t) })}
              />

              {subTab === 'returns' ? (
                <>
                  <Text style={styles.fieldLbl}>Original Invoice Number (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. INV-A-1001"
                    value={wfForm.invoiceNumber}
                    onChangeText={(t) => setWfForm({ ...wfForm, invoiceNumber: t })}
                  />
                </>
              ) : null}

              {subTab === 'challans' ? (
                <>
                  <Text style={styles.fieldLbl}>Transporter / Courier Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Courier / Vehicle details"
                    value={wfForm.transporter}
                    onChangeText={(t) => setWfForm({ ...wfForm, transporter: t })}
                  />
                </>
              ) : null}

              <Text style={styles.fieldLbl}>Notes / Reason</Text>
              <TextInput
                style={styles.input}
                placeholder="Notes or return reason"
                value={wfForm.notes}
                onChangeText={(t) => setWfForm({ ...wfForm, notes: t })}
              />

              <PrimaryButton title="Submit Record" onPress={handleCreateWorkflow} style={{ marginTop: 4 }} />
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>

        <SearchablePickerModal
          visible={wfCustPicker}
          onClose={() => setWfCustPicker(false)}
          title="Select Customer"
          options={customers.map((c) => ({ id: c.id, label: c.name, sublabel: c.phone, raw: c }))}
          onSelect={(opt) => opt?.raw && setWfForm({ ...wfForm, customerId: opt.raw.id, customerName: opt.raw.name })}
        />
        <SearchablePickerModal
          visible={wfItemPicker}
          onClose={() => setWfItemPicker(false)}
          title="Select Product"
          options={items.map((i) => ({ id: i.id, label: i.name, sublabel: `BC: ${i.barcode} • ₹${i.wholesalePrice}`, raw: i }))}
          onSelect={(opt) => opt?.raw && setWfForm({ ...wfForm, itemId: opt.raw.id, itemName: opt.raw.name })}
        />
      </SafeAreaView>
    );
  }

  if (viewMode === 'create') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <View style={styles.createHeader}>
          <TouchableOpacity onPress={() => setViewMode('list')} style={{ padding: 6 }}>
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.createTitle}>New Sales Invoice</Text>
            <Text style={styles.createSub}>{activeShopName} • Tax-Free Billing</Text>
          </View>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {/* Rate Tier Toggle */}
          <Card>
            <Text style={styles.label}>Billing Rate Mode</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {['Wholesale', 'Retail'].map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => handleTogglePriceMode(m)}
                  style={[
                    styles.tierBtn,
                    priceMode === m && { backgroundColor: m === 'Retail' ? '#059669' : '#4f46e5', borderColor: 'transparent' },
                  ]}
                >
                  <Text style={[styles.tierTxt, priceMode === m && { color: '#fff' }]}>{m} Rate</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Card>

          {/* Customer */}
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Customer *</Text>
              {isNewCustomer ? <Badge label="New Customer" variant="success" /> : null}
            </View>
            <TouchableOpacity onPress={() => setCustPickerOpen(true)} style={styles.pickerBtn}>
              <Text style={{ fontWeight: '700', color: customerName ? '#0f172a' : '#94a3b8' }}>
                {customerName || 'Tap to search or add customer...'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>

            {isNewCustomer ? (
              <View style={{ marginTop: 10 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Mobile Number *"
                  keyboardType="phone-pad"
                  value={customerPhone}
                  onChangeText={setCustomerPhone}
                />
                <TextInput
                  style={[styles.input, { marginBottom: 0 }]}
                  placeholder="Address / City (Optional)"
                  value={customerAddress}
                  onChangeText={setCustomerAddress}
                />
              </View>
            ) : customerPhone ? (
              <Text style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>Phone: {customerPhone}</Text>
            ) : null}
          </Card>

          {/* Barcode Scan & Add Items */}
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Invoice Items ({lines.length})</Text>
              <TouchableOpacity onPress={() => setItemPickerOpen(true)}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>+ Pick Item</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="Type barcode, SKU or name..."
                value={barcodeText}
                onChangeText={setBarcodeText}
                onSubmitEditing={() => handleScanAdd()}
              />
              {barcodeText.trim() ? (
                <TouchableOpacity onPress={() => handleScanAdd()} style={[styles.scanAddBtn, { backgroundColor: '#4f46e5' }]}>
                  <Ionicons name="add" size={16} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Add</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => setScannerOpen(true)} style={styles.scanAddBtn}>
                <Ionicons name="camera-outline" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Scan</Text>
              </TouchableOpacity>
            </View>

            {barcodeText.trim().length >= 2 ? (
              <View style={{ backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 8 }}>
                {items
                  .filter((i) => {
                    const q = barcodeText.trim().toLowerCase();
                    return i.name.toLowerCase().includes(q) || (i.barcode || '').includes(q) || (i.sku || '').toLowerCase().includes(q);
                  })
                  .slice(0, 4)
                  .map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => {
                        addItemLine(m);
                        setBarcodeText('');
                      }}
                      style={{ padding: 9, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', flexDirection: 'row', justifyContent: 'space-between' }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', flex: 1 }} numberOfLines={1}>{m.name}</Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#4f46e5' }}>+ {formatINR(getRate(m))}</Text>
                    </TouchableOpacity>
                  ))}
              </View>
            ) : null}

            <TouchableOpacity
              onPress={() => setAttachModalOpen(true)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', paddingVertical: 8, borderRadius: 10, marginBottom: 10 }}
            >
              <Ionicons name="attach-outline" size={16} color="#047857" />
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#047857' }}>
                {attachedBill ? `Change Bill (${attachedBill.name})` : 'Attach Customer Bill (Photo / PDF)'}
              </Text>
            </TouchableOpacity>

            {attachedBill ? (
              <View style={styles.attachedBar}>
                <Ionicons name="document-attach-outline" size={16} color="#059669" />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: '#065f46' }} numberOfLines={1}>
                  Bill Attached: {attachedBill.name}
                </Text>
                <TouchableOpacity onPress={() => setAttachedBill(null)}>
                  <Ionicons name="close-circle" size={18} color="#be123c" />
                </TouchableOpacity>
              </View>
            ) : null}

            {lines.map((line, idx) => {
              const catalog = items.find((i) => i.id === line.itemId);
              const cost = Number(line.purchasePrice ?? catalog?.purchasePrice ?? 0);
              const isBelowCost = !line.isService && cost > 0 && line.salePrice !== '' && Number(line.salePrice) < cost;
              const targetShop = activeShopId === 'all' ? 'shop-1' : activeShopId;
              const availStock = catalog ? Number(catalog.stockByShop?.[targetShop] || 0) : null;
              const isOverStock = !line.isService && availStock !== null && Number(line.quantity || 0) > availStock;
              return (
              <View key={idx} style={[styles.lineBox, (isBelowCost || isOverStock) && { borderColor: isOverStock ? '#e11d48' : '#f59e0b', backgroundColor: isOverStock ? '#fff1f2' : '#fffbeb' }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ flex: 1, fontWeight: '700', color: '#0f172a', fontSize: 13 }}>
                    {line.itemName}
                  </Text>
                  <TouchableOpacity onPress={() => setLines(lines.filter((_, i) => i !== idx))}>
                    <Ionicons name="trash-outline" size={17} color="#e11d48" />
                  </TouchableOpacity>
                </View>
                {isOverStock ? (
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#be123c', marginTop: 3 }}>
                    ⚠ Stock se zyada qty! Available: {availStock} {catalog?.unit || 'Pcs'}
                  </Text>
                ) : null}
                {isBelowCost ? (
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#b45309', marginTop: 3 }}>
                    ⚠ Below Purchase Cost ({formatINR(cost)})
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tinyLbl}>Rate (₹)</Text>
                    <TextInput
                      ref={(el) => {
                        priceRefs.current[idx] = el;
                      }}
                      style={[styles.smallInput, isBelowCost && { borderColor: '#f59e0b', color: '#b45309' }]}
                      keyboardType="numeric"
                      selectTextOnFocus
                      value={String(line.salePrice)}
                      onChangeText={(t) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, salePrice: cleanNumInput(t) } : l))
                        )
                      }
                      onBlur={() => handleLineBlur(idx, 'salePrice')}
                    />
                  </View>
                  <View style={{ width: 65 }}>
                    <Text style={styles.tinyLbl}>Qty</Text>
                    <TextInput
                      style={styles.smallInput}
                      keyboardType="numeric"
                      selectTextOnFocus
                      value={String(line.quantity)}
                      onChangeText={(t) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: cleanNumInput(t) } : l))
                        )
                      }
                      onBlur={() => handleLineBlur(idx, 'quantity')}
                    />
                  </View>
                  <View style={{ width: 65 }}>
                    <Text style={styles.tinyLbl}>Disc %</Text>
                    <TextInput
                      style={styles.smallInput}
                      keyboardType="numeric"
                      selectTextOnFocus
                      value={String(line.discountPercent)}
                      onChangeText={(t) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, discountPercent: cleanNumInput(t) } : l))
                        )
                      }
                      onBlur={() => handleLineBlur(idx, 'discountPercent')}
                    />
                  </View>
                </View>
              </View>
            )})}
          </Card>

          {/* Split Payment & Totals */}
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Payment Tender Settlement</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setSplitPay({ cash: String(netPayableAfterAdvance), upi: '', bank: '', card: '' })}
                  style={styles.quickPayPill}
                >
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#047857' }}>Full Cash</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setSplitPay({ cash: '', upi: String(netPayableAfterAdvance), bank: '', card: '' })}
                  style={[styles.quickPayPill, { backgroundColor: '#eef2ff' }]}
                >
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#4338ca' }}>Full UPI</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>Extra Bill Discount (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={extraDiscount}
                  onChangeText={(t) => setExtraDiscount(cleanNumInput(t))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>Less: Advance Paid (₹)</Text>
                <TextInput
                  style={[styles.input, { borderColor: '#a7f3d0', backgroundColor: '#ecfdf5', color: '#047857' }]}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={advancePaidInput}
                  onChangeText={(t) => setAdvancePaidInput(cleanNumInput(t))}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>Cash (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={splitPay.cash}
                  onChangeText={(t) => setSplitPay({ ...splitPay, cash: cleanNumInput(t) })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>UPI (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={splitPay.upi}
                  onChangeText={(t) => setSplitPay({ ...splitPay, upi: cleanNumInput(t) })}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>Bank Transfer (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={splitPay.bank}
                  onChangeText={(t) => setSplitPay({ ...splitPay, bank: cleanNumInput(t) })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tinyLbl}>Card (₹)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder="0"
                  value={splitPay.card}
                  onChangeText={(t) => setSplitPay({ ...splitPay, card: cleanNumInput(t) })}
                />
              </View>
            </View>

            <View style={styles.totalBox}>
              {itemsSubtotal > 0 ? (
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 12, color: '#64748b' }}>Products / Parts:</Text>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>{formatINR(itemsSubtotal)}</Text>
                </View>
              ) : null}
              {serviceSubtotal > 0 ? (
                <View style={[styles.rowBetween, { marginTop: 3 }]}>
                  <Text style={{ fontSize: 12, color: '#64748b' }}>Repair / Service:</Text>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>{formatINR(serviceSubtotal)}</Text>
                </View>
              ) : null}
              <View style={[styles.rowBetween, { marginTop: 3 }]}>
                <Text style={{ fontSize: 12, color: '#475569', fontWeight: '700' }}>Gross Subtotal:</Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0f172a' }}>{formatINR(subtotal)}</Text>
              </View>
              {totalDiscount > 0 ? (
                <View style={[styles.rowBetween, { marginTop: 3 }]}>
                  <Text style={{ fontSize: 12, color: '#047857', fontWeight: '700' }}>Discount Deducted (-):</Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#047857' }}>-{formatINR(totalDiscount)}</Text>
                </View>
              ) : null}
              <View style={[styles.rowBetween, { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                <Text style={{ fontWeight: '800', color: '#334155' }}>Grand Total (Bill):</Text>
                <Text style={{ fontWeight: '900', fontSize: 17, color: '#4338ca' }}>{formatINR(grandTotal)}</Text>
              </View>
              {advanceAdjusted > 0 ? (
                <>
                  <View style={[styles.rowBetween, { marginTop: 4 }]}>
                    <Text style={{ fontSize: 12, color: '#047857', fontWeight: '700' }}>Less: Advance Paid (-):</Text>
                    <Text style={{ fontSize: 12, color: '#047857', fontWeight: '800' }}>-{formatINR(advanceAdjusted)}</Text>
                  </View>
                  <View style={[styles.rowBetween, { marginTop: 4 }]}>
                    <Text style={{ fontSize: 13, color: '#0f172a', fontWeight: '800' }}>Net Payable Now:</Text>
                    <Text style={{ fontSize: 15, color: '#0f172a', fontWeight: '900' }}>{formatINR(netPayableAfterAdvance)}</Text>
                  </View>
                </>
              ) : null}
              <View style={[styles.rowBetween, { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                <Text style={{ fontSize: 12, color: '#047857', fontWeight: '700' }}>Paid Now: {formatINR(tenderCollectedNow)}</Text>
                <Text style={{ fontSize: 12, color: '#be123c', fontWeight: '700' }}>Balance Due: {formatINR(pendingDue)}</Text>
              </View>
              {excessTender > 0 ? (
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#b45309', marginTop: 4 }}>
                  ⚠ Excess collected: Return {formatINR(excessTender)} change to customer
                </Text>
              ) : null}
            </View>

            <PrimaryButton
              title={saving ? 'Generating Invoice...' : 'Generate Invoice'}
              icon="checkmark-circle-outline"
              disabled={saving}
              onPress={handleGenerateInvoice}
              style={{ marginTop: 12 }}
            />
          </Card>
        </ScrollView>
        </KeyboardAvoidingView>

        <SearchablePickerModal
          visible={custPickerOpen}
          onClose={() => setCustPickerOpen(false)}
          title="Select or Add Customer"
          allowCreate
          createLabel="New Customer"
          options={customers.map((c) => ({
            id: c.id,
            label: c.name,
            sublabel: `${c.phone || 'No mobile'} • ${c.customerType}`,
            raw: c,
          }))}
          onSelect={(opt) => {
            if (opt.raw) {
              setCustomerId(opt.raw.id);
              setCustomerName(opt.raw.name);
              setCustomerPhone(opt.raw.phone || '');
              setIsNewCustomer(false);
              if (opt.raw.customerType === 'Consumer') handleTogglePriceMode('Retail');
              else if (opt.raw.customerType === 'Wholesaler') handleTogglePriceMode('Wholesale');
            } else {
              setCustomerId('');
              setCustomerName(opt.label);
              setCustomerPhone('');
              setIsNewCustomer(true);
            }
          }}
        />

        <SearchablePickerModal
          visible={itemPickerOpen}
          onClose={() => setItemPickerOpen(false)}
          title="Pick Product for Invoice"
          options={items.map((i) => ({
            id: i.id,
            label: i.name,
            sublabel: `BC: ${i.barcode} • MRP: ₹${i.mrp} • Min Wholesale: ${i.minWholesaleQty || 1}`,
            badge: `₹${getRate(i)}`,
            searchText: `${i.name} ${i.barcode} ${i.sku}`,
            raw: i,
          }))}
          onSelect={(opt) => opt?.raw && addItemLine(opt.raw)}
        />

        {/* Insufficient Stock Blocking Modal */}
        <Modal
          visible={Boolean(stockWarning)}
          transparent
          animationType="fade"
          onRequestClose={() => setStockWarning(null)}
        >
          <View style={styles.warnOverlay}>
            <View style={styles.warnCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Ionicons name="alert-circle" size={24} color="#e11d48" />
                <Text style={{ fontSize: 16, fontWeight: '900', color: '#0f172a', flex: 1 }}>
                  Insufficient Stock!
                </Text>
              </View>
              <Text style={{ fontSize: 12, color: '#475569', marginBottom: 10 }}>
                Available stock se zyada quantity enter ki gayi hai — invoice generate nahi ho sakti:
              </Text>
              {(stockWarning || []).map((r, i) => (
                <View key={i} style={[styles.warnRow, { backgroundColor: '#fff1f2', borderColor: '#fecdd3' }]}>
                  <Text style={{ fontWeight: '800', color: '#0f172a', fontSize: 13 }}>{r.itemName}</Text>
                  <Text style={{ fontSize: 12, color: '#be123c', fontWeight: '700', marginTop: 2 }}>
                    Available: {r.available} {r.unit} | Requested: {r.requested} {r.unit}
                  </Text>
                </View>
              ))}
              <PrimaryButton title="Fix Quantity" onPress={() => setStockWarning(null)} style={{ marginTop: 10 }} />
            </View>
          </View>
        </Modal>

        <CameraBarcodeScannerModal
          visible={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScanned={(code) => handleScanAdd(code)}
        />

        <BillAttachmentModal
          visible={attachModalOpen}
          onClose={() => setAttachModalOpen(false)}
          title="Attach Sales Bill from Phone"
          onAttached={(file) => setAttachedBill(file)}
        />

        {/* Below Purchase Price Warning Modal */}
        <Modal
          visible={Boolean(lowPriceWarning)}
          transparent
          animationType="fade"
          onRequestClose={() => setLowPriceWarning(null)}
        >
          <View style={styles.warnOverlay}>
            <View style={styles.warnCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Ionicons name="warning" size={24} color="#d97706" />
                <Text style={{ fontSize: 16, fontWeight: '900', color: '#0f172a', flex: 1 }}>
                  Purchase Price Se Kam Rate!
                </Text>
              </View>
              <Text style={{ fontSize: 12, color: '#475569', marginBottom: 10 }}>
                Aapne purchase cost se kam sale price enter kiya hai:
              </Text>
              {(lowPriceWarning?.rows || []).map((r, i) => (
                <View key={i} style={styles.warnRow}>
                  <Text style={{ fontWeight: '800', color: '#0f172a', fontSize: 13 }}>{r.itemName}</Text>
                  <Text style={{ fontSize: 12, color: '#be123c', fontWeight: '700', marginTop: 2 }}>
                    Entered: {formatINR(r.salePrice)} | Purchase Price: {formatINR(r.purchasePrice)}
                  </Text>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                <PrimaryButton
                  title="Edit Price"
                  onPress={() => {
                    const idx = lowPriceWarning?.rows?.[0]?.idx;
                    setLowPriceWarning(null);
                    setTimeout(() => priceRefs.current?.[idx]?.focus?.(), 150);
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  title="Close"
                  variant="secondary"
                  onPress={() => setLowPriceWarning(null)}
                  style={{ flex: 1 }}
                />
              </View>
              {lowPriceWarning?.mode === 'submit' ? (
                <PrimaryButton
                  title="Continue Anyway"
                  variant="danger"
                  onPress={() => {
                    setLowPriceWarning(null);
                    finalizeGenerateInvoice();
                  }}
                  style={{ marginTop: 8 }}
                />
              ) : null}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <AppTopHeader
        title="Sales & Workflows"
        subtitle={activeShopName}
        activeShopName={activeShopName}
        isAdmin={isAdmin}
        onPressShop={onOpenShopPicker}
        rightIcon={canCreate ? 'add' : undefined}
        onPressRight={() => (subTab === 'invoices' ? setViewMode('create') : setViewMode('wf-create'))}
      />

      <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 8, alignItems: 'center' }}
        >
          {[
            { id: 'invoices', label: `Invoices (${invoices.length})` },
            { id: 'orders', label: `Orders (${salesOrders.length})` },
            { id: 'returns', label: `Returns (${salesReturns.length})` },
            { id: 'challans', label: `Challans (${challans.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => setSubTab(t.id)}
              style={[styles.tabPill, subTab === t.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: subTab === t.id ? '#fff' : '#475569' }}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {subTab === 'invoices' && (
        <>
          <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={16} color="#64748b" />
              <TextInput
                style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 13 }}
                placeholder="Search invoice #, customer or barcode..."
                value={search}
                onChangeText={setSearch}
              />
            </View>
          </View>

          <FlatList
            data={filteredInvoices}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40, fontSize: 13 }}>
                No sales invoices recorded yet.
              </Text>
            }
            renderItem={({ item }) => {
              const pStatus = item.payment_status || item.paymentStatus || 'Paid';
              return (
                <TouchableOpacity onPress={() => setViewingInv(item)}>
                  <Card>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: '800', color: '#4338ca', fontSize: 13 }}>
                        {item.invoice_number || item.invoiceNumber}
                      </Text>
                      <Badge
                        label={item.status === 'Cancelled' ? 'Cancelled' : pStatus}
                        variant={
                          item.status === 'Cancelled'
                            ? 'danger'
                            : pStatus === 'Paid'
                            ? 'success'
                            : 'warning'
                        }
                      />
                    </View>
                    <Text style={{ fontWeight: '700', color: '#0f172a', fontSize: 14, marginTop: 4 }}>
                      {item.customer_name || item.customerName}
                    </Text>
                    <View style={[styles.rowBetween, { marginTop: 8 }]}>
                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                        {formatDateShort(item.invoice_date || item.invoiceDate)} • {item.items?.length || 0} items
                      </Text>
                      <Text style={{ fontWeight: '900', color: '#0f172a', fontSize: 15 }}>
                        {formatINR(item.grand_total ?? item.grandTotal)}
                      </Text>
                    </View>
                  </Card>
                </TouchableOpacity>
              );
            }}
          />
        </>
      )}

      {subTab === 'orders' && (
        <FlatList
          data={salesOrders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListHeaderComponent={
            <PrimaryButton title="New Sales Order" icon="add" onPress={() => setViewMode('wf-create')} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: o }) => (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#4338ca' }}>{o.orderNumber || o.order_number}</Text>
                <Badge label={o.status || 'Pending'} variant={o.status === 'Delivered' ? 'success' : 'warning'} />
              </View>
              <Text style={{ fontWeight: '700', marginTop: 4 }}>{o.customerName || o.customer_name}</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {formatDateShort(o.date || o.order_date)} • {formatINR(o.grandTotal ?? o.grand_total)}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {ORDER_STATUSES.map((st) => (
                    <TouchableOpacity
                      key={st}
                      onPress={() => handleUpdateOrderStatus(o, st)}
                      style={[styles.miniPill, o.status === st && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '700', color: o.status === st ? '#fff' : '#475569' }}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </Card>
          )}
        />
      )}

      {subTab === 'returns' && (
        <FlatList
          data={salesReturns}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListHeaderComponent={
            <PrimaryButton title="Record Sales Return" icon="return-down-back-outline" onPress={() => setViewMode('wf-create')} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: r }) => (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#be123c' }}>{r.returnNumber || r.return_number}</Text>
                <Badge label={r.status || 'Approved'} variant="danger" />
              </View>
              <Text style={{ fontWeight: '700', marginTop: 4 }}>{r.customerName || r.customer_name}</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                Ref: {r.invoiceNumber || r.invoice_number || '—'} • Refund: {formatINR(r.totalRefund ?? r.total_refund)}
              </Text>
            </Card>
          )}
        />
      )}

      {subTab === 'challans' && (
        <FlatList
          data={challans}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListHeaderComponent={
            <PrimaryButton title="Create Delivery Challan" icon="car-outline" onPress={() => setViewMode('wf-create')} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: d }) => (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#0369a1' }}>{d.challanNumber || d.challan_number}</Text>
                <Badge label={d.status || 'Dispatched'} variant="info" />
              </View>
              <Text style={{ fontWeight: '700', marginTop: 4 }}>{d.customerName || d.customer_name}</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {d.transporter} • LR: {d.lrNumber || d.lr_number} • {formatDateShort(d.date || d.challan_date)}
              </Text>
            </Card>
          )}
        />
      )}

      {/* Invoice Detail Modal */}
      <Modal visible={Boolean(viewingInv)} animationType="slide" onRequestClose={() => setViewingInv(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.createHeader}>
            <Text style={[styles.createTitle, { flex: 1 }]}>
              {viewingInv?.invoice_number || viewingInv?.invoiceNumber}
            </Text>
            <TouchableOpacity onPress={() => setViewingInv(null)}>
              <Ionicons name="close" size={24} color="#334155" />
            </TouchableOpacity>
          </View>
          {viewingInv ? (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              <Card>
                <Text style={{ fontWeight: '800', fontSize: 16, color: '#0f172a' }}>
                  {viewingInv.customer_name || viewingInv.customerName}
                </Text>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Date: {formatDateShort(viewingInv.invoice_date || viewingInv.invoiceDate)} • Barcode:{' '}
                  {viewingInv.barcode_number || viewingInv.barcodeNumber}
                </Text>
              </Card>

              <Card>
                <Text style={styles.label}>Line Items</Text>
                {(viewingInv.items || []).map((l, idx) => (
                  <View key={idx} style={styles.detailRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '700', fontSize: 13 }}>{l.item_name || l.itemName}</Text>
                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                        {l.quantity} × {formatINR(l.sale_price ?? l.salePrice)}
                      </Text>
                    </View>
                    <Text style={{ fontWeight: '800', fontSize: 13 }}>
                      {formatINR(l.line_total ?? l.total)}
                    </Text>
                  </View>
                ))}
              </Card>

              <Card>
                <Text style={styles.label}>Payment Modes Used</Text>
                {Number(viewingInv.cash_paid ?? viewingInv.paymentBreakdown?.cash ?? 0) > 0 && (
                  <Text style={styles.payUsed}>
                    Cash: {formatINR(viewingInv.cash_paid ?? viewingInv.paymentBreakdown?.cash)}
                  </Text>
                )}
                {Number(viewingInv.upi_paid ?? viewingInv.paymentBreakdown?.upi ?? 0) > 0 && (
                  <Text style={styles.payUsed}>
                    UPI: {formatINR(viewingInv.upi_paid ?? viewingInv.paymentBreakdown?.upi)}
                  </Text>
                )}
                {Number(viewingInv.bank_paid ?? viewingInv.paymentBreakdown?.bank ?? 0) > 0 && (
                  <Text style={styles.payUsed}>
                    Bank Transfer: {formatINR(viewingInv.bank_paid ?? viewingInv.paymentBreakdown?.bank)}
                  </Text>
                )}
                {Number(viewingInv.card_paid ?? viewingInv.paymentBreakdown?.card ?? 0) > 0 && (
                  <Text style={styles.payUsed}>
                    Card: {formatINR(viewingInv.card_paid ?? viewingInv.paymentBreakdown?.card)}
                  </Text>
                )}
                <View style={[styles.rowBetween, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                  <Text style={{ fontWeight: '800', fontSize: 15 }}>Grand Total:</Text>
                  <Text style={{ fontWeight: '900', fontSize: 17, color: '#4f46e5' }}>
                    {formatINR(viewingInv.grand_total ?? viewingInv.grandTotal)}
                  </Text>
                </View>
              </Card>

              <PrimaryButton
                title="Send Receipt via SMS"
                icon="chatbubble-ellipses-outline"
                onPress={() => handleShareTextReceipt(viewingInv)}
                style={{ marginBottom: 10 }}
              />

              <PrimaryButton
                title="Share on WhatsApp"
                icon="logo-whatsapp"
                variant="success"
                onPress={() => handleWhatsAppShare(viewingInv)}
                style={{ marginBottom: 10 }}
              />

              {viewingInv.status !== 'Cancelled' ? (
                <PrimaryButton
                  title="Cancel Invoice & Restore Stock"
                  icon="ban-outline"
                  variant="danger"
                  onPress={() => handleCancelInv(viewingInv)}
                />
              ) : null}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  createHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 8,
  },
  createTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  createSub: { fontSize: 11, color: '#64748b' },
  label: { fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 8 },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 5 },
  tinyLbl: { fontSize: 10, fontWeight: '700', color: '#64748b', marginBottom: 3 },
  tierBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  tierTxt: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    marginBottom: 10,
  },
  smallInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 7,
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '700',
  },
  scanAddBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lineBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  quickPayPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#ecfdf5' },
  totalBox: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  payUsed: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 3 },
  tabPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  miniPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1' },
  warnOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.65)', justifyContent: 'center', padding: 20 },
  warnCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  warnRow: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10, padding: 10, marginBottom: 6 },
  attachedBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', padding: 8, borderRadius: 10, marginBottom: 10 },
});
