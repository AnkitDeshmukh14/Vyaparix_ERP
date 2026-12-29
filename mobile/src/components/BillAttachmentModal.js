import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';

export default function BillAttachmentModal({ visible, onClose, onAttached, title = 'Attach Bill from Phone' }) {
  const handlePickCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Allow camera access to click a bill photo.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      onAttached?.({
        name: a.fileName || `bill-${Date.now()}.jpg`,
        uri: a.uri,
        mimeType: a.mimeType || 'image/jpeg',
      });
      onClose?.();
    }
  };

  const handlePickGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Allow gallery access to choose a bill photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      onAttached?.({
        name: a.fileName || `bill-photo-${Date.now()}.jpg`,
        uri: a.uri,
        mimeType: a.mimeType || 'image/jpeg',
      });
      onClose?.();
    }
  };

  const handlePickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      onAttached?.({
        name: a.name || `bill-${Date.now()}`,
        uri: a.uri,
        mimeType: a.mimeType || 'application/pdf',
      });
      onClose?.();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={handlePickCamera} style={styles.option}>
            <View style={[styles.iconBox, { backgroundColor: '#eef2ff' }]}>
              <Ionicons name="camera-outline" size={20} color="#4f46e5" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.optTitle}>Take Bill Photo (Camera)</Text>
              <Text style={styles.optSub}>Click photo of printed or handwritten bill</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity onPress={handlePickGallery} style={styles.option}>
            <View style={[styles.iconBox, { backgroundColor: '#ecfdf5' }]}>
              <Ionicons name="images-outline" size={20} color="#059669" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.optTitle}>Choose Image from Gallery</Text>
              <Text style={styles.optSub}>Select saved bill screenshot or photo</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity onPress={handlePickDocument} style={styles.option}>
            <View style={[styles.iconBox, { backgroundColor: '#e0f2fe' }]}>
              <Ionicons name="document-attach-outline" size={20} color="#0284c7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.optTitle}>Pick PDF / File from Phone</Text>
              <Text style={styles.optSub}>Browse phone storage &amp; downloads</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  optTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  optSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
});
