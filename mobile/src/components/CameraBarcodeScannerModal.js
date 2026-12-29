import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Linking,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { PrimaryButton } from './UI';

export default function CameraBarcodeScannerModal({
  visible,
  onClose,
  onScanned,
  title = 'Scan Product Barcode',
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [mountError, setMountError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const scannedRef = useRef(false);

  useEffect(() => {
    if (visible) {
      scannedRef.current = false;
      setCameraReady(false);
      setMountError('');
      setManualCode('');
      if (permission && !permission.granted && permission.canAskAgain) {
        requestPermission();
      }
    } else {
      setTorch(false);
    }
  }, [visible, permission, requestPermission]);

  const handleBarcodeScanned = (result) => {
    const code = result?.data ? String(result.data).trim() : '';
    if (scannedRef.current || !code) return;
    scannedRef.current = true;
    onScanned?.(code);
    onClose?.();
  };

  const handleManualSubmit = () => {
    const clean = manualCode.trim();
    if (!clean) return;
    onScanned?.(clean);
    onClose?.();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              {permission?.granted && !mountError ? (
                <TouchableOpacity onPress={() => setTorch((t) => !t)} style={styles.iconBtn}>
                  <Ionicons name={torch ? 'flash' : 'flash-outline'} size={20} color="#fff" />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          {!visible ? null : !permission ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color="#38bdf8" />
              <Text style={[styles.msg, { marginTop: 12 }]}>Checking camera permission...</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.center}>
              <Ionicons name="camera-outline" size={50} color="#38bdf8" style={{ marginBottom: 12 }} />
              <Text style={styles.msg}>
                Camera permission chahiye taaki barcode scan ho sake.
              </Text>
              <PrimaryButton
                title={permission.canAskAgain ? 'Allow Camera Access' : 'Open App Settings'}
                onPress={() =>
                  permission.canAskAgain ? requestPermission() : Linking.openSettings()
                }
                style={{ marginTop: 16, width: 220 }}
              />
            </View>
          ) : mountError ? (
            <View style={styles.center}>
              <Ionicons name="alert-circle-outline" size={48} color="#fb7185" style={{ marginBottom: 10 }} />
              <Text style={styles.msg}>Camera start nahi ho paya: {mountError}</Text>
              <Text style={[styles.subMsg, { marginTop: 6 }]}>
                Neeche barcode manually type karke bhi use kar sakte hain.
              </Text>
            </View>
          ) : (
            <View style={styles.cameraContainer}>
              {/* Full-bleed CameraView using absoluteFill so iOS preview never clips to half screen */}
              <CameraView
                key={visible ? 'vyaparix-cam-on' : 'vyaparix-cam-off'}
                style={StyleSheet.absoluteFill}
                facing="back"
                autofocus="on"
                active={visible}
                enableTorch={torch}
                onCameraReady={() => setCameraReady(true)}
                onMountError={(e) => setMountError(e?.message || 'Camera unavailable')}
                barcodeScannerSettings={{
                  barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
                }}
                onBarcodeScanned={handleBarcodeScanned}
              />
              <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="none">
                {!cameraReady ? (
                  <View style={styles.loadingPill}>
                    <ActivityIndicator size="small" color="#fff" />
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                      Starting camera...
                    </Text>
                  </View>
                ) : null}
                <View style={styles.frame} />
                <Text style={styles.hint}>Barcode ko box ke beech me rakhein (Auto-Focus ON)</Text>
              </View>
            </View>
          )}

          {/* Quick manual fallback at bottom */}
          <View style={styles.bottomFallback}>
            <TextInput
              style={styles.manualInput}
              placeholder="Ya barcode manually type karein..."
              placeholderTextColor="#94a3b8"
              value={manualCode}
              onChangeText={setManualCode}
              onSubmitEditing={handleManualSubmit}
            />
            <TouchableOpacity onPress={handleManualSubmit} style={styles.manualBtn}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Use Code</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    zIndex: 10,
  },
  title: { fontSize: 16, fontWeight: '800', color: '#fff' },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  msg: { color: '#f8fafc', textAlign: 'center', fontSize: 14, fontWeight: '700' },
  subMsg: { color: '#94a3b8', textAlign: 'center', fontSize: 12 },
  cameraContainer: { flex: 1, position: 'relative', overflow: 'hidden', backgroundColor: '#000' },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.85)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 16,
  },
  frame: {
    width: 270,
    height: 150,
    borderWidth: 2.5,
    borderColor: '#38bdf8',
    borderRadius: 16,
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
  },
  hint: {
    marginTop: 18,
    color: '#fff',
    backgroundColor: 'rgba(15,23,42,0.8)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '700',
  },
  bottomFallback: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: '#1e293b',
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  manualInput: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#fff',
    fontSize: 12,
  },
  manualBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
});
