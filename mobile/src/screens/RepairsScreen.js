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
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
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

const STATUSES = ['All', 'Pending', 'In Progress', 'Ready for Pickup', 'Delivered', 'Cancelled'];
const BRANDS = ['Apple', 'Samsung', 'OnePlus', 'Xiaomi / Redmi', 'Realme', 'Vivo', 'OPPO', 'Nothing', 'Google Pixel', 'Motorola', 'Other'];
const COMMON_ISSUES = [
  'Cracked / Broken Display',
  'Battery Replacement',
  'Charging Port / IC',
  'Water Damage',
  'Speaker / Mic Fault',
  'Camera Glass / Module',
  'Back Panel Replacement',
  'Software / Bootloop',
];
const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

export default function RepairsScreen({
  user,
  activeShopId,
  activeShopName,
  onOpenShopPicker,
  pendingAction,
  onClearPendingAction,
  onGenerateInvoiceForRepair,
}) {
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'create' | 'customers'
  const [repairs, setRepairs] = useState([]);
  const [repairCustomers, setRepairCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [custSearch, setCustSearch] = useState('');
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCust, setEditingCust] = useState(null);
  const [custForm, setCustForm] = useState({ name: '', phone: '', address: '' });
  const [custHistoryTarget, setCustHistoryTarget] = useState(null);
  const [loading, setLoading] = useState(false);

  // Create Ticket State
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [brand, setBrand] = useState('Samsung');
  const [model, setModel] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [selectedIssues, setSelectedIssues] = useState([]);
  const [customIssue, setCustomIssue] = useState('');
  const [selectedParts, setSelectedParts] = useState([]);
  const [estimatedCost, setEstimatedCost] = useState('');
  const [advancePaid, setAdvancePaid] = useState('');
  const [deviceImage, setDeviceImage] = useState('');

  // Pickers, Detail View & Popups (opened over list/full-screen, NEVER nested inside another Modal!)
  const [custPicker, setCustPicker] = useState(false);
  const [brandPicker, setBrandPicker] = useState(false);
  const [partPicker, setPartPicker] = useState(false);
  const [detailJob, setDetailJob] = useState(null);
  const [ticketModalJob, setTicketModalJob] = useState(null);
  const [notifyJob, setNotifyJob] = useState(null);

  const isAdmin = user?.role === 'Admin';
  const canCreateRepairs = isAdmin || hasPerm(user, 'create_repairs');
  const canEditRepairs = isAdmin || hasPerm(user, 'edit_repairs');
  const canManageRepairCustomers = isAdmin || hasPerm(user, 'manage_repair_customers');
  const canBillRepairs = isAdmin || hasPerm(user, 'bill_repairs');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repList, custList, itemList] = await Promise.all([
        mobileApi.getRepairs(),
        mobileApi.getRepairCustomers().catch(() => []),
        mobileApi.getItems().catch(() => []),
      ]);
      setRepairs(Array.isArray(repList) ? repList : []);
      setRepairCustomers(Array.isArray(custList) ? custList : []);
      setItems(Array.isArray(itemList) ? itemList : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveRepairCust = async () => {
    if (!custForm.name.trim() || !custForm.phone.trim()) {
      Alert.alert('Required', 'Name and mobile number are required.');
      return;
    }
    try {
      if (editingCust) {
        await mobileApi.updateRepairCustomer(editingCust.id, {
          name: custForm.name.trim(),
          phone: custForm.phone.trim(),
          address: custForm.address.trim(),
        });
      } else {
        await mobileApi.createRepairCustomer({
          name: custForm.name.trim(),
          phone: custForm.phone.trim(),
          address: custForm.address.trim(),
        });
      }
      setCustModalOpen(false);
      setEditingCust(null);
      setCustForm({ name: '', phone: '', address: '' });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not save repair customer.');
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData, activeShopId]);

  useEffect(() => {
    if (pendingAction?.type === 'create-repair') {
      resetForm();
      setViewMode('create');
      onClearPendingAction?.();
    }
  }, [pendingAction, onClearPendingAction]);

  const resetForm = () => {
    setCustName('');
    setCustPhone('');
    setBrand('Samsung');
    setModel('');
    setPriority('Normal');
    setSelectedIssues([]);
    setCustomIssue('');
    setSelectedParts([]);
    setEstimatedCost('');
    setAdvancePaid('');
    setDeviceImage('');
  };

  const pickDevicePhoto = async (fromCamera = false) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', `Please allow ${fromCamera ? 'Camera' : 'Gallery'} permission to attach device photo.`);
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.45, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.45, base64: true });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
        setDeviceImage(uri);
      }
    } catch (err) {
      Alert.alert('Photo Error', err?.message || 'Could not pick device photo.');
    }
  };

  const toggleIssue = (iss) => {
    setSelectedIssues((prev) => (prev.includes(iss) ? prev.filter((x) => x !== iss) : [...prev, iss]));
  };

  const addCustomIssue = () => {
    const clean = customIssue.trim();
    if (!clean) return;
    if (!selectedIssues.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setSelectedIssues((prev) => [...prev, clean]);
    }
    setCustomIssue('');
  };

  const handleSubmitRepair = async () => {
    if (!custName.trim() || !custPhone.trim() || !brand.trim() || !model.trim()) {
      Alert.alert('Required', 'Customer Name, Mobile, Brand and Device Model are required.');
      return;
    }
    if (selectedIssues.length === 0 && selectedParts.length === 0) {
      Alert.alert('Required', 'Select at least one issue or spare part.');
      return;
    }

    const partsSum = selectedParts.reduce((s, p) => s + Number(p.price || 0) * Number(p.quantity || 1), 0);
    const est = Math.max(0, Number(estimatedCost) || partsSum || 0);
    const adv = Math.max(0, Number(advancePaid) || 0);

    try {
      const created = await mobileApi.createRepair({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        customerName: custName.trim(),
        customerPhone: custPhone.trim(),
        brand: brand.trim(),
        deviceModel: model.trim(),
        selectedIssues,
        selectedParts,
        priority,
        issueDescription: selectedIssues.join(', '),
        estimatedCost: est,
        advancePaid: adv,
        deviceImage,
      });

      setViewMode('list');
      setTicketModalJob({
        ...created,
        customerName: custName.trim(),
        customerPhone: custPhone.trim(),
        brand: brand.trim(),
        deviceModel: model.trim(),
        selectedIssues,
        selectedParts,
        priority,
        estimatedCost: est,
        advancePaid: adv,
        deviceImage,
      });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleChangeStatus = async (job, nextStatus) => {
    try {
      await mobileApi.updateRepairStatus(job.id, nextStatus);
      const updated = { ...job, status: nextStatus };
      setDetailJob((prev) => (prev && prev.id === job.id ? updated : prev));
      loadData();
      if (nextStatus === 'Ready for Pickup') {
        setNotifyJob(updated);
      } else if (nextStatus === 'Delivered') {
        setDetailJob(null);
        onGenerateInvoiceForRepair(updated);
      }
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const sendWhatsApp = (job, type = 'receipt') => {
    const clean = String(job.customerPhone || '').replace(/\D/g, '');
    const msg =
      type === 'ready'
        ? `Hello ${job.customerName}, your ${job.brand} ${job.deviceModel} (Repair ID: ${job.ticketNumber}) is *READY FOR PICKUP*! Est: ${formatINR(job.estimatedCost)}, Advance: ${formatINR(job.advancePaid)}.`
        : `Hello ${job.customerName}, Repair Ticket *${job.ticketNumber}* registered for ${job.brand} ${job.deviceModel} (${job.priority}). Est Cost: ${formatINR(job.estimatedCost)}.`;
    const url = clean ? `https://wa.me/91${clean.slice(-10)}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'WhatsApp could not open.'));
  };

  const allIssueChips = [
    ...COMMON_ISSUES,
    ...selectedIssues.filter((iss) => !COMMON_ISSUES.includes(iss)),
  ];

  // FULL-SCREEN CREATE REPAIR JOB VIEW (Pickers never blocked on iOS + auto keyboard scrolling)
  if (viewMode === 'create') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setViewMode('list')} style={{ padding: 4, marginRight: 8 }}>
              <Ionicons name="arrow-back" size={22} color="#0f172a" />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { flex: 1 }]}>Create Repair Job</Text>
          </View>

          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          >
            <Card>
              <Text style={styles.lbl}>Customer Details *</Text>
              <Text style={styles.fieldLabel}>Customer Name *</Text>
              <TouchableOpacity onPress={() => setCustPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                <Text style={{ fontWeight: '700', color: custName ? '#0f172a' : '#94a3b8' }}>
                  {custName || 'Search or add customer...'}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#64748b" />
              </TouchableOpacity>
              <Text style={styles.fieldLabel}>Customer Mobile *</Text>
              <TextInput
                style={styles.input}
                placeholder="10-digit mobile number"
                keyboardType="phone-pad"
                value={custPhone}
                onChangeText={setCustPhone}
              />
            </Card>

            <Card>
              <Text style={styles.lbl}>Device Brand, Model &amp; Priority *</Text>
              <Text style={styles.fieldLabel}>Mobile Brand</Text>
              <TouchableOpacity onPress={() => setBrandPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                <Text style={{ fontWeight: '700', color: '#0f172a' }}>{brand || 'Select Brand'}</Text>
                <Ionicons name="chevron-down" size={18} color="#64748b" />
              </TouchableOpacity>
              <Text style={styles.fieldLabel}>Device Model *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Galaxy A55, iPhone 15"
                value={model}
                onChangeText={setModel}
              />
              <Text style={styles.fieldLabel}>Job Priority</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {PRIORITIES.map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setPriority(p)}
                    style={[styles.prioPill, priority === p && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: priority === p ? '#fff' : '#475569' }}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            <Card>
              <Text style={styles.lbl}>Select Issues &amp; Parts ({selectedIssues.length} selected) *</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {allIssueChips.map((iss) => {
                  const active = selectedIssues.includes(iss);
                  return (
                    <TouchableOpacity
                      key={iss}
                      onPress={() => toggleIssue(iss)}
                      style={[styles.issueChip, active && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '600', color: active ? '#fff' : '#334155' }}>
                        {active ? '✓ ' : '+ '}{iss}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Add Custom Issue</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Type custom fault (e.g. Face ID)..."
                  value={customIssue}
                  onChangeText={setCustomIssue}
                  onSubmitEditing={addCustomIssue}
                />
                <TouchableOpacity onPress={addCustomIssue} style={styles.addSmallBtn}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Add</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Spare Parts (from Inventory)</Text>
              <TouchableOpacity onPress={() => setPartPicker(true)} style={styles.pickerBtn}>
                <Text style={{ fontWeight: '700', color: '#4338ca' }}>+ Add Replacement Part ({selectedParts.length})</Text>
                <Ionicons name="add" size={18} color="#4338ca" />
              </TouchableOpacity>
              {selectedParts.map((p, idx) => (
                <View key={idx} style={[styles.rowBetween, { marginTop: 6, paddingVertical: 4 }]}>
                  <Text style={{ fontSize: 12, color: '#334155', flex: 1 }}>
                    • {p.itemName} (×{p.quantity}) — {formatINR(p.price)}
                  </Text>
                  <TouchableOpacity onPress={() => setSelectedParts(selectedParts.filter((_, i) => i !== idx))}>
                    <Ionicons name="close-circle" size={18} color="#be123c" />
                  </TouchableOpacity>
                </View>
              ))}
            </Card>

            <Card>
              <Text style={styles.fieldLabel}>Device Intake Photo (Optional)</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: deviceImage ? 10 : 12 }}>
                <TouchableOpacity
                  onPress={() => pickDevicePhoto(true)}
                  style={[styles.photoBtn, { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' }]}
                >
                  <Ionicons name="camera-outline" size={18} color="#4338ca" />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#4338ca' }}>Take Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => pickDevicePhoto(false)}
                  style={[styles.photoBtn, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
                >
                  <Ionicons name="images-outline" size={18} color="#047857" />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#047857' }}>From Gallery</Text>
                </TouchableOpacity>
              </View>
              {deviceImage ? (
                <View style={{ marginBottom: 12, position: 'relative' }}>
                  <Image
                    source={{ uri: deviceImage }}
                    style={{ width: '100%', height: 150, borderRadius: 10, backgroundColor: '#f1f5f9' }}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={() => setDeviceImage('')}
                    style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(15,23,42,0.7)', borderRadius: 999, padding: 6 }}
                  >
                    <Ionicons name="trash-outline" size={16} color="#fff" />
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Estimated Cost (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={estimatedCost}
                    onChangeText={(t) => setEstimatedCost(cleanNumInput(t))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Advance Paid (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={advancePaid}
                    onChangeText={(t) => setAdvancePaid(cleanNumInput(t))}
                  />
                </View>
              </View>
              <PrimaryButton title="Submit Repair Job" icon="construct-outline" onPress={handleSubmitRepair} />
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>

        <SearchablePickerModal
          visible={custPicker}
          onClose={() => setCustPicker(false)}
          title="Repair Customer Name"
          allowCreate
          createLabel="New Repair Customer"
          options={repairCustomers.map((c) => ({ id: c.id, label: c.name, sublabel: c.phone, raw: c }))}
          onSelect={(opt) => {
            if (opt?.raw) {
              setCustName(opt.raw.name);
              setCustPhone(opt.raw.phone || '');
            } else if (opt) {
              setCustName(opt.label);
            }
          }}
        />

        <SearchablePickerModal
          visible={brandPicker}
          onClose={() => setBrandPicker(false)}
          title="Select Mobile Brand"
          allowCreate
          createLabel="Use Brand"
          options={BRANDS.map((b) => ({ id: b, label: b }))}
          onSelect={(opt) => opt && setBrand(opt.label)}
        />

        <SearchablePickerModal
          visible={partPicker}
          onClose={() => setPartPicker(false)}
          title="Add Replacement Part"
          options={items.map((i) => ({ id: i.id, label: i.name, sublabel: `BC: ${i.barcode} • Retail: ₹${i.retailPrice}`, raw: i }))}
          onSelect={(opt) =>
            opt?.raw &&
            setSelectedParts((prev) => [
              ...prev,
              { itemId: opt.raw.id, itemName: opt.raw.name, barcode: opt.raw.barcode, quantity: 1, price: Number(opt.raw.retailPrice || 0) },
            ])
          }
        />
      </SafeAreaView>
    );
  }

  const filtered = repairs.filter((r) => statusFilter === 'All' || r.status === statusFilter);
  const qCust = custSearch.trim().toLowerCase();
  const visibleRepairCustomers = repairCustomers.filter(
    (c) => !qCust || (c.name || '').toLowerCase().includes(qCust) || (c.phone || '').includes(qCust)
  );

  if (viewMode === 'customers') {
    return (
      <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <AppTopHeader
          title="Repair Customers"
          subtitle={`${visibleRepairCustomers.length} isolated clients`}
          activeShopName={activeShopName}
          isAdmin={isAdmin}
          onPressShop={onOpenShopPicker}
          rightIcon={canManageRepairCustomers ? 'person-add-outline' : undefined}
          onPressRight={
            canManageRepairCustomers
              ? () => {
                  setEditingCust(null);
                  setCustForm({ name: '', phone: '', address: '' });
                  setCustModalOpen(true);
                }
              : undefined
          }
        />

        <View style={styles.subNavRow}>
          <TouchableOpacity onPress={() => setViewMode('list')} style={styles.subNavPill}>
            <Text style={styles.subNavTxt}>Repair Jobs ({repairs.length})</Text>
          </TouchableOpacity>
          {canCreateRepairs ? (
            <TouchableOpacity
              onPress={() => {
                resetForm();
                setViewMode('create');
              }}
              style={styles.subNavPill}
            >
              <Text style={styles.subNavTxt}>+ New Job</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={() => setViewMode('customers')} style={[styles.subNavPill, styles.subNavActive]}>
            <Text style={[styles.subNavTxt, { color: '#fff' }]}>Customers ({repairCustomers.length})</Text>
          </TouchableOpacity>
        </View>

        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#64748b" />
            <TextInput
              style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 13 }}
              placeholder="Search repair customers..."
              value={custSearch}
              onChangeText={setCustSearch}
            />
          </View>
        </View>

        <FlatList
          data={visibleRepairCustomers}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40, fontSize: 13 }}>
              No repair customers recorded yet.
            </Text>
          }
          renderItem={({ item: rc }) => {
            const jobCount = repairs.filter(
              (r) => r.repairCustomerId === rc.id || r.customerPhone === rc.phone || r.customerName === rc.name
            ).length;
            return (
              <Card>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#0f172a' }}>{rc.name}</Text>
                    <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{rc.phone} • {jobCount} ticket(s)</Text>
                    {rc.address ? <Text style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{rc.address}</Text> : null}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity
                      onPress={() => setCustHistoryTarget(rc)}
                      style={{ padding: 8, borderRadius: 8, backgroundColor: '#eef2ff' }}
                    >
                      <Ionicons name="eye-outline" size={18} color="#4338ca" />
                    </TouchableOpacity>
                    {canManageRepairCustomers ? (
                      <TouchableOpacity
                        onPress={() => {
                          setEditingCust(rc);
                          setCustForm({ name: rc.name || '', phone: rc.phone || '', address: rc.address || '' });
                          setCustModalOpen(true);
                        }}
                        style={{ padding: 8, borderRadius: 8, backgroundColor: '#f1f5f9' }}
                      >
                        <Ionicons name="create-outline" size={18} color="#334155" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </Card>
            );
          }}
        />

        {/* Add/Edit Repair Customer Modal */}
        <Modal visible={custModalOpen} animationType="slide" onRequestClose={() => setCustModalOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { flex: 1 }]}>{editingCust ? 'Edit Repair Customer' : 'Add Repair Customer'}</Text>
              <TouchableOpacity onPress={() => setCustModalOpen(false)}>
                <Ionicons name="close" size={24} color="#334155" />
              </TouchableOpacity>
            </View>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
              <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
                <Text style={styles.fieldLabel}>Customer Name *</Text>
                <TextInput style={styles.input} value={custForm.name} onChangeText={(t) => setCustForm({ ...custForm, name: t })} placeholder="Customer name" />
                <Text style={styles.fieldLabel}>Mobile Number *</Text>
                <TextInput style={styles.input} keyboardType="phone-pad" value={custForm.phone} onChangeText={(t) => setCustForm({ ...custForm, phone: t })} placeholder="10-digit mobile" />
                <Text style={styles.fieldLabel}>Address / Notes</Text>
                <TextInput style={styles.input} value={custForm.address} onChangeText={(t) => setCustForm({ ...custForm, address: t })} placeholder="Optional notes or city" />
                <PrimaryButton title="Save Repair Customer" onPress={handleSaveRepairCust} />
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>

        {/* Repair Customer History Modal */}
        <Modal visible={Boolean(custHistoryTarget)} animationType="slide" onRequestClose={() => setCustHistoryTarget(null)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>{custHistoryTarget?.name}</Text>
                <Text style={{ fontSize: 11, color: '#64748b' }}>Repair History • {custHistoryTarget?.phone}</Text>
              </View>
              <TouchableOpacity onPress={() => setCustHistoryTarget(null)}>
                <Ionicons name="close" size={24} color="#334155" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 14 }}>
              {repairs
                .filter(
                  (r) =>
                    r.repairCustomerId === custHistoryTarget?.id ||
                    r.customerPhone === custHistoryTarget?.phone ||
                    r.customerName === custHistoryTarget?.name
                )
                .map((r) => (
                  <Card key={r.id}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: '800', color: '#4338ca' }}>{r.ticketNumber}</Text>
                      <Badge label={r.status} variant="info" />
                    </View>
                    <Text style={{ fontSize: 12, color: '#0f172a', fontWeight: '700', marginTop: 4 }}>
                      {r.brand} {r.deviceModel} • {formatINR(r.finalAmount ?? r.estimatedCost)}
                    </Text>
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{formatDateShort(r.date)}</Text>
                  </Card>
                ))}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <AppTopHeader
        title="Repairing Desk"
        subtitle={`${filtered.length} tickets`}
        activeShopName={activeShopName}
        isAdmin={isAdmin}
        onPressShop={onOpenShopPicker}
        rightIcon={canCreateRepairs ? 'add' : undefined}
        onPressRight={
          canCreateRepairs
            ? () => {
                resetForm();
                setViewMode('create');
              }
            : undefined
        }
      />

      <View style={styles.subNavRow}>
        <TouchableOpacity onPress={() => setViewMode('list')} style={[styles.subNavPill, styles.subNavActive]}>
          <Text style={[styles.subNavTxt, { color: '#fff' }]}>Repair Jobs ({repairs.length})</Text>
        </TouchableOpacity>
        {canCreateRepairs ? (
          <TouchableOpacity
            onPress={() => {
              resetForm();
              setViewMode('create');
            }}
            style={styles.subNavPill}
          >
            <Text style={styles.subNavTxt}>+ New Job</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => setViewMode('customers')} style={styles.subNavPill}>
          <Text style={styles.subNavTxt}>Customers ({repairCustomers.length})</Text>
        </TouchableOpacity>
      </View>

      <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 6, alignItems: 'center' }}
        >
          {STATUSES.map((st) => (
            <TouchableOpacity
              key={st}
              onPress={() => setStatusFilter(st)}
              style={[styles.filterChip, statusFilter === st && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: statusFilter === st ? '#fff' : '#475569' }}>{st}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40, fontSize: 13 }}>
            No repair tickets found.
          </Text>
        }
        renderItem={({ item: job }) => {
          const bal = Math.max(0, Number(job.estimatedCost || 0) - Number(job.advancePaid || 0));
          return (
            <TouchableOpacity onPress={() => setDetailJob(job)} activeOpacity={0.75}>
              <Card>
                <View style={styles.rowBetween}>
                  <Text style={{ fontWeight: '800', color: '#4338ca' }}>{job.ticketNumber}</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Badge label={job.priority || 'Normal'} variant={job.priority === 'Urgent' ? 'danger' : 'primary'} />
                    <Badge
                      label={job.status}
                      variant={job.status === 'Delivered' ? 'success' : job.status === 'Ready for Pickup' ? 'info' : 'warning'}
                    />
                  </View>
                </View>
                <View style={[styles.rowBetween, { marginTop: 6 }]}>
                  <Text style={{ fontWeight: '800', fontSize: 14, color: '#0f172a', flex: 1 }}>
                    {[job.brand, job.deviceModel].filter(Boolean).join(' ')}
                  </Text>
                  {job.deviceImage ? (
                    <Badge label="📷 Photo" variant="info" />
                  ) : null}
                </View>
                <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                  {job.customerName} ({job.customerPhone}) • {formatDateShort(job.date)}
                </Text>
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }} numberOfLines={2}>
                  Issues: {(job.selectedIssues?.length ? job.selectedIssues.join(', ') : job.issueDescription) || '—'}
                </Text>

                <View style={[styles.rowBetween, { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }]}>
                  <Text style={{ fontWeight: '800', fontSize: 12, color: '#0f172a' }}>
                    Est: {formatINR(job.estimatedCost)} {Number(job.advancePaid) > 0 ? `• Adv: ${formatINR(job.advancePaid)} • Bal: ${formatINR(bal)}` : ''}
                  </Text>
                  {job.billedInvoiceNumber ? (
                    <Badge label={`Bill: ${job.billedInvoiceNumber}`} variant="success" />
                  ) : (
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#4338ca' }}>Details &amp; Actions →</Text>
                  )}
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      {/* Repair Job Details + Actions Modal */}
      <Modal visible={Boolean(detailJob)} animationType="slide" onRequestClose={() => setDetailJob(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{detailJob?.ticketNumber}</Text>
              <Text style={{ fontSize: 11, color: '#64748b' }}>
                {formatDateShort(detailJob?.date)} • {detailJob?.brand} {detailJob?.deviceModel}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setDetailJob(null)} style={{ padding: 4 }}>
              <Ionicons name="close" size={24} color="#334155" />
            </TouchableOpacity>
          </View>
          {detailJob ? (
            <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 50 }}>
              <Card>
                <View style={[styles.rowBetween, { marginBottom: 8 }]}>
                  <Badge
                    label={detailJob.status}
                    variant={detailJob.status === 'Delivered' ? 'success' : detailJob.status === 'Ready for Pickup' ? 'info' : 'warning'}
                  />
                  <Badge label={`${detailJob.priority || 'Normal'} Priority`} variant={detailJob.priority === 'Urgent' ? 'danger' : 'primary'} />
                </View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>{detailJob.customerName}</Text>
                <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{detailJob.customerPhone}</Text>
                <Text style={{ fontSize: 12, color: '#334155', marginTop: 6, fontWeight: '700' }}>
                  Device: {[detailJob.brand, detailJob.deviceModel].filter(Boolean).join(' ')}
                </Text>
                {detailJob.billedInvoiceNumber ? (
                  <View style={{ marginTop: 8 }}>
                    <Badge label={`Billed: ${detailJob.billedInvoiceNumber}`} variant="success" />
                  </View>
                ) : null}
              </Card>

              {detailJob.deviceImage ? (
                <Card>
                  <Text style={styles.lbl}>Device Intake Photo</Text>
                  <Image
                    source={{ uri: detailJob.deviceImage }}
                    style={{ width: '100%', height: 210, borderRadius: 10, backgroundColor: '#f1f5f9' }}
                    resizeMode="contain"
                  />
                </Card>
              ) : null}

              <Card>
                <Text style={styles.lbl}>Reported Issues &amp; Parts</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {(detailJob.selectedIssues?.length ? detailJob.selectedIssues : [detailJob.issueDescription])
                    .filter(Boolean)
                    .map((iss, idx) => (
                      <Badge key={idx} label={iss} variant="neutral" />
                    ))}
                </View>
                {Array.isArray(detailJob.selectedParts) && detailJob.selectedParts.length > 0 ? (
                  <View style={{ marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#4338ca', marginBottom: 4 }}>Spare Parts Used:</Text>
                    {detailJob.selectedParts.map((p, i) => (
                      <View key={i} style={[styles.rowBetween, { paddingVertical: 3 }]}>
                        <Text style={{ fontSize: 12, color: '#334155', flex: 1 }}>{p.itemName} (×{p.quantity})</Text>
                        <Text style={{ fontSize: 12, fontWeight: '800' }}>{formatINR(Number(p.price || 0) * Number(p.quantity || 1))}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Card>

              <Card>
                <Text style={styles.lbl}>Cost &amp; Advance Summary</Text>
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 12, color: '#64748b' }}>Estimated Cost:</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800' }}>{formatINR(detailJob.estimatedCost)}</Text>
                </View>
                <View style={[styles.rowBetween, { marginTop: 4 }]}>
                  <Text style={{ fontSize: 12, color: '#047857' }}>Advance Paid (-):</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#047857' }}>-{formatINR(detailJob.advancePaid)}</Text>
                </View>
                <View style={[styles.rowBetween, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }}>Net Balance Payable:</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: '#be123c' }}>
                    {formatINR(Math.max(0, Number(detailJob.estimatedCost || 0) - Number(detailJob.advancePaid || 0)))}
                  </Text>
                </View>
              </Card>

              <Card>
                <Text style={styles.lbl}>Repair Job Actions</Text>
                {!detailJob.billedInvoiceNumber ? (
                  <View style={{ gap: 8 }}>
                    {canEditRepairs && detailJob.status === 'Pending' && (
                      <PrimaryButton
                        title="Start Repair (Mark In Progress)"
                        icon="play-outline"
                        onPress={() => handleChangeStatus(detailJob, 'In Progress')}
                      />
                    )}
                    {canEditRepairs && (detailJob.status === 'Pending' || detailJob.status === 'In Progress') && (
                      <PrimaryButton
                        title="Mark Ready for Pickup & Notify"
                        icon="notifications-outline"
                        onPress={() => handleChangeStatus(detailJob, 'Ready for Pickup')}
                      />
                    )}
                    {detailJob.status === 'Ready for Pickup' && (
                      <>
                        <PrimaryButton
                          title="Notify Customer (WhatsApp / SMS)"
                          icon="chatbubble-ellipses-outline"
                          variant="secondary"
                          onPress={() => setNotifyJob(detailJob)}
                        />
                        {canEditRepairs ? (
                          <PrimaryButton
                            title="Deliver & Generate Bill"
                            icon="receipt-outline"
                            variant="success"
                            onPress={() => handleChangeStatus(detailJob, 'Delivered')}
                          />
                        ) : null}
                      </>
                    )}
                    {detailJob.status === 'Delivered' && canBillRepairs && (
                      <PrimaryButton
                        title="Generate Bill Now"
                        icon="receipt-outline"
                        variant="success"
                        onPress={() => {
                          const target = detailJob;
                          setDetailJob(null);
                          onGenerateInvoiceForRepair(target);
                        }}
                      />
                    )}
                  </View>
                ) : null}

                <PrimaryButton
                  title="Send Receipt on WhatsApp"
                  icon="logo-whatsapp"
                  variant="secondary"
                  onPress={() => sendWhatsApp(detailJob, 'receipt')}
                  style={{ marginTop: 8 }}
                />
              </Card>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Ticket Summary Modal */}
      <Modal visible={Boolean(ticketModalJob)} animationType="fade" transparent onRequestClose={() => setTicketModalJob(null)}>
        <View style={styles.centerOverlay}>
          <View style={styles.popupBox}>
            <Text style={{ fontSize: 17, fontWeight: '900', color: '#4338ca' }}>
              Ticket Created: {ticketModalJob?.ticketNumber}
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 6 }}>
              {ticketModalJob?.brand} {ticketModalJob?.deviceModel} ({ticketModalJob?.priority})
            </Text>
            <Text style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
              Customer: {ticketModalJob?.customerName} ({ticketModalJob?.customerPhone})
            </Text>
            <Text style={{ fontSize: 12, color: '#047857', fontWeight: '700', marginTop: 6 }}>
              Estimate: {formatINR(ticketModalJob?.estimatedCost)} | Advance: {formatINR(ticketModalJob?.advancePaid)}
            </Text>
            <PrimaryButton
              title="Send Receipt to Customer (WhatsApp)"
              icon="logo-whatsapp"
              variant="success"
              onPress={() => ticketModalJob && sendWhatsApp(ticketModalJob, 'receipt')}
              style={{ marginTop: 14 }}
            />
            <PrimaryButton title="Done" variant="secondary" onPress={() => setTicketModalJob(null)} style={{ marginTop: 8 }} />
          </View>
        </View>
      </Modal>

      {/* Ready for Pickup Notify Modal */}
      <Modal visible={Boolean(notifyJob)} animationType="fade" transparent onRequestClose={() => setNotifyJob(null)}>
        <View style={styles.centerOverlay}>
          <View style={styles.popupBox}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: '#0e7490' }}>Notify Customer — Ready for Pickup</Text>
            <Text style={{ fontSize: 12, color: '#334155', marginTop: 6 }}>
              {notifyJob?.customerName} ({notifyJob?.customerPhone}) — {notifyJob?.ticketNumber}
            </Text>
            <PrimaryButton
              title="Notify via WhatsApp"
              icon="logo-whatsapp"
              variant="success"
              onPress={() => {
                sendWhatsApp(notifyJob, 'ready');
                setNotifyJob(null);
              }}
              style={{ marginTop: 14 }}
            />
            <PrimaryButton
              title="Send Pickup SMS"
              icon="chatbox-outline"
              onPress={() => {
                if (notifyJob) {
                  const clean = String(notifyJob.customerPhone || '').replace(/\D/g, '').slice(-10);
                  const sep = Platform.OS === 'ios' ? '&' : '?';
                  const msg = `Hello ${notifyJob.customerName}, your ${notifyJob.brand} ${notifyJob.deviceModel} (Repair ID: ${notifyJob.ticketNumber}) is READY FOR PICKUP!`;
                  Linking.openURL(`sms:${clean}${sep}body=${encodeURIComponent(msg)}`).catch(() => {});
                }
                setNotifyJob(null);
              }}
              style={{ marginTop: 8 }}
            />
            <PrimaryButton title="Close" variant="secondary" onPress={() => setNotifyJob(null)} style={{ marginTop: 8 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  subNavRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  subNavPill: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  subNavActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  subNavTxt: { fontSize: 11, fontWeight: '800', color: '#475569' },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  stepBtn: { backgroundColor: '#eef2ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  stepBtnTxt: { fontSize: 11, fontWeight: '800', color: '#4338ca' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  lbl: { fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 },
  pickerBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 11 },
  prioPill: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  issueChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f8fafc' },
  addSmallBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  centerOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 20 },
  popupBox: { backgroundColor: '#fff', borderRadius: 16, padding: 20 },
  photoBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
});
