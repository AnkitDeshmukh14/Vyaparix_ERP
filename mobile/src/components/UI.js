import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const cleanNumInput = (val) => {
  const cleaned = String(val ?? '').replace(/[^0-9.]/g, '');
  if (cleaned.length > 1 && cleaned.startsWith('0') && !cleaned.startsWith('0.')) {
    return cleaned.replace(/^0+/, '') || '0';
  }
  return cleaned;
};

export const formatINR = (val) => {
  const num = Math.round(Number(val) || 0);
  return `₹${num.toLocaleString('en-IN')}`;
};

export const formatDateShort = (val) => {
  if (!val) return '—';
  const str = String(val).slice(0, 10);
  const parts = str.split('-');
  if (parts.length !== 3) return str;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

export const hasPerm = (user, permKey) => {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(permKey);
};

export const Card = ({ children, style }) => (
  <View style={[styles.card, style]}>{children}</View>
);

export const Badge = ({ label, variant = 'neutral' }) => {
  const palette = {
    primary: { bg: '#eef2ff', text: '#4338ca' },
    success: { bg: '#ecfdf5', text: '#047857' },
    warning: { bg: '#fffbeb', text: '#b45309' },
    danger: { bg: '#fff1f2', text: '#be123c' },
    info: { bg: '#ecfeff', text: '#0e7490' },
    neutral: { bg: '#f1f5f9', text: '#475569' },
  }[variant] || { bg: '#f1f5f9', text: '#475569' };

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );
};

export const PrimaryButton = ({ title, icon, onPress, disabled, variant = 'primary', style }) => {
  const bg =
    variant === 'danger'
      ? '#e11d48'
      : variant === 'success'
      ? '#059669'
      : variant === 'secondary'
      ? '#e2e8f0'
      : '#4f46e5';
  const fg = variant === 'secondary' ? '#1e293b' : '#ffffff';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, { backgroundColor: bg, opacity: disabled ? 0.55 : 1 }, style]}
    >
      {icon ? <Ionicons name={icon} size={16} color={fg} style={{ marginRight: 6 }} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
    </TouchableOpacity>
  );
};

/**
 * Full-screen Mobile Searchable Picker Modal (replaces Web SearchableCombobox cleanly)
 */
export const SearchablePickerModal = ({
  visible,
  onClose,
  title = 'Select Option',
  options = [],
  onSelect,
  allowCreate = false,
  createLabel = 'Add New',
  placeholder = 'Type to search...',
}) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(
        (o) =>
          (o.label || '').toLowerCase().includes(q) ||
          (o.sublabel || '').toLowerCase().includes(q) ||
          (o.searchText || '').toLowerCase().includes(q)
      )
    : options;

  const exactMatch = options.some((o) => (o.label || '').toLowerCase() === q);

  const pick = (item) => {
    setQuery('');
    onSelect(item);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        <View style={styles.pickerHeader}>
          <Text style={styles.pickerTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
            <Ionicons name="close" size={24} color="#334155" />
          </TouchableOpacity>
        </View>

        <View style={styles.pickerSearchWrap}>
          <Ionicons name="search" size={18} color="#64748b" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={placeholder}
            style={styles.pickerSearchInput}
            autoFocus
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </TouchableOpacity>
          ) : null}
        </View>

        {allowCreate && q && !exactMatch ? (
          <TouchableOpacity
            onPress={() => pick({ id: null, label: query.trim(), isNew: true })}
            style={styles.createNewRow}
          >
            <Ionicons name="add-circle" size={20} color="#047857" />
            <Text style={styles.createNewText}>
              {createLabel}: &ldquo;{query.trim()}&rdquo;
            </Text>
          </TouchableOpacity>
        ) : null}

        <FlatList
          data={filtered}
          keyExtractor={(item, idx) => String(item.id || item.label || idx)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40, fontSize: 13 }}>
              No matching records found.
            </Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => pick(item)} style={styles.pickerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowLabel}>{item.label}</Text>
                {item.sublabel ? <Text style={styles.pickerRowSub}>{item.sublabel}</Text> : null}
              </View>
              {item.badge ? <Badge label={item.badge} variant="primary" /> : null}
            </TouchableOpacity>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
};

/**
 * Clean Code128-style visual barcode strip (zero native SVG dependency)
 */
export const BarcodeGraphic = ({ code = '', caption = 'Global Product Barcode' }) => {
  const clean = String(code || '8900000000000').trim();
  const bars = [];
  // Guard bars start
  bars.push({ w: 2, dark: true }, { w: 1, dark: false }, { w: 2, dark: true }, { w: 2, dark: false });
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    const w1 = ((ch + i) % 3) + 1;
    const w2 = ((ch * 3 + i) % 2) + 1;
    const w3 = ((ch * 7 + i) % 3) + 1;
    bars.push({ w: w1, dark: true }, { w: w2, dark: false }, { w: w3, dark: true }, { w: 1, dark: false });
  }
  // Guard bars end
  bars.push({ w: 2, dark: true }, { w: 1, dark: false }, { w: 2, dark: true });

  return (
    <View style={styles.barcodeCard}>
      {caption ? <Text style={styles.barcodeCaption}>{caption}</Text> : null}
      <View style={styles.barcodeBarsRow}>
        {bars.map((b, idx) => (
          <View
            key={idx}
            style={{
              width: b.w,
              height: 46,
              backgroundColor: b.dark ? '#0f172a' : 'transparent',
            }}
          />
        ))}
      </View>
      <Text style={styles.barcodeDigits} selectable>
        {clean}
      </Text>
    </View>
  );
};

export const AppTopHeader = ({
  title,
  subtitle,
  activeShopName,
  isAdmin,
  onPressShop,
  rightIcon,
  onPressRight,
}) => (
  <View style={styles.topHeader}>
    <View style={{ flex: 1 }}>
      <Text style={styles.topTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.topSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>

    {activeShopName ? (
      <TouchableOpacity
        onPress={isAdmin ? onPressShop : undefined}
        activeOpacity={isAdmin ? 0.7 : 1}
        style={styles.shopPill}
      >
        <Ionicons name="storefront-outline" size={14} color="#4f46e5" />
        <Text style={styles.shopPillText} numberOfLines={1}>
          {activeShopName}
        </Text>
        {isAdmin ? <Ionicons name="chevron-down" size={13} color="#6366f1" /> : null}
      </TouchableOpacity>
    ) : null}

    {rightIcon ? (
      <TouchableOpacity onPress={onPressRight} style={styles.iconBtn}>
        <Ionicons name={rightIcon} size={20} color="#334155" />
      </TouchableOpacity>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  btnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  pickerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    margin: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  pickerSearchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#0f172a',
  },
  createNewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ecfdf5',
    padding: 14,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  createNewText: {
    fontWeight: '700',
    fontSize: 13,
    color: '#065f46',
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  pickerRowLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  pickerRowSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 8,
  },
  topTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  topSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  shopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eef2ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 155,
  },
  shopPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338ca',
    flexShrink: 1,
  },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  barcodeCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  barcodeCaption: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  barcodeBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    maxWidth: '100%',
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: '#ffffff',
  },
  barcodeDigits: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 3,
    color: '#0f172a',
    marginTop: 5,
  },
});
