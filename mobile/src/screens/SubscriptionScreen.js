import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi, getApiBaseUrl } from '../api/client';
import { Card, Badge, PrimaryButton, formatINR, formatDateShort } from '../components/UI';

export default function SubscriptionScreen({
  user,
  lockedMode = false,
  onBack,
  onLogout,
  onSubscriptionUpdated,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [rzpOrder, setRzpOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Razorpay (Test Sim)');
  const [txRef, setTxRef] = useState('');
  const [busy, setBusy] = useState(false);
  const onSubUpdatedRef = useRef(onSubscriptionUpdated);
  onSubUpdatedRef.current = onSubscriptionUpdated;

  const handleStartTrial = () => {
    Alert.alert(
      'Confirm 3-Day Free Trial',
      '3-Day Free Trial sirf 1 baar hi start hota hai. Activate karne par aapko 3 din full Pro features milenge. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Start 3-Day Trial',
          onPress: async () => {
            setBusy(true);
            try {
              const res = await mobileApi.startFreeTrial();
              if (res?.subscription) {
                onSubUpdatedRef.current?.(res.subscription);
              }
              Alert.alert('Activated', 'Your 3-Day Free Trial is now active!');
              loadSub();
            } catch (err) {
              Alert.alert('Error', err.message);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const loadSub = useCallback(async () => {
    setLoading(true);
    try {
      const res = await mobileApi.getMySubscription();
      setData(res);
      if (res?.subscription) {
        onSubUpdatedRef.current?.(res.subscription);
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not load subscription info.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSub();
  }, [loadSub]);

  const launchPlanPayment = async (plan) => {
    setBusy(true);
    try {
      const order = await mobileApi.createRazorpayOrder(plan.id);
      if (order?.mode === 'razorpay' && order?.checkoutPagePath) {
        const base = await getApiBaseUrl();
        const origin = base.replace(/\/api\/v1$/, '');
        await Linking.openURL(`${origin}${order.checkoutPagePath}`);
        Alert.alert(
          'Razorpay Test Checkout Opened',
          'Browser me Razorpay payment complete karne ke baad yahan Refresh karein.',
          [{ text: 'Refresh Status', onPress: loadSub }]
        );
        return;
      }
      setRzpOrder(order);
      setPaymentMethod('Razorpay (Test Sim)');
      setTxRef(`pay_test_${Date.now().toString().slice(-8)}`);
      setCheckoutPlan(plan);
    } catch (err) {
      Alert.alert('Payment Error', err.message || 'Could not initialize payment.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlanPress = (plan) => {
    const activeEnd = sub?.status === 'Active' && sub?.subscriptionEndsAt ? new Date(sub.subscriptionEndsAt) : null;
    if (activeEnd && activeEnd.getTime() > Date.now()) {
      const nextEnd = new Date(activeEnd.getTime() + (Number(plan.durationDays) || 30) * 86400000);
      Alert.alert(
        'Active Plan Already Running',
        `Aapka "${sub.planName}" abhi ${formatDateShort(activeEnd.toISOString().slice(0, 10))} tak active hai (${sub.daysLeft}d left).\n\nAgar aap "${plan.name}" abhi lete hain, to yeh aage ki dates (${formatDateShort(activeEnd.toISOString().slice(0, 10))} → ${formatDateShort(nextEnd.toISOString().slice(0, 10))}) ke liye schedule hoga.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue & Pay', onPress: () => launchPlanPayment(plan) },
        ]
      );
      return;
    }
    launchPlanPayment(plan);
  };

  const handleSubscribe = async () => {
    if (!checkoutPlan) return;
    setBusy(true);
    try {
      let res;
      if (rzpOrder?.orderId && paymentMethod === 'Razorpay (Test Sim)') {
        res = await mobileApi.verifyRazorpayPayment({
          planId: checkoutPlan.id,
          razorpay_order_id: rzpOrder.orderId,
          razorpay_payment_id: txRef.trim() || `pay_test_${Date.now().toString().slice(-8)}`,
          paymentMethod: 'Razorpay (Test Sim)',
        });
      } else {
        res = await mobileApi.subscribePlan({
          planId: checkoutPlan.id,
          paymentMethod,
          transactionRef: txRef.trim(),
        });
      }
      if (res?.subscription) {
        onSubUpdatedRef.current?.(res.subscription);
      }
      Alert.alert(
        'Subscribed',
        res?.isQueuedForFuture
          ? `${checkoutPlan.name} future dates ke liye schedule ho gaya!`
          : `${checkoutPlan.name} activated!`
      );
      setCheckoutPlan(null);
      setRzpOrder(null);
      setTxRef('');
      loadSub();
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const sub = data?.subscription || user?.subscription || {};
  const isExpired = sub.status === 'Expired' || sub.status === 'Suspended';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <View style={styles.header}>
        {!lockedMode && onBack ? (
          <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
        ) : null}
        <Text style={[styles.title, { flex: 1 }]}>Subscription &amp; License</Text>
        {(lockedMode || isExpired) && onLogout ? (
          <TouchableOpacity onPress={onLogout} style={styles.outBtn}>
            <Text style={{ color: '#be123c', fontWeight: '800', fontSize: 12 }}>Sign Out</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadSub} />}
      >
        <Card
          style={{
            backgroundColor: sub.isExempt ? '#ecfdf5' : isExpired ? '#fff1f2' : sub.status === 'Trial' ? '#fffbeb' : '#eef2ff',
            borderColor: sub.isExempt ? '#a7f3d0' : isExpired ? '#fecdd3' : sub.status === 'Trial' ? '#fde68a' : '#c7d2fe',
          }}
        >
          <View style={styles.between}>
            <Text style={{ fontWeight: '900', fontSize: 15, color: '#0f172a', flex: 1 }}>
              {data?.tenant?.businessName || 'Your Business'}
            </Text>
            <Badge
              label={sub.isExempt ? 'Lifetime Free' : sub.status || 'Trial'}
              variant={sub.isExempt ? 'success' : isExpired ? 'danger' : sub.status === 'Trial' ? 'warning' : 'primary'}
            />
          </View>
          <Text style={{ fontSize: 12, color: '#334155', marginTop: 6, lineHeight: 18 }}>
            {sub.isExempt
              ? 'Founding Client Account — Always Free. Aapko kabhi bhi subscription kharidne ki zarurat nahi hai.'
              : sub.status === 'PendingTrial'
              ? 'Browse-Only Mode active hai. Aap 1-time 3-Day Free Trial start kar sakte hain ya niche se Plan buy karein.'
              : sub.status === 'Trial'
              ? `3-Day Free Trial active (${sub.daysLeft || 0} day(s) bache hain). Niche se plan upgrade kar sakte hain.`
              : sub.status === 'Active'
              ? `Active Plan: ${sub.planName} • ${sub.daysLeft} day(s) remaining.`
              : 'Aapka 1-time 3-Day Free Trial ya subscription expire ho gaya hai. Continue karne ke liye plan select karein.'}
          </Text>
          {!sub.isExempt && sub.canStartTrial && !sub.hasUsedTrial && user?.role === 'Admin' ? (
            <PrimaryButton
              title="Start Your 3-Day Free Trial (1-Time)"
              icon="sparkles"
              onPress={handleStartTrial}
              disabled={busy}
              style={{ marginTop: 10 }}
            />
          ) : null}
        </Card>

        {!sub.isExempt ? (
          <>
            <Text style={styles.secHeading}>Choose a Plan</Text>
            {(data?.plans || []).map((plan) => (
              <Card key={plan.id}>
                <View style={styles.between}>
                  <Text style={{ fontWeight: '800', fontSize: 15, color: '#0f172a' }}>{plan.name}</Text>
                  <Text style={{ fontWeight: '900', fontSize: 17, color: '#4338ca' }}>{formatINR(plan.price)}</Text>
                </View>
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  Validity: {plan.durationDays} days • {plan.description}
                </Text>
                <PrimaryButton
                  title={
                    user?.role === 'Admin'
                      ? sub?.status === 'Active'
                        ? `Extend / Queue • ${formatINR(plan.price)}`
                        : `Pay via Razorpay • ${formatINR(plan.price)}`
                      : 'Ask Shop Admin to Upgrade'
                  }
                  disabled={user?.role !== 'Admin' || busy}
                  onPress={() => handlePlanPress(plan)}
                  style={{ marginTop: 10 }}
                />
              </Card>
            ))}
          </>
        ) : null}

        <Text style={styles.secHeading}>Payment &amp; Trial History</Text>
        {(data?.purchases || []).length === 0 ? (
          <Card>
            <Text style={{ fontSize: 12, color: '#64748b' }}>
              {sub.isExempt ? 'Founding Client Lifetime License — ₹0' : 'No subscription payments yet.'}
            </Text>
          </Card>
        ) : (
          (data?.purchases || []).map((p) => (
            <Card key={p.id}>
              <View style={styles.between}>
                <Text style={{ fontWeight: '800', color: '#0f172a', flex: 1 }}>
                  {p.planName} {p.isScheduledFuture ? '(Upcoming)' : ''}
                </Text>
                <Text style={{ fontWeight: '900', color: '#047857' }}>{formatINR(p.amount)}</Text>
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                {p.paymentMethod} • Ref: {p.transactionRef || '—'} • {formatDateShort(String(p.startsAt).slice(0, 10))} → {formatDateShort(String(p.endsAt).slice(0, 10))}
              </Text>
            </Card>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(checkoutPlan)} animationType="slide" onRequestClose={() => { setCheckoutPlan(null); setRzpOrder(null); }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.header}>
            <Text style={[styles.title, { flex: 1 }]}>Razorpay Test Checkout</Text>
            <TouchableOpacity onPress={() => { setCheckoutPlan(null); setRzpOrder(null); }}><Ionicons name="close" size={24} color="#334155" /></TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
              <Card style={{ backgroundColor: '#eef2ff' }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: '#312e81' }}>{checkoutPlan?.name} (Test Mode)</Text>
                <Text style={{ fontWeight: '900', fontSize: 22, color: '#4338ca', marginTop: 4 }}>
                  {formatINR(checkoutPlan?.price)} / {checkoutPlan?.durationDays} days
                </Text>
                {rzpOrder?.schedule?.isQueuedForFuture ? (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400e', marginTop: 4 }}>
                    Future Schedule: {formatDateShort(String(rzpOrder.schedule.startsAt).slice(0, 10))} → {formatDateShort(String(rzpOrder.schedule.endsAt).slice(0, 10))}
                  </Text>
                ) : null}
              </Card>
              {!data?.razorpay?.configured ? (
                <Card style={{ backgroundColor: '#f1f5f9' }}>
                  <Text style={{ fontSize: 11, color: '#334155', lineHeight: 16 }}>
                    Live Razorpay Test screen ke liye backend/.env me RAZORPAY_KEY_ID aur RAZORPAY_KEY_SECRET add karein. Abhi Razorpay Test Sim se verify kar sakte hain.
                  </Text>
                </Card>
              ) : null}
              <Text style={styles.fieldLbl}>Payment Mode</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {['Razorpay (Test Sim)', 'UPI', 'Card', 'NetBanking', 'Bank Transfer'].map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPaymentMethod(m)}
                    style={[styles.modePill, paymentMethod === m && { backgroundColor: '#4f46e5', borderColor: '#4f46e5' }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: paymentMethod === m ? '#fff' : '#334155' }}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.fieldLbl}>UTR / Reference Number (Optional)</Text>
              <TextInput style={styles.input} placeholder="Auto-generated if blank" value={txRef} onChangeText={setTxRef} />
              <PrimaryButton title={busy ? 'Activating...' : `Confirm & Pay ${formatINR(checkoutPlan?.price)}`} disabled={busy} onPress={handleSubscribe} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', gap: 8 },
  title: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  outBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#fff1f2' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  secHeading: { fontSize: 12, fontWeight: '800', color: '#475569', marginTop: 6, marginBottom: 8, textTransform: 'uppercase' },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 6 },
  modePill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 12 },
});
