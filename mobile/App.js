import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Modal,
  Alert,
  ActivityIndicator,
  StatusBar as RNStatusBar,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { setActiveShopStorage, registerSubscriptionGateListener, mobileApi } from './src/api/client';

// Make Alert.alert interactive in Laptop Browser (react-native-web)
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title, message = '', buttons) => {
    const full = [title, message].filter(Boolean).join('\n\n');
    if (Array.isArray(buttons) && buttons.length > 1) {
      const confirmBtn = buttons.find((b) => b.style !== 'cancel') || buttons[buttons.length - 1];
      const cancelBtn = buttons.find((b) => b.style === 'cancel');
      if (window.confirm(full)) {
        confirmBtn?.onPress?.();
      } else {
        cancelBtn?.onPress?.();
      }
      return;
    }
    window.alert(full);
    if (Array.isArray(buttons) && buttons[0]?.onPress) {
      buttons[0].onPress();
    }
  };
}
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import BillingScreen from './src/screens/BillingScreen';
import InventoryScreen from './src/screens/InventoryScreen';
import RepairsScreen from './src/screens/RepairsScreen';
import PartiesScreen from './src/screens/PartiesScreen';
import MoreScreen from './src/screens/MoreScreen';
// [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
// import SuperAdminScreen from './src/screens/SuperAdminScreen';
// import SubscriptionScreen from './src/screens/SubscriptionScreen';

const isRepairOnlyMobileUser = (u) => {
  if (!u || u.role === 'Admin' || u.role === 'SuperAdmin') return false;
  const perms = Array.isArray(u.permissions) ? u.permissions : [];
  return (
    perms.includes('view_repairs') &&
    !perms.includes('view_dashboard') &&
    !perms.includes('view_sales') &&
    !perms.includes('view_inventory') &&
    !perms.includes('view_customers')
  );
};

const TABS = [
  { id: 'home', label: 'Home', icon: 'grid-outline', activeIcon: 'grid' },
  { id: 'billing', label: 'Sales', icon: 'receipt-outline', activeIcon: 'receipt' },
  { id: 'inventory', label: 'Stock', icon: 'cube-outline', activeIcon: 'cube' },
  { id: 'repairs', label: 'Repair', icon: 'construct-outline', activeIcon: 'construct' },
  { id: 'parties', label: 'Parties', icon: 'people-outline', activeIcon: 'people' },
  { id: 'more', label: 'More', icon: 'apps-outline', activeIcon: 'apps' },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [shops, setShops] = useState([]);
  const [activeShopId, setActiveShopId] = useState('shop-1');
  const [activeTab, setActiveTab] = useState('home');
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [gateModalOpen, setGateModalOpen] = useState(false);
  const [gateDetail, setGateDetail] = useState(null);
  const [confirmTrialStep, setConfirmTrialStep] = useState(false);
  const [trialBusy, setTrialBusy] = useState(false);

  /* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  useEffect(() => {
    return registerSubscriptionGateListener((detail) => {
      setGateDetail(detail || {});
      setConfirmTrialStep(false);
      setGateModalOpen(true);
    });
  }, []);
  */

  const handleLoginSuccess = ({ user: u, shops: s, defaultShop }) => {
    setUser(u);
    setShops(s || []);
    setActiveShopId(defaultShop || 'shop-1');
    setActiveTab(isRepairOnlyMobileUser(u) ? 'repairs' : 'home');
  };

  const handleSelectShop = async (nextId) => {
    if (user?.role !== 'Admin') return;
    setActiveShopId(nextId);
    await setActiveShopStorage(nextId);
    setShopModalOpen(false);
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem('vyaparix_token');
    setUser(null);
    setActiveTab('home');
  };

  const handleQuickAction = (actionType) => {
    if (actionType === 'create-invoice') {
      setPendingAction({ type: 'create-invoice' });
      setActiveTab('billing');
    } else if (actionType === 'create-purchase') {
      setPendingAction({ type: 'create-purchase' });
      setActiveTab('more');
    } else if (actionType === 'stock-transfer') {
      setPendingAction({ type: 'stock-transfer' });
      setActiveTab('inventory');
    } else if (actionType === 'create-repair') {
      setPendingAction({ type: 'create-repair' });
      setActiveTab('repairs');
    }
  };

  const handleGenerateInvoiceForRepair = (repairJob) => {
    setPendingAction({ type: 'bill-repair', repairJob });
    setActiveTab('billing');
  };

  const handleSubscriptionUpdated = useCallback((nextSub) => {
    setUser((prev) => {
      if (!prev) return prev;
      if (JSON.stringify(prev.subscription) === JSON.stringify(nextSub)) return prev;
      return { ...prev, subscription: nextSub };
    });
  }, []);

  if (!user) {
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      </>
    );
  }

  /* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  if (user.role === 'SuperAdmin') {
    return (
      <>
        <StatusBar style="light" />
        <SuperAdminScreen user={user} onLogout={handleLogout} />
      </>
    );
  }

  const sub = user.subscription;
  if (sub && sub.canBrowseApp === false) {
    return (
      <>
        <StatusBar style="dark" />
        <SubscriptionScreen
          user={user}
          lockedMode
          onLogout={handleLogout}
          onSubscriptionUpdated={handleSubscriptionUpdated}
        />
      </>
    );
  }
  */

  const repairOnly = isRepairOnlyMobileUser(user);
  const visibleTabs = repairOnly
    ? [
        { id: 'repairs', label: 'Repair Desk', icon: 'construct-outline', activeIcon: 'construct' },
        { id: 'more', label: 'Account', icon: 'person-circle-outline', activeIcon: 'person-circle' },
      ]
    : TABS;

  const activeShopName =
    activeShopId === 'all'
      ? 'Combined (Both)'
      : shops.find((s) => s.id === activeShopId)?.name || 'Main Branch';

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />

      {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE] Trial & Browse-Only banners disabled */}

      <View style={{ flex: 1 }}>
        {activeTab === 'home' && !repairOnly && (
          <HomeScreen
            user={user}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
            onQuickAction={handleQuickAction}
          />
        )}
        {activeTab === 'billing' && (!repairOnly || pendingAction?.type === 'bill-repair') && (
          <BillingScreen
            user={user}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
            pendingAction={pendingAction}
            onClearPendingAction={() => setPendingAction(null)}
          />
        )}
        {activeTab === 'inventory' && !repairOnly && (
          <InventoryScreen
            user={user}
            shops={shops}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
            pendingAction={pendingAction}
            onClearPendingAction={() => setPendingAction(null)}
          />
        )}
        {activeTab === 'repairs' && (
          <RepairsScreen
            user={user}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
            pendingAction={pendingAction}
            onClearPendingAction={() => setPendingAction(null)}
            onGenerateInvoiceForRepair={handleGenerateInvoiceForRepair}
          />
        )}
        {activeTab === 'parties' && !repairOnly && (
          <PartiesScreen
            user={user}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
          />
        )}
        {activeTab === 'more' && (
          <MoreScreen
            user={user}
            repairOnly={repairOnly}
            activeShopId={activeShopId}
            activeShopName={activeShopName}
            onOpenShopPicker={() => setShopModalOpen(true)}
            pendingAction={pendingAction}
            onClearPendingAction={() => setPendingAction(null)}
            onLogout={handleLogout}
            onSubscriptionUpdated={handleSubscriptionUpdated}
          />
        )}
      </View>

      {/* Bottom Tab Navigation */}
      <View style={styles.tabBar}>
        {visibleTabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              onPress={() => setActiveTab(t.id)}
              style={styles.tabItem}
            >
              <Ionicons
                name={isActive ? t.activeIcon : t.icon}
                size={21}
                color={isActive ? '#4f46e5' : '#64748b'}
              />
              <Text style={[styles.tabLabel, isActive && { color: '#4f46e5', fontWeight: '800' }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Admin Shop Switcher Modal */}
      <Modal
        visible={shopModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setShopModalOpen(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.shopSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Branch / Shop</Text>
              <TouchableOpacity onPress={() => setShopModalOpen(false)}>
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            {shops.map((s) => (
              <TouchableOpacity
                key={s.id}
                onPress={() => handleSelectShop(s.id)}
                style={[
                  styles.shopRow,
                  activeShopId === s.id && { backgroundColor: '#eef2ff' },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.shopName}>{s.name}</Text>
                  <Text style={styles.shopCode}>{s.code} • {s.city || 'Branch'}</Text>
                </View>
                {activeShopId === s.id ? (
                  <Ionicons name="checkmark-circle" size={20} color="#4f46e5" />
                ) : null}
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              onPress={() => handleSelectShop('all')}
              style={[
                styles.shopRow,
                { borderTopWidth: 1, borderTopColor: '#e2e8f0', marginTop: 6 },
                activeShopId === 'all' && { backgroundColor: '#eef2ff' },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.shopName}>Combined (Both Shops Reports)</Text>
                <Text style={styles.shopCode}>Cashflow &amp; Profit/Loss overview</Text>
              </View>
              {activeShopId === 'all' ? (
                <Ionicons name="checkmark-circle" size={20} color="#4f46e5" />
              ) : null}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE] Gate modal disabled */}
      {/*
      <Modal
        visible={gateModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setConfirmTrialStep(false);
          setGateModalOpen(false);
        }}
      >
        <View style={styles.overlay}>
          <View style={styles.shopSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {confirmTrialStep
                  ? 'Confirm 3-Day Free Trial'
                  : isPlanFeatureLock
                  ? 'Upgrade Plan Required'
                  : canStartTrial
                  ? 'Activate Account to Perform Tasks'
                  : 'Subscription Required'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setConfirmTrialStep(false);
                  setGateModalOpen(false);
                }}
              >
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            {confirmTrialStep ? (
              <View>
                <View style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 14 }}>
                  <Text style={{ fontWeight: '800', fontSize: 13, color: '#92400e', marginBottom: 4 }}>
                    Start Your 3-Day Free Trial?
                  </Text>
                  <Text style={{ fontSize: 12, color: '#78350f', lineHeight: 18 }}>
                    3 din ke liye sabhi Pro features unlock ho jayenge. Dhyan rahe: Free Trial ek account / email / mobile par sirf 1 baar hi milta hai.
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    disabled={trialBusy}
                    onPress={() => setConfirmTrialStep(false)}
                    style={[styles.gateBtn, { backgroundColor: '#f1f5f9', flex: 1 }]}
                  >
                    <Text style={{ fontWeight: '800', color: '#475569' }}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={trialBusy}
                    onPress={handleConfirmTrialStart}
                    style={[styles.gateBtn, { backgroundColor: '#4f46e5', flex: 2 }]}
                  >
                    {trialBusy ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={{ fontWeight: '800', color: '#fff' }}>Yes, Start 3-Day Trial</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View>
                <Text style={{ fontSize: 12, color: '#475569', lineHeight: 18, marginBottom: 14 }}>
                  {gateDetail?.message ||
                    (canStartTrial
                      ? 'Aap abhi Browse-Only mode me hain. Koi bhi bill, item ya transaction save karne ke liye 3-Day Free Trial start karein ya Plan kharidein.'
                      : 'Aap 1-time 3-Day Free Trial use kar chuke hain. Continue karne ke liye Subscription Plan kharidein.')}
                </Text>

                {canStartTrial && user?.role === 'Admin' ? (
                  <TouchableOpacity
                    onPress={() => setConfirmTrialStep(true)}
                    style={[styles.gateBtn, { backgroundColor: '#eef2ff', borderWidth: 1.5, borderColor: '#4f46e5', marginBottom: 10, paddingVertical: 14 }]}
                  >
                    <Text style={{ fontWeight: '900', color: '#3730a3', fontSize: 14 }}>
                      Start Your 3-Day Free Trial
                    </Text>
                    <Text style={{ fontSize: 11, color: '#4338ca', marginTop: 2 }}>
                      1-time full Pro access for 3 days (Free)
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  onPress={() => {
                    setConfirmTrialStep(false);
                    setGateModalOpen(false);
                    setActiveTab('subscription');
                  }}
                  style={[styles.gateBtn, { backgroundColor: '#059669', marginBottom: 8, paddingVertical: 14 }]}
                >
                  <Text style={{ fontWeight: '900', color: '#fff', fontSize: 14 }}>
                    Buy Plan →
                  </Text>
                  <Text style={{ fontSize: 11, color: '#ecfdf5', marginTop: 2 }}>
                    Plans &amp; features compare karke activate karein
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setGateModalOpen(false)}
                  style={{ alignItems: 'center', paddingVertical: 8 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748b' }}>Continue Browsing</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
      */}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  gateBtn: {
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingVertical: 6,
    paddingBottom: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  shopSheet: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  shopName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  shopCode: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
});
