import React, { useState } from 'react';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Clock, ArrowRight, Lock, Sparkles, AlertTriangle } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { SubscriptionGateModal } from '../modals/SubscriptionGateModal';
import { emitSubscriptionGate } from '../../services/api';
import { useAppSelector } from '../../app/hooks';
import { selectIsAuthenticated, selectCurrentUser } from '../../features/auth/authSlice';

export const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const currentUser = useAppSelector(selectCurrentUser);

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (currentUser.role === 'SuperAdmin') {
    return <Navigate to="/super-admin" replace />;
  }

  const sub = currentUser.subscription;
  if (sub && sub.canBrowseApp === false && location.pathname !== '/subscription') {
    return <Navigate to="/subscription" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans overflow-x-hidden">
      <SubscriptionGateModal />

      {/* Sidebar */}
      <Sidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col flex-1 min-w-0">
        <Header onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)} />

        {/* Browse-Only Mode Banner (Freshly Registered User before starting Trial / Plan) */}
        {sub && !sub.isExempt && sub.status === 'PendingTrial' && (
          <div className="bg-indigo-50 border-b border-indigo-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-indigo-950">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                <strong>Browse-Only Mode:</strong> You can explore all pages. Start your 3-Day Free Trial or Buy a Plan to create bills &amp; save records.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {sub.canStartTrial && currentUser?.role === 'Admin' && (
                <button
                  type="button"
                  onClick={() => emitSubscriptionGate({ subscription: sub })}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Start 3-Day Free Trial</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/subscription')}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
              >
                <span>Buy Plan</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* 3-Day Free Trial Countdown Strip (Hidden for Exempt Founding Client) */}
        {sub && !sub.isExempt && sub.status === 'Trial' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                3-Day Free Trial Active — <strong>{sub.daysLeft || 1} day(s)</strong> remaining. Upgrade anytime to keep your business data active.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
            >
              <span>Buy Plan</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Expired Trial / Plan Read-Only Strip */}
        {sub && !sub.isExempt && sub.status === 'Expired' && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                <strong>Read-Only Mode:</strong> Your 1-time 3-Day Free Trial or subscription has expired. Purchase a plan to resume performing tasks.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
            >
              <span>Buy Plan</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
