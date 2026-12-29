import React, { useState, useEffect } from 'react';
import {
  Mail,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
  RotateCcw,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { toast } from 'sonner';

/**
 * Dual-stage Free Password Security Modal:
 * - Profile ('change'): Verifies Current Password first (max 3 attempts -> auto-switches to Email OTP, max 3/day).
 * - Login ('forgot'): Direct Registered Email OTP verification (max 3/day).
 */
export const OtpPasswordResetModal = ({
  isOpen,
  onClose,
  initialEmail = '',
  mode = 'forgot', // 'forgot' | 'change'
  onSuccess,
}) => {
  // Phases: 'current_pwd' | 'email_send' | 'email_verify' | 'new_pwd'
  const [phase, setPhase] = useState(mode === 'change' ? 'current_pwd' : 'email_send');
  const [currentPassword, setCurrentPassword] = useState('');
  const [remainingCurrentAttempts, setRemainingCurrentAttempts] = useState(3);
  const [lockedToEmailOtp, setLockedToEmailOtp] = useState(false);

  const [email, setEmail] = useState(initialEmail);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [dailyOtpRemaining, setDailyOtpRemaining] = useState(3);
  const [otpInput, setOtpInput] = useState('');

  const [resetToken, setResetToken] = useState('');
  const [verifiedAccount, setVerifiedAccount] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [inlineError, setInlineError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setEmail(initialEmail || '');
    setMaskedEmail('');
    setOtpInput('');
    setResetToken('');
    setVerifiedAccount(null);
    setNewPassword('');
    setConfirmPassword('');
    setShowPass(false);
    setInlineError('');

    if (mode === 'change') {
      setPhase('current_pwd');
      apiRequest('/auth/password-security-status')
        .then((sec) => {
          setRemainingCurrentAttempts(sec.remainingCurrentAttempts ?? 3);
          setLockedToEmailOtp(Boolean(sec.lockedToEmailOtp));
          setDailyOtpRemaining(sec.dailyEmailOtpRemaining ?? 3);
          if (sec.maskedEmail) setMaskedEmail(sec.maskedEmail);
          if (sec.registeredEmail && !initialEmail) setEmail(sec.registeredEmail);
          if (sec.lockedToEmailOtp) {
            setPhase('email_send');
          }
        })
        .catch(() => {
          setRemainingCurrentAttempts(3);
          setLockedToEmailOtp(false);
        });
    } else {
      setPhase('email_send');
      setDailyOtpRemaining(3);
    }
  }, [isOpen, initialEmail, mode]);

  const handleVerifyCurrentPassword = async (e) => {
    e?.preventDefault();
    setInlineError('');
    if (!currentPassword) {
      toast.error('Please enter your current password.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await apiRequest('/auth/verify-current-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword }),
      });
      setResetToken(res.resetToken);
      setRemainingCurrentAttempts(3);
      setLockedToEmailOtp(false);
      setPhase('new_pwd');
      toast.success('Current password verified! Enter your new password.');
    } catch (err) {
      const rem = err.data?.remainingAttempts;
      if (typeof rem === 'number') setRemainingCurrentAttempts(rem);
      if (err.data?.maskedEmail) setMaskedEmail(err.data.maskedEmail);
      if (typeof err.data?.dailyEmailOtpRemaining === 'number') {
        setDailyOtpRemaining(err.data.dailyEmailOtpRemaining);
      }

      if (err.data?.lockedToEmailOtp) {
        setLockedToEmailOtp(true);
        setPhase('email_send');
        setInlineError('3 wrong attempts completed! Now verify via Email OTP.');
        toast.error('3 wrong current password attempts! Switched to Email OTP verification.');
      } else {
        setInlineError(err.message || 'Current password is incorrect.');
        toast.error(err.message || 'Current password is incorrect.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendEmailOtp = async (e) => {
    e?.preventDefault();
    setInlineError('');
    const cleanEmail = (email || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      toast.error('Please enter your valid registered email address.');
      return;
    }

    setIsBusy(true);
    try {
      const data = await apiRequest('/auth/request-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      setMaskedEmail(data.maskedEmail || cleanEmail);
      if (typeof data.remainingToday === 'number') setDailyOtpRemaining(data.remainingToday);
      setOtpInput('');
      setPhase('email_verify');
      toast.success(`Email OTP sent to ${data.maskedEmail}! (${data.remainingToday}/3 remaining today)`);
    } catch (err) {
      if (typeof err.data?.remainingToday === 'number') setDailyOtpRemaining(err.data.remainingToday);
      setInlineError(err.message || 'Could not send Email OTP.');
      toast.error(err.message || 'Could not send Email OTP.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyEmailOtp = async (e) => {
    e?.preventDefault();
    setInlineError('');
    const cleanOtp = otpInput.trim();
    if (cleanOtp.length !== 6) {
      toast.error('Please enter the 6-digit Email OTP.');
      return;
    }

    setIsBusy(true);
    try {
      const data = await apiRequest('/auth/verify-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), otp: cleanOtp }),
      });
      setResetToken(data.resetToken);
      setVerifiedAccount({ name: data.name, username: data.username });
      setPhase('new_pwd');
      toast.success('Email OTP verified! Set your new password.');
    } catch (err) {
      setInlineError(err.message || 'Invalid or expired Email OTP.');
      toast.error(err.message || 'Invalid or expired Email OTP.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveNewPassword = async (e) => {
    e?.preventDefault();
    setInlineError('');
    if (newPassword.trim().length < 4) {
      toast.error('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setIsBusy(true);
    try {
      const endpoint = mode === 'change' ? '/auth/change-password' : '/auth/reset-by-email';
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          resetToken,
          newPassword: newPassword.trim(),
        }),
      });
      toast.success('Password updated successfully!');
      onSuccess?.({
        username: data?.username || verifiedAccount?.username || '',
        email: email.trim(),
      });
      onClose();
    } catch (err) {
      setInlineError(err.message || 'Password update failed.');
      toast.error(err.message || 'Password update failed.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'change' ? 'Change Password' : 'Reset Password via Email OTP'}
      subtitle={
        mode === 'change'
          ? 'Verify Current Password first (3 wrong tries switches to free Email OTP)'
          : 'Verify your registered email via 6-digit OTP (Max 3 OTPs per day)'
      }
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {phase === 'current_pwd' && (
            <Button icon={ArrowRight} onClick={handleVerifyCurrentPassword} disabled={isBusy}>
              {isBusy ? 'Verifying...' : 'Verify Current Password'}
            </Button>
          )}
          {phase === 'email_send' && (
            <Button icon={Mail} onClick={handleSendEmailOtp} disabled={isBusy || dailyOtpRemaining <= 0}>
              {isBusy ? 'Sending OTP...' : 'Send Email OTP'}
            </Button>
          )}
          {phase === 'email_verify' && (
            <Button icon={ShieldCheck} onClick={handleVerifyEmailOtp} disabled={isBusy}>
              {isBusy ? 'Verifying...' : 'Verify OTP'}
            </Button>
          )}
          {phase === 'new_pwd' && (
            <Button icon={KeyRound} onClick={handleSaveNewPassword} disabled={isBusy}>
              {isBusy ? 'Saving...' : 'Update Password'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {inlineError && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 font-semibold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{inlineError}</span>
          </div>
        )}

        {/* PHASE 1 (Profile only): Current Password Check */}
        {phase === 'current_pwd' && (
          <form onSubmit={handleVerifyCurrentPassword} className="space-y-3">
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="font-semibold text-slate-700">Step 1: Enter Current Password</span>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  remainingCurrentAttempts <= 1
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {remainingCurrentAttempts} / 3 attempts left
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  placeholder="Enter your current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-9 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-between items-center pt-1 text-[11px]">
              <span className="text-slate-500">New password unlocks after matching.</span>
              <button
                type="button"
                onClick={() => {
                  setInlineError('');
                  setPhase('email_send');
                }}
                className="font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Use Email OTP instead
              </button>
            </div>
          </form>
        )}

        {/* PHASE 2A: Email OTP Send (after 3 wrong tries OR Forgot Password) */}
        {phase === 'email_send' && (
          <form onSubmit={handleSendEmailOtp} className="space-y-3">
            {lockedToEmailOtp && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 font-semibold">
                Current password attempts locked after 3 failed tries. Verify via Email OTP below.
              </div>
            )}

            <div className="flex items-center justify-between p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-lg">
              <span className="font-semibold text-indigo-900">Free Email OTP Verification</span>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  dailyOtpRemaining <= 0
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {dailyOtpRemaining} / 3 left today
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registered Email Address *</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  readOnly={mode === 'change' && Boolean(initialEmail)}
                  placeholder="Enter your registered email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-none focus:border-indigo-500 read-only:bg-slate-100 read-only:text-slate-600"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                A 6-digit OTP will be sent to your registered email (limit: max 3 OTPs per day).
              </p>
            </div>
          </form>
        )}

        {/* PHASE 2B: Verify 6-Digit Email OTP */}
        {phase === 'email_verify' && (
          <form onSubmit={handleVerifyEmailOtp} className="space-y-3">
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl space-y-1">
              <p className="font-bold text-indigo-900">OTP Sent to {maskedEmail}</p>
              <p className="text-[11px] text-indigo-700">
                Check your email inbox (or Spam folder) for the 6-digit code. ({dailyOtpRemaining}/3 left today)
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Enter 6-Digit Email OTP *</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="Enter 6-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-center text-base font-black tracking-[0.4em] text-slate-900 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setPhase('email_send')}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={isBusy || dailyOtpRemaining <= 0}
                onClick={handleSendEmailOtp}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Resend OTP ({dailyOtpRemaining} left)
              </button>
            </div>
          </form>
        )}

        {/* PHASE 3: Set New Password (Unlocked ONLY after Current Pwd OR Email OTP verified) */}
        {phase === 'new_pwd' && (
          <form onSubmit={handleSaveNewPassword} className="space-y-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Verified! Set your new password
                {verifiedAccount?.username ? ` for @${verifiedAccount.username}` : ''}.
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Password *</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  placeholder="Minimum 4 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-2 pr-9 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Confirm New Password *</label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
