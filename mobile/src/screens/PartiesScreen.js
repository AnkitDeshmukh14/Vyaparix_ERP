import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ScrollView,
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
  cleanNumInput,
  formatINR,
  formatDateShort,
  hasPerm,
} from '../components/UI';

export default function PartiesScreen({
  user,
  activeShopId,
  activeShopName,
  onOpenShopPicker,
}) {
  const [tab, setTab] = useState('retail'); // 'retail' | 'wholesale' | 'suppliers'
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Add Customer/Supplier Modal
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', address: '', openingBalance: '0', paymentTerms: '15 Days Net' });

  // Eye History Modal
  const [historyParty, setHistoryParty] = useState(null); // { type: 'customer' | 'supplier', data }

  const isAdmin = user?.role === 'Admin';
  const canViewCustHist = hasPerm(user, 'view_customer_history');
  const canViewSuppHist = hasPerm(user, 'view_supplier_history');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [custList, suppList, invList, purList] = await Promise.all([
        mobileApi.getCustomers().catch(() => []),
        mobileApi.getSuppliers().catch(() => []),
        mobileApi.getInvoices().catch(() => []),
        mobileApi.getPurchaseBills().catch(() => []),
      ]);
      setCustomers(Array.isArray(custList) ? custList : []);
      setSuppliers(Array.isArray(suppList) ? suppList : []);
      setInvoices(Array.isArray(invList) ? invList : []);
      setPurchases(Array.isArray(purList) ? purList : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, activeShopId]);

  const handleSaveParty = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      Alert.alert('Required', 'Name and mobile number are required.');
      return;
    }
    const safeOpening = Math.max(0, Number(form.openingBalance) || 0);
    try {
      if (tab === 'suppliers') {
        await mobileApi.createSupplier({
          name: form.name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          openingBalance: safeOpening,
          paymentTerms: form.paymentTerms || '15 Days Net',
        });
      } else {
        await mobileApi.createCustomer({
          name: form.name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          openingBalance: safeOpening,
          customerType: tab === 'wholesale' ? 'Wholesale' : 'Retail',
        });
      }
      Alert.alert('Saved', `${tab === 'suppliers' ? 'Supplier' : 'Customer'} added.`);
      setAddOpen(false);
      setForm({ name: '', phone: '', address: '', openingBalance: '0', paymentTerms: '15 Days Net' });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const sendReminder = (cust) => {
    const clean = String(cust.phone || '').replace(/\D/g, '');
    const text = `Hello ${cust.name}, your pending payment of ${formatINR(cust.pendingAmount)} is due. Please clear your balance. Thank you!`;
    const url = clean ? `https://wa.me/91${clean.slice(-10)}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open WhatsApp.'));
  };

  const q = search.trim().toLowerCase();
  const normalizeType = (t) => (['Wholesale', 'Wholesaler', 'Corporate'].includes(t) ? 'Wholesale' : 'Retail');
  const visibleCustomers = customers.filter((c) => {
    const isWholesaleType = normalizeType(c.customerType) === 'Wholesale';
    const matchesTab = tab === 'wholesale' ? isWholesaleType : !isWholesaleType;
    const matchesQ = !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q);
    return matchesTab && matchesQ;
  });

  const visibleSuppliers = suppliers.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || (s.phone || '').includes(q)
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <AppTopHeader
        title="Parties & Ledgers"
        subtitle={activeShopName}
        activeShopName={activeShopName}
        isAdmin={isAdmin}
        onPressShop={onOpenShopPicker}
        rightIcon="person-add-outline"
        onPressRight={() => setAddOpen(true)}
      />

      <View style={styles.tabRow}>
        {[
          { id: 'retail', label: 'Retail' },
          { id: 'wholesale', label: 'Wholesale' },
          { id: 'suppliers', label: 'Suppliers' },
        ].map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setTab(t.id)}
            style={[styles.tabPill, tab === t.id && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, tab === t.id && { color: '#fff' }]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={16} color="#64748b" />
          <TextInput
            style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 13 }}
            placeholder="Search by name or phone..."
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {tab === 'suppliers' ? (
        <FlatList
          data={visibleSuppliers}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          renderItem={({ item: s }) => (
            <Card>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.partyName}>{s.name}</Text>
                  <Text style={styles.partySub}>{s.phone} • {s.paymentTerms}</Text>
                </View>
                {canViewSuppHist ? (
                  <TouchableOpacity
                    onPress={() => setHistoryParty({ type: 'supplier', data: s })}
                    style={styles.eyeBtn}
                  >
                    <Ionicons name="eye-outline" size={18} color="#4f46e5" />
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={{ fontSize: 12, color: '#475569' }}>Supplied: {formatINR(s.totalPurchases)}</Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#be123c' }}>
                  Payable: {formatINR(s.payableBalance)}
                </Text>
              </View>
            </Card>
          )}
        />
      ) : (
        <FlatList
          data={visibleCustomers}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          renderItem={({ item: c }) => (
            <Card>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.partyName}>{c.name}</Text>
                  <Text style={styles.partySub}>{c.phone} • {normalizeType(c.customerType)}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {Number(c.pendingAmount) > 0 ? (
                    <TouchableOpacity onPress={() => sendReminder(c)} style={[styles.eyeBtn, { backgroundColor: '#fffbeb' }]}>
                      <Ionicons name="logo-whatsapp" size={17} color="#b45309" />
                    </TouchableOpacity>
                  ) : null}
                  {canViewCustHist ? (
                    <TouchableOpacity
                      onPress={() => setHistoryParty({ type: 'customer', data: c })}
                      style={styles.eyeBtn}
                    >
                      <Ionicons name="eye-outline" size={18} color="#4f46e5" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={{ fontSize: 12, color: '#475569' }}>Billed: {formatINR(c.totalSales)}</Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: Number(c.pendingAmount) > 0 ? '#be123c' : '#047857' }}>
                  Due: {formatINR(c.pendingAmount)}
                </Text>
              </View>
            </Card>
          )}
        />
      )}

      {/* Party Full History Modal (Eye Button) */}
      <Modal visible={Boolean(historyParty)} animationType="slide" onRequestClose={() => setHistoryParty(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{historyParty?.data?.name}</Text>
              <Text style={{ fontSize: 11, color: '#64748b' }}>
                {historyParty?.type === 'supplier' ? 'Supplier Supply History' : 'Customer Purchase History'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setHistoryParty(null)}>
              <Ionicons name="close" size={24} color="#334155" />
            </TouchableOpacity>
          </View>

          {historyParty?.type === 'customer' ? (
            <ScrollView contentContainerStyle={{ padding: 14 }}>
              <Text style={styles.secHeading}>Items Purchased (With Date)</Text>
              {invoices
                .filter((i) => i.customer_id === historyParty.data.id || i.customerId === historyParty.data.id)
                .flatMap((inv) =>
                  (inv.items || []).map((l, idx) => (
                    <Card key={`${inv.id}-${idx}`}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontWeight: '800', fontSize: 13, flex: 1 }}>{l.item_name || l.itemName}</Text>
                        <Text style={{ fontWeight: '900', color: '#4338ca' }}>{formatINR(l.line_total ?? l.total)}</Text>
                      </View>
                      <Text style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                        {inv.invoice_number || inv.invoiceNumber} • {formatDateShort(inv.invoice_date || inv.invoiceDate)} • Qty: {l.quantity}
                      </Text>
                    </Card>
                  ))
                )}
            </ScrollView>
          ) : historyParty?.type === 'supplier' ? (
            <ScrollView contentContainerStyle={{ padding: 14 }}>
              <Text style={styles.secHeading}>Purchase Bills &amp; Supplied Items</Text>
              {purchases
                .filter((p) => (p.supplier_id || p.supplierId) === historyParty.data.id)
                .map((b) => (
                  <Card key={b.id}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: '800', color: '#0284c7' }}>{b.bill_number || b.billNumber}</Text>
                      <Text style={{ fontWeight: '900' }}>{formatINR(b.grand_total ?? b.grandTotal)}</Text>
                    </View>
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                      {formatDateShort(b.bill_date || b.billDate)} • Paid: {formatINR(b.paid_amount ?? b.paidAmount)}
                    </Text>
                  </Card>
                ))}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Add Party Modal */}
      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Add {tab === 'suppliers' ? 'Supplier' : tab === 'wholesale' ? 'Wholesale Customer' : 'Retail Customer'}
            </Text>
            <TouchableOpacity onPress={() => setAddOpen(false)}>
              <Ionicons name="close" size={24} color="#334155" />
            </TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <Text style={styles.fieldLbl}>Full / Firm Name *</Text>
              <TextInput style={styles.input} placeholder="Enter party name" value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} />
              <Text style={styles.fieldLbl}>Mobile Number *</Text>
              <TextInput style={styles.input} placeholder="10-digit mobile number" keyboardType="phone-pad" value={form.phone} onChangeText={(t) => setForm({ ...form, phone: t })} />
              <Text style={styles.fieldLbl}>Address / City</Text>
              <TextInput style={styles.input} placeholder="Shop address or city" value={form.address} onChangeText={(t) => setForm({ ...form, address: t })} />
              <Text style={styles.fieldLbl}>Opening Balance (₹)</Text>
              <TextInput style={styles.input} placeholder="0" keyboardType="numeric" selectTextOnFocus value={form.openingBalance} onChangeText={(t) => setForm({ ...form, openingBalance: cleanNumInput(t) })} />
              <PrimaryButton title="Save Party" icon="save-outline" onPress={handleSaveParty} style={{ marginTop: 4 }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', padding: 12, gap: 6 },
  tabPill: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  tabPillActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partyName: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  partySub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  eyeBtn: { padding: 8, borderRadius: 8, backgroundColor: '#eef2ff' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  secHeading: { fontSize: 12, fontWeight: '800', color: '#475569', marginBottom: 8, marginTop: 6, textTransform: 'uppercase' },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 11, fontSize: 13, marginBottom: 10 },
});
