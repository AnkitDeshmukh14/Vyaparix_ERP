import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api/client';
import { PrimaryButton } from './UI';

export default function PasswordSecurityModal({
  visible,
  onClose,
  mode = 'change', // 'change' | 'forgot'
  initialEmail = '',
  onSuccess,
}) {
  const [phase, setPhase] = useState(mode === 'change' ? 'current_pwd' : 'email_send');
  const [currentPassword, setCurrentPassword] = useState('');
  const [remainingCurrentAttempts, setRemainingCurrentAttempts] = useState(3);
  const [lockedToEmailOtp, setLockedToEmailOtp] = useState(false);

  const [email, setEmail] = useState(initialEmail);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [dailyRemaining, setDailyRemaining] = useState(3);
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!visible) return;
    setCurrentPassword('');
    setEmail(initialEmail || '');
    setMaskedEmail('');
    setOtp('');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPass(false);
    setErrorMsg('');

    if (mode === 'change') {
      setPhase('current_pwd');
      mobileApi
        .getSecurityStatus()
        .then((sec) => {
          setRemainingCurrentAttempts(sec.remainingCurrentAttempts ?? 3);
          setLockedToEmailOtp(Boolean(sec.lockedToEmailOtp));
          setDailyRemaining(sec.dailyEmailOtpRemaining ?? 3);
          if (sec.maskedEmail) setMaskedEmail(sec.maskedEmail);
          if (sec.registeredEmail && !initialEmail) setEmail(sec.registeredEmail);
          if (sec.lockedToEmailOtp) setPhase('email_send');
        })
        .catch(() => {});
    } else {
      setPhase('email_send');
      setDailyRemaining(3);
    }
  }, [visible, mode, initialEmail]);

  const handleVerifyCurrent = async () => {
    setErrorMsg('');
    if (!currentPassword) {
      setErrorMsg('Please enter your current password.');
      return;
    }
    setBusy(true);
    try {
      const res = await mobileApi.verifyCurrentPassword(currentPassword);
      setResetToken(res.resetToken);
      setPhase('new_pwd');
    } catch (err) {
      const rem = err.data?.remainingAttempts;
      if (typeof rem === 'number') setRemainingCurrentAttempts(rem);
      if (err.data?.maskedEmail) setMaskedEmail(err.data.maskedEmail);
      if (typeof err.data?.dailyEmailOtpRemaining === 'number') {
        setDailyRemaining(err.data.dailyEmailOtpRemaining);
      }
      if (err.data?.lockedToEmailOtp) {
        setLockedToEmailOtp(true);
        setPhase('email_send');
      }
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    const clean = email.trim();
    if (!clean || !clean.includes('@')) {
      setErrorMsg('Please enter your valid registered email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await mobileApi.requestEmailOtp(clean);
      setMaskedEmail(res.maskedEmail || clean);
      if (typeof res.remainingToday === 'number') setDailyRemaining(res.remainingToday);
      setOtp('');
      setPhase('email_verify');
    } catch (err) {
      if (typeof err.data?.remainingToday === 'number') setDailyRemaining(err.data.remainingToday);
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    if (otp.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit Email OTP.');
      return;
    }
    setBusy(true);
    try {
      const res = await mobileApi.verifyEmailOtp(email.trim(), otp.trim());
      setResetToken(res.resetToken);
      setPhase('new_pwd');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPassword = async () => {
    setErrorMsg('');
    if (newPassword.trim().length < 4) {
      setErrorMsg('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === 'change'
          ? await mobileApi.changePassword(resetToken, newPassword.trim())
          : await mobileApi.resetPasswordByEmail(resetToken, newPassword.trim());
      Alert.alert('Success', 'Password updated successfully!');
      onSuccess?.({ username: res?.username || '', email: email.trim() });
      onClose();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {mode === 'change' ? 'Change Password' : 'Reset Password (Email OTP)'}
          </Text>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color="#334155" />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {errorMsg ? (
            <View style={styles.errBox}>
              <Ionicons name="alert-circle" size={16} color="#be123c" />
              <Text style={styles.errText}>{errorMsg}</Text>
            </View>
          ) : null}

          {phase === 'current_pwd' && (
            <View style={styles.panel}>
              <View style={styles.rowBetween}>
                <Text style={styles.stepTitle}>1. Verify Current Password</Text>
                <Text style={styles.pill}>{remainingCurrentAttempts} / 3 left</Text>
              </View>
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Enter current password"
                  secureTextEntry={!showPass}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                />
                <TouchableOpacity onPress={() => setShowPass(!showPass)} style={styles.eyeBtn}>
                  <Ionicons name={showPass ? 'eye-off' : 'eye'} size={18} color="#475569" />
                </TouchableOpacity>
              </View>
              <PrimaryButton
                title={busy ? 'Verifying...' : 'Verify Current Password'}
                icon="shield-checkmark-outline"
                disabled={busy}
                onPress={handleVerifyCurrent}
                style={{ marginTop: 14 }}
              />
              <TouchableOpacity
                onPress={() => {
                  setErrorMsg('');
                  setPhase('email_send');
                }}
                style={{ marginTop: 14, alignSelf: 'flex-end' }}
              >
                <Text style={styles.link}>Use Email OTP instead</Text>
              </TouchableOpacity>
            </View>
          )}

          {phase === 'email_send' && (
            <View style={styles.panel}>
              {lockedToEmailOtp ? (
                <Text style={styles.warnText}>
                  3 wrong current password attempts completed. Verify via Email OTP below.
                </Text>
              ) : null}
              <View style={styles.rowBetween}>
                <Text style={styles.stepTitle}>Registered Email OTP</Text>
                <Text style={styles.pill}>{dailyRemaining} / 3 left today</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Enter registered email"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!(mode === 'change' && Boolean(initialEmail))}
                value={email}
                onChangeText={setEmail}
              />
              <PrimaryButton
                title={busy ? 'Sending...' : 'Send Email OTP'}
                icon="mail-outline"
                disabled={busy || dailyRemaining <= 0}
                onPress={handleSendOtp}
              />
            </View>
          )}

          {phase === 'email_verify' && (
            <View style={styles.panel}>
              <Text style={styles.stepTitle}>OTP Sent to {maskedEmail}</Text>
              <Text style={styles.hint}>
                Check your email inbox (or Spam) and enter the 6-digit code ({dailyRemaining}/3 left today).
              </Text>
              <TextInput
                style={[styles.input, { textAlign: 'center', fontSize: 20, letterSpacing: 6, fontWeight: '800' }]}
                placeholder="6-digit OTP"
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
              />
              <PrimaryButton
                title={busy ? 'Verifying...' : 'Verify OTP'}
                icon="checkmark-circle-outline"
                disabled={busy}
                onPress={handleVerifyOtp}
              />
            </View>
          )}

          {phase === 'new_pwd' && (
            <View style={styles.panel}>
              <Text style={[styles.stepTitle, { color: '#047857', marginBottom: 10 }]}>
                Verified! Enter New Password
              </Text>
              <TextInput
                style={styles.input}
                placeholder="New password (min 4 chars)"
                secureTextEntry={!showPass}
                value={newPassword}
                onChangeText={setNewPassword}
              />
              <TextInput
                style={styles.input}
                placeholder="Confirm new password"
                secureTextEntry={!showPass}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
              <PrimaryButton
                title={busy ? 'Updating...' : 'Save New Password'}
                icon="key-outline"
                disabled={busy}
                onPress={handleSaveNewPassword}
              />
            </View>
          )}
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  body: { padding: 16 },
  panel: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  pill: {
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#eef2ff',
    color: '#4338ca',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  hint: { fontSize: 12, color: '#64748b', marginVertical: 8 },
  warnText: {
    fontSize: 12,
    color: '#92400e',
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    fontWeight: '600',
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  eyeBtn: { padding: 10, backgroundColor: '#f1f5f9', borderRadius: 10 },
  link: { fontSize: 12, fontWeight: '700', color: '#4f46e5' },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errText: { flex: 1, fontSize: 12, color: '#be123c', fontWeight: '600' },
});
