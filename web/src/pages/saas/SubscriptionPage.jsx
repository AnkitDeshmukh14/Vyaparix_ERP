import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crown,
  CheckCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CreditCard,
  LogOut,
  Receipt,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectCurrentUser, setCurrentSubscription, logout } from '../../features/auth/authSlice';
import {
  apiFetchMySubscription,
  apiSubscribePlan,
  apiStartFreeTrial,
  apiCreateRazorpayOrder,
  apiVerifyRazorpayPayment,
} from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';

const loadRazorpaySdk = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.getElementById('razorpay-checkout-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

export const SubscriptionPage = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const currentUser = useAppSelector(selectCurrentUser);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [futureWarningPlan, setFutureWarningPlan] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [rzpOrderInfo, setRzpOrderInfo] = useState(null);
  const [confirmTrialOpen, setConfirmTrialOpen] = useState(false);
  const [startingTrial, setStartingTrial] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Razorpay (Test)');
  const [transactionRef, setTransactionRef] = useState('');
  const [paying, setPaying] = useState(false);

  const loadSub = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetchMySubscription();
      setData(res);
      if (res?.subscription) {
        dispatch(setCurrentSubscription(res.subscription));
      }
    } catch (err) {
      toast.error(err.message || 'Could not load subscription status.');
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    loadSub();
  }, [loadSub]);

  const handleConfirmTrial = async () => {
    setStartingTrial(true);
    try {
      const res = await apiStartFreeTrial();
      if (res?.subscription) {
        dispatch(setCurrentSubscription(res.subscription));
      }
      toast.success('3-Day Free Trial activated! Enjoy full Pro features for 3 days.');
      setConfirmTrialOpen(false);
      loadSub();
    } catch (err) {
      toast.error(err.message || 'Could not start free trial.');
    } finally {
      setStartingTrial(false);
    }
  };

  const launchPlanPayment = async (plan) => {
    setPaying(true);
    try {
      const order = await apiCreateRazorpayOrder(plan.id);
      if (order?.mode === 'razorpay') {
        const loaded = await loadRazorpaySdk();
        if (!loaded || !window.Razorpay) {
          toast.error('Could not load Razorpay Checkout SDK. Check internet connection.');
          setPaying(false);
          return;
        }
        const options = {
          key: order.keyId,
          amount: order.amount,
          currency: order.currency || 'INR',
          name: 'Vyaparix SaaS',
          description: `${plan.name} (${plan.durationDays} days)`,
          order_id: order.orderId,
          prefill: order.prefill || {},
          theme: { color: '#4f46e5' },
          handler: async (response) => {
            try {
              const verified = await apiVerifyRazorpayPayment({
                planId: plan.id,
                ...response,
              });
              if (verified?.subscription) {
                dispatch(setCurrentSubscription(verified.subscription));
              }
              toast.success(
                verified?.isQueuedForFuture
                  ? `Razorpay Payment Verified! ${plan.name} scheduled for future dates.`
                  : `Razorpay Payment Verified! ${plan.name} activated.`
              );
              loadSub();
            } catch (verErr) {
              toast.error(verErr.message || 'Payment signature verification failed.');
            }
          },
          modal: {
            ondismiss: () => {
              setPaying(false);
            },
          },
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
        setPaying(false);
        return;
      }

      // Razorpay keys not yet set -> open Test Checkout Simulator + Manual Option modal
      setRzpOrderInfo(order);
      setPaymentMethod('Razorpay (Test Sim)');
      setTransactionRef(`pay_test_${Date.now().toString().slice(-8)}`);
      setCheckoutPlan(plan);
    } catch (err) {
      toast.error(err.message || 'Could not initialize payment.');
    } finally {
      setPaying(false);
    }
  };

  const handleSelectPlanClick = (plan) => {
    const activeEnd = sub?.status === 'Active' && sub?.subscriptionEndsAt ? new Date(sub.subscriptionEndsAt) : null;
    if (activeEnd && activeEnd.getTime() > Date.now()) {
      setFutureWarningPlan(plan);
      return;
    }
    launchPlanPayment(plan);
  };

  const handleConfirmPurchase = async (e) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setPaying(true);
    try {
      let res;
      if (rzpOrderInfo?.orderId && paymentMethod === 'Razorpay (Test Sim)') {
        res = await apiVerifyRazorpayPayment({
          planId: checkoutPlan.id,
          razorpay_order_id: rzpOrderInfo.orderId,
          razorpay_payment_id: transactionRef.trim() || `pay_test_${Date.now().toString().slice(-8)}`,
          paymentMethod: 'Razorpay (Test Sim)',
        });
      } else {
        res = await apiSubscribePlan({
          planId: checkoutPlan.id,
          paymentMethod,
          transactionRef: transactionRef.trim() || `DEMO-${Date.now().toString().slice(-6)}`,
        });
      }
      if (res?.subscription) {
        dispatch(setCurrentSubscription(res.subscription));
      }
      toast.success(
        res?.isQueuedForFuture
          ? `${checkoutPlan.name} future dates ke liye schedule ho gaya!`
          : `Subscribed to ${checkoutPlan.name} successfully!`
      );
      setCheckoutPlan(null);
      setRzpOrderInfo(null);
      setTransactionRef('');
      loadSub();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  const sub = data?.subscription || currentUser?.subscription || {};
  const isExpired = sub.status === 'Expired' || sub.status === 'Suspended';

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Subscription &amp; License</h1>
          <p className="text-xs text-slate-500">
            Manage your business plan, 3-day free trial status, and subscription payment history
          </p>
        </div>
        <div className="flex gap-2">
          {!isExpired && (
            <Button size="sm" variant="secondary" onClick={() => navigate('/')}>
              Back to Dashboard
            </Button>
          )}
          {isExpired && (
            <Button
              size="sm"
              variant="danger"
              icon={LogOut}
              onClick={() => {
                dispatch(logout());
                navigate('/login');
              }}
            >
              Sign Out
            </Button>
          )}
        </div>
      </div>

      {/* Current License Card */}
      <div
        className={`p-5 rounded-2xl border shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${sub.isExempt
            ? 'bg-emerald-50 border-emerald-200'
            : isExpired
              ? 'bg-rose-50 border-rose-200'
              : sub.status === 'Trial'
                ? 'bg-amber-50 border-amber-200'
                : 'bg-indigo-50 border-indigo-200'
          }`}
      >
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-white shadow-2xs">
            {sub.isExempt ? (
              <ShieldCheck className="w-6 h-6 text-emerald-600" />
            ) : isExpired ? (
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            ) : sub.status === 'Trial' ? (
              <Clock className="w-6 h-6 text-amber-600" />
            ) : (
              <Crown className="w-6 h-6 text-indigo-600" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                {data?.tenant?.businessName || 'Your Business Account'}
              </h2>
              <Badge variant={sub.isExempt ? 'success' : isExpired ? 'danger' : sub.status === 'Trial' ? 'warning' : 'primary'}>
                {sub.isExempt ? 'Lifetime Free Client' : sub.status}
              </Badge>
            </div>
            <p className="text-xs text-slate-700 mt-1 font-medium">
              {sub.isExempt
                ? 'Founding Client Account — Lifetime Free access enabled by Software Owner. No subscription payment is ever required.'
                : sub.status === 'PendingTrial'
                  ? 'Your account is currently in Browse-Only mode. Start your 1-time 3-Day Free Trial or select a Subscription Plan below to unlock all actions.'
                  : sub.status === 'Trial'
                    ? `Your 3-Day Free Trial is active (${sub.daysLeft || 0} day(s) remaining). Upgrade anytime to avoid interruption.`
                    : sub.status === 'Active'
              ? `Active Plan: ${sub.planName} • ${sub.daysLeft} day(s) remaining (Max ${sub.capabilities?.maxShops || 2} Shops, ${sub.capabilities?.maxEmployees || 10} Staff).`
                : 'Your 3-Day Free Trial has already been used or expired. Choose a plan below to unlock billing, inventory, and reports.'}
            </p>
          </div>
        </div>
        {!sub.isExempt && sub.canStartTrial && !sub.hasUsedTrial && currentUser?.role === 'Admin' && (
          <Button onClick={() => setConfirmTrialOpen(true)} className="shrink-0">
            Start 3-Day Free Trial
          </Button>
        )}
      </div>

      {/* Plans Grid (hidden if Founding Exempt Client, or shown read-only for others) */}
      {!sub.isExempt && !loading && (
        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-3">Available Subscription Plans</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(data?.plans || []).map((plan) => (
              <div
                key={plan.id}
                className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between"
              >
                <div>
                  <h4 className="text-base font-bold text-slate-900">{plan.name}</h4>
                  <p className="text-2xl font-black text-indigo-600 mt-2">
                    {formatCurrency(plan.price)}
                    <span className="text-xs font-semibold text-slate-500"> / {plan.durationDays} days</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                  <div className="mt-4 space-y-1.5 text-xs text-slate-700">
                    {(plan.features || []).map((f, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <Button
                  className="w-full mt-5"
                  icon={CreditCard}
                  disabled={currentUser?.role !== 'Admin' || paying}
                  onClick={() => handleSelectPlanClick(plan)}
                >
                  {currentUser?.role === 'Admin'
                    ? sub?.status === 'Active'
                      ? `Extend / Queue • ${formatCurrency(plan.price)}`
                      : `Pay via Razorpay • ${formatCurrency(plan.price)}`
                    : 'Ask Admin to Upgrade'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Purchase & Trial History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Your Subscription &amp; Payment History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Plan</th>
                <th className="py-2.5 px-4">Payment Method</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">Validity</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.purchases || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    {sub.isExempt ? 'Founding Client Lifetime License — ₹0' : 'No subscription payments recorded yet.'}
                  </td>
                </tr>
              ) : (
                (data?.purchases || []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono">{formatDate(String(p.createdAt || p.startsAt).slice(0, 10))}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {p.planName}
                      {p.isScheduledFuture && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Upcoming / Future
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4"><Badge variant="primary">{p.paymentMethod}</Badge></td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{p.transactionRef || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {formatDate(String(p.startsAt).slice(0, 10))} → {formatDate(String(p.endsAt).slice(0, 10))}
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-emerald-700">{formatCurrency(p.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Plan Already Running — Future Date Schedule Warning Modal */}
      <Modal
        isOpen={Boolean(futureWarningPlan)}
        onClose={() => setFutureWarningPlan(null)}
        title="Active Plan Already Running"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFutureWarningPlan(null)}>
              Cancel
            </Button>
            <Button
              icon={CreditCard}
              onClick={() => {
                const target = futureWarningPlan;
                setFutureWarningPlan(null);
                if (target) launchPlanPayment(target);
              }}
            >
              Schedule for Future &amp; Pay
            </Button>
          </>
        }
      >
        {futureWarningPlan && (() => {
          const curEnd = sub?.subscriptionEndsAt ? new Date(sub.subscriptionEndsAt) : new Date();
          const nextEnd = new Date(curEnd.getTime() + (Number(futureWarningPlan.durationDays) || 30) * 86400000);
          return (
            <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-amber-950">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Aapke paas already ek active plan chal raha hai!</p>
                  <p className="mt-1">
                    Current Plan: <strong>{sub.planName}</strong> ({sub.daysLeft} days left, valid till{' '}
                    <strong>{formatDate(curEnd.toISOString().slice(0, 10))}</strong>).
                  </p>
                </div>
              </div>
              <p>
                Agar aap abhi <strong>{futureWarningPlan.name}</strong> ({formatCurrency(futureWarningPlan.price)}) purchase karte hain, to yeh aapke current plan ke khatam hone ke baad{' '}
                <strong>
                  {formatDate(curEnd.toISOString().slice(0, 10))} → {formatDate(nextEnd.toISOString().slice(0, 10))}
                </strong>{' '}
                (aage ki dates) ke liye add hoga.
              </p>
            </div>
          );
        })()}
      </Modal>

      {/* Razorpay Test Simulator / Checkout Modal */}
      <Modal
        isOpen={Boolean(checkoutPlan)}
        onClose={() => {
          setCheckoutPlan(null);
          setRzpOrderInfo(null);
        }}
        title={`Razorpay Test Checkout — ${checkoutPlan?.name}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setCheckoutPlan(null); setRzpOrderInfo(null); }}>Cancel</Button>
            <Button type="submit" form="sub-pay-form" disabled={paying} icon={CheckCircle}>
              {paying ? 'Verifying...' : `Complete Test Payment ${formatCurrency(checkoutPlan?.price || 0)}`}
            </Button>
          </>
        }
      >
        <form id="sub-pay-form" onSubmit={handleConfirmPurchase} className="space-y-3 text-xs">
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
            <div className="flex items-center justify-between">
              <p className="font-bold text-indigo-900">{checkoutPlan?.name}</p>
              <Badge variant="warning">Test Mode</Badge>
            </div>
            <p className="text-lg font-black text-indigo-700 mt-0.5">
              {formatCurrency(checkoutPlan?.price || 0)} for {checkoutPlan?.durationDays} days
            </p>
            {rzpOrderInfo?.schedule?.isQueuedForFuture && (
              <p className="text-[11px] font-semibold text-amber-800 mt-1">
                Scheduled Future Validity: {formatDate(String(rzpOrderInfo.schedule.startsAt).slice(0, 10))} → {formatDate(String(rzpOrderInfo.schedule.endsAt).slice(0, 10))}
              </p>
            )}
          </div>
          {!data?.razorpay?.configured && (
            <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-[11px] text-slate-700">
              Live Razorpay Test Popup kholne ke liye <code className="font-mono font-bold">backend/.env</code> me{' '}
              <code className="font-mono font-bold">RAZORPAY_KEY_ID</code> aur{' '}
              <code className="font-mono font-bold">RAZORPAY_KEY_SECRET</code> add karein. Tab tak aap Razorpay Test Sim se test kar sakte hain.
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold">
              {['Razorpay (Test Sim)', 'UPI', 'Card', 'NetBanking', 'Bank Transfer'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payment / UTR Reference</label>
            <input value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} placeholder="Auto-generated if blank" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono" />
          </div>
        </form>
      </Modal>

      {/* Confirmation Popup for 1-Time 3-Day Free Trial */}
      <Modal
        isOpen={confirmTrialOpen}
        onClose={() => setConfirmTrialOpen(false)}
        title="Confirm 3-Day Free Trial"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmTrialOpen(false)} disabled={startingTrial}>
              Cancel
            </Button>
            <Button onClick={handleConfirmTrial} disabled={startingTrial} icon={CheckCircle}>
              {startingTrial ? 'Starting Trial...' : 'Yes, Start 3-Day Free Trial'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
            <p className="font-bold">Important Trial Rule:</p>
            <p className="mt-1">
              3-Day Free Trial sirf <strong>1 baar</strong> hi activate ho sakta hai. Activate hone par aapko 3 din ke liye sabhi Pro features milenge.
            </p>
          </div>
          <p>Kya aap abhi apna 3-Day Free Trial start karna chahte hain?</p>
        </div>
      </Modal>
    </div>
  );
};
