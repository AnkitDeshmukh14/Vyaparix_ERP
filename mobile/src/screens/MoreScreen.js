import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  FlatList,
  Alert,
  SafeAreaView,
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
import PasswordSecurityModal from '../components/PasswordSecurityModal';
import ReportsPanel from './ReportsPanel';
import AdminSetupPanel from './AdminSetupPanel';
import SubscriptionScreen from './SubscriptionScreen';
import CameraBarcodeScannerModal from '../components/CameraBarcodeScannerModal';
import BillAttachmentModal from '../components/BillAttachmentModal';

export default function MoreScreen({
  user,
  repairOnly = false,
  activeShopId,
  activeShopName,
  onOpenShopPicker,
  pendingAction,
  onClearPendingAction,
  onLogout,
  onSubscriptionUpdated,
}) {
  const [subPage, setSubPage] = useState('menu'); // 'menu' | 'purchases' | 'create-purchase' | 'purchase-orders' | 'payments' | 'cash' | 'expenses' | 'reports' | 'employees' | 'shops' | 'settings' | 'profile'
  const [purchases, setPurchases] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [payments, setPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [cashAdj, setCashAdj] = useState([]);
  const [cashFlowReport, setCashFlowReport] = useState(null);
  const [poForm, setPoForm] = useState({ supplierId: '', supplierName: '', itemId: '', itemName: '', quantity: '5', notes: '' });
  const [poSuppPicker, setPoSuppPicker] = useState(false);
  const [poItemPicker, setPoItemPicker] = useState(false);

  // Create Purchase Bill State (Inline Supplier + Scan & Add + Split Payments)
  const [suppName, setSuppName] = useState('');
  const [suppId, setSuppId] = useState('');
  const [suppPhone, setSuppPhone] = useState('');
  const [purBarcode, setPurBarcode] = useState('');
  const [purLines, setPurLines] = useState([]);
  const [purPay, setPurPay] = useState({ cash: '', upi: '', bank: '', card: '', cheque: '' });
  const [suppPicker, setSuppPicker] = useState(false);
  const [purItemPicker, setPurItemPicker] = useState(false);
  const [purScannerOpen, setPurScannerOpen] = useState(false);
  const [purAttachOpen, setPurAttachOpen] = useState(false);
  const [purAttachedBill, setPurAttachedBill] = useState(null);

  // Quick Payment / Expense / Cash Adj forms
  const [payForm, setPayForm] = useState({ direction: 'IN', partyName: '', amount: '', paymentMethod: 'Cash', reference: '', notes: '' });
  const [expForm, setExpForm] = useState({ category: 'Tea & Packaging', amount: '', paymentMethod: 'Cash', description: '' });
  const [cashForm, setCashForm] = useState({ type: 'Increase', amount: '', reason: 'Cash Count Correction', notes: '' });
  const [pwdModalOpen, setPwdModalOpen] = useState(false);

  const isAdmin = user?.role === 'Admin';
  const canViewProfit = hasPerm(user, 'view_profit_loss');
  const canAdjustCash = hasPerm(user, 'cash_adjustment');
  const canViewEmployees = hasPerm(user, 'view_employees');

  const loadSubPageData = useCallback(async (target) => {
    try {
      if (target === 'purchases' || target === 'create-purchase' || target === 'purchase-orders') {
        const [pb, sups, its, boot] = await Promise.all([
          mobileApi.getPurchaseBills().catch(() => []),
          mobileApi.getSuppliers().catch(() => []),
          mobileApi.getItems().catch(() => []),
          mobileApi.getBootstrap(activeShopId).catch(() => null),
        ]);
        setPurchases(Array.isArray(pb) ? pb : []);
        setSuppliers(Array.isArray(sups) ? sups : []);
        setItems(Array.isArray(its) ? its : []);
        const matchShop = (row) => activeShopId === 'all' || (row.shopId || row.shop_id || 'shop-1') === activeShopId;
        setPurchaseOrders((boot?.purchaseOrders || []).filter(matchShop));
      } else if (target === 'payments') {
        const [pay, custs, sups] = await Promise.all([
          mobileApi.getPayments().catch(() => []),
          mobileApi.getCustomers().catch(() => []),
          mobileApi.getSuppliers().catch(() => []),
        ]);
        setPayments(Array.isArray(pay) ? pay : []);
        setCustomers(Array.isArray(custs) ? custs : []);
        setSuppliers(Array.isArray(sups) ? sups : []);
      } else if (target === 'cash') {
        const [ca, cf] = await Promise.all([
          mobileApi.getCashAdjustments().catch(() => []),
          mobileApi.getCashFlow().catch(() => null),
        ]);
        setCashAdj(Array.isArray(ca) ? ca : []);
        setCashFlowReport(cf);
      } else if (target === 'expenses') {
        const ex = await mobileApi.getExpenses().catch(() => []);
        setExpenses(Array.isArray(ex) ? ex : []);
      }
    } catch {
      // handled gracefully
    }
  }, [activeShopId]);

  useEffect(() => {
    if (subPage !== 'menu') loadSubPageData(subPage);
  }, [subPage, activeShopId, loadSubPageData]);

  useEffect(() => {
    if (pendingAction?.type === 'create-purchase') {
      setSubPage('create-purchase');
      onClearPendingAction?.();
    }
  }, [pendingAction, onClearPendingAction]);

  const addPurchaseItem = (item) => {
    setPurLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id);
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
          quantity: '1',
          purchasePrice: String(Number(item.purchasePrice || 0)),
        },
      ];
    });
  };

  const handleScanAddPurchase = async (overrideCode) => {
    const q = (typeof overrideCode === 'string' ? overrideCode : purBarcode).trim();
    if (!q) {
      Alert.alert('Info', 'Enter barcode/SKU/name or tap Scan to open camera.');
      return;
    }
    const found = items.find(
      (i) =>
        i.barcode === q ||
        (i.sku || '').toLowerCase() === q.toLowerCase() ||
        i.name.toLowerCase().includes(q.toLowerCase())
    );
    if (!found) {
      Alert.alert('Not Found', `No product found for "${q}".`);
      return;
    }
    addPurchaseItem(found);
    setPurBarcode('');
  };

  const handleSavePurchase = async () => {
    if (!suppName.trim() || purLines.length === 0) {
      Alert.alert('Required', 'Supplier and at least one purchase item are required.');
      return;
    }
    try {
      await mobileApi.createPurchaseBill({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        supplierId: suppId || null,
        supplierName: suppName.trim(),
        supplierPhone: suppPhone.trim(),
        paymentBreakdown: {
          cash: Math.max(0, Number(purPay.cash) || 0),
          upi: Math.max(0, Number(purPay.upi) || 0),
          bank: Math.max(0, Number(purPay.bank) || 0),
          card: Math.max(0, Number(purPay.card) || 0),
          cheque: Math.max(0, Number(purPay.cheque) || 0),
        },
        items: purLines.map((l) => ({
          ...l,
          quantity: Math.max(1, Number(l.quantity) || 1),
          purchasePrice: Math.max(0, Number(l.purchasePrice) || 0),
        })),
      });
      Alert.alert('Saved', 'Purchase Bill saved & stock batches recorded!');
      setPurLines([]);
      setSuppName('');
      setSuppId('');
      setPurAttachedBill(null);
      setPurPay({ cash: '', upi: '', bank: '', card: '', cheque: '' });
      setSubPage('purchases');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleRecordPayment = async () => {
    if (!payForm.partyName.trim() || Number(payForm.amount) <= 0) {
      Alert.alert('Required', 'Party name and positive amount required.');
      return;
    }
    try {
      await mobileApi.createPayment({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        direction: payForm.direction,
        partyName: payForm.partyName.trim(),
        amount: Math.max(0, Number(payForm.amount) || 0),
        paymentMethod: payForm.paymentMethod,
        reference: payForm.reference,
        notes: payForm.notes,
      });
      Alert.alert('Saved', 'Payment recorded!');
      setPayForm({ ...payForm, partyName: '', amount: '', reference: '', notes: '' });
      loadSubPageData('payments');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleRecordExpense = async () => {
    if (!expForm.category.trim() || Number(expForm.amount) <= 0) {
      Alert.alert('Required', 'Category and positive amount required.');
      return;
    }
    try {
      await mobileApi.createExpense({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        category: expForm.category.trim(),
        amount: Math.max(0, Number(expForm.amount) || 0),
        paymentMethod: expForm.paymentMethod,
        description: expForm.description,
      });
      Alert.alert('Saved', 'Expense added!');
      setExpForm({ category: 'Tea & Packaging', amount: '', paymentMethod: 'Cash', description: '' });
      loadSubPageData('expenses');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleRecordCashAdj = async () => {
    if (Number(cashForm.amount) <= 0) {
      Alert.alert('Required', 'Positive cash adjustment amount required.');
      return;
    }
    try {
      await mobileApi.createCashAdjustment({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        type: cashForm.type,
        amount: Math.max(0, Number(cashForm.amount) || 0),
        reason: cashForm.reason,
        notes: cashForm.notes,
      });
      Alert.alert('Saved', 'Cash adjustment logged!');
      setCashForm({ type: 'Increase', amount: '', reason: 'Cash Count Correction', notes: '' });
      loadSubPageData('cash');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleCreatePurchaseOrder = async () => {
    if (!poForm.supplierName.trim() || !poForm.itemId) {
      Alert.alert('Required', 'Supplier and Item are required.');
      return;
    }
    const item = items.find((i) => i.id === poForm.itemId);
    const qty = Math.max(1, Number(poForm.quantity) || 1);
    const rate = Number(item?.purchasePrice || 0);
    try {
      await mobileApi.createPurchaseOrder({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        supplierId: poForm.supplierId || null,
        supplierName: poForm.supplierName.trim(),
        grandTotal: qty * rate,
        items: [{ itemId: item.id, itemName: item.name, quantity: qty, purchasePrice: rate, total: qty * rate }],
        notes: poForm.notes,
      });
      Alert.alert('Created', 'Purchase Order created!');
      setPoForm({ supplierId: '', supplierName: '', itemId: '', itemName: '', quantity: '5', notes: '' });
      loadSubPageData('purchase-orders');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleReceivePO = async (po) => {
    try {
      await mobileApi.receivePurchaseOrder(po.id);
      Alert.alert('Received', 'PO stock inwarded to branch!');
      loadSubPageData('purchase-orders');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleCancelPurchaseBill = (bill) => {
    Alert.alert('Cancel Purchase Bill?', `Reverse stock for ${bill.bill_number || bill.billNumber}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await mobileApi.cancelPurchaseBill(bill.id);
            loadSubPageData('purchases');
          } catch (err) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  if (subPage === 'menu') {
    const tiles = repairOnly
      ? [{ id: 'profile', title: 'My Account Profile', sub: 'Read-only info & Change Password', icon: 'person-circle-outline', color: '#4338ca' }]
      : [
          { id: 'purchases', title: 'Purchase Bills', sub: 'Record bills, split pay & batches', icon: 'cart-outline', color: '#0284c7' },
      { id: 'purchase-orders', title: 'Purchase Orders', sub: 'Create POs & receive inward stock', icon: 'clipboard-outline', color: '#0369a1' },
      { id: 'payments', title: 'Payments In / Out', sub: 'Receipts, vouchers & notes', icon: 'card-outline', color: '#059669' },
      { id: 'cash', title: 'Cash & Bank', sub: 'Cash vs Online & Adjustments', icon: 'wallet-outline', color: '#4f46e5' },
      { id: 'expenses', title: 'Expenses', sub: 'Shop rent, tea, transport', icon: 'receipt-outline', color: '#d97706' },
      { id: 'reports', title: 'All Reports (10 Modules)', sub: canViewProfit ? 'P&L, Bill Profit, Cash Flow & Party' : 'Sale, Purchase, Cash Flow & Party', icon: 'bar-chart-outline', color: '#7c3aed' },
      ...(canViewEmployees ? [{ id: 'employees', title: 'Employees & Permissions', sub: 'Add/Edit Admin & Staff Matrix', icon: 'people-outline', color: '#0f172a' }] : []),
      ...(hasPerm(user, 'view_shops') ? [{ id: 'shops', title: 'Shops / Branches', sub: 'Manage branches & info', icon: 'storefront-outline', color: '#0284c7' }] : []),
      ...(isAdmin ? [{ id: 'settings', title: 'Business Settings', sub: 'Software name, badge & prefix', icon: 'settings-outline', color: '#475569' }] : []),
      // [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
      // ...(isAdmin ? [{ id: 'subscription', title: 'Subscription & License', sub: user?.subscription?.isExempt ? 'Founding Client — Always Free' : `${user?.subscription?.status || 'Trial'} Plan`, icon: 'ribbon-outline', color: '#d97706' }] : []),
      { id: 'profile', title: 'My Account Profile', sub: 'Read-only info & Change Password', icon: 'person-circle-outline', color: '#4338ca' },
    ];

    return (
      <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <AppTopHeader
          title="All Modules & Account"
          subtitle={activeShopName}
          activeShopName={activeShopName}
          isAdmin={isAdmin}
          onPressShop={onOpenShopPicker}
        />
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
          {tiles.map((t) => (
            <TouchableOpacity key={t.id} onPress={() => setSubPage(t.id)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: `${t.color}15`, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={t.icon} size={22} color={t.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 14, color: '#0f172a' }}>{t.title}</Text>
                  <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{t.sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
              </Card>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <View style={styles.subHeader}>
        <TouchableOpacity onPress={() => setSubPage('menu')} style={{ padding: 6 }}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.subTitle}>
          {subPage === 'create-purchase' ? 'New Purchase Bill' : subPage.toUpperCase()}
        </Text>
        {subPage === 'purchases' ? (
          <TouchableOpacity onPress={() => setSubPage('create-purchase')} style={{ padding: 6 }}>
            <Ionicons name="add-circle" size={24} color="#0284c7" />
          </TouchableOpacity>
        ) : <View style={{ width: 30 }} />}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>

      {/* PURCHASE BILLS LIST */}
      {subPage === 'purchases' && (
        <FlatList
          data={purchases}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 14 }}
          ListHeaderComponent={
            <PrimaryButton title="Record New Purchase Bill" icon="add" onPress={() => setSubPage('create-purchase')} style={{ marginBottom: 12 }} />
          }
          renderItem={({ item: p }) => (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#0284c7' }}>{p.bill_number || p.billNumber}</Text>
                <Badge label={p.payment_status || p.paymentStatus || 'Paid'} variant="primary" />
              </View>
              <Text style={{ fontWeight: '700', marginTop: 4 }}>{p.supplier_name || p.supplierName}</Text>
              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <Text style={{ fontSize: 11, color: '#64748b' }}>{formatDateShort(p.bill_date || p.billDate)}</Text>
                <Text style={{ fontWeight: '900' }}>{formatINR(p.grand_total ?? p.grandTotal)}</Text>
              </View>
              {p.status !== 'Cancelled' ? (
                <TouchableOpacity onPress={() => handleCancelPurchaseBill(p)} style={{ marginTop: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#be123c' }}>Cancel Bill &amp; Reverse Stock</Text>
                </TouchableOpacity>
              ) : null}
            </Card>
          )}
        />
      )}

      {/* PURCHASE ORDERS */}
      {subPage === 'purchase-orders' && (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Card>
            <Text style={styles.lbl}>Create Purchase Order</Text>
            <Text style={styles.fieldLbl}>Supplier *</Text>
            <TouchableOpacity onPress={() => setPoSuppPicker(true)} style={[styles.pickerBtn, { marginBottom: 8 }]}>
              <Text style={{ fontWeight: '700', color: poForm.supplierName ? '#0f172a' : '#94a3b8' }}>
                {poForm.supplierName || 'Select Supplier *'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>
            <Text style={styles.fieldLbl}>Product *</Text>
            <TouchableOpacity onPress={() => setPoItemPicker(true)} style={[styles.pickerBtn, { marginBottom: 8 }]}>
              <Text style={{ fontWeight: '700', color: poForm.itemName ? '#0f172a' : '#94a3b8' }}>
                {poForm.itemName || 'Select Item *'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>
            <Text style={styles.fieldLbl}>Order Quantity *</Text>
            <TextInput
              style={styles.input}
              placeholder="Order Quantity *"
              keyboardType="numeric"
              selectTextOnFocus
              value={poForm.quantity}
              onChangeText={(t) => setPoForm({ ...poForm, quantity: cleanNumInput(t) })}
            />
            <PrimaryButton title="Generate Purchase Order" onPress={handleCreatePurchaseOrder} />
          </Card>

          {purchaseOrders.map((po) => (
            <Card key={po.id}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#0369a1' }}>{po.orderNumber || po.order_number}</Text>
                <Badge label={po.status || 'Pending'} variant={po.status === 'Completed' ? 'success' : 'warning'} />
              </View>
              <Text style={{ fontWeight: '700', marginTop: 4 }}>{po.supplierName || po.supplier_name}</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {formatDateShort(po.date || po.order_date)} • {formatINR(po.grandTotal ?? po.grand_total)}
              </Text>
              {!po.isReceived && po.status !== 'Completed' && po.status !== 'Cancelled' ? (
                <PrimaryButton title="Mark Goods Received" variant="success" onPress={() => handleReceivePO(po)} style={{ marginTop: 8 }} />
              ) : null}
            </Card>
          ))}
        </ScrollView>
      )}

      {/* CREATE PURCHASE BILL */}
      {subPage === 'create-purchase' && (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Card>
            <Text style={styles.lbl}>Supplier (Search or Add New) *</Text>
            <TouchableOpacity onPress={() => setSuppPicker(true)} style={[styles.pickerBtn, { marginBottom: 8 }]}>
              <Text style={{ fontWeight: '700', color: suppName ? '#0f172a' : '#94a3b8' }}>{suppName || 'Pick or type new supplier...'}</Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>
            {suppName && !suppId ? (
              <TextInput style={styles.input} placeholder="New Supplier Phone *" keyboardType="phone-pad" value={suppPhone} onChangeText={setSuppPhone} />
            ) : null}
          </Card>

          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.lbl}>Scan &amp; Add Items ({purLines.length})</Text>
              <TouchableOpacity onPress={() => setPurItemPicker(true)}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>+ Browse</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="Type barcode, SKU or name..."
                value={purBarcode}
                onChangeText={setPurBarcode}
                onSubmitEditing={() => handleScanAddPurchase()}
              />
              {purBarcode.trim() ? (
                <TouchableOpacity onPress={() => handleScanAddPurchase()} style={[styles.miniBtn, { backgroundColor: '#4f46e5' }]}>
                  <Ionicons name="add" size={16} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Add</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => setPurScannerOpen(true)} style={styles.miniBtn}>
                <Ionicons name="camera-outline" size={15} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Scan</Text>
              </TouchableOpacity>
            </View>

            {purBarcode.trim().length >= 2 ? (
              <View style={{ backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 8 }}>
                {items
                  .filter((i) => {
                    const q = purBarcode.trim().toLowerCase();
                    return i.name.toLowerCase().includes(q) || (i.barcode || '').includes(q) || (i.sku || '').toLowerCase().includes(q);
                  })
                  .slice(0, 4)
                  .map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => {
                        addPurchaseItem(m);
                        setPurBarcode('');
                      }}
                      style={{ padding: 9, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', flexDirection: 'row', justifyContent: 'space-between' }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', flex: 1 }} numberOfLines={1}>{m.name}</Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#0284c7' }}>+ Cost {formatINR(m.purchasePrice)}</Text>
                    </TouchableOpacity>
                  ))}
              </View>
            ) : null}

            <TouchableOpacity
              onPress={() => setPurAttachOpen(true)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#eef2ff', borderWidth: 1, borderColor: '#c7d2fe', paddingVertical: 8, borderRadius: 10, marginBottom: 10 }}
            >
              <Ionicons name="attach-outline" size={16} color="#4338ca" />
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#4338ca' }}>
                {purAttachedBill ? `Change Bill (${purAttachedBill.name})` : 'Attach Supplier Bill (Photo / PDF)'}
              </Text>
            </TouchableOpacity>
            {purAttachedBill ? (
              <View style={styles.attachedBar}>
                <Ionicons name="document-attach-outline" size={16} color="#4338ca" />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: '#312e81' }} numberOfLines={1}>
                  Bill Attached: {purAttachedBill.name}
                </Text>
                <TouchableOpacity onPress={() => setPurAttachedBill(null)}>
                  <Ionicons name="close-circle" size={18} color="#be123c" />
                </TouchableOpacity>
              </View>
            ) : null}
            {purLines.map((l, idx) => (
              <View key={idx} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                <View style={styles.rowBetween}>
                  <Text style={{ flex: 1, fontWeight: '700', fontSize: 12 }}>{l.itemName}</Text>
                  <TouchableOpacity onPress={() => setPurLines(purLines.filter((_, i) => i !== idx))}>
                    <Ionicons name="trash-outline" size={16} color="#e11d48" />
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0, padding: 7 }]}
                    keyboardType="numeric"
                    selectTextOnFocus
                    placeholder="Rate ₹"
                    value={String(l.purchasePrice)}
                    onChangeText={(t) =>
                      setPurLines((prev) => prev.map((r, i) => (i === idx ? { ...r, purchasePrice: cleanNumInput(t) } : r)))
                    }
                  />
                  <TextInput
                    style={[styles.input, { width: 70, marginBottom: 0, padding: 7, textAlign: 'center' }]}
                    keyboardType="numeric"
                    selectTextOnFocus
                    placeholder="Qty"
                    value={String(l.quantity)}
                    onChangeText={(t) =>
                      setPurLines((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: cleanNumInput(t) } : r)))
                    }
                  />
                  <Text style={{ fontWeight: '800', fontSize: 12 }}>
                    {formatINR((Number(l.purchasePrice) || 0) * Math.max(1, Number(l.quantity) || 1))}
                  </Text>
                </View>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.lbl}>Split Vendor Payments (₹)</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Cash (₹)</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={purPay.cash} onChangeText={(t) => setPurPay({ ...purPay, cash: cleanNumInput(t) })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>UPI (₹)</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={purPay.upi} onChangeText={(t) => setPurPay({ ...purPay, upi: cleanNumInput(t) })} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Bank (₹)</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={purPay.bank} onChangeText={(t) => setPurPay({ ...purPay, bank: cleanNumInput(t) })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Card (₹)</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={purPay.card} onChangeText={(t) => setPurPay({ ...purPay, card: cleanNumInput(t) })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Cheque (₹)</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={purPay.cheque} onChangeText={(t) => setPurPay({ ...purPay, cheque: cleanNumInput(t) })} />
              </View>
            </View>
            <PrimaryButton title="Save Purchase Bill" onPress={handleSavePurchase} />
          </Card>
        </ScrollView>
      )}

      {/* PAYMENTS IN / OUT */}
      {subPage === 'payments' && (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Card>
            <Text style={styles.lbl}>Record Payment In / Out</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {[{ id: 'IN', label: 'Payment In' }, { id: 'OUT', label: 'Payment Out' }].map((d) => (
                <TouchableOpacity key={d.id} onPress={() => setPayForm({ ...payForm, direction: d.id })} style={[styles.chipBtn, payForm.direction === d.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}>
                  <Text style={{ fontWeight: '700', color: payForm.direction === d.id ? '#fff' : '#334155', fontSize: 12 }}>{d.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.fieldLbl}>Party Name *</Text>
            <TextInput style={styles.input} placeholder="Customer / Supplier name" value={payForm.partyName} onChangeText={(t) => setPayForm({ ...payForm, partyName: t })} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Amount (₹) *</Text>
                <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={payForm.amount} onChangeText={(t) => setPayForm({ ...payForm, amount: cleanNumInput(t) })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLbl}>Method</Text>
                <TextInput style={styles.input} placeholder="Cash / UPI / Bank" value={payForm.paymentMethod} onChangeText={(t) => setPayForm({ ...payForm, paymentMethod: t })} />
              </View>
            </View>
            <Text style={styles.fieldLbl}>Reference / Notes</Text>
            <TextInput style={styles.input} placeholder="UTR / Receipt note (shown in history)" value={payForm.notes} onChangeText={(t) => setPayForm({ ...payForm, notes: t })} />
            <PrimaryButton title="Record Payment" onPress={handleRecordPayment} />
          </Card>
          {payments.map((p) => (
            <Card key={p.id}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800' }}>{p.party_name || p.partyName}</Text>
                <Badge label={p.direction === 'OUT' ? 'Payment Out' : 'Payment In'} variant={p.direction === 'OUT' ? 'danger' : 'success'} />
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                {p.payment_method || p.paymentMethod} • Ref/Note: {p.reference_utr || p.notes || '—'}
              </Text>
              <Text style={{ fontWeight: '900', marginTop: 4 }}>{formatINR(p.amount)}</Text>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* CASH & BANK + ADJUSTMENT */}
      {subPage === 'cash' && (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {cashFlowReport ? (
            <Card>
              <Text style={styles.lbl}>Cash vs Online Liquidity</Text>
              <Text style={styles.metricLine}>Net Cash Flow: <Text style={{ fontWeight: '900', color: '#047857' }}>{formatINR(cashFlowReport.netCashFlow)}</Text></Text>
              <Text style={styles.metricLine}>Net Online Flow: <Text style={{ fontWeight: '900', color: '#4338ca' }}>{formatINR(cashFlowReport.netOnlineFlow)}</Text></Text>
            </Card>
          ) : null}
          {canAdjustCash ? (
            <Card>
              <Text style={styles.lbl}>Admin Cash Adjustment</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                {['Increase', 'Decrease'].map((t) => (
                  <TouchableOpacity key={t} onPress={() => setCashForm({ ...cashForm, type: t })} style={[styles.chipBtn, cashForm.type === t && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}>
                    <Text style={{ fontWeight: '700', color: cashForm.type === t ? '#fff' : '#334155', fontSize: 12 }}>{t} Cash</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.fieldLbl}>Adjustment Amount (₹) *</Text>
              <TextInput style={styles.input} placeholder="Enter amount" keyboardType="numeric" selectTextOnFocus value={cashForm.amount} onChangeText={(t) => setCashForm({ ...cashForm, amount: cleanNumInput(t) })} />
              <Text style={styles.fieldLbl}>Reason *</Text>
              <TextInput style={styles.input} placeholder="e.g. Owner capital, counter tally" value={cashForm.reason} onChangeText={(t) => setCashForm({ ...cashForm, reason: t })} />
              <PrimaryButton title="Save Cash Adjustment" onPress={handleRecordCashAdj} />
            </Card>
          ) : null}
          {cashAdj.map((ca) => (
            <Card key={ca.id}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800' }}>{ca.reason}</Text>
                <Badge label={`${ca.adjustment_type || ca.type}: ${formatINR(ca.amount)}`} variant={(ca.adjustment_type || ca.type) === 'Increase' ? 'success' : 'danger'} />
              </View>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* EXPENSES */}
      {subPage === 'expenses' && (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Card>
            <Text style={styles.lbl}>Add Expense</Text>
            <Text style={styles.fieldLbl}>Expense Category *</Text>
            <TextInput style={styles.input} placeholder="e.g. Shop Rent, Tea, Courier" value={expForm.category} onChangeText={(t) => setExpForm({ ...expForm, category: t })} />
            <Text style={styles.fieldLbl}>Amount (₹) *</Text>
            <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={expForm.amount} onChangeText={(t) => setExpForm({ ...expForm, amount: cleanNumInput(t) })} />
            <Text style={styles.fieldLbl}>Description</Text>
            <TextInput style={styles.input} placeholder="Optional note or bill ref" value={expForm.description} onChangeText={(t) => setExpForm({ ...expForm, description: t })} />
            <PrimaryButton title="Save Expense" onPress={handleRecordExpense} />
          </Card>
          {expenses.map((ex) => (
            <Card key={ex.id}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800' }}>{ex.category}</Text>
                <Text style={{ fontWeight: '900', color: '#be123c' }}>{formatINR(ex.amount)}</Text>
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{ex.description || '—'}</Text>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* FULL 10-MODULE REPORTS */}
      {subPage === 'reports' && <ReportsPanel user={user} activeShopId={activeShopId} />}

      {/* EMPLOYEES + PERMISSIONS, SHOPS, SETTINGS */}
      {subPage === 'employees' && canViewEmployees && <AdminSetupPanel section="employees" user={user} />}
      {subPage === 'shops' && <AdminSetupPanel section="shops" user={user} />}
      {subPage === 'settings' && isAdmin && <AdminSetupPanel section="settings" user={user} />}
      {subPage === 'subscription' && isAdmin && (
        <SubscriptionScreen
          user={user}
          onBack={() => setSubPage('menu')}
          onLogout={onLogout}
          onSubscriptionUpdated={onSubscriptionUpdated}
        />
      )}

      {/* READ-ONLY ACCOUNT PROFILE + CHANGE PASSWORD */}
      {subPage === 'profile' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Card>
            <Text style={{ fontSize: 17, fontWeight: '900', color: '#0f172a' }}>{user?.name}</Text>
            <Text style={{ fontSize: 12, color: '#4338ca', fontWeight: '700', marginTop: 2 }}>
              @{user?.username} • {user?.role} (Read-Only Profile)
            </Text>
            <View style={{ marginTop: 12, gap: 6 }}>
              <Text style={styles.metricLine}>Mobile: {user?.mobile || user?.phone || '—'}</Text>
              <Text style={styles.metricLine}>Email: {user?.email || '—'}</Text>
              <Text style={styles.metricLine}>Assigned Branch: {activeShopName}</Text>
            </View>
            <PrimaryButton
              title="Change Password"
              icon="key-outline"
              onPress={() => setPwdModalOpen(true)}
              style={{ marginTop: 16 }}
            />
            <PrimaryButton
              title="Sign Out"
              icon="log-out-outline"
              variant="danger"
              onPress={onLogout}
              style={{ marginTop: 10 }}
            />
          </Card>
        </ScrollView>
      )}

      <SearchablePickerModal
        visible={suppPicker}
        onClose={() => setSuppPicker(false)}
        title="Select or Add Supplier"
        allowCreate
        createLabel="New Supplier"
        options={suppliers.map((s) => ({ id: s.id, label: s.name, sublabel: s.phone, raw: s }))}
        onSelect={(opt) => {
          if (opt?.raw) {
            setSuppId(opt.raw.id);
            setSuppName(opt.raw.name);
            setSuppPhone(opt.raw.phone || '');
          } else if (opt) {
            setSuppId('');
            setSuppName(opt.label);
          }
        }}
      />

      <SearchablePickerModal
        visible={purItemPicker}
        onClose={() => setPurItemPicker(false)}
        title="Pick Item for Purchase"
        options={items.map((i) => ({ id: i.id, label: i.name, sublabel: `BC: ${i.barcode} • Cost: ₹${i.purchasePrice}`, raw: i }))}
        onSelect={(opt) => opt?.raw && addPurchaseItem(opt.raw)}
      />

      <SearchablePickerModal
        visible={poSuppPicker}
        onClose={() => setPoSuppPicker(false)}
        title="Select Supplier for PO"
        options={suppliers.map((s) => ({ id: s.id, label: s.name, sublabel: s.phone, raw: s }))}
        onSelect={(opt) => opt?.raw && setPoForm({ ...poForm, supplierId: opt.raw.id, supplierName: opt.raw.name })}
      />

      <SearchablePickerModal
        visible={poItemPicker}
        onClose={() => setPoItemPicker(false)}
        title="Select Product for PO"
        options={items.map((i) => ({ id: i.id, label: i.name, sublabel: `BC: ${i.barcode} • Cost: ₹${i.purchasePrice}`, raw: i }))}
        onSelect={(opt) => opt?.raw && setPoForm({ ...poForm, itemId: opt.raw.id, itemName: opt.raw.name })}
      />

      <CameraBarcodeScannerModal
        visible={purScannerOpen}
        onClose={() => setPurScannerOpen(false)}
        onScanned={(code) => handleScanAddPurchase(code)}
      />

      <BillAttachmentModal
        visible={purAttachOpen}
        onClose={() => setPurAttachOpen(false)}
        title="Attach Supplier Bill from Phone"
        onAttached={(file) => setPurAttachedBill(file)}
      />

      <PasswordSecurityModal
        visible={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        mode="change"
        initialEmail={user?.email || ''}
      />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  subHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  subTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lbl: { fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 8 },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 },
  pickerBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 11 },
  miniBtn: { backgroundColor: '#0284c7', paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 4 },
  attachedBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#eef2ff', borderWidth: 1, borderColor: '#c7d2fe', padding: 8, borderRadius: 10, marginBottom: 10 },
  chipBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  metricLine: { fontSize: 13, color: '#334155', marginBottom: 4 },
});
