import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crown,
  Users,
  CreditCard,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Plus,
  LogOut,
  Search,
  RefreshCw,
  CheckCircle,
  Ban,
  CalendarPlus,
  Receipt,
  Building2,
  Edit,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { logout, selectCurrentUser } from '../../features/auth/authSlice';
import { selectSettings } from '../../features/settings/settingsSlice';
import {
  apiFetchSuperAdminOverview,
  apiCreateSaasPlan,
  apiUpdateSaasPlan,
  apiCreateTenantByAdmin,
  apiUpdateTenantStatus,
  apiRecordManualPurchase,
} from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';

const STATUS_BADGE = {
  Exempt: 'success',
  Active: 'primary',
  Trial: 'warning',
  Expired: 'danger',
  Suspended: 'danger',
};

export const SuperAdminDashboard = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const currentUser = useAppSelector(selectCurrentUser);
  const settings = useAppSelector(selectSettings);

  const [tab, setTab] = useState('tenants'); // 'tenants' | 'purchases' | 'plans'
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState({
    stats: {
      totalTenants: 0,
      activeTrials: 0,
      paidActive: 0,
      exemptCount: 0,
      expiredCount: 0,
      totalRevenue: 0,
      totalPaidTransactions: 0,
      paymentMethodBreakdown: {},
    },
    plans: [],
    tenants: [],
    purchases: [],
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add Shop Owner Modal
  const [addTenantOpen, setAddTenantOpen] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    city: '',
    shopName: '',
    username: '',
    password: '',
    mode: 'trial',
    planId: 'plan-monthly',
    paymentMethod: 'UPI',
    transactionRef: '',
    notes: '',
  });

  // Record Manual Purchase Modal
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({
    tenantId: '',
    planId: 'plan-monthly',
    amount: '',
    paymentMethod: 'UPI',
    transactionRef: '',
    buyerName: '',
    buyerMobile: '',
    notes: '',
  });

  // Add / Edit Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState({
    name: '',
    durationDays: '30',
    price: '499',
    maxShops: '2',
    maxEmployees: '10',
    description: '',
    featuresText: '',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetchSuperAdminOverview();
      if (data) setOverview(data);
    } catch (err) {
      toast.error(err.message || 'Could not load SaaS overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    try {
      await apiCreateTenantByAdmin(tenantForm);
      toast.success('Shop Owner account created!');
      setAddTenantOpen(false);
      setTenantForm({
        businessName: '',
        ownerName: '',
        mobile: '',
        email: '',
        city: '',
        shopName: '',
        username: '',
        password: '',
        mode: 'trial',
        planId: overview.plans[0]?.id || 'plan-monthly',
        paymentMethod: 'UPI',
        transactionRef: '',
        notes: '',
      });
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExtendTrial = async (t, days = 3) => {
    try {
      await apiUpdateTenantStatus(t.id, { extendTrialDays: days });
      toast.success(`Extended trial by +${days} days for ${t.businessName}`);
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleSuspend = async (t) => {
    const next = t.subscriptionStatus === 'Suspended' ? 'Active' : 'Suspended';
    try {
      await apiUpdateTenantStatus(t.id, { subscriptionStatus: next });
      toast.success(`Account status set to ${next}`);
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openRecordPurchase = (tenant = null) => {
    const firstPlan = overview.plans[0];
    setPurchaseForm({
      tenantId: tenant?.id || overview.tenants.find((t) => !t.isExempt)?.id || overview.tenants[0]?.id || '',
      planId: firstPlan?.id || 'plan-monthly',
      amount: firstPlan ? String(firstPlan.price) : '',
      paymentMethod: 'UPI',
      transactionRef: '',
      buyerName: tenant?.ownerName || '',
      buyerMobile: tenant?.mobile || '',
      notes: '',
    });
    setPurchaseModalOpen(true);
  };

  const handleRecordPurchase = async (e) => {
    e.preventDefault();
    try {
      await apiRecordManualPurchase(purchaseForm);
      toast.success('Subscription payment recorded & plan activated!');
      setPurchaseModalOpen(false);
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openPlanModal = (plan = null) => {
    if (plan) {
      setEditingPlanId(plan.id);
      setPlanForm({
        name: plan.name,
        durationDays: String(plan.durationDays),
        price: String(plan.price),
        maxShops: String(plan.maxShops),
        maxEmployees: String(plan.maxEmployees),
        description: plan.description || '',
        featuresText: (plan.features || []).join('\n'),
      });
    } else {
      setEditingPlanId(null);
      setPlanForm({
        name: '',
        durationDays: '30',
        price: '499',
        maxShops: '2',
        maxEmployees: '10',
        description: '',
        featuresText: 'Multi-Branch Support\nGlobal Barcode Billing\nRepairing & Inventory',
      });
    }
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    const payload = {
      name: planForm.name.trim(),
      durationDays: Number(planForm.durationDays) || 30,
      price: Number(planForm.price) || 0,
      maxShops: Number(planForm.maxShops) || 2,
      maxEmployees: Number(planForm.maxEmployees) || 10,
      description: planForm.description.trim(),
      features: planForm.featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      if (editingPlanId) {
        await apiUpdateSaasPlan(editingPlanId, payload);
        toast.success('Plan updated!');
      } else {
        await apiCreateSaasPlan(payload);
        toast.success('New subscription plan created!');
      }
      setPlanModalOpen(false);
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleTogglePlanActive = async (plan) => {
    try {
      await apiUpdateSaasPlan(plan.id, { isActive: !plan.isActive });
      toast.success(plan.isActive ? 'Plan hidden from checkout' : 'Plan activated');
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const filteredTenants = overview.tenants.filter((t) => {
    const matchStatus = statusFilter === 'All' || t.subscriptionStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (t.businessName || '').toLowerCase().includes(q) ||
      (t.ownerName || '').toLowerCase().includes(q) ||
      (t.mobile || '').includes(q) ||
      (t.city || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const filteredPurchases = overview.purchases.filter((p) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      (p.businessName || '').toLowerCase().includes(q) ||
      (p.buyerName || '').toLowerCase().includes(q) ||
      (p.planName || '').toLowerCase().includes(q) ||
      (p.paymentMethod || '').toLowerCase().includes(q) ||
      (p.transactionRef || '').toLowerCase().includes(q)
    );
  });

  const { stats } = overview;

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      {/* Top SaaS Owner Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 sm:px-8 h-16 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
            <Crown className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-base tracking-tight">{settings?.appName || 'Vyaparix'} SaaS Control</span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30">
                Software Owner
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Logged in as {currentUser?.name} • Multi-Shop Owner &amp; Subscription Console
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadOverview} disabled={loading}>
            Refresh
          </Button>
          <Button size="sm" variant="danger" icon={LogOut} onClick={handleLogout}>
            Sign Out
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Overview KPI Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <p className="text-[11px] font-semibold text-slate-500">Total Shop Owners</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalTenants}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/40 shadow-2xs">
            <p className="text-[11px] font-semibold text-amber-700">3-Day Free Trials</p>
            <p className="text-2xl font-black text-amber-700 mt-1">{stats.activeTrials}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 shadow-2xs">
            <p className="text-[11px] font-semibold text-indigo-700">Paid Active</p>
            <p className="text-2xl font-black text-indigo-700 mt-1">{stats.paidActive}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 shadow-2xs">
            <p className="text-[11px] font-semibold text-emerald-700">Free / Exempt Clients</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">{stats.exemptCount}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/40 shadow-2xs">
            <p className="text-[11px] font-semibold text-rose-700">Expired / Suspended</p>
            <p className="text-2xl font-black text-rose-700 mt-1">{stats.expiredCount}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-900 bg-slate-900 text-white shadow-sm">
            <p className="text-[11px] font-semibold text-slate-300">Subscription Revenue</p>
            <p className="text-2xl font-black text-emerald-400 mt-1">{formatCurrency(stats.totalRevenue)}</p>
          </div>
        </div>

        {/* Payment Method Breakdown Strip */}
        {Object.keys(stats.paymentMethodBreakdown || {}).length > 0 && (
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-indigo-600" /> Collection by Payment Method:
            </span>
            {Object.entries(stats.paymentMethodBreakdown).map(([method, amt]) => (
              <span
                key={method}
                className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 font-bold text-slate-800"
              >
                {method}: <span className="text-indigo-700">{formatCurrency(amt)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Navigation Tabs + Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'tenants', label: `Shop Owners (${overview.tenants.length})`, icon: Users },
              { id: 'purchases', label: `Subscription Purchases (${overview.purchases.length})`, icon: Receipt },
              { id: 'plans', label: `Manage Plans (${overview.plans.length})`, icon: Crown },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={Receipt} onClick={() => openRecordPurchase(null)}>
              Record Subscription Payment
            </Button>
            {tab === 'plans' ? (
              <Button size="sm" icon={Plus} onClick={() => openPlanModal(null)}>
                Add Subscription Plan
              </Button>
            ) : (
              <Button size="sm" icon={Plus} onClick={() => setAddTenantOpen(true)}>
                Onboard Shop Owner
              </Button>
            )}
          </div>
        </div>

        {/* Search Bar for Tenants & Purchases */}
        {tab !== 'plans' && (
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white p-3.5 rounded-xl border border-slate-200">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'tenants'
                    ? 'Search business, owner name, mobile or city...'
                    : 'Search buyer, business, plan, payment method or UTR...'
                }
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            {tab === 'tenants' && (
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Exempt', 'Trial', 'Active', 'Expired', 'Suspended'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      statusFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: TENANTS / SHOP OWNERS */}
        {tab === 'tenants' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Shop Owner Business</th>
                    <th className="py-3 px-4">Owner &amp; Contact</th>
                    <th className="py-3 px-4">Status &amp; Plan</th>
                    <th className="py-3 px-4 text-center">Branches / Staff</th>
                    <th className="py-3 px-4 text-right">Total Paid</th>
                    <th className="py-3 px-4 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTenants.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span className="font-bold text-slate-900">{t.businessName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{t.city || '—'}</p>
                        {t.id === 'tenant-1' && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Founding Client — Always Subscription-Free
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-800">{t.ownerName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{t.mobile || '—'}</p>
                        <p className="text-[11px] text-slate-400">{t.email || ''}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={STATUS_BADGE[t.subscriptionStatus] || 'neutral'}>
                          {t.isExempt ? 'Lifetime Free (Exempt)' : t.subscriptionStatus}
                        </Badge>
                        <p className="text-[11px] font-semibold text-slate-700 mt-1">{t.planName}</p>
                        {!t.isExempt && t.daysLeft !== null && (
                          <p className="text-[10px] text-slate-500">
                            {t.daysLeft > 0 ? `${t.daysLeft} day(s) remaining` : 'Expired'}
                            {t.subscriptionEndsAt
                              ? ` • Ends ${formatDate(String(t.subscriptionEndsAt).slice(0, 10))}`
                              : t.trialEndsAt
                              ? ` • Trial ends ${formatDate(String(t.trialEndsAt).slice(0, 10))}`
                              : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="font-bold text-slate-800">{t.shopCount} Shops</span>
                        <p className="text-[10px] text-slate-500">{t.employeeCount} Users</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-emerald-700">
                        {formatCurrency(t.totalSpent)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {t.isExempt ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                              <ShieldCheck className="w-3.5 h-3.5" /> Founding Client (Free)
                            </span>
                          ) : (
                            <>
                              <Button
                                size="xs"
                                variant="secondary"
                                icon={CalendarPlus}
                                onClick={() => handleExtendTrial(t, 3)}
                              >
                                +3d Trial
                              </Button>
                              <Button
                                size="xs"
                                icon={Receipt}
                                onClick={() => openRecordPurchase(t)}
                              >
                                Add Payment
                              </Button>
                              <Button
                                size="xs"
                                variant="danger"
                                icon={t.subscriptionStatus === 'Suspended' ? CheckCircle : Ban}
                                onClick={() => handleToggleSuspend(t)}
                              >
                                {t.subscriptionStatus === 'Suspended' ? 'Reactivate' : 'Suspend'}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: SUBSCRIPTION PURCHASES LEDGER */}
        {tab === 'purchases' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Purchase Date</th>
                    <th className="py-3 px-4">Buyer / Shop Owner</th>
                    <th className="py-3 px-4">Plan Purchased</th>
                    <th className="py-3 px-4">Payment Method &amp; Ref</th>
                    <th className="py-3 px-4">Validity Period</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No subscription purchase records found.
                      </td>
                    </tr>
                  ) : (
                    filteredPurchases.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-700">
                            {formatDate(String(p.createdAt || p.startsAt).slice(0, 10))}
                          </span>
                          <p className="text-[10px] text-slate-400 font-mono">{p.id}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{p.buyerName}</p>
                          <p className="text-[11px] text-indigo-700 font-semibold">{p.businessName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{p.buyerMobile || '—'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="primary">{p.planName}</Badge>
                          <p className="text-[10px] text-slate-500 mt-1">{p.durationDays} days validity</p>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={p.paymentMethod === 'Free Trial' ? 'warning' : 'success'}>
                            {p.paymentMethod}
                          </Badge>
                          <p className="text-[10px] text-slate-500 font-mono mt-1">
                            Ref: {p.transactionRef || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 whitespace-nowrap">
                          {formatDate(String(p.startsAt).slice(0, 10))} → {formatDate(String(p.endsAt).slice(0, 10))}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-700 text-sm">
                          {formatCurrency(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">
                          {p.recordedBy}
                          {p.notes && <p className="text-[10px] text-slate-400 max-w-[180px] truncate">{p.notes}</p>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: SUBSCRIPTION PLANS */}
        {tab === 'plans' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overview.plans.map((plan) => (
              <div
                key={plan.id}
                className={`bg-white p-5 rounded-xl border shadow-2xs flex flex-col justify-between ${
                  plan.isActive ? 'border-slate-200' : 'border-slate-200 opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                    <Badge variant={plan.isActive ? 'success' : 'neutral'}>
                      {plan.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="text-3xl font-black text-indigo-600 mt-2">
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

                <div className="flex gap-2 mt-5 pt-3 border-t border-slate-100">
                  <Button size="sm" variant="secondary" icon={Edit} className="flex-1" onClick={() => openPlanModal(plan)}>
                    Edit Plan
                  </Button>
                  <Button
                    size="sm"
                    variant={plan.isActive ? 'danger' : 'success'}
                    onClick={() => handleTogglePlanActive(plan)}
                  >
                    {plan.isActive ? 'Disable' : 'Enable'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ONBOARD NEW SHOP OWNER MODAL */}
      <Modal
        isOpen={addTenantOpen}
        onClose={() => setAddTenantOpen(false)}
        title="Onboard New Shop Owner"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddTenantOpen(false)}>Cancel</Button>
            <Button type="submit" form="onboard-tenant-form" icon={Plus}>Create Shop Owner</Button>
          </>
        }
      >
        <form id="onboard-tenant-form" onSubmit={handleCreateTenant} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Business Name *</label>
              <input required value={tenantForm.businessName} onChange={(e) => setTenantForm({ ...tenantForm, businessName: e.target.value })} placeholder="e.g. Royal Mobile Zone" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Owner Full Name *</label>
              <input required value={tenantForm.ownerName} onChange={(e) => setTenantForm({ ...tenantForm, ownerName: e.target.value })} placeholder="e.g. Amit Verma" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
              <input value={tenantForm.mobile} onChange={(e) => setTenantForm({ ...tenantForm, mobile: e.target.value })} placeholder="98XXXXXXXX" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input type="email" value={tenantForm.email} onChange={(e) => setTenantForm({ ...tenantForm, email: e.target.value })} placeholder="owner@shop.com" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">City</label>
              <input value={tenantForm.city} onChange={(e) => setTenantForm({ ...tenantForm, city: e.target.value })} placeholder="Mumbai / Delhi / Pune" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Main Shop / Branch Name</label>
              <input value={tenantForm.shopName} onChange={(e) => setTenantForm({ ...tenantForm, shopName: e.target.value })} placeholder="Optional (defaults to Business Name)" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Admin Login Username *</label>
              <input required value={tenantForm.username} onChange={(e) => setTenantForm({ ...tenantForm, username: e.target.value })} placeholder="e.g. amit_shop" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Admin Password *</label>
              <input required value={tenantForm.password} onChange={(e) => setTenantForm({ ...tenantForm, password: e.target.value })} placeholder="Min 4 chars (e.g. 1234)" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
            <label className="block font-bold text-slate-800">License / Subscription Mode</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'trial', label: '3-Day Free Trial' },
                { id: 'paid', label: 'Assign Paid Plan' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTenantForm({ ...tenantForm, mode: m.id })}
                  className={`py-2 px-3 rounded-lg border font-bold cursor-pointer ${
                    tenantForm.mode === m.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {tenantForm.mode === 'paid' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                <select value={tenantForm.planId} onChange={(e) => setTenantForm({ ...tenantForm, planId: e.target.value })} className="p-2 bg-white border border-slate-200 rounded-lg font-semibold">
                  {overview.plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.price)})</option>
                  ))}
                </select>
                <select value={tenantForm.paymentMethod} onChange={(e) => setTenantForm({ ...tenantForm, paymentMethod: e.target.value })} className="p-2 bg-white border border-slate-200 rounded-lg font-semibold">
                  {['UPI', 'Razorpay Online', 'Card', 'Bank Transfer', 'Cash'].map((pm) => (
                    <option key={pm} value={pm}>{pm}</option>
                  ))}
                </select>
                <input value={tenantForm.transactionRef} onChange={(e) => setTenantForm({ ...tenantForm, transactionRef: e.target.value })} placeholder="UTR / Ref No." className="p-2 bg-white border border-slate-200 rounded-lg" />
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* RECORD MANUAL SUBSCRIPTION PURCHASE MODAL */}
      <Modal
        isOpen={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        title="Record Subscription Purchase / Payment"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPurchaseModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="record-purchase-form" icon={Receipt}>Save &amp; Activate Plan</Button>
          </>
        }
      >
        <form id="record-purchase-form" onSubmit={handleRecordPurchase} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Shop Owner / Tenant *</label>
            <select
              required
              value={purchaseForm.tenantId}
              onChange={(e) => {
                const t = overview.tenants.find((x) => x.id === e.target.value);
                setPurchaseForm({
                  ...purchaseForm,
                  tenantId: e.target.value,
                  buyerName: t?.ownerName || purchaseForm.buyerName,
                  buyerMobile: t?.mobile || purchaseForm.buyerMobile,
                });
              }}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
            >
              {overview.tenants.map((t) => (
                <option key={t.id} value={t.id}>{t.businessName} ({t.ownerName})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Subscription Plan *</label>
              <select
                required
                value={purchaseForm.planId}
                onChange={(e) => {
                  const p = overview.plans.find((x) => x.id === e.target.value);
                  setPurchaseForm({ ...purchaseForm, planId: e.target.value, amount: p ? String(p.price) : purchaseForm.amount });
                }}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
              >
                {overview.plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.price)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount Received (₹) *</label>
              <input type="number" min="0" required value={purchaseForm.amount} onChange={(e) => setPurchaseForm({ ...purchaseForm, amount: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Method *</label>
              <select value={purchaseForm.paymentMethod} onChange={(e) => setPurchaseForm({ ...purchaseForm, paymentMethod: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold">
                {['UPI', 'Razorpay Online', 'Card', 'NetBanking', 'Bank Transfer', 'Cash'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transaction / UTR Ref</label>
              <input value={purchaseForm.transactionRef} onChange={(e) => setPurchaseForm({ ...purchaseForm, transactionRef: e.target.value })} placeholder="UPI / Razorpay / Cash Ref" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Buyer Name</label>
              <input value={purchaseForm.buyerName} onChange={(e) => setPurchaseForm({ ...purchaseForm, buyerName: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Buyer Mobile</label>
              <input value={purchaseForm.buyerMobile} onChange={(e) => setPurchaseForm({ ...purchaseForm, buyerMobile: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <input value={purchaseForm.notes} onChange={(e) => setPurchaseForm({ ...purchaseForm, notes: e.target.value })} placeholder="Payment remarks..." className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT PLAN MODAL */}
      <Modal
        isOpen={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlanId ? 'Edit Subscription Plan' : 'Add New Subscription Plan'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPlanModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="plan-form" icon={Crown}>Save Plan</Button>
          </>
        }
      >
        <form id="plan-form" onSubmit={handleSavePlan} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Plan Name *</label>
            <input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="e.g. Monthly Starter" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Price (₹) *</label>
              <input required type="number" min="0" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Duration (Days) *</label>
              <input required type="number" min="1" value={planForm.durationDays} onChange={(e) => setPlanForm({ ...planForm, durationDays: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Shops Allowed</label>
              <input type="number" min="1" value={planForm.maxShops} onChange={(e) => setPlanForm({ ...planForm, maxShops: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Staff Users</label>
              <input type="number" min="1" value={planForm.maxEmployees} onChange={(e) => setPlanForm({ ...planForm, maxEmployees: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Short Description</label>
            <input value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Features (one per line)</label>
            <textarea rows={3} value={planForm.featuresText} onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg" />
          </div>
        </form>
      </Modal>
    </div>
  );
};
