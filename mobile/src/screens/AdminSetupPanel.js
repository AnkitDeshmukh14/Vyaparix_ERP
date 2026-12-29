import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  SafeAreaView,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api/client';
import { Card, Badge, PrimaryButton } from '../components/UI';

const PERM_GROUPS = [
  { title: 'Dashboard', items: [{ key: 'view_dashboard', label: 'View Dashboard' }] },
  {
    title: 'Customers & Parties',
    items: [
      { key: 'view_customers', label: 'View Customers' },
      { key: 'create_customers', label: 'Add Customers' },
      { key: 'edit_customers', label: 'Edit Customers' },
      { key: 'delete_customers', label: 'Delete Customers' },
      { key: 'send_reminders', label: 'Send Reminders' },
    ],
  },
  {
    title: 'Inventory',
    items: [
      { key: 'view_inventory', label: 'View Inventory' },
      { key: 'create_inventory', label: 'Add Items' },
      { key: 'edit_inventory', label: 'Edit Items' },
      { key: 'delete_inventory', label: 'Delete Items' },
      { key: 'view_purchase_history', label: 'View Purchase History' },
      { key: 'stock_adjustment', label: 'Stock Adjustment' },
      { key: 'stock_transfer', label: 'Stock Transfer' },
    ],
  },
  {
    title: 'Sales & Purchases',
    items: [
      { key: 'view_sales', label: 'View Sales' },
      { key: 'create_sales', label: 'Create Invoice' },
      { key: 'edit_sales', label: 'Edit Invoice' },
      { key: 'delete_sales', label: 'Cancel Invoice' },
      { key: 'view_purchases', label: 'View Purchases' },
      { key: 'create_purchases', label: 'Create Purchase' },
      { key: 'edit_purchases', label: 'Edit Purchase' },
      { key: 'delete_purchases', label: 'Cancel Purchase' },
    ],
  },
  {
    title: 'Payments, Cash & Reports',
    items: [
      { key: 'view_payments', label: 'View Payments' },
      { key: 'create_payments', label: 'Record Payments' },
      { key: 'view_cash', label: 'View Cash & Bank' },
      { key: 'cash_adjustment', label: 'Cash Adjustment' },
      { key: 'view_reports', label: 'View Reports' },
      { key: 'view_profit_loss', label: 'Profit & Loss Report' },
    ],
  },
  {
    title: 'Repairing Desk',
    items: [
      { key: 'view_repairs', label: 'View Repair Jobs & Customers' },
      { key: 'create_repairs', label: 'Add New Repair Job' },
      { key: 'edit_repairs', label: 'Update Repair Status' },
      { key: 'manage_repair_customers', label: 'Manage Repair Customers' },
      { key: 'bill_repairs', label: 'Generate Repair Bill' },
    ],
  },
  {
    title: 'Employees & Shops',
    items: [
      { key: 'view_employees', label: 'View Employees' },
      { key: 'manage_permissions', label: 'Manage Permissions' },
      { key: 'view_shops', label: 'View Shops' },
      { key: 'manage_shops', label: 'Manage Shops' },
    ],
  },
];

const REPAIR_ONLY_PERMS = ['view_repairs', 'create_repairs', 'edit_repairs', 'manage_repair_customers', 'bill_repairs'];
const ALL_PERM_KEYS = PERM_GROUPS.flatMap((g) => g.items.map((i) => i.key));
const DEFAULT_STAFF_PERMS = ALL_PERM_KEYS.filter(
  (k) => !['stock_adjustment', 'cash_adjustment', 'view_profit_loss', 'manage_permissions', 'manage_shops'].includes(k)
);

export default function AdminSetupPanel({ section, user }) {
  const [employees, setEmployees] = useState([]);
  const [shops, setShops] = useState([]);
  const [settings, setSettings] = useState({
    appName: 'Vyaparix',
    appBadge: 'ERP',
    appSubtitle: '',
    businessName: '',
    phone: '',
    address: '',
    invoicePrefix: 'INV-2026-',
  });

  // Employee Form Modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState(null);
  const [empForm, setEmpForm] = useState({
    name: '',
    mobile: '',
    email: '',
    username: '',
    password: '',
    role: 'Staff',
    assignedShopId: 'shop-1',
    permissions: DEFAULT_STAFF_PERMS,
  });

  // Shop Form Modal
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [editingShopId, setEditingShopId] = useState(null);
  const [shopForm, setShopForm] = useState({ name: '', code: '', city: '', phone: '', address: '' });

  const isAdmin = user?.role === 'Admin';

  const loadData = useCallback(async () => {
    try {
      const [sList, cfg] = await Promise.all([
        mobileApi.getShops().catch(() => []),
        mobileApi.getSettings().catch(() => null),
      ]);
      setShops(Array.isArray(sList) ? sList : []);
      if (cfg) setSettings(cfg);
      if (section === 'employees') {
        const emps = await mobileApi.getEmployees().catch(() => []);
        setEmployees(Array.isArray(emps) ? emps : []);
      }
    } catch {
      // handled
    }
  }, [section]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddEmployee = () => {
    const autoUser = `EMP${Math.floor(1000 + Math.random() * 9000)}`;
    setEditingEmpId(null);
    setEmpForm({
      name: '',
      mobile: '',
      email: '',
      username: autoUser,
      password: '',
      role: 'Staff',
      assignedShopId: shops[0]?.id || 'shop-1',
      permissions: DEFAULT_STAFF_PERMS,
    });
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp) => {
    setEditingEmpId(emp.id);
    setEmpForm({
      name: emp.name || '',
      mobile: emp.mobile || emp.phone || '',
      email: emp.email || '',
      username: emp.username || '',
      password: '',
      role: emp.role === 'Admin' ? 'Admin' : 'Staff',
      assignedShopId: emp.assignedShopId || 'shop-1',
      permissions: emp.role === 'Admin' ? ALL_PERM_KEYS : emp.permissions || DEFAULT_STAFF_PERMS,
    });
    setEmpModalOpen(true);
  };

  const togglePerm = (key) => {
    if (empForm.role === 'Admin') return;
    setEmpForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(key)
        ? prev.permissions.filter((p) => p !== key)
        : [...prev.permissions, key],
    }));
  };

  const handleSaveEmployee = async () => {
    if (!empForm.name.trim() || !empForm.username.trim()) {
      Alert.alert('Required', 'Employee Name and Login ID are required.');
      return;
    }
    const payload = {
      ...empForm,
      permissions: empForm.role === 'Admin' ? ALL_PERM_KEYS : empForm.permissions,
    };
    try {
      if (editingEmpId) {
        await mobileApi.updateEmployee(editingEmpId, payload);
        Alert.alert('Updated', 'Employee & permissions updated!');
      } else {
        await mobileApi.createEmployee(payload);
        Alert.alert('Created', `Employee created with Login ID: ${empForm.username}`);
      }
      setEmpModalOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleSaveShop = async () => {
    if (!shopForm.name.trim()) {
      Alert.alert('Required', 'Shop Name is required.');
      return;
    }
    try {
      if (editingShopId) await mobileApi.updateShop(editingShopId, shopForm);
      else await mobileApi.createShop(shopForm);
      Alert.alert('Saved', 'Branch saved successfully!');
      setShopModalOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleSaveSettings = async () => {
    try {
      await mobileApi.updateSettings(settings);
      Alert.alert('Saved', 'Business branding & settings updated!');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  if (section === 'employees') {
    return (
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        {isAdmin ? (
          <PrimaryButton title="Add Employee + Permissions" icon="person-add-outline" onPress={openAddEmployee} style={{ marginBottom: 12 }} />
        ) : null}
        {employees.map((emp) => (
          <Card key={emp.id}>
            <View style={styles.between}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', fontSize: 14 }}>{emp.name}</Text>
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  @{emp.username} • {emp.mobile} • {emp.email || 'No email'}
                </Text>
              </View>
              <Badge label={emp.role} variant={emp.role === 'Admin' ? 'primary' : 'neutral'} />
            </View>
            {isAdmin ? (
              <TouchableOpacity onPress={() => openEditEmployee(emp)} style={{ marginTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>Edit Details &amp; Permissions →</Text>
              </TouchableOpacity>
            ) : null}
          </Card>
        ))}

        <Modal visible={empModalOpen} animationType="slide" onRequestClose={() => setEmpModalOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
            <View style={styles.mHeader}>
              <Text style={styles.mTitle}>{editingEmpId ? 'Edit Employee' : 'Add Employee'}</Text>
              <TouchableOpacity onPress={() => setEmpModalOpen(false)}>
                <Ionicons name="close" size={24} color="#334155" />
              </TouchableOpacity>
            </View>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <Card>
                <Text style={styles.fieldLbl}>Employee Name *</Text>
                <TextInput style={styles.input} placeholder="Full name" value={empForm.name} onChangeText={(t) => setEmpForm({ ...empForm, name: t })} />
                <Text style={styles.fieldLbl}>Login ID / Username *</Text>
                <TextInput style={styles.input} placeholder="EMP-102 or username" autoCapitalize="none" value={empForm.username} onChangeText={(t) => setEmpForm({ ...empForm, username: t })} />
                <Text style={styles.fieldLbl}>Mobile Number *</Text>
                <TextInput style={styles.input} placeholder="10-digit mobile" keyboardType="phone-pad" value={empForm.mobile} onChangeText={(t) => setEmpForm({ ...empForm, mobile: t })} />
                <Text style={styles.fieldLbl}>Email (for OTP Recovery)</Text>
                <TextInput style={styles.input} placeholder="staff@email.com" autoCapitalize="none" value={empForm.email} onChangeText={(t) => setEmpForm({ ...empForm, email: t })} />
                <Text style={styles.fieldLbl}>{editingEmpId ? 'New Password (Leave blank to keep current)' : 'Password / PIN *'}</Text>
                <TextInput style={styles.input} placeholder={editingEmpId ? 'Optional new password' : 'Default 1234'} secureTextEntry value={empForm.password} onChangeText={(t) => setEmpForm({ ...empForm, password: t })} />

                <Text style={styles.lbl}>Role (Only Admin or Staff)</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  {['Admin', 'Staff'].map((r) => (
                    <TouchableOpacity
                      key={r}
                      onPress={() =>
                        setEmpForm({
                          ...empForm,
                          role: r,
                          permissions: r === 'Admin' ? ALL_PERM_KEYS : DEFAULT_STAFF_PERMS,
                        })
                      }
                      style={[styles.roleBtn, empForm.role === r && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                    >
                      <Text style={{ fontWeight: '700', color: empForm.role === r ? '#fff' : '#334155' }}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.lbl}>Assigned Branch</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {shops.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => setEmpForm({ ...empForm, assignedShopId: s.id })}
                      style={[styles.roleBtn, empForm.assignedShopId === s.id && { backgroundColor: '#0284c7', borderColor: '#0284c7' }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: empForm.assignedShopId === s.id ? '#fff' : '#334155' }} numberOfLines={1}>
                        {s.code || s.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </Card>

              <Card>
                <View style={styles.between}>
                  <Text style={styles.lbl}>Permission Matrix</Text>
                  {empForm.role === 'Staff' ? (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity onPress={() => setEmpForm({ ...empForm, permissions: REPAIR_ONLY_PERMS })}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#b45309' }}>Repair Only</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setEmpForm({ ...empForm, permissions: ALL_PERM_KEYS })}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#4f46e5' }}>Select All</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setEmpForm({ ...empForm, permissions: [] })}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#be123c' }}>Clear</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 11, color: '#047857', fontWeight: '700' }}>Admin: All Locked Enabled</Text>
                  )}
                </View>

                {PERM_GROUPS.map((g) => (
                  <View key={g.title} style={{ marginTop: 10 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 }}>{g.title}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {g.items.map((p) => {
                        const checked = empForm.role === 'Admin' || empForm.permissions.includes(p.key);
                        return (
                          <TouchableOpacity
                            key={p.key}
                            onPress={() => togglePerm(p.key)}
                            style={[styles.permChip, checked && { backgroundColor: '#eef2ff', borderColor: '#4f46e5' }]}
                          >
                            <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={15} color={checked ? '#4f46e5' : '#94a3b8'} />
                            <Text style={{ fontSize: 11, fontWeight: '600', color: checked ? '#312e81' : '#475569' }}>{p.label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </Card>

              <PrimaryButton title="Save Employee & Permissions" onPress={handleSaveEmployee} />
            </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      </ScrollView>
    );
  }

  if (section === 'shops') {
    return (
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        {isAdmin ? (
          <PrimaryButton
            title="Add New Branch / Shop"
            icon="storefront-outline"
            onPress={() => {
              setEditingShopId(null);
              setShopForm({ name: '', code: '', city: '', phone: '', address: '' });
              setShopModalOpen(true);
            }}
            style={{ marginBottom: 12 }}
          />
        ) : null}
        {shops.map((s) => (
          <Card key={s.id}>
            <View style={styles.between}>
              <Text style={{ fontWeight: '800', fontSize: 15 }}>{s.name}</Text>
              <Badge label={s.code || 'BRANCH'} variant="primary" />
            </View>
            <Text style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{s.city} • {s.phone}</Text>
            {isAdmin ? (
              <TouchableOpacity
                onPress={() => {
                  setEditingShopId(s.id);
                  setShopForm({ name: s.name || '', code: s.code || '', city: s.city || '', phone: s.phone || '', address: s.address || '' });
                  setShopModalOpen(true);
                }}
                style={{ marginTop: 8 }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>Edit Shop Info →</Text>
              </TouchableOpacity>
            ) : null}
          </Card>
        ))}

        <Modal visible={shopModalOpen} animationType="slide" onRequestClose={() => setShopModalOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
            <View style={styles.mHeader}>
              <Text style={styles.mTitle}>{editingShopId ? 'Edit Shop' : 'Add Shop'}</Text>
              <TouchableOpacity onPress={() => setShopModalOpen(false)}>
                <Ionicons name="close" size={24} color="#334155" />
              </TouchableOpacity>
            </View>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <Text style={styles.fieldLbl}>Shop Name *</Text>
              <TextInput style={styles.input} placeholder="Branch name" value={shopForm.name} onChangeText={(t) => setShopForm({ ...shopForm, name: t })} />
              <Text style={styles.fieldLbl}>Branch Code</Text>
              <TextInput style={styles.input} placeholder="e.g. SHOP-C" value={shopForm.code} onChangeText={(t) => setShopForm({ ...shopForm, code: t })} />
              <Text style={styles.fieldLbl}>City</Text>
              <TextInput style={styles.input} placeholder="City" value={shopForm.city} onChangeText={(t) => setShopForm({ ...shopForm, city: t })} />
              <Text style={styles.fieldLbl}>Phone</Text>
              <TextInput style={styles.input} placeholder="Contact number" keyboardType="phone-pad" value={shopForm.phone} onChangeText={(t) => setShopForm({ ...shopForm, phone: t })} />
              <Text style={styles.fieldLbl}>Address</Text>
              <TextInput style={styles.input} placeholder="Full address" value={shopForm.address} onChangeText={(t) => setShopForm({ ...shopForm, address: t })} />
              <PrimaryButton title="Save Shop" onPress={handleSaveShop} />
            </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card>
        <Text style={styles.lbl}>Dynamic Branding &amp; Business Settings</Text>
        <Text style={styles.fieldLbl}>Software Name</Text>
        <TextInput style={styles.input} placeholder="Software Name" value={settings.appName} onChangeText={(t) => setSettings({ ...settings, appName: t })} />
        <Text style={styles.fieldLbl}>Badge Text</Text>
        <TextInput style={styles.input} placeholder="Badge Text" value={settings.appBadge} onChangeText={(t) => setSettings({ ...settings, appBadge: t })} />
        <Text style={styles.fieldLbl}>Tagline / Subtitle</Text>
        <TextInput style={styles.input} placeholder="Tagline / Subtitle" value={settings.appSubtitle} onChangeText={(t) => setSettings({ ...settings, appSubtitle: t })} />
        <Text style={styles.fieldLbl}>Business Legal Name</Text>
        <TextInput style={styles.input} placeholder="Business Legal Name" value={settings.businessName} onChangeText={(t) => setSettings({ ...settings, businessName: t })} />
        <Text style={styles.fieldLbl}>Business Phone</Text>
        <TextInput style={styles.input} placeholder="Business Phone" keyboardType="phone-pad" value={settings.phone} onChangeText={(t) => setSettings({ ...settings, phone: t })} />
        <Text style={styles.fieldLbl}>Invoice Prefix</Text>
        <TextInput style={styles.input} placeholder="Invoice Prefix" value={settings.invoicePrefix} onChangeText={(t) => setSettings({ ...settings, invoicePrefix: t })} />
        {isAdmin ? <PrimaryButton title="Save Settings" onPress={handleSaveSettings} /> : null}
      </Card>

      {isAdmin && (!user?.tenantId || user?.tenantId === 'tenant-1') ? (
        <Card>
          <Text style={styles.lbl}>Demo Dataset Management (MySQL)</Text>
          <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>
            Agar mobile/web par dummy products, customers, purchase batches aur invoices nahi dikh rahe hain, toh niche tap karke demo dataset restore karein.
          </Text>
          <PrimaryButton
            title="Load / Reset Full Demo Data"
            icon="refresh-circle-outline"
            variant="secondary"
            onPress={() =>
              Alert.alert(
                'Load Full Demo Data?',
                'Isse MySQL database me 2 Shops, 12 Mobile Products, Batches, Invoices, Expenses aur Repair Jobs restore ho jayenge (current test entries replace hongi).',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Yes, Load Demo Data',
                    onPress: async () => {
                      try {
                        await mobileApi.resetDemoData();
                        Alert.alert('Success', 'Full demo data loaded! Dashboard / Inventory refresh karein.');
                        loadData();
                      } catch (err) {
                        Alert.alert('Error', err.message || 'Demo reset failed');
                      }
                    },
                  },
                ]
              )
            }
          />
        </Card>
      ) : null}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  mTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 },
  lbl: { fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 6 },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  roleBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  permChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc' },
});
