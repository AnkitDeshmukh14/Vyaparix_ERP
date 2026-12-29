import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import {
  mobileApi,
  getApiBaseUrl,
  getDefaultApiUrl,
  setApiBaseUrl,
  setActiveShopStorage,
} from '../api/client';
import PasswordSecurityModal from '../components/PasswordSecurityModal';

export default function LoginScreen({ onLoginSuccess }) {
  const [branding, setBranding] = useState({
    appName: 'Vyaparix',
    appBadge: 'ERP',
    appSubtitle: 'Mobile Parts, Wholesale & Repairing',
  });
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [regForm, setRegForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    city: '',
    username: '',
    password: '',
  });
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [signupMaskedEmail, setSignupMaskedEmail] = useState('');
  const [signupOtp, setSignupOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);

  // Server URL editor for physical phone Wi-Fi testing vs Android Emulator
  const [showServerBox, setShowServerBox] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [serverStatus, setServerStatus] = useState('');

  useEffect(() => {
    getApiBaseUrl().then(setServerUrl);
    mobileApi
      .getSettings()
      .then((s) => s && setBranding(s))
      .catch(() => {});
  }, []);

  const handleSaveServerUrl = async () => {
    setServerStatus('Testing...');
    const saved = await setApiBaseUrl(serverUrl);
    setServerUrl(saved);
    try {
      const s = await mobileApi.getSettings();
      if (s) setBranding(s);
      setServerStatus('Connected to backend!');
    } catch (err) {
      setServerStatus(`Reach failed: ${err.message}`);
    }
  };

  const handleResetServerUrl = async () => {
    const autoUrl = await setApiBaseUrl('');
    setServerUrl(autoUrl);
    setServerStatus(`Auto-detected: ${autoUrl} — Testing...`);
    try {
      const s = await mobileApi.getSettings();
      if (s) setBranding(s);
      setServerStatus('Connected to backend!');
    } catch (err) {
      setServerStatus(`Reach failed: ${err.message}`);
    }
  };

  const handleLogin = async () => {
    setError('');
    if (!username.trim() || !password) {
      setError('Please enter Login ID / Mobile and password.');
      return;
    }

    setLoading(true);
    try {
      const data = await mobileApi.login(username.trim(), password);
      await AsyncStorage.setItem('vyaparix_token', data.token);
      const defaultShop =
        data.user.assignedShopId || data.shops?.[0]?.id || 'shop-1';
      await setActiveShopStorage(defaultShop);
      onLoginSuccess({
        user: { ...data.user, subscription: data.subscription || data.user?.subscription },
        shops: data.shops || [],
        defaultShop,
      });
    } catch (err) {
      if (err.isNetworkError) setShowServerBox(true);
      setError(
        err.message ||
          'Cannot connect to backend. Check Server Connection Settings below.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSignupOtp = async () => {
    setError('');
    const digits = String(regForm.mobile || '').replace(/\D/g, '');
    const emailClean = String(regForm.email || '').trim();
    if (!regForm.businessName.trim() || !regForm.ownerName.trim() || !regForm.username.trim() || !regForm.password) {
      setError('Business Name, Owner Name, Username & Password are required.');
      return;
    }
    if (digits.length < 10) {
      setError('Valid 10-digit mobile number is required.');
      return;
    }
    if (!emailClean || !emailClean.includes('@') || !emailClean.includes('.')) {
      setError('Valid email address is required.');
      return;
    }
    if (regForm.password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await mobileApi.requestSignupOtp(regForm);
      setSignupOtpSent(true);
      setSignupMaskedEmail(res?.maskedEmail || emailClean);
      setSignupOtp('');
    } catch (err) {
      if (err.isNetworkError) setShowServerBox(true);
      setError(err.message || 'Could not send Email OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleRegisterShop = async () => {
    setError('');
    if (!signupOtpSent) {
      await handleRequestSignupOtp();
      return;
    }
    if (signupOtp.trim().length !== 6) {
      setError('Please enter the 6-digit Email OTP.');
      return;
    }
    setLoading(true);
    try {
      const data = await mobileApi.registerShop({ ...regForm, otp: signupOtp.trim() });
      await AsyncStorage.setItem('vyaparix_token', data.token);
      const defaultShop = data.user.assignedShopId || data.shops?.[0]?.id || 'shop-1';
      await setActiveShopStorage(defaultShop);
      onLoginSuccess({
        user: { ...data.user, subscription: data.subscription || data.user?.subscription },
        shops: data.shops || [],
        defaultShop,
      });
    } catch (err) {
      if (err.isNetworkError) setShowServerBox(true);
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoCircle}>
            <Ionicons name="phone-portrait-outline" size={32} color="#fff" />
          </View>
          <Text style={styles.title}>
            {branding.appName}{' '}
            <Text style={{ color: '#4f46e5' }}>{branding.appBadge}</Text>
          </Text>
          <Text style={styles.subtitle}>{branding.appSubtitle}</Text>

          <View style={styles.card}>
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#be123c" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {authMode === 'login' ? (
              <>
                <Text style={styles.cardHeading}>Account Sign In</Text>
                <Text style={styles.cardSub}>
                  Shop Owners, Staff, or Software Owner (Super Admin)
                </Text>

                <Text style={styles.label}>LOGIN ID / EMAIL / MOBILE</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="person-outline" size={17} color="#64748b" />
                  <TextInput
                    style={styles.input}
                    value={username}
                    onChangeText={setUsername}
                    placeholder="admin or superadmin"
                    autoCapitalize="none"
                  />
                </View>

                <Text style={styles.label}>PASSWORD</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={17} color="#64748b" />
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    secureTextEntry={!showPwd}
                  />
                  <TouchableOpacity onPress={() => setShowPwd(!showPwd)}>
                    <Ionicons
                      name={showPwd ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#64748b"
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={() => setShowForgotModal(true)}
                  style={styles.forgotBtn}
                >
                  <Text style={styles.forgotText}>Forgot / Reset Password?</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.button, loading && { opacity: 0.65 }]}
                  onPress={handleLogin}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Text style={styles.buttonText}>Sign In</Text>
                      <Ionicons name="arrow-forward" size={18} color="#fff" />
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.quickRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setUsername('admin');
                      setPassword('Admin@2026');
                    }}
                    style={[styles.quickChip, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#047857' }}>Shop Owner / Admin (admin)</Text>
                  </TouchableOpacity>
                  {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
                  <TouchableOpacity
                    onPress={() => {
                      setUsername('superadmin');
                      setPassword('super123');
                    }}
                    style={[styles.quickChip, { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' }]}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#4338ca' }}>Software Owner (superadmin)</Text>
                  </TouchableOpacity>
                  */}
                </View>

                {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
                <TouchableOpacity
                  onPress={() => {
                    setAuthMode('signup');
                    setError('');
                    setSignupOtpSent(false);
                    setSignupOtp('');
                  }}
                  style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9', alignItems: 'center' }}
                >
                  <Text style={{ fontSize: 12, color: '#475569' }}>
                    If new user? <Text style={{ color: '#4f46e5', fontWeight: '800' }}>Sign Up →</Text>
                  </Text>
                </TouchableOpacity>
                */}
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <Text style={styles.cardHeading}>New Shop Sign Up</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setAuthMode('login');
                      setError('');
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#4f46e5' }}>← Sign In</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.cardSub}>
                  Enter your shop details &amp; verify via Email OTP
                </Text>

                <Text style={styles.label}>BUSINESS / SHOP NAME *</Text>
                <View style={styles.inputWrap}>
                  <TextInput style={styles.input} placeholder="e.g. Laxmi Mobile Hub" value={regForm.businessName} onChangeText={(t) => setRegForm({ ...regForm, businessName: t })} />
                </View>

                <Text style={styles.label}>OWNER FULL NAME *</Text>
                <View style={styles.inputWrap}>
                  <TextInput style={styles.input} placeholder="Your Name" value={regForm.ownerName} onChangeText={(t) => setRegForm({ ...regForm, ownerName: t })} />
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>MOBILE *</Text>
                    <View style={styles.inputWrap}>
                      <TextInput style={styles.input} placeholder="10-digit mobile" keyboardType="phone-pad" value={regForm.mobile} onChangeText={(t) => setRegForm({ ...regForm, mobile: t })} />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>CITY</Text>
                    <View style={styles.inputWrap}>
                      <TextInput style={styles.input} placeholder="City" value={regForm.city} onChangeText={(t) => setRegForm({ ...regForm, city: t })} />
                    </View>
                  </View>
                </View>

                <Text style={styles.label}>EMAIL ADDRESS * (OTP Verification)</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    placeholder="shop@email.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={regForm.email}
                    onChangeText={(t) => {
                      setRegForm({ ...regForm, email: t });
                      setSignupOtpSent(false);
                    }}
                  />
                </View>

                <Text style={styles.label}>LOGIN USERNAME *</Text>
                <View style={styles.inputWrap}>
                  <TextInput style={styles.input} placeholder="e.g. laxmishop" autoCapitalize="none" value={regForm.username} onChangeText={(t) => setRegForm({ ...regForm, username: t })} />
                </View>

                <Text style={styles.label}>PASSWORD *</Text>
                <View style={styles.inputWrap}>
                  <TextInput style={styles.input} placeholder="Min 4 chars" secureTextEntry value={regForm.password} onChangeText={(t) => setRegForm({ ...regForm, password: t })} />
                </View>

                <TouchableOpacity
                  style={[
                    styles.button,
                    signupOtpSent && { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#86efac' },
                    sendingOtp && { opacity: 0.65 },
                  ]}
                  onPress={handleRequestSignupOtp}
                  disabled={sendingOtp}
                >
                  {sendingOtp ? (
                    <ActivityIndicator color={signupOtpSent ? '#047857' : '#fff'} />
                  ) : (
                    <>
                      <Ionicons name="mail-outline" size={16} color={signupOtpSent ? '#047857' : '#fff'} />
                      <Text style={[styles.buttonText, signupOtpSent && { color: '#047857', fontSize: 12 }]}>
                        {signupOtpSent ? `OTP Sent to ${signupMaskedEmail} (Resend)` : 'Verify with Email OTP'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {signupOtpSent ? (
                  <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#eef2ff', borderWidth: 1, borderColor: '#c7d2fe' }}>
                    <Text style={[styles.label, { color: '#312e81', marginTop: 0 }]}>ENTER 6-DIGIT EMAIL OTP *</Text>
                    <View style={[styles.inputWrap, { backgroundColor: '#fff', borderColor: '#818cf8' }]}>
                      <TextInput
                        style={[styles.input, { textAlign: 'center', fontWeight: '800', letterSpacing: 6, fontSize: 16 }]}
                        placeholder="------"
                        keyboardType="number-pad"
                        maxLength={6}
                        value={signupOtp}
                        onChangeText={(t) => setSignupOtp(t.replace(/\D/g, ''))}
                      />
                    </View>
                    <TouchableOpacity
                      style={[styles.button, { backgroundColor: '#059669' }, (loading || signupOtp.length !== 6) && { opacity: 0.65 }]}
                      onPress={handleRegisterShop}
                      disabled={loading || signupOtp.length !== 6}
                    >
                      {loading ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="checkmark-circle" size={17} color="#fff" />
                          <Text style={styles.buttonText}>Verify OTP &amp; Sign Up</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                <Text style={{ fontSize: 10, color: '#64748b', textAlign: 'center', marginTop: 8 }}>
                  Email OTP active now • WhatsApp OTP verification coming soon
                </Text>
              </>
            )}
          </View>

          {/* Backend Server URL Helper for Expo Go Phone / Emulator */}
          <TouchableOpacity
            onPress={() => setShowServerBox(!showServerBox)}
            style={styles.serverToggle}
          >
            <Ionicons name="server-outline" size={15} color="#475569" />
            <Text style={styles.serverToggleText}>
              Backend URL Settings ({serverUrl || 'default'})
            </Text>
          </TouchableOpacity>

          {showServerBox ? (
            <View style={styles.serverCard}>
              <Text style={styles.serverHint}>
                Auto URL: {getDefaultApiUrl()}{'\n'}
                Android Emulator: http://10.0.2.2:5000/api/v1{'\n'}
                Real Phone (Same Wi-Fi): http://YOUR_PC_IP:5000/api/v1
              </Text>
              <TextInput
                style={styles.serverInput}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                placeholder="http://192.168.1.3:5000/api/v1"
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={handleSaveServerUrl}
                  style={[styles.serverSaveBtn, { flex: 1 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                    Save &amp; Test
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleResetServerUrl}
                  style={[styles.serverSaveBtn, { backgroundColor: '#475569', paddingHorizontal: 14 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                    Auto IP
                  </Text>
                </TouchableOpacity>
              </View>
              {serverStatus ? (
                <Text style={styles.serverStatus}>{serverStatus}</Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <PasswordSecurityModal
        visible={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        mode="forgot"
        onSuccess={({ username: uName, email: em }) => {
          setUsername(uName || em || '');
          setPassword('');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0f172a' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#4f46e5',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '900', color: '#fff', textAlign: 'center' },
  subtitle: {
    fontSize: 12,
    color: '#cbd5e1',
    textAlign: 'center',
    marginBottom: 22,
    marginTop: 4,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  cardHeading: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  cardSub: { fontSize: 12, color: '#64748b', marginTop: 2, marginBottom: 16 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3',
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, color: '#be123c', fontSize: 12, fontWeight: '600' },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#0f172a',
  },
  forgotBtn: { alignSelf: 'flex-end', marginBottom: 14 },
  forgotText: { fontSize: 12, fontWeight: '700', color: '#4f46e5' },
  button: {
    backgroundColor: '#4f46e5',
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  modeSwitcher: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 4, marginBottom: 14, gap: 4 },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#fff' },
  modeBtnTxt: { fontSize: 12, fontWeight: '800', color: '#64748b' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  quickChip: { flex: 1, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
  },
  serverToggleText: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  serverCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  serverHint: { fontSize: 11, color: '#cbd5e1', marginBottom: 8, lineHeight: 16 },
  serverInput: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
    marginBottom: 8,
  },
  serverSaveBtn: {
    backgroundColor: '#0ea5e9',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  serverStatus: { color: '#a7f3d0', fontSize: 11, marginTop: 6, textAlign: 'center' },
});
