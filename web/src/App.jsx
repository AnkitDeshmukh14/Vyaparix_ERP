import React, { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { Toaster } from 'sonner';
import { store } from './app/store';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { selectSettings } from './features/settings/settingsSlice';
import { switchUser, logout } from './features/auth/authSlice';
import { setActiveShop } from './features/shops/shopSlice';
import {
  apiFetchBootstrap,
  apiFetchPublicSettings,
  apiRequest,
  getAuthToken,
  setAuthToken,
} from './services/api';
import { AppRoutes } from './routes/AppRoutes';

const AppBackendSync = () => {
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectSettings);

  // Auto-select existing numeric input content on focus so typing overwrites 0/1 instead of appending
  useEffect(() => {
    const handleFocusIn = (e) => {
      const el = e.target;
      if (el && el.tagName === 'INPUT' && el.type === 'number') {
        requestAnimationFrame(() => {
          try {
            el.select();
          } catch {
            // ignore browsers that disallow select() on number inputs
          }
        });
      }
    };
    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, []);

  // Keep browser tab title synced with dynamic software name & tagline
  useEffect(() => {
    const appName = settings?.appName || settings?.tradeName || 'Vyaparix';
    const sub = settings?.appSubtitle || 'Business & Inventory ERP';
    document.title = `${appName} — ${sub}`;
  }, [settings?.appName, settings?.tradeName, settings?.appSubtitle]);

  // On app load: load dynamic branding publicly, and hydrate full MySQL data if signed in
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const publicSettings = await apiFetchPublicSettings();
        if (active && publicSettings) {
          dispatch({ type: 'HYDRATE_SETTINGS', payload: publicSettings });
        }
      } catch {
        // backend may be offline; fallback to cached/default branding
      }

      const token = getAuthToken();
      if (!token) {
        dispatch({ type: 'CLEAR_TENANT_WORKSPACE' });
        return;
      }

      try {
        const me = await apiRequest('/auth/me');
        if (!active || !me) return;
        dispatch({ type: 'CLEAR_TENANT_WORKSPACE' });
        dispatch(switchUser(me));
        if (me.role === 'SuperAdmin') {
          return;
        }
        if (me.role === 'Staff' && me.assignedShopId) {
          dispatch(setActiveShop(me.assignedShopId));
        }
        if (me.subscription && me.subscription.canBrowseApp === false) {
          return;
        }
        const shopScope = me.role === 'Staff' ? me.assignedShopId || 'shop-1' : 'all';
        const data = await apiFetchBootstrap(shopScope);
        if (active && data) {
          dispatch({ type: 'HYDRATE_FROM_BACKEND', payload: data });
        }
      } catch (err) {
        if (err.status === 401) {
          setAuthToken(null);
          dispatch(logout());
        }
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [dispatch]);

  return null;
};

export default function App() {
  return (
    <Provider store={store}>
      <AppBackendSync />
      <BrowserRouter>
        <AppRoutes />
        <Toaster position="top-right" richColors closeButton />
      </BrowserRouter>
    </Provider>
  );
}
