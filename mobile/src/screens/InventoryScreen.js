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
  BarcodeGraphic,
  cleanNumInput,
  formatINR,
  formatDateShort,
  hasPerm,
} from '../components/UI';
import CameraBarcodeScannerModal from '../components/CameraBarcodeScannerModal';

const DEFAULT_BRANDS = ['Apple', 'Samsung', 'OnePlus', 'Xiaomi', 'Realme', 'Vivo', 'OPPO', 'Nothing', 'Motorola', 'Universal', 'SuperShield'];

export default function InventoryScreen({
  user,
  shops = [],
  activeShopId,
  activeShopName,
  onOpenShopPicker,
  pendingAction,
  onClearPendingAction,
}) {
  const [tab, setTab] = useState('items'); // 'items' | 'low' | 'transfers' | 'adjust' | 'meta'
  const [screenMode, setScreenMode] = useState('list'); // 'list' | 'item-form' | 'transfer-form'
  const [items, setItems] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [batchesByItem, setBatchesByItem] = useState({});
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Item Detail / Edit + Batch History Modal
  const [selectedItem, setSelectedItem] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);

  // Add / Edit Item Form (Web-matching complete labeled fields)
  const [itemForm, setItemForm] = useState({
    name: '',
    categoryId: '',
    categoryName: '',
    sku: '',
    barcode: '',
    brand: 'Samsung',
    unit: 'Pcs',
    mrp: '',
    wholesalePrice: '',
    retailPrice: '',
    purchasePrice: '',
    minWholesaleQty: '3',
    minStock: '5',
    maxStock: '100',
    openingStock: '0',
    initialShopId: 'shop-1',
    description: '',
  });
  const [brandPickerOpen, setBrandPickerOpen] = useState(false);
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [shopPickerOpen, setShopPickerOpen] = useState(false);

  // Transfer Form
  const [trfForm, setTrfForm] = useState({
    fromShopId: 'shop-1',
    toShopId: 'shop-2',
    itemId: '',
    itemName: '',
    quantity: '1',
    notes: '',
  });
  const [trfItemPicker, setTrfItemPicker] = useState(false);

  // Adjustment Form
  const [adjForm, setAdjForm] = useState({
    itemId: '',
    itemName: '',
    adjustmentType: 'Decrease',
    quantity: '1',
    reason: 'Damaged',
    notes: '',
  });
  const [adjItemPicker, setAdjItemPicker] = useState(false);

  // Meta Forms (Category & Unit)
  const [newCatName, setNewCatName] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitShort, setNewUnitShort] = useState('');
  const [scannerTarget, setScannerTarget] = useState(null); // 'search' | 'form' | null

  const isAdmin = user?.role === 'Admin';
  const canAdjustStock = hasPerm(user, 'stock_adjustment');
  const canViewBatches = hasPerm(user, 'view_purchase_history');
  const canEditItems = hasPerm(user, 'edit_inventory');
  const canDeleteItems = hasPerm(user, 'delete_inventory');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [itemList, trfList, boot, catList, unitList] = await Promise.all([
        mobileApi.getItems(),
        mobileApi.getTransfers().catch(() => []),
        mobileApi.getBootstrap(activeShopId).catch(() => null),
        mobileApi.getCategories().catch(() => []),
        mobileApi.getUnits().catch(() => []),
      ]);
      setItems(Array.isArray(itemList) ? itemList : []);
      setTransfers(Array.isArray(trfList) ? trfList : []);
      setBatchesByItem(boot?.batchesByItem || {});
      setCategories(Array.isArray(catList) ? catList : []);
      setUnits(Array.isArray(unitList) ? unitList : []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [activeShopId]);

  useEffect(() => {
    loadData();
  }, [loadData, activeShopId]);

  useEffect(() => {
    if (pendingAction?.type === 'stock-transfer') {
      setTab('transfers');
      setScreenMode('transfer-form');
      onClearPendingAction?.();
    }
  }, [pendingAction, onClearPendingAction]);

  const getScopedStock = (item) => {
    if (activeShopId === 'all') {
      return Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0);
    }
    return Number(item.stockByShop?.[activeShopId] || 0);
  };

  const filteredItems = items.filter((i) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      i.name.toLowerCase().includes(q) ||
      (i.barcode || '').includes(q) ||
      (i.sku || '').toLowerCase().includes(q);
    if (tab === 'low') {
      return matchesSearch && getScopedStock(i) <= (Number(i.minStock) || 5);
    }
    return matchesSearch;
  });

  const openAddItemForm = () => {
    setEditingItemId(null);
    setItemForm({
      name: '',
      categoryId: categories[0]?.id || '',
      categoryName: categories[0]?.name || 'General',
      sku: '',
      barcode: '',
      brand: 'Samsung',
      unit: units[0]?.shortName || 'Pcs',
      mrp: '',
      wholesalePrice: '',
      retailPrice: '',
      purchasePrice: '',
      minWholesaleQty: '3',
      minStock: '5',
      maxStock: '100',
      openingStock: '0',
      initialShopId: activeShopId === 'all' ? (shops[0]?.id || 'shop-1') : activeShopId,
      description: '',
    });
    setScreenMode('item-form');
  };

  const openEditItemModal = (item) => {
    setEditingItemId(item.id);
    setItemForm({
      name: item.name || '',
      categoryId: item.categoryId || categories[0]?.id || '',
      categoryName: item.categoryName || 'General',
      sku: item.sku || '',
      barcode: item.barcode || '',
      brand: item.brand || 'Samsung',
      unit: item.unit || 'Pcs',
      mrp: String(item.mrp ?? ''),
      wholesalePrice: String(item.wholesalePrice ?? ''),
      retailPrice: String(item.retailPrice ?? ''),
      purchasePrice: String(item.purchasePrice ?? ''),
      minWholesaleQty: String(item.minWholesaleQty ?? '3'),
      minStock: String(item.minStock ?? '5'),
      maxStock: String(item.maxStock ?? '100'),
      openingStock: '0',
      initialShopId: activeShopId === 'all' ? (shops[0]?.id || 'shop-1') : activeShopId,
      description: item.description || '',
    });
    setSelectedItem(null);
    setScreenMode('item-form');
  };

  const handleSaveItem = async () => {
    if (!itemForm.name.trim() || !itemForm.wholesalePrice) {
      Alert.alert('Required', 'Item Name and Wholesale Price are required.');
      return;
    }
    const payload = {
      name: itemForm.name.trim(),
      categoryId: itemForm.categoryId || null,
      sku: itemForm.sku.trim(),
      barcode: itemForm.barcode.trim(),
      brand: itemForm.brand.trim() || 'Generic',
      unit: itemForm.unit || 'Pcs',
      mrp: Math.max(0, Number(itemForm.mrp) || 0),
      wholesalePrice: Math.max(0, Number(itemForm.wholesalePrice) || 0),
      retailPrice: Math.max(0, Number(itemForm.retailPrice || itemForm.wholesalePrice) || 0),
      purchasePrice: Math.max(0, Number(itemForm.purchasePrice) || 0),
      minWholesaleQty: Math.max(1, Number(itemForm.minWholesaleQty) || 1),
      minStock: Math.max(0, Number(itemForm.minStock) || 5),
      openingStock: Math.max(0, Number(itemForm.openingStock) || 0),
      initialShopId: itemForm.initialShopId || 'shop-1',
      description: itemForm.description.trim(),
    };
    try {
      if (editingItemId) {
        await mobileApi.updateItem(editingItemId, payload);
        Alert.alert('Updated', 'Product updated successfully!');
      } else {
        await mobileApi.createItem(payload);
        Alert.alert('Saved', 'Product saved with global barcode!');
      }
      setScreenMode('list');
      setEditingItemId(null);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleDeleteItem = (item) => {
    Alert.alert('Delete Product?', `Delete "${item.name}" from inventory?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await mobileApi.deleteItem(item.id);
            setSelectedItem(null);
            loadData();
          } catch (err) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  const handleCreateTransfer = async () => {
    if (trfForm.fromShopId === trfForm.toShopId) {
      Alert.alert('Invalid', 'Source and destination branches must be different.');
      return;
    }
    if (!trfForm.itemId) {
      Alert.alert('Required', 'Select an item to transfer.');
      return;
    }
    try {
      await mobileApi.createTransfer({
        fromShopId: trfForm.fromShopId,
        toShopId: trfForm.toShopId,
        items: [{ itemId: trfForm.itemId, quantity: Math.max(1, Number(trfForm.quantity) || 1) }],
        notes: trfForm.notes,
      });
      Alert.alert('Dispatched', 'Stock transfer marked In Transit!');
      setScreenMode('list');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleReceiveTransfer = async (trf) => {
    try {
      await mobileApi.receiveTransfer(trf.id);
      Alert.alert('Received', `${trf.transfer_number || trf.transferNumber} received in branch stock.`);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleSaveAdjustment = async () => {
    if (!adjForm.itemId) {
      Alert.alert('Required', 'Select an item first.');
      return;
    }
    try {
      await mobileApi.createStockAdjustment({
        shopId: activeShopId === 'all' ? 'shop-1' : activeShopId,
        itemId: adjForm.itemId,
        adjustmentType: adjForm.adjustmentType,
        quantity: Math.max(1, Number(adjForm.quantity) || 1),
        reason: adjForm.reason,
        notes: adjForm.notes,
      });
      Alert.alert('Adjusted', 'Stock quantity updated.');
      setAdjForm({ itemId: '', itemName: '', adjustmentType: 'Decrease', quantity: '1', reason: 'Damaged', notes: '' });
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      await mobileApi.createCategory({ name: newCatName.trim() });
      setNewCatName('');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleAddUnit = async () => {
    if (!newUnitName.trim() || !newUnitShort.trim()) {
      Alert.alert('Required', 'Unit name and short symbol required.');
      return;
    }
    try {
      await mobileApi.createUnit({ name: newUnitName.trim(), shortName: newUnitShort.trim() });
      setNewUnitName('');
      setNewUnitShort('');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleDeleteUnit = async (u) => {
    try {
      await mobileApi.deleteUnit(u.id);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const existingBrands = Array.from(
    new Set([...DEFAULT_BRANDS, ...items.map((i) => i.brand).filter(Boolean)])
  );

  // FULL-SCREEN ADD / EDIT ITEM VIEW (avoids nested Modals on iOS + auto-scrolls above keyboard)
  if (screenMode === 'item-form') {
    const selectedShopObj = shops.find((s) => s.id === itemForm.initialShopId);
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setScreenMode('list')} style={{ padding: 4, marginRight: 8 }}>
              <Ionicons name="arrow-back" size={22} color="#0f172a" />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { flex: 1 }]}>
              {editingItemId ? 'Edit Product Details' : 'Add New Product (Global Barcode)'}
            </Text>
          </View>

          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          >
            <Card>
              <Text style={styles.fieldLabel}>Item / Product Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Samsung Galaxy A15 OLED Folder"
                value={itemForm.name}
                onChangeText={(t) => setItemForm({ ...itemForm, name: t })}
              />

              <Text style={styles.fieldLabel}>Category</Text>
              <TouchableOpacity onPress={() => setCatPickerOpen(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                <Text style={{ fontWeight: '700', color: '#0f172a' }}>{itemForm.categoryName || 'Select Category'}</Text>
                <Ionicons name="chevron-down" size={18} color="#64748b" />
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Brand (Pick or Type)</Text>
                  <TouchableOpacity onPress={() => setBrandPickerOpen(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                    <Text style={{ fontWeight: '700', color: itemForm.brand ? '#0f172a' : '#94a3b8' }} numberOfLines={1}>
                      {itemForm.brand || 'Select Brand'}
                    </Text>
                    <Ionicons name="chevron-down" size={17} color="#64748b" />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Unit of Measure</Text>
                  <TouchableOpacity onPress={() => setUnitPickerOpen(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                    <Text style={{ fontWeight: '700', color: '#0f172a' }}>{itemForm.unit || 'Pcs'}</Text>
                    <Ionicons name="chevron-down" size={17} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Item Code / SKU</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. DSP-SAM-A15 (Auto if blank)"
                value={itemForm.sku}
                onChangeText={(t) => setItemForm({ ...itemForm, sku: t })}
              />

              <Text style={styles.fieldLabel}>Global Barcode (Same across both shops)</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Scan or leave blank to auto-generate"
                  value={itemForm.barcode}
                  onChangeText={(t) => setItemForm({ ...itemForm, barcode: t })}
                />
                <TouchableOpacity
                  onPress={() => setScannerTarget('form')}
                  style={{ backgroundColor: '#0284c7', height: 42, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', alignItems: 'center' }}
                >
                  <Ionicons name="camera-outline" size={20} color="#fff" />
                </TouchableOpacity>
              </View>
            </Card>

            <Card>
              <Text style={[styles.fieldLabel, { color: '#4338ca', fontSize: 12, marginBottom: 8 }]}>
                Pricing Tiers (MRP / Wholesale / Retail / Cost)
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>MRP (₹)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 3499"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.mrp}
                    onChangeText={(t) => setItemForm({ ...itemForm, mrp: cleanNumInput(t) })}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Wholesale Price (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 1950"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.wholesalePrice}
                    onChangeText={(t) => setItemForm({ ...itemForm, wholesalePrice: cleanNumInput(t) })}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Retail Price (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 2750"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.retailPrice}
                    onChangeText={(t) => setItemForm({ ...itemForm, retailPrice: cleanNumInput(t) })}
                  />
                </View>
                {isAdmin ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Purchase Cost (₹)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. 1650"
                      keyboardType="numeric"
                      selectTextOnFocus
                      value={itemForm.purchasePrice}
                      onChangeText={(t) => setItemForm({ ...itemForm, purchasePrice: cleanNumInput(t) })}
                    />
                  </View>
                ) : null}
              </View>
            </Card>

            <Card>
              <Text style={[styles.fieldLabel, { color: '#0f172a', fontSize: 12, marginBottom: 8 }]}>
                Stock Thresholds &amp; Opening Inventory
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Min Wholesale Qty (MOQ)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="3"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.minWholesaleQty}
                    onChangeText={(t) => setItemForm({ ...itemForm, minWholesaleQty: cleanNumInput(t) })}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Minimum Stock Alert</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="5"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.minStock}
                    onChangeText={(t) => setItemForm({ ...itemForm, minStock: cleanNumInput(t) })}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Maximum Stock Level</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="100"
                    keyboardType="numeric"
                    selectTextOnFocus
                    value={itemForm.maxStock}
                    onChangeText={(t) => setItemForm({ ...itemForm, maxStock: cleanNumInput(t) })}
                  />
                </View>
                {!editingItemId ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Opening Stock Qty</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="0"
                      keyboardType="numeric"
                      selectTextOnFocus
                      value={itemForm.openingStock}
                      onChangeText={(t) => setItemForm({ ...itemForm, openingStock: cleanNumInput(t) })}
                    />
                  </View>
                ) : null}
              </View>

              {!editingItemId && shops.length > 0 ? (
                <>
                  <Text style={styles.fieldLabel}>Initial Branch / Shop</Text>
                  <TouchableOpacity onPress={() => setShopPickerOpen(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
                    <Text style={{ fontWeight: '700', color: '#0f172a' }}>
                      {selectedShopObj?.name || 'Select Branch'}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color="#64748b" />
                  </TouchableOpacity>
                </>
              ) : null}

              <Text style={styles.fieldLabel}>Description / Warranty Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                multiline
                placeholder="Quality grade, warranty or compatibility notes..."
                value={itemForm.description}
                onChangeText={(t) => setItemForm({ ...itemForm, description: t })}
              />

              <PrimaryButton
                title={editingItemId ? 'Update Product' : 'Save Product'}
                icon="save-outline"
                onPress={handleSaveItem}
              />
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>

        <SearchablePickerModal
          visible={brandPickerOpen}
          onClose={() => setBrandPickerOpen(false)}
          title="Select or Add Brand"
          allowCreate
          createLabel="Use Custom Brand"
          options={existingBrands.map((b) => ({ id: b, label: b }))}
          onSelect={(opt) => opt && setItemForm((prev) => ({ ...prev, brand: opt.label }))}
        />
        <SearchablePickerModal
          visible={catPickerOpen}
          onClose={() => setCatPickerOpen(false)}
          title="Select or Create Category"
          allowCreate
          createLabel="Create New Category"
          placeholder="Search or type new category..."
          options={categories.map((c) => ({ id: c.id, label: c.name, raw: c }))}
          onSelect={async (opt) => {
            if (!opt) return;
            if (opt.raw) {
              setItemForm((prev) => ({ ...prev, categoryId: opt.id, categoryName: opt.label }));
              return;
            }
            try {
              const created = await mobileApi.createCategory({ name: opt.label });
              setCategories((prev) => {
                const exists = prev.some((c) => c.id === created.id || (c.name || '').toLowerCase() === (created.name || '').toLowerCase());
                return exists ? prev : [...prev, created];
              });
              setItemForm((prev) => ({ ...prev, categoryId: created.id, categoryName: created.name }));
            } catch (err) {
              Alert.alert('Category Error', err.message || 'Could not create category');
            }
          }}
        />
        <SearchablePickerModal
          visible={unitPickerOpen}
          onClose={() => setUnitPickerOpen(false)}
          title="Select Unit"
          options={units.map((u) => ({ id: u.shortName, label: `${u.name} (${u.shortName})`, raw: u }))}
          onSelect={(opt) =>
            opt && setItemForm((prev) => ({ ...prev, unit: opt.raw?.shortName || opt.id }))
          }
        />
        <SearchablePickerModal
          visible={shopPickerOpen}
          onClose={() => setShopPickerOpen(false)}
          title="Select Opening Stock Branch"
          options={shops.map((s) => ({ id: s.id, label: s.name, sublabel: s.code }))}
          onSelect={(opt) => opt && setItemForm((prev) => ({ ...prev, initialShopId: opt.id }))}
        />
        <CameraBarcodeScannerModal
          visible={scannerTarget === 'form'}
          onClose={() => setScannerTarget(null)}
          onScanned={(code) => setItemForm((prev) => ({ ...prev, barcode: code }))}
        />
      </SafeAreaView>
    );
  }

  // FULL-SCREEN STOCK TRANSFER VIEW
  if (screenMode === 'transfer-form') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setScreenMode('list')} style={{ padding: 4, marginRight: 8 }}>
              <Ionicons name="arrow-back" size={22} color="#0f172a" />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { flex: 1 }]}>Inter-Branch Stock Transfer</Text>
          </View>
          <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
            <Text style={styles.fieldLabel}>Route</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setTrfForm({ ...trfForm, fromShopId: 'shop-1', toShopId: 'shop-2' })}
                style={[styles.typeBtn, trfForm.fromShopId === 'shop-1' && { backgroundColor: '#4f46e5' }]}
              >
                <Text style={{ fontWeight: '700', color: trfForm.fromShopId === 'shop-1' ? '#fff' : '#334155', fontSize: 12 }}>
                  Shop A → Shop B
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setTrfForm({ ...trfForm, fromShopId: 'shop-2', toShopId: 'shop-1' })}
                style={[styles.typeBtn, trfForm.fromShopId === 'shop-2' && { backgroundColor: '#4f46e5' }]}
              >
                <Text style={{ fontWeight: '700', color: trfForm.fromShopId === 'shop-2' ? '#fff' : '#334155', fontSize: 12 }}>
                  Shop B → Shop A
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Item *</Text>
            <TouchableOpacity onPress={() => setTrfItemPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
              <Text style={{ fontWeight: '700', color: trfForm.itemName ? '#0f172a' : '#94a3b8' }}>
                {trfForm.itemName || 'Pick item to transfer...'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>
            <Text style={styles.fieldLabel}>Transfer Quantity *</Text>
            <TextInput style={styles.input} placeholder="Transfer Quantity" keyboardType="numeric" selectTextOnFocus value={trfForm.quantity} onChangeText={(t) => setTrfForm({ ...trfForm, quantity: cleanNumInput(t) })} />
            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput style={styles.input} placeholder="Notes (Optional)" value={trfForm.notes} onChangeText={(t) => setTrfForm({ ...trfForm, notes: t })} />
            <PrimaryButton title="Dispatch Stock Transfer" onPress={handleCreateTransfer} />
          </ScrollView>
        </KeyboardAvoidingView>

        <SearchablePickerModal
          visible={trfItemPicker}
          onClose={() => setTrfItemPicker(false)}
          title="Pick Item for Transfer"
          options={items.map((i) => ({
            id: i.id,
            label: i.name,
            sublabel: `BC: ${i.barcode} • Avail: ${i.stockByShop?.[trfForm.fromShopId] || 0}`,
            raw: i,
          }))}
          onSelect={(opt) => opt?.raw && setTrfForm({ ...trfForm, itemId: opt.raw.id, itemName: opt.raw.name })}
        />
      </SafeAreaView>
    );
  }

  const tabs = [
    { id: 'items', label: `All (${items.length})` },
    { id: 'low', label: 'Low' },
    { id: 'transfers', label: `Transfers` },
    ...(canAdjustStock ? [{ id: 'adjust', label: 'Adjust' }] : []),
    { id: 'meta', label: 'Cat/Units' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <AppTopHeader
        title="Items & Inventory"
        subtitle={activeShopName}
        activeShopName={activeShopName}
        isAdmin={isAdmin}
        onPressShop={onOpenShopPicker}
        rightIcon={tab === 'transfers' ? 'swap-horizontal' : 'add'}
        onPressRight={() => (tab === 'transfers' ? setScreenMode('transfer-form') : openAddItemForm())}
      />

      <View style={styles.tabRow}>
        {tabs.map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setTab(t.id)}
            style={[styles.tabPill, tab === t.id && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, tab === t.id && { color: '#fff' }]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {(tab === 'items' || tab === 'low') && (
        <>
          <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={16} color="#64748b" />
              <TextInput
                style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, fontSize: 13 }}
                placeholder="Search item, SKU or global barcode..."
                value={search}
                onChangeText={setSearch}
              />
              <TouchableOpacity onPress={() => setScannerTarget('search')} style={{ padding: 6 }}>
                <Ionicons name="camera-outline" size={20} color="#0284c7" />
              </TouchableOpacity>
            </View>
          </View>

          <FlatList
            data={filteredItems}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
            renderItem={({ item }) => {
              const qty = getScopedStock(item);
              const isLow = qty <= (Number(item.minStock) || 5);
              return (
                <TouchableOpacity onPress={() => setSelectedItem(item)}>
                  <Card>
                    <View style={styles.rowBetween}>
                      <Text style={{ flex: 1, fontWeight: '800', fontSize: 14, color: '#0f172a' }}>
                        {item.name}
                      </Text>
                      <Badge label={`${qty} ${item.unit || 'Pcs'}`} variant={isLow ? 'danger' : 'success'} />
                    </View>
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                      {item.brand} • BC: {item.barcode} • Min Wholesale: {item.minWholesaleQty || 1}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceBadge}>MRP ₹{item.mrp}</Text>
                      <Text style={[styles.priceBadge, { color: '#4338ca' }]}>
                        Wholesale ₹{item.wholesalePrice}
                      </Text>
                      <Text style={[styles.priceBadge, { color: '#047857' }]}>
                        Retail ₹{item.retailPrice}
                      </Text>
                    </View>
                  </Card>
                </TouchableOpacity>
              );
            }}
          />
        </>
      )}

      {tab === 'transfers' && (
        <FlatList
          data={transfers}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: 14 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListHeaderComponent={
            <PrimaryButton
              title="New Branch Stock Transfer"
              icon="swap-horizontal-outline"
              onPress={() => setScreenMode('transfer-form')}
              style={{ marginBottom: 12 }}
            />
          }
          renderItem={({ item: trf }) => (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: '#0f172a' }}>
                  {trf.transfer_number || trf.transferNumber}
                </Text>
                <Badge
                  label={trf.status}
                  variant={trf.status === 'Completed' ? 'success' : 'warning'}
                />
              </View>
              <Text style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                {trf.from_shop_id || trf.fromShopId} → {trf.to_shop_id || trf.toShopId} •{' '}
                {formatDateShort(trf.transfer_date || trf.transferDate)}
              </Text>
              {(trf.items || []).map((l, idx) => (
                <Text key={idx} style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  • {l.itemName} (×{l.quantity})
                </Text>
              ))}
              {trf.status === 'In Transit' ? (
                <PrimaryButton
                  title="Mark Received in Destination"
                  variant="success"
                  onPress={() => handleReceiveTransfer(trf)}
                  style={{ marginTop: 10 }}
                />
              ) : null}
            </Card>
          )}
        />
      )}

      {tab === 'adjust' && canAdjustStock && (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14 }}>
          <Card>
            <Text style={styles.modalTitle}>Stock Adjustment (Admin Authorized)</Text>
            <TouchableOpacity onPress={() => setAdjItemPicker(true)} style={[styles.pickerBtn, { marginBottom: 10 }]}>
              <Text style={{ fontWeight: '700', color: adjForm.itemName ? '#0f172a' : '#94a3b8' }}>
                {adjForm.itemName || 'Tap to pick item...'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {['Decrease', 'Increase'].map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setAdjForm({ ...adjForm, adjustmentType: t })}
                  style={[styles.typeBtn, adjForm.adjustmentType === t && { backgroundColor: '#4f46e5' }]}
                >
                  <Text style={{ fontWeight: '700', color: adjForm.adjustmentType === t ? '#fff' : '#334155', fontSize: 12 }}>
                    {t} Stock
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Quantity *</Text>
            <TextInput
              style={styles.input}
              placeholder="Quantity"
              keyboardType="numeric"
              selectTextOnFocus
              value={adjForm.quantity}
              onChangeText={(t) => setAdjForm({ ...adjForm, quantity: cleanNumInput(t) })}
            />
            <Text style={styles.fieldLabel}>Reason</Text>
            <TextInput
              style={styles.input}
              placeholder="Reason (Damaged / Lost / Physical Stock Correction)"
              value={adjForm.reason}
              onChangeText={(t) => setAdjForm({ ...adjForm, reason: t })}
            />
            <PrimaryButton title="Save Stock Adjustment" onPress={handleSaveAdjustment} />
          </Card>
        </ScrollView>
      )}

      {tab === 'meta' && (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
          <Card>
            <Text style={styles.modalTitle}>Categories ({categories.length})</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="New Category name..."
                value={newCatName}
                onChangeText={setNewCatName}
              />
              <TouchableOpacity onPress={handleAddCategory} style={{ backgroundColor: '#4f46e5', paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Add</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {categories.map((c) => (
                <Badge key={c.id} label={c.name} variant="primary" />
              ))}
            </View>
          </Card>

          <Card>
            <Text style={styles.modalTitle}>Units ({units.length})</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]} placeholder="Unit Name (e.g. Box)" value={newUnitName} onChangeText={setNewUnitName} />
              <TextInput style={[styles.input, { width: 80, marginBottom: 0 }]} placeholder="Symbol" value={newUnitShort} onChangeText={setNewUnitShort} />
              <TouchableOpacity onPress={handleAddUnit} style={{ backgroundColor: '#059669', paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Add</Text>
              </TouchableOpacity>
            </View>
            {units.map((u) => (
              <View key={u.id} style={[styles.rowBetween, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', marginTop: 4 }]}>
                <Text style={{ fontWeight: '700', color: '#0f172a', fontSize: 13 }}>{u.name} ({u.shortName})</Text>
                <TouchableOpacity onPress={() => handleDeleteUnit(u)}>
                  <Ionicons name="trash-outline" size={17} color="#e11d48" />
                </TouchableOpacity>
              </View>
            ))}
          </Card>
        </ScrollView>
      )}

      {/* Item Detail + Edit + Purchase Batch History Modal */}
      <Modal visible={Boolean(selectedItem)} animationType="slide" onRequestClose={() => setSelectedItem(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.modalTitle, { marginBottom: 1 }]} numberOfLines={2}>{selectedItem?.name}</Text>
              <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                {selectedItem?.brand || 'Generic'} • {selectedItem?.categoryName || 'General'} • SKU: {selectedItem?.sku || '—'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedItem(null)} style={{ padding: 4 }}>
              <Ionicons name="close" size={24} color="#334155" />
            </TouchableOpacity>
          </View>
          {selectedItem ? (
            <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 60 }}>
              {/* Visual Barcode + Identity Tags Card */}
              <Card>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                  <Badge label={`Brand: ${selectedItem.brand || 'Generic'}`} variant="primary" />
                  <Badge label={`Category: ${selectedItem.categoryName || 'General'}`} variant="info" />
                  <Badge label={`Unit: ${selectedItem.unit || 'Pcs'}`} variant="neutral" />
                  <Badge
                    label={`Stock: ${getScopedStock(selectedItem)} ${selectedItem.unit || 'Pcs'}`}
                    variant={getScopedStock(selectedItem) <= (Number(selectedItem.minStock) || 5) ? 'danger' : 'success'}
                  />
                </View>

                <BarcodeGraphic
                  code={selectedItem.barcode}
                  caption="Global Product Barcode (Same Across All Shops)"
                />
              </Card>

              {/* Pricing Breakdown Card */}
              <Card>
                <Text style={styles.detailSecTitle}>Pricing Tiers</Text>
                <View style={styles.detailGrid}>
                  <View style={styles.detailTile}>
                    <Text style={styles.detailTileLbl}>MRP</Text>
                    <Text style={styles.detailTileVal}>{formatINR(selectedItem.mrp)}</Text>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' }]}>
                    <Text style={[styles.detailTileLbl, { color: '#4338ca' }]}>Wholesale Rate</Text>
                    <Text style={[styles.detailTileVal, { color: '#3730a3' }]}>{formatINR(selectedItem.wholesalePrice)}</Text>
                  </View>
                  <View style={[styles.detailTile, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                    <Text style={[styles.detailTileLbl, { color: '#047857' }]}>Retail Rate</Text>
                    <Text style={[styles.detailTileVal, { color: '#065f46' }]}>{formatINR(selectedItem.retailPrice)}</Text>
                  </View>
                  {isAdmin ? (
                    <View style={[styles.detailTile, { backgroundColor: '#fffbeb', borderColor: '#fde68a' }]}>
                      <Text style={[styles.detailTileLbl, { color: '#b45309' }]}>Purchase Cost</Text>
                      <Text style={[styles.detailTileVal, { color: '#92400e' }]}>{formatINR(selectedItem.purchasePrice)}</Text>
                    </View>
                  ) : null}
                </View>
              </Card>

              {/* Branch-Wise Stock & Rules Card */}
              <Card>
                <Text style={styles.detailSecTitle}>Branch-Wise Stock &amp; Rules</Text>
                {shops.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                    {shops.map((s) => (
                      <View key={s.id} style={[styles.detailTile, { minWidth: '46%' }]}>
                        <Text style={styles.detailTileLbl} numberOfLines={1}>{s.code || s.name}</Text>
                        <Text style={styles.detailTileVal}>
                          {Number(selectedItem.stockByShop?.[s.id] || 0)} {selectedItem.unit || 'Pcs'}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailInfoLbl}>SKU / Item Code</Text>
                  <Text style={styles.detailInfoVal}>{selectedItem.sku || '—'}</Text>
                </View>
                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailInfoLbl}>Min Wholesale Qty (MOQ)</Text>
                  <Text style={styles.detailInfoVal}>{selectedItem.minWholesaleQty || 1} {selectedItem.unit || 'Pcs'}</Text>
                </View>
                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailInfoLbl}>Low Stock Alert Threshold</Text>
                  <Text style={styles.detailInfoVal}>{selectedItem.minStock ?? 5} {selectedItem.unit || 'Pcs'}</Text>
                </View>
                {selectedItem.description ? (
                  <View style={{ marginTop: 8, backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Description / Notes</Text>
                    <Text style={{ fontSize: 12, color: '#334155', marginTop: 3 }}>{selectedItem.description}</Text>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                  {canEditItems ? (
                    <PrimaryButton title="Edit Product" icon="create-outline" onPress={() => openEditItemModal(selectedItem)} style={{ flex: 1 }} />
                  ) : null}
                  {canDeleteItems ? (
                    <PrimaryButton title="Delete" icon="trash-outline" variant="danger" onPress={() => handleDeleteItem(selectedItem)} style={{ flex: 1 }} />
                  ) : null}
                </View>
              </Card>

              {canViewBatches ? (
                <Card>
                  <Text style={styles.detailSecTitle}>Purchase Batch History (Timestamped)</Text>
                  {(batchesByItem[selectedItem.id] || []).length === 0 ? (
                    <Text style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>No purchase batches recorded yet.</Text>
                  ) : (
                    (batchesByItem[selectedItem.id] || []).map((b, idx) => (
                      <View key={idx} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontWeight: '800', color: '#4338ca', fontSize: 12 }}>{b.batchId} • Qty: {b.quantity}</Text>
                          {isAdmin ? <Text style={{ fontWeight: '800', fontSize: 12 }}>{formatINR(b.purchasePrice)}</Text> : null}
                        </View>
                        <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          {formatDateShort(b.purchaseDate)} at {b.purchaseTime} • {b.supplierName} ({b.invoiceNo})
                        </Text>
                      </View>
                    ))
                  )}
                </Card>
              ) : null}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      <SearchablePickerModal
        visible={adjItemPicker}
        onClose={() => setAdjItemPicker(false)}
        title="Pick Item to Adjust"
        options={items.map((i) => ({ id: i.id, label: i.name, sublabel: `BC: ${i.barcode}`, raw: i }))}
        onSelect={(opt) => opt?.raw && setAdjForm({ ...adjForm, itemId: opt.raw.id, itemName: opt.raw.name })}
      />

      <CameraBarcodeScannerModal
        visible={scannerTarget === 'search'}
        onClose={() => setScannerTarget(null)}
        onScanned={(code) => setSearch(code)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', padding: 12, gap: 6 },
  tabPill: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center' },
  tabPillActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  priceRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  priceBadge: { fontSize: 11, fontWeight: '800', color: '#334155', backgroundColor: '#f1f5f9', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 4 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 },
  pickerBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 11 },
  typeBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center', marginBottom: 10 },
  detailSecTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailTile: { width: '48%', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 10 },
  detailTileLbl: { fontSize: 10, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  detailTileVal: { fontSize: 16, fontWeight: '900', color: '#0f172a', marginTop: 3 },
  detailInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  detailInfoLbl: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  detailInfoVal: { fontSize: 13, color: '#0f172a', fontWeight: '800' },
});
