import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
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
  formatINR,
  hasPerm,
} from '../components/UI';
import CameraBarcodeScannerModal from '../components/CameraBarcodeScannerModal';

const DATE_PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
];

export default function HomeScreen({
  user,
  activeShopId,
  activeShopName,
  onOpenShopPicker,
  onQuickAction,
}) {
  const [preset, setPreset] = useState('all');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [scannedItem, setScannedItem] = useState(null);
  const [scanError, setScanError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const scrollRef = useRef(null);
  const scanCardY = useRef(0);

  const isAdmin = user?.role === 'Admin';
  const canViewProfit = hasPerm(user, 'view_profit_loss');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await mobileApi.getDashboardSummary(preset, activeShopId);
      setSummary(data);
    } catch {
      // ignore silent refresh failure
    } finally {
      setLoading(false);
    }
  }, [preset, activeShopId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleLookupBarcode = async (overrideCode) => {
    const code = (typeof overrideCode === 'string' ? overrideCode : barcode).trim();
    setScanError('');
    if (!code) return;
    setBarcode(code);
    try {
      const item = await mobileApi.scanBarcode(code);
      setScannedItem(item);
    } catch (err) {
      setScannedItem(null);
      setScanError(err.message || 'Product not found');
    }
  };

  const quickActions = [
    { id: 'create-invoice', label: 'Sale Invoice', icon: 'receipt-outline', color: '#4f46e5' },
    { id: 'create-purchase', label: 'Purchase', icon: 'cart-outline', color: '#0284c7' },
    { id: 'stock-transfer', label: 'Transfer', icon: 'swap-horizontal-outline', color: '#059669' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <AppTopHeader
        title={`Hello, ${user?.name || 'User'}`}
        subtitle={`${user?.role || 'Staff'} • ${activeShopName}`}
        activeShopName={activeShopName}
        isAdmin={isAdmin}
        onPressShop={onOpenShopPicker}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={loadDashboard} />
        }
      >
        {/* Quick Action Row */}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickGrid}>
          {quickActions.map((qa) => (
            <TouchableOpacity
              key={qa.id}
              onPress={() => onQuickAction(qa.id)}
              style={styles.quickTile}
            >
              <View style={[styles.quickIcon, { backgroundColor: `${qa.color}18` }]}>
                <Ionicons name={qa.icon} size={20} color={qa.color} />
              </View>
              <Text style={styles.quickLabel}>{qa.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Admin Date Filter + Financial Metrics */}
        {isAdmin ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginBottom: 12 }}
            >
              <View style={styles.presetRow}>
                {DATE_PRESETS.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setPreset(p.id)}
                    style={[
                      styles.presetChip,
                      preset === p.id && styles.presetChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        preset === p.id && { color: '#fff' },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.kpiGrid}>
              <Card style={[styles.kpiCard, { borderLeftColor: '#059669', borderLeftWidth: 4 }]}>
                <Text style={styles.kpiLabel}>Total Receivable</Text>
                <Text style={[styles.kpiValue, { color: '#047857' }]}>
                  {formatINR(summary?.totalReceivable)}
                </Text>
              </Card>
              <Card style={[styles.kpiCard, { borderLeftColor: '#e11d48', borderLeftWidth: 4 }]}>
                <Text style={styles.kpiLabel}>Total Payable</Text>
                <Text style={[styles.kpiValue, { color: '#be123c' }]}>
                  {formatINR(summary?.totalPayable)}
                </Text>
              </Card>
            </View>

            <View style={styles.kpiGrid}>
              <Card style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Total Sales</Text>
                <Text style={styles.kpiValue}>{formatINR(summary?.totalSales)}</Text>
              </Card>
              {canViewProfit ? (
                <Card style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Net Profit</Text>
                  <Text style={[styles.kpiValue, { color: '#4f46e5' }]}>
                    {formatINR(summary?.netProfit)}
                  </Text>
                </Card>
              ) : null}
            </View>

            <Card>
              <Text style={styles.cardHeading}>Cash vs Online Collection</Text>
              <View style={styles.flowRow}>
                <View style={styles.flowItem}>
                  <Text style={styles.flowLbl}>Cash</Text>
                  <Text style={[styles.flowVal, { color: '#047857' }]}>
                    {formatINR(summary?.cashFlow?.cash)}
                  </Text>
                </View>
                <View style={styles.flowItem}>
                  <Text style={styles.flowLbl}>UPI</Text>
                  <Text style={[styles.flowVal, { color: '#4338ca' }]}>
                    {formatINR(summary?.cashFlow?.upi)}
                  </Text>
                </View>
                <View style={styles.flowItem}>
                  <Text style={styles.flowLbl}>Bank / Card</Text>
                  <Text style={[styles.flowVal, { color: '#0369a1' }]}>
                    {formatINR(summary?.cashFlow?.bankCard)}
                  </Text>
                </View>
              </View>
            </Card>
          </>
        ) : null}

        {/* Global Barcode Rate Check (Visible to Admin & Staff) */}
        <View onLayout={(e) => { scanCardY.current = e.nativeEvent.layout.y; }}>
        <Card>
          <Text style={styles.cardHeading}>Global Barcode Rate Check</Text>

          <View style={styles.scanRow}>
            <TextInput
              style={styles.scanInput}
              placeholder="Type barcode/SKU & press Enter..."
              value={barcode}
              onChangeText={setBarcode}
              onSubmitEditing={() => handleLookupBarcode()}
              onFocus={() => {
                setTimeout(() => {
                  scrollRef.current?.scrollTo({ y: Math.max(0, scanCardY.current - 12), animated: true });
                }, 180);
              }}
            />
            <TouchableOpacity style={styles.scanBtn} onPress={() => setScannerOpen(true)}>
              <Ionicons name="camera-outline" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                Scan
              </Text>
            </TouchableOpacity>
          </View>

          {scanError ? <Text style={styles.errText}>{scanError}</Text> : null}

          {scannedItem ? (
            <View style={styles.resultBox}>
              <Text style={styles.resTitle}>{scannedItem.name}</Text>
              <Text style={styles.resMeta}>
                BC: {scannedItem.barcode} • Brand: {scannedItem.brand || 'Generic'} • MRP: {formatINR(scannedItem.mrp)}
              </Text>
              <View style={styles.pricePairRow}>
                <View style={[styles.pricePairCard, { backgroundColor: '#ffffff', borderColor: '#c7d2fe' }]}>
                  <Text style={[styles.pricePairLbl, { color: '#4338ca' }]}>Wholesale Price</Text>
                  <Text style={[styles.pricePairVal, { color: '#3730a3' }]}>
                    {formatINR(scannedItem.wholesalePrice)}
                  </Text>
                  <Text style={styles.pricePairSub}>
                    Min Qty: {scannedItem.minWholesaleQty || 1} {scannedItem.unit || 'Pcs'}
                  </Text>
                </View>
                <View style={[styles.pricePairCard, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                  <Text style={[styles.pricePairLbl, { color: '#047857' }]}>Retail Price</Text>
                  <Text style={[styles.pricePairVal, { color: '#065f46' }]}>
                    {formatINR(scannedItem.retailPrice)}
                  </Text>
                  <Text style={[styles.pricePairSub, { color: '#047857' }]}>
                    Single / Walk-in Rate
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </Card>
        </View>

        {/* Staff Branch Stock Quick List */}
        {!isAdmin && Array.isArray(summary?.items) ? (
          <Card>
            <Text style={styles.cardHeading}>Branch Items &amp; Rates ({summary.items.length})</Text>
            {summary.items.slice(0, 12).map((item) => (
              <View key={item.id} style={styles.staffItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: '#0f172a', fontSize: 13 }}>
                    {item.name}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#64748b' }}>
                    BC: {item.barcode} • Stock: {item.availableStock} {item.unit}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Badge
                    label={`W: ₹${item.wholesalePrice}`}
                    variant={item.availableStock <= item.minStock ? 'danger' : 'primary'}
                  />
                  <Badge
                    label={`R: ₹${item.retailPrice}`}
                    variant="success"
                  />
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
      </KeyboardAvoidingView>

      <CameraBarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(code) => handleLookupBarcode(code)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 90 },
  sectionTitle: { fontSize: 12, fontWeight: '800', color: '#64748b', marginBottom: 8, textTransform: 'uppercase' },
  quickGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  quickTile: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  quickLabel: { fontSize: 11, fontWeight: '700', color: '#1e293b' },
  presetRow: { flexDirection: 'row', gap: 6 },
  presetChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  presetChipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  presetText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1 },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  kpiValue: { fontSize: 18, fontWeight: '900', color: '#0f172a', marginTop: 4 },
  cardHeading: { fontSize: 14, fontWeight: '800', color: '#0f172a', marginBottom: 10 },
  flowRow: { flexDirection: 'row', gap: 8 },
  flowItem: { flex: 1, backgroundColor: '#f8fafc', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  flowLbl: { fontSize: 10, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  flowVal: { fontSize: 14, fontWeight: '800', marginTop: 3 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  tierRow: { flexDirection: 'row', gap: 4 },
  tierPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6, backgroundColor: '#f1f5f9' },
  tierText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  scanRow: { flexDirection: 'row', gap: 8 },
  scanInput: { flex: 1, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  scanBtn: { backgroundColor: '#0284c7', borderRadius: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  errText: { color: '#be123c', fontSize: 11, fontWeight: '600', marginTop: 6 },
  resultBox: { backgroundColor: '#eef2ff', padding: 12, borderRadius: 12, marginTop: 10, borderWidth: 1, borderColor: '#c7d2fe' },
  resTitle: { fontWeight: '800', fontSize: 14, color: '#0f172a' },
  resMeta: { fontSize: 11, color: '#475569', marginTop: 3, fontWeight: '600' },
  pricePairRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  pricePairCard: { flex: 1, borderRadius: 10, borderWidth: 1, padding: 10 },
  pricePairLbl: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  pricePairVal: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  pricePairSub: { fontSize: 10, color: '#4338ca', fontWeight: '700', marginTop: 2 },
  staffItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8 },
});
