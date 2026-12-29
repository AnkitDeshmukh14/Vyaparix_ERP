const TOKEN_KEY = 'vyaparix_auth_token';

export const getApiBaseUrl = () =>
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export const getAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage failures
  }
};

export const emitSubscriptionGate = (detail = {}) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vyaparix:subscription-gate', { detail }));
  }
};

export async function apiRequest(endpoint, options = {}, shopScope = 'all') {
  const token = getAuthToken();
  const baseUrl = getApiBaseUrl();

  const res = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopScope ? { 'X-Shop-Id': shopScope } : {}),
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { success: false, message: text || 'Invalid server response' };
  }

  if (!res.ok || json.success === false) {
    if (res.status === 402 || (res.status === 403 && String(json.code || '').startsWith('PLAN_'))) {
      emitSubscriptionGate({
        statusCode: res.status,
        code: json.code,
        canStartTrial: json.canStartTrial,
        hasUsedTrial: json.hasUsedTrial,
        subscription: json.subscription,
        message: json.message,
      });
    }
    const err = new Error(json.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = json.code;
    err.data = json;
    throw err;
  }

  return json.data;
}

export const apiLogin = (username, password) =>
  apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });

export const apiRequestSignupOtp = (payload) =>
  apiRequest('/auth/request-signup-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiRegisterShop = (payload) =>
  apiRequest('/auth/register-shop', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiFetchPublicSettings = () => apiRequest('/settings');

export const apiFetchBootstrap = (shopScope = 'all') =>
  apiRequest('/bootstrap', { method: 'GET' }, shopScope);

export const apiResetDemo = () =>
  apiRequest('/bootstrap/reset-demo', { method: 'POST' });

export const apiUpdateProfile = (payload) =>
  apiRequest('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const apiChangePassword = (currentPassword, newPassword) =>
  apiRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });

// Multi-Tenant SaaS & Subscription APIs
export const apiFetchSaasPlans = () => apiRequest('/saas/plans');

export const apiFetchMySubscription = () => apiRequest('/saas/my-subscription');

export const apiStartFreeTrial = () =>
  apiRequest('/saas/start-trial', { method: 'POST' });

export const apiSubscribePlan = (payload) =>
  apiRequest('/saas/subscribe', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiCreateRazorpayOrder = (planId) =>
  apiRequest('/saas/razorpay/create-order', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });

export const apiVerifyRazorpayPayment = (payload) =>
  apiRequest('/saas/razorpay/verify-payment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiFetchSuperAdminOverview = () => apiRequest('/saas/admin/overview');

export const apiCreateSaasPlan = (payload) =>
  apiRequest('/saas/admin/plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiUpdateSaasPlan = (id, payload) =>
  apiRequest(`/saas/admin/plans/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const apiCreateTenantByAdmin = (payload) =>
  apiRequest('/saas/admin/tenants', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiUpdateTenantStatus = (id, payload) =>
  apiRequest(`/saas/admin/tenants/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const apiRecordManualPurchase = (payload) =>
  apiRequest('/saas/admin/purchases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
