import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, CreditCard, Lock, AlertTriangle, CheckCircle, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectCurrentUser, setCurrentSubscription } from '../../features/auth/authSlice';
import { apiStartFreeTrial } from '../../services/api';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';

export const SubscriptionGateModal = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const currentUser = useAppSelector(selectCurrentUser);

  const [isOpen, setIsOpen] = useState(false);
  const [confirmTrialStep, setConfirmTrialStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gateDetail, setGateDetail] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      setGateDetail(e.detail || {});
      setConfirmTrialStep(false);
      setIsOpen(true);
    };
    window.addEventListener('vyaparix:subscription-gate', handler);
    return () => window.removeEventListener('vyaparix:subscription-gate', handler);
  }, []);

  const sub = gateDetail?.subscription || currentUser?.subscription || {};
  const isPlanFeatureLock =
    gateDetail?.code === 'PLAN_FEATURE_LOCKED' || gateDetail?.code === 'PLAN_LIMIT_REACHED';
  const canStartTrial = !isPlanFeatureLock && Boolean(sub.canStartTrial) && !Boolean(sub.hasUsedTrial);
  const isAdmin = currentUser?.role === 'Admin';

  const handleConfirmTrial = async () => {
    setBusy(true);
    try {
      const res = await apiStartFreeTrial();
      if (res?.subscription) {
        dispatch(setCurrentSubscription(res.subscription));
      }
      toast.success('3-Day Free Trial activated! All features unlocked.');
      setConfirmTrialStep(false);
      setIsOpen(false);
    } catch (err) {
      toast.error(err.message || 'Could not start free trial.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoToPlans = () => {
    setConfirmTrialStep(false);
    setIsOpen(false);
    navigate('/subscription');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setConfirmTrialStep(false);
        setIsOpen(false);
      }}
      title={
        confirmTrialStep
          ? 'Confirm 3-Day Free Trial'
          : isPlanFeatureLock
          ? 'Upgrade Plan Required'
          : canStartTrial
          ? 'Activate Your Business Account'
          : 'Subscription Required'
      }
      size="md"
    >
      {confirmTrialStep ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1.5 leading-relaxed">
              <p className="font-bold text-sm">Start Your 3-Day Free Trial Now?</p>
              <p>
                Aapko <strong>3 full days</strong> ke liye sabhi Pro features (Billing, Barcodes, Multi-Shop Stock Transfer, Repairing Desk, Reports) bilkul free milenge.
              </p>
              <p className="font-semibold text-amber-800">
                Note: Free trial ek account / email / mobile number par sirf <strong>1 baar</strong> hi activate hota hai. 3 din ke baad continue karne ke liye plan purchase karna hoga.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setConfirmTrialStep(false)} disabled={busy}>
              Back
            </Button>
            <Button onClick={handleConfirmTrial} disabled={busy} icon={CheckCircle}>
              {busy ? 'Activating Trial...' : 'Yes, Start 3-Day Free Trial'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-start gap-3">
            <Lock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 space-y-1 leading-relaxed">
              <p className="font-bold text-slate-900 text-sm">
                {isPlanFeatureLock
                  ? 'Feature Locked in Current Plan'
                  : canStartTrial
                  ? 'Browse-Only Mode Active'
                  : '3-Day Free Trial Already Used / Expired'}
              </p>
              <p>
                {gateDetail?.message ||
                  (canStartTrial
                    ? 'Aap sabhi pages aur sidebar options dekh sakte hain, lekin bill banane, item add karne ya koi bhi task perform karne ke liye pehle 3-Day Free Trial start karein ya Plan purchase karein.'
                    : 'Aap apna 1-time 3-Day Free Trial use kar chuke hain. Tasks perform karne ke liye subscription plan kharidein.')}
              </p>
            </div>
          </div>

          {!isAdmin && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
              Sirf Shop Owner (Admin) hi Free Trial ya Subscription Plan activate kar sakte hain.
            </p>
          )}

          <div className={`grid gap-3 ${canStartTrial ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {canStartTrial && (
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => setConfirmTrialStep(true)}
                className="p-4 rounded-xl border-2 border-indigo-500 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-left transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2 text-indigo-700 font-extrabold text-sm">
                  <Sparkles className="w-4 h-4" />
                  <span>Start Your 3-Day Free Trial</span>
                </div>
                <p className="text-[11px] text-indigo-900/80 mt-1">
                  3 din ke liye sabhi Pro features free try karein (1-time only)
                </p>
              </button>
            )}

            <button
              type="button"
              onClick={handleGoToPlans}
              className="p-4 rounded-xl border-2 border-emerald-500 bg-emerald-50 hover:bg-emerald-100 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-emerald-800 font-extrabold text-sm">
                <span className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4" /> Buy Plan
                </span>
                <ArrowRight className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-emerald-900/80 mt-1">
                Plans &amp; features compare karein aur instant activate karein
              </p>
            </button>
          </div>

          <div className="flex justify-end pt-1">
            <Button variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              Continue Browsing
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
