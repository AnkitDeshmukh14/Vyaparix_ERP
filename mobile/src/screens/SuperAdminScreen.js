import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api/client';
import { Card, Badge, PrimaryButton, cleanNumInput, formatINR, formatDateShort } from '../components/UI';

const STATUS_BADGE = {
  Exempt: 'success',
  Active: 'primary',
  Trial: 'warning',
  PendingTrial: 'neutral',
  Expired: 'danger',
  Suspended: 'danger',
};

export default function SuperAdminScreen({ user, onLogout }) {
  const [tab, setTab] = useState('tenants'); // 'tenants' | 'purchases' | 'plans'
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState({
    stats: { totalTenants: 0, activeTrials: 0, paidActive: 0, exemptCount: 0, expiredCount: 0, totalRevenue: 0, paymentMethodBreakdown: {} },
    plans: [],
    tenants: [],
    purchases: [],
  });
  const [search, setSearch] = useState('');

  // Onboard Shop Owner Modal
  const [tenantOpen, setTenantOpen] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    city: '',
    username: '',
    password: '1234',
    mode: 'trial', // 'trial' | 'exempt' | 'paid'
    planId: 'plan-monthly',
    paymentMethod: 'UPI',
  });

  // Record Manual Purchase Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    tenantId: '',
    planId: 'plan-monthly',
    amount: '499',
    paymentMethod: 'UPI',
    transactionRef: '',
    buyerName: '',
    notes: '',
  });

  // Plan Modal
  const [planOpen, setPlanOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState({ name: '', price: '499', durationDays: '30', description: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await mobileApi.getSuperAdminOverview();
      if (data) setOverview(data);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not load Software Owner overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExtendTrial = async (t) => {
    try {
      await mobileApi.updateTenantStatus(t.id, { extendTrialDays: 3 });
      Alert.alert('Extended', `+3 days trial added for ${t.businessName}`);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleCreateTenant = async () => {
    if (!tenantForm.businessName.trim() || !tenantForm.ownerName.trim() || !tenantForm.username.trim()) {
      Alert.alert('Required', 'Business Name, Owner Name, and Username are required.');
      return;
    }
    try {
      await mobileApi.createTenantByAdmin(tenantForm);
      Alert.alert('Created', 'Shop Owner onboarded!');
      setTenantOpen(false);
      setTenantForm({ businessName: '', ownerName: '', mobile: '', city: '', username: '', password: '1234', mode: 'trial', planId: 'plan-monthly', paymentMethod: 'UPI' });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const openPayModalFor = (t) => {
    const plan = overview.plans[0];
    setPayForm({
      tenantId: t.id,
      planId: plan?.id || 'plan-monthly',
      amount: String(plan?.price || 499),
      paymentMethod: 'UPI',
      transactionRef: '',
      buyerName: t.ownerName || '',
      notes: '',
    });
    setPayOpen(true);
  };

  const handleSavePurchase = async () => {
    if (!payForm.tenantId || !payForm.planId) return;
    try {
      await mobileApi.recordManualPurchase(payForm);
      Alert.alert('Saved', 'Subscription payment recorded & plan activated!');
      setPayOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleSavePlan = async () => {
    if (!planForm.name.trim()) {
      Alert.alert('Required', 'Plan name is required.');
      return;
    }
    try {
      const payload = {
        name: planForm.name.trim(),
        price: Number(planForm.price) || 0,
        durationDays: Number(planForm.durationDays) || 30,
        description: planForm.description.trim(),
      };
      if (editingPlanId) {
        await mobileApi.updateSaasPlan(editingPlanId, payload);
      } else {
        await mobileApi.createSaasPlan(payload);
      }
      setPlanOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const { stats } = overview;
  const q = search.trim().toLowerCase();
  const filteredTenants = overview.tenants.filter(
    (t) =>
      !q ||
      (t.businessName || '').toLowerCase().includes(q) ||
      (t.ownerName || '').toLowerCase().includes(q) ||
      (t.mobile || '').includes(q)
  );
  const filteredPurchases = overview.purchases.filter(
    (p) =>
      !q ||
      (p.businessName || '').toLowerCase().includes(q) ||
      (p.buyerName || '').toLowerCase().includes(q) ||
      (p.paymentMethod || '').toLowerCase().includes(q)
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      {/* Software Owner Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="ribbon" size={18} color="#fbbf24" />
            <Text style={styles.headerTitle}>Software Owner SaaS Console</Text>
          </View>
          <Text style={styles.headerSub}>{user?.name} • Subscriptions &amp; Multi-Shop Tenants</Text>
        </View>
        <TouchableOpacity onPress={onLogout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={18} color="#fecdd3" />
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {[
          { id: 'tenants', label: `Owners (${overview.tenants.length})` },
          { id: 'purchases', label: `Payments (${overview.purchases.length})` },
          { id: 'plans', label: `Plans (${overview.plans.length})` },
        ].map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setTab(t.id)}
            style={[styles.tabPill, tab === t.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: tab === t.id ? '#fff' : '#475569' }}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
      >
        {/* Summary KPI Banner */}
        <Card style={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#94a3b8' }}>TOTAL SUBSCRIPTION REVENUE</Text>
          <Text style={{ fontSize: 26, fontWeight: '900', color: '#34d399', marginTop: 2 }}>{formatINR(stats.totalRevenue)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
            <Text style={styles.darkStat}>Trials: {stats.activeTrials}</Text>
            <Text style={styles.darkStat}>New Browse: {stats.pendingTrials || 0}</Text>
            <Text style={styles.darkStat}>Paid Active: {stats.paidActive}</Text>
            <Text style={styles.darkStat}>Free Exempt: {stats.exemptCount}</Text>
            <Text style={[styles.darkStat, { color: '#fda4af' }]}>Expired: {stats.expiredCount}</Text>
          </View>
        </Card>

        {tab !== 'plans' && (
          <View style={styles.searchBar}>
            <Ionicons name="search" size={16} color="#64748b" />
            <TextInput
              style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 13 }}
              placeholder="Search owner, business or payment mode..."
              value={search}
              onChangeText={setSearch}
            />
          </View>
        )}

        {tab === 'tenants' && (
          <>
            <PrimaryButton title="Onboard New Shop Owner" icon="person-add-outline" onPress={() => setTenantOpen(true)} style={{ marginBottom: 12 }} />
            {filteredTenants.map((t) => (
              <Card key={t.id}>
                <View style={styles.between}>
                  <Text style={{ fontWeight: '800', fontSize: 14, flex: 1, color: '#0f172a' }}>{t.businessName}</Text>
                  <Badge
                    label={t.isExempt ? 'Lifetime Free' : t.subscriptionStatus === 'PendingTrial' ? 'Browse-Only' : t.subscriptionStatus}
                    variant={STATUS_BADGE[t.subscriptionStatus] || 'neutral'}
                  />
                </View>
                <Text style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                  {t.ownerName} • {t.mobile || '—'} {t.email ? `• ${t.email}` : ''}
                </Text>
                <Text style={{ fontSize: 11, color: '#4338ca', fontWeight: '700', marginTop: 3 }}>
                  {t.planName} {!t.isExempt ? `• ${t.hasUsedTrial ? 'Trial Used' : 'Trial Avail'}` : ''} {!t.isExempt && t.daysLeft !== null && t.subscriptionStatus !== 'PendingTrial' ? `• ${t.daysLeft}d left` : ''} • Paid {formatINR(t.totalSpent)}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {t.isExempt ? (
                    <View style={[styles.smallBtn, { backgroundColor: '#ecfdf5' }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#047857' }}>Founding Client (Always Free)</Text>
                    </View>
                  ) : (
                    <>
                      <TouchableOpacity onPress={() => handleExtendTrial(t)} style={[styles.smallBtn, { backgroundColor: '#fffbeb' }]}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#b45309' }}>+3d Trial</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => openPayModalFor(t)} style={[styles.smallBtn, { backgroundColor: '#eef2ff' }]}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#4338ca' }}>+ Add Payment</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </Card>
            ))}
          </>
        )}

        {tab === 'purchases' && (
          filteredPurchases.map((p) => (
            <Card key={p.id}>
              <View style={styles.between}>
                <Text style={{ fontWeight: '800', fontSize: 14, color: '#0f172a', flex: 1 }}>{p.businessName}</Text>
                <Text style={{ fontWeight: '900', fontSize: 15, color: '#047857' }}>{formatINR(p.amount)}</Text>
              </View>
              <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                Buyer: {p.buyerName} ({p.buyerMobile || '—'})
              </Text>
              <View style={[styles.between, { marginTop: 6 }]}>
                <Badge label={`${p.planName} • ${p.paymentMethod}`} variant={p.paymentMethod === 'Free Trial' ? 'warning' : 'primary'} />
                <Text style={{ fontSize: 10, color: '#64748b' }}>{formatDateShort(String(p.createdAt || p.startsAt).slice(0, 10))}</Text>
              </View>
              <Text style={{ fontSize: 10, color: '#64748b', marginTop: 4 }}>
                Ref: {p.transactionRef || '—'} • Valid till {formatDateShort(String(p.endsAt).slice(0, 10))}
              </Text>
            </Card>
          ))
        )}

        {tab === 'plans' && (
          <>
            <PrimaryButton
              title="Add New Subscription Plan"
              icon="add"
              onPress={() => {
                setEditingPlanId(null);
                setPlanForm({ name: '', price: '499', durationDays: '30', description: '' });
                setPlanOpen(true);
              }}
              style={{ marginBottom: 12 }}
            />
            {overview.plans.map((pl) => (
              <Card key={pl.id}>
                <View style={styles.between}>
                  <Text style={{ fontWeight: '800', fontSize: 15 }}>{pl.name}</Text>
                  <Text style={{ fontWeight: '900', fontSize: 16, color: '#4338ca' }}>{formatINR(pl.price)} / {pl.durationDays}d</Text>
                </View>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>{pl.description}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setEditingPlanId(pl.id);
                    setPlanForm({ name: pl.name, price: String(pl.price), durationDays: String(pl.durationDays), description: pl.description || '' });
                    setPlanOpen(true);
                  }}
                  style={{ marginTop: 8 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>Edit Plan →</Text>
                </TouchableOpacity>
              </Card>
            ))}
          </>
        )}
      </ScrollView>

      {/* Onboard Shop Owner Modal */}
      <Modal visible={tenantOpen} animationType="slide" onRequestClose={() => setTenantOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Onboard Shop Owner</Text>
            <TouchableOpacity onPress={() => setTenantOpen(false)}><Ionicons name="close" size={24} color="#334155" /></TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
              <Text style={styles.fieldLbl}>Business Name *</Text>
              <TextInput style={styles.input} placeholder="e.g. Royal Mobile" value={tenantForm.businessName} onChangeText={(t) => setTenantForm({ ...tenantForm, businessName: t })} />
              <Text style={styles.fieldLbl}>Owner Name *</Text>
              <TextInput style={styles.input} placeholder="Full Name" value={tenantForm.ownerName} onChangeText={(t) => setTenantForm({ ...tenantForm, ownerName: t })} />
              <Text style={styles.fieldLbl}>Mobile</Text>
              <TextInput style={styles.input} placeholder="Mobile" keyboardType="phone-pad" value={tenantForm.mobile} onChangeText={(t) => setTenantForm({ ...tenantForm, mobile: t })} />
              <Text style={styles.fieldLbl}>City</Text>
              <TextInput style={styles.input} placeholder="City" value={tenantForm.city} onChangeText={(t) => setTenantForm({ ...tenantForm, city: t })} />
              <Text style={styles.fieldLbl}>Admin Login Username *</Text>
              <TextInput style={styles.input} placeholder="e.g. royal_admin" autoCapitalize="none" value={tenantForm.username} onChangeText={(t) => setTenantForm({ ...tenantForm, username: t })} />
              <Text style={styles.fieldLbl}>Password</Text>
              <TextInput style={styles.input} placeholder="Default 1234" value={tenantForm.password} onChangeText={(t) => setTenantForm({ ...tenantForm, password: t })} />
              <Text style={styles.fieldLbl}>License Mode</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
                {[{ id: 'trial', label: '3-Day Trial' }, { id: 'paid', label: 'Paid Plan' }].map((m) => (
                  <TouchableOpacity key={m.id} onPress={() => setTenantForm({ ...tenantForm, mode: m.id })} style={[styles.tabPill, { flex: 1, alignItems: 'center' }, tenantForm.mode === m.id && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}>
                    <Text style={{ fontWeight: '700', fontSize: 12, color: tenantForm.mode === m.id ? '#fff' : '#334155' }}>{m.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <PrimaryButton title="Create Shop Owner" onPress={handleCreateTenant} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Record Subscription Payment Modal */}
      <Modal visible={payOpen} animationType="slide" onRequestClose={() => setPayOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Record Subscription Payment</Text>
            <TouchableOpacity onPress={() => setPayOpen(false)}><Ionicons name="close" size={24} color="#334155" /></TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
              <Text style={styles.fieldLbl}>Select Plan</Text>
              <View style={{ gap: 6, marginBottom: 12 }}>
                {overview.plans.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setPayForm({ ...payForm, planId: p.id, amount: String(p.price) })}
                    style={[styles.tabPill, payForm.planId === p.id && { backgroundColor: '#eef2ff', borderColor: '#4f46e5' }]}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 12, color: '#0f172a' }}>{p.name} — {formatINR(p.price)} ({p.durationDays}d)</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.fieldLbl}>Amount Received (₹)</Text>
              <TextInput style={styles.input} keyboardType="numeric" selectTextOnFocus value={payForm.amount} onChangeText={(t) => setPayForm({ ...payForm, amount: cleanNumInput(t) })} />
              <Text style={styles.fieldLbl}>Payment Method</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {['UPI', 'Razorpay Online', 'Card', 'Bank Transfer', 'Cash'].map((m) => (
                  <TouchableOpacity key={m} onPress={() => setPayForm({ ...payForm, paymentMethod: m })} style={[styles.tabPill, payForm.paymentMethod === m && { backgroundColor: '#059669', borderColor: '#059669' }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: payForm.paymentMethod === m ? '#fff' : '#334155' }}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.fieldLbl}>UTR / Transaction Reference</Text>
              <TextInput style={styles.input} placeholder="Optional Ref" value={payForm.transactionRef} onChangeText={(t) => setPayForm({ ...payForm, transactionRef: t })} />
              <PrimaryButton title="Save & Activate Plan" onPress={handleSavePurchase} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Plan Modal */}
      <Modal visible={planOpen} animationType="slide" onRequestClose={() => setPlanOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingPlanId ? 'Edit Plan' : 'New Plan'}</Text>
            <TouchableOpacity onPress={() => setPlanOpen(false)}><Ionicons name="close" size={24} color="#334155" /></TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
              <Text style={styles.fieldLbl}>Plan Name *</Text>
              <TextInput style={styles.input} value={planForm.name} onChangeText={(t) => setPlanForm({ ...planForm, name: t })} />
              <Text style={styles.fieldLbl}>Price (₹) *</Text>
              <TextInput style={styles.input} keyboardType="numeric" selectTextOnFocus value={planForm.price} onChangeText={(t) => setPlanForm({ ...planForm, price: cleanNumInput(t) })} />
              <Text style={styles.fieldLbl}>Duration (Days) *</Text>
              <TextInput style={styles.input} keyboardType="numeric" selectTextOnFocus value={planForm.durationDays} onChangeText={(t) => setPlanForm({ ...planForm, durationDays: cleanNumInput(t) })} />
              <Text style={styles.fieldLbl}>Description</Text>
              <TextInput style={styles.input} value={planForm.description} onChangeText={(t) => setPlanForm({ ...planForm, description: t })} />
              <PrimaryButton title="Save Plan" onPress={handleSavePlan} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#0f172a', gap: 10 },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  headerSub: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  logoutBtn: { padding: 8, borderRadius: 8, backgroundColor: '#881337' },
  tabRow: { flexDirection: 'row', padding: 10, gap: 6, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  tabPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  darkStat: { color: '#e2e8f0', fontSize: 11, fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10, marginBottom: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 },
});
