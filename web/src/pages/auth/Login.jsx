import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Smartphone,
  Eye,
  EyeOff,
  Lock,
  User,
  ArrowRight,
  Store,
  Crown,
  Mail,
  CheckCircle,
  ArrowLeft,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { switchUser } from '../../features/auth/authSlice';
import { setActiveShop } from '../../features/shops/shopSlice';
import { selectSettings } from '../../features/settings/settingsSlice';
import { isRepairOnlyUser } from '../../utils/permissionUtils';
import { apiFetchBootstrap, apiLogin, apiRegisterShop, apiRequestSignupOtp, setAuthToken } from '../../services/api';
import { OtpPasswordResetModal } from '../../components/auth/OtpPasswordResetModal';
import { toast } from 'sonner';

export const Login = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectSettings);

  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // New Shop Owner Sign Up + Email OTP State
  const [regForm, setRegForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    city: '',
    shopName: '',
    username: '',
    password: '',
  });
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [signupMaskedEmail, setSignupMaskedEmail] = useState('');
  const [signupOtp, setSignupOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);

  // OTP-verified Forgot Password Modal
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const completeSessionLogin = async (res) => {
    setAuthToken(res.token);
    dispatch({ type: 'CLEAR_TENANT_WORKSPACE' });
    dispatch(switchUser({ ...res.user, subscription: res.subscription || res.user?.subscription }));

    /* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
    if (res.user.role === 'SuperAdmin') {
      toast.success('Welcome Software Owner (Super Admin)!');
      navigate('/super-admin');
      return;
    }
    */

    const defaultShop = res.user.assignedShopId || res.shops?.[0]?.id || '';
    // Seed immediate tenant shops cleanly before bootstrap completes
    if (res.shops) {
      dispatch({
        type: 'HYDRATE_FROM_BACKEND',
        payload: {
          shops: res.shops,
          customers: [],
          suppliers: [],
          items: [],
          categories: [],
          units: [],
          invoices: [],
          salesOrders: [],
          salesReturns: [],
          deliveryChallans: [],
          purchaseBills: [],
          purchaseOrders: [],
          payments: [],
          expenses: [],
          stockTransfers: [],
          stockAdjustments: [],
          cashAdjustments: [],
          employees: [],
          repairs: [],
          repairCustomers: [],
          activities: [],
        },
      });
    }

    const bootstrapScope = res.user.role === 'Staff' ? defaultShop : 'all';
    // [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE] Removed subscription?.canBrowseApp gate
    try {
      const snapshot = await apiFetchBootstrap(bootstrapScope);
      dispatch({ type: 'HYDRATE_FROM_BACKEND', payload: snapshot });
    } catch (err) {
      toast.error(err.message || 'Could not load shop workspace from server.');
    }

    if (defaultShop) {
      dispatch(setActiveShop(defaultShop));
    }

    toast.success(`Welcome, ${res.user.name}!`);
    navigate(isRepairOnlyUser(res.user, {}) ? '/repairing' : '/');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Please enter your Login ID / Mobile and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiLogin(username.trim(), password);
      await completeSessionLogin(res);
    } catch (err) {
      const msg = err.status
        ? err.message || 'Invalid login credentials.'
        : 'Cannot reach backend server (http://localhost:5000). Please start backend first.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestSignupOtp = async () => {
    setError('');
    if (!regForm.businessName.trim() || !regForm.ownerName.trim() || !regForm.mobile.trim() || !regForm.email.trim() || !regForm.username.trim() || !regForm.password) {
      setError('Please fill Business Name, Owner Name, Mobile, Email, Username, and Password first.');
      return;
    }
    if (regForm.password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await apiRequestSignupOtp(regForm);
      setSignupOtpSent(true);
      setSignupMaskedEmail(res?.maskedEmail || regForm.email);
      setSignupOtp('');
      toast.success(`6-digit OTP sent to ${res?.maskedEmail || regForm.email}!`);
    } catch (err) {
      const msg = err.message || 'Failed to send Email OTP.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!signupOtpSent) {
      await handleRequestSignupOtp();
      return;
    }
    if (signupOtp.trim().length !== 6) {
      setError('Please enter the 6-digit Email OTP received in your inbox.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRegisterShop({ ...regForm, otp: signupOtp.trim() });
      toast.success('Email verified! Welcome to your Dashboard.');
      await completeSessionLogin(res);
    } catch (err) {
      const msg = err.message || 'Registration failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="relative max-w-md w-full mx-auto">
        {/* Dynamic Brand Header */}
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white shadow-xl shadow-indigo-500/30 ring-4 ring-indigo-500/20 mb-3 overflow-hidden">
            {settings?.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.appName || 'Logo'}
                className="w-full h-full object-contain bg-white p-1"
              />
            ) : (
              <Smartphone className="w-8 h-8 text-white" />
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center justify-center gap-2">
            {settings?.appName || 'Vyaparix'}{' '}
            <span className="text-indigo-400 font-extrabold text-xl sm:text-2xl">
              {settings?.appBadge || 'ERP'}
            </span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-300 font-medium">
            {settings?.appSubtitle || 'Multi-Shop Business ERP • Wholesale, Retail & Repairing'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/80 p-6 sm:p-7 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold">
              {error}
            </div>
          )}

          {authMode === 'login' ? (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">Sign In</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shop Owners, Staff, or Software Owner (Super Admin)
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Login ID / Email / Mobile
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter username or mobile number"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 flex-wrap gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 font-medium">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Keep me signed in</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(true)}
                    className="font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    Forgot / Reset Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full mt-2 py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
                >
                  <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Quick Access Helper for Single-Owner Presentation */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                  Quick Access (Admin)
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('admin');
                      setPassword('Admin@2026');
                    }}
                    className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-left cursor-pointer flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                      <Store className="w-3.5 h-3.5" /> Shop Owner / Admin
                    </div>
                    <p className="text-[10px] text-emerald-700 font-mono">admin</p>
                  </button>
                  {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('superadmin');
                      setPassword('super123');
                    }}
                    className="p-2 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-800">
                      <Crown className="w-3 h-3 text-amber-500" /> Software Owner
                    </div>
                    <p className="text-[10px] text-indigo-700 font-mono">superadmin / super123</p>
                  </button>
                  */}
                </div>
              </div>

              {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
              <div className="pt-2 border-t border-slate-100 text-center">
                <span className="text-xs text-slate-600">If you are a new shop owner? </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setError('');
                    setSignupOtpSent(false);
                    setSignupOtp('');
                  }}
                  className="text-xs font-extrabold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  Sign Up →
                </button>
              </div>
              */}
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 tracking-tight">New Shop Sign Up</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter your shop details &amp; verify via Email OTP
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer shrink-0 pt-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                </button>
              </div>

              <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Business / Shop Name *</label>
                    <input
                      required
                      value={regForm.businessName}
                      onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })}
                      placeholder="e.g. Laxmi Mobile & Repair Hub"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Owner Name *</label>
                    <input
                      required
                      value={regForm.ownerName}
                      onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                      placeholder="Your full name"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Mobile *</label>
                    <input
                      required
                      value={regForm.mobile}
                      onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                      placeholder="10-digit mobile"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Email Address * (OTP Verification)</label>
                    <input
                      required
                      type="email"
                      value={regForm.email}
                      onChange={(e) => {
                        setRegForm({ ...regForm, email: e.target.value });
                        setSignupOtpSent(false);
                      }}
                      placeholder="shop@email.com"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">City</label>
                    <input
                      value={regForm.city}
                      onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                      placeholder="Mumbai / Pune"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Login Username *</label>
                    <input
                      required
                      value={regForm.username}
                      onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                      placeholder="e.g. laxmishop"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Password *</label>
                    <input
                      required
                      type="password"
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      placeholder="Min 4 chars"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                </div>

                {/* Step 1: Verify with Email OTP Button */}
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={handleRequestSignupOtp}
                  className={`w-full py-2.5 px-4 font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-xs cursor-pointer ${
                    signupOtpSent
                      ? 'bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20'
                  }`}
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {sendingOtp
                      ? 'Sending Email OTP...'
                      : signupOtpSent
                      ? `OTP Sent to ${signupMaskedEmail} (Click to Resend)`
                      : 'Verify with Email OTP'}
                  </span>
                </button>

                {/* Step 2: Enter OTP input shown right below Verify button */}
                {signupOtpSent && (
                  <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5">
                    <div>
                      <label className="block font-bold text-indigo-950 mb-1">
                        Enter 6-Digit Email OTP *
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        required
                        value={signupOtp}
                        onChange={(e) => setSignupOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 6-digit OTP"
                        className="w-full p-2.5 bg-white border border-indigo-300 rounded-xl text-center font-mono text-base tracking-[0.35em] font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSubmitting || signupOtp.length !== 6}
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>{isSubmitting ? 'Verifying & Creating Account...' : 'Verify OTP & Sign Up'}</span>
                    </button>
                  </div>
                )}

                <p className="text-[11px] text-center text-slate-500">
                  Email OTP verification active (WhatsApp OTP verification coming soon).
                </p>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Free Email OTP Password Reset Modal */}
      <OtpPasswordResetModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        mode="forgot"
        onSuccess={({ username: uName, email: em }) => {
          setUsername(uName || em || '');
          setPassword('');
        }}
      />
    </div>
  );
};
