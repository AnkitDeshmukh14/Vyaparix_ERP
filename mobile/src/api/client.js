import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

function extractHost(candidate) {
  if (!candidate || typeof candidate !== 'string') return '';
  const noProto = candidate.replace(/^[a-zA-Z0-9+.-]+:\/\//, '');
  const hostPort = noProto.split('/')[0];
  return hostPort.split(':')[0].trim();
}

export function getDefaultApiUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:5000/api/v1`;
  }
  try {
    const candidates = [
      Constants.expoConfig?.hostUri,
      Constants.expoGoConfig?.debuggerHost,
      Constants.linkingUri,
      Constants.experienceUrl,
      NativeModules?.SourceCode?.scriptURL,
    ];
    for (const raw of candidates) {
      const host = extractHost(raw);
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
        return `http://${host}:5000/api/v1`;
      }
      if (host === 'localhost' || host === '127.0.0.1') {
        return Platform.OS === 'android'
          ? 'http://10.0.2.2:5000/api/v1'
          : 'http://localhost:5000/api/v1';
      }
    }
  } catch {
    // Fallback below
  }
  return Platform.OS === 'android'
    ? 'http://10.0.2.2:5000/api/v1'
    : 'http://localhost:5000/api/v1';
}

let gateListener = null;

export function registerSubscriptionGateListener(fn) {
  gateListener = typeof fn === 'function' ? fn : null;
  return () => {
    if (gateListener === fn) gateListener = null;
  };
}

export function emitMobileSubscriptionGate(detail = {}) {
  gateListener?.(detail);
}

const STORAGE_KEYS = {
  TOKEN: 'vyaparix_token',
  SHOP_ID: 'vyaparix_shop_id',
  API_URL: 'vyaparix_api_url',
};

export async function getApiBaseUrl() {
  const saved = await AsyncStorage.getItem(STORAGE_KEYS.API_URL);
  return (saved || getDefaultApiUrl()).replace(/\/+$/, '');
}

export async function setApiBaseUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) {
    await AsyncStorage.removeItem(STORAGE_KEYS.API_URL);
    return getDefaultApiUrl();
  }
  const normalized = clean.endsWith('/api/v1') ? clean : `${clean}/api/v1`;
  await AsyncStorage.setItem(STORAGE_KEYS.API_URL, normalized);
  return normalized;
}

export async function setActiveShopStorage(shopId) {
  await AsyncStorage.setItem(STORAGE_KEYS.SHOP_ID, shopId || 'shop-1');
}

export async function getActiveShopStorage() {
  return (await AsyncStorage.getItem(STORAGE_KEYS.SHOP_ID)) || 'shop-1';
}

export async function apiRequest(endpoint, options = {}) {
  const [baseUrl, token, shopId] = await Promise.all([
    getApiBaseUrl(),
    AsyncStorage.getItem(STORAGE_KEYS.TOKEN),
    getActiveShopStorage(),
  ]);

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 10000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'X-Shop-Id': options.shopIdOverride || shopId,
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err?.name === 'AbortError' || /timed out/i.test(err?.message || '')) {
      const timeoutErr = new Error(
        `Connection timed out (${baseUrl}). Ensure backend is running on port 5000, phone & PC are on same Wi-Fi, and Windows Firewall allows port 5000.`
      );
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    const netErr = new Error(
      `Cannot reach server (${baseUrl}): ${err?.message || 'Network error'}`
    );
    netErr.isNetworkError = true;
    throw netErr;
  } finally {
    clearTimeout(timer);
  }

  const json = await res.json().catch(() => ({
    success: false,
    message: `Server returned status ${res.status}`,
  }));

  if (!res.ok || !json.success) {
    if (res.status === 402 || (res.status === 403 && String(json.code || '').startsWith('PLAN_'))) {
      emitMobileSubscriptionGate({
        statusCode: res.status,
        code: json.code,
        canStartTrial: json.canStartTrial,
        hasUsedTrial: json.hasUsedTrial,
        subscription: json.subscription,
        message: json.message,
      });
    }
    const err = new Error(json.message || 'API request failed');
    err.status = res.status;
    err.code = json.code;
    err.data = json.data;
    throw err;
  }
  return json.data;
}

export const mobileApi = {
  // Auth & Security
  getSettings: () => apiRequest('/settings'),
  login: (username, password) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  requestSignupOtp: (payload) =>
    apiRequest('/auth/request-signup-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  registerShop: (payload) =>
    apiRequest('/auth/register-shop', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSaasPlans: () => apiRequest('/saas/plans'),
  getMySubscription: () => apiRequest('/saas/my-subscription'),
  startFreeTrial: () => apiRequest('/saas/start-trial', { method: 'POST' }),
  subscribePlan: (payload) =>
    apiRequest('/saas/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createRazorpayOrder: (planId) =>
    apiRequest('/saas/razorpay/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    }),
  verifyRazorpayPayment: (payload) =>
    apiRequest('/saas/razorpay/verify-payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSuperAdminOverview: () => apiRequest('/saas/admin/overview'),
  createSaasPlan: (payload) =>
    apiRequest('/saas/admin/plans', { method: 'POST', body: JSON.stringify(payload) }),
  updateSaasPlan: (id, payload) =>
    apiRequest(`/saas/admin/plans/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  createTenantByAdmin: (payload) =>
    apiRequest('/saas/admin/tenants', { method: 'POST', body: JSON.stringify(payload) }),
  updateTenantStatus: (id, payload) =>
    apiRequest(`/saas/admin/tenants/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  recordManualPurchase: (payload) =>
    apiRequest('/saas/admin/purchases', { method: 'POST', body: JSON.stringify(payload) }),
  getSecurityStatus: () => apiRequest('/auth/password-security-status'),
  verifyCurrentPassword: (currentPassword) =>
    apiRequest('/auth/verify-current-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
    }),
  requestEmailOtp: (email) =>
    apiRequest('/auth/request-email-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  verifyEmailOtp: (email, otp) =>
    apiRequest('/auth/verify-email-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),
  changePassword: (resetToken, newPassword) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ resetToken, newPassword }),
    }),
  resetPasswordByEmail: (resetToken, newPassword) =>
    apiRequest('/auth/reset-by-email', {
      method: 'POST',
      body: JSON.stringify({ resetToken, newPassword }),
    }),

  // Bootstrap & Dashboard
  getBootstrap: (shopId = 'all') =>
    apiRequest(`/bootstrap?shopId=${encodeURIComponent(shopId)}`),
  resetDemoData: () =>
    apiRequest('/bootstrap/reset-demo', { method: 'POST', timeoutMs: 25000 }),
  getDashboardSummary: (preset = 'all', shopIdOverride) =>
    apiRequest(`/dashboard/summary?preset=${preset}`, { shopIdOverride }),

  // Inventory & Stock Operations
  getItems: (search = '') => apiRequest(`/items?search=${encodeURIComponent(search)}`),
  scanBarcode: (code) => apiRequest(`/items/barcode/${encodeURIComponent(code)}`),
  createItem: (payload) =>
    apiRequest('/items', { method: 'POST', body: JSON.stringify(payload) }),
  updateItem: (id, payload) =>
    apiRequest(`/items/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteItem: (id) =>
    apiRequest(`/items/${id}`, { method: 'DELETE' }),
  getCategories: () => apiRequest('/items/meta/categories'),
  createCategory: (payload) =>
    apiRequest('/items/meta/categories', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCategory: (id) =>
    apiRequest(`/items/meta/categories/${id}`, { method: 'DELETE' }),
  getUnits: () => apiRequest('/items/meta/units'),
  createUnit: (payload) =>
    apiRequest('/items/meta/units', { method: 'POST', body: JSON.stringify(payload) }),
  deleteUnit: (id) =>
    apiRequest(`/items/meta/units/${id}`, { method: 'DELETE' }),
  getTransfers: () => apiRequest('/stock/transfers'),
  createTransfer: (payload) =>
    apiRequest('/stock/transfers', { method: 'POST', body: JSON.stringify(payload) }),
  receiveTransfer: (id) =>
    apiRequest(`/stock/transfers/${id}/receive`, { method: 'PUT' }),
  createStockAdjustment: (payload) =>
    apiRequest('/stock/adjustments', { method: 'POST', body: JSON.stringify(payload) }),

  // Parties
  getCustomers: (search = '') =>
    apiRequest(`/parties/customers?search=${encodeURIComponent(search)}`),
  createCustomer: (payload) =>
    apiRequest('/parties/customers', { method: 'POST', body: JSON.stringify(payload) }),
  getSuppliers: () => apiRequest('/parties/suppliers'),
  createSupplier: (payload) =>
    apiRequest('/parties/suppliers', { method: 'POST', body: JSON.stringify(payload) }),

  // Sales & Purchases
  getInvoices: () => apiRequest('/sales/invoices'),
  createInvoice: (payload) =>
    apiRequest('/sales/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  cancelInvoice: (id) =>
    apiRequest(`/sales/invoices/${id}/cancel`, { method: 'POST' }),
  createSalesOrder: (payload) =>
    apiRequest('/sales/orders', { method: 'POST', body: JSON.stringify(payload) }),
  updateSalesOrderStatus: (id, status) =>
    apiRequest(`/sales/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  createSalesReturn: (payload) =>
    apiRequest('/sales/returns', { method: 'POST', body: JSON.stringify(payload) }),
  createDeliveryChallan: (payload) =>
    apiRequest('/sales/challans', { method: 'POST', body: JSON.stringify(payload) }),

  getPurchaseBills: () => apiRequest('/purchases/bills'),
  createPurchaseBill: (payload) =>
    apiRequest('/purchases/bills', { method: 'POST', body: JSON.stringify(payload) }),
  cancelPurchaseBill: (id) =>
    apiRequest(`/purchases/bills/${id}/cancel`, { method: 'POST' }),
  createPurchaseOrder: (payload) =>
    apiRequest('/purchases/orders', { method: 'POST', body: JSON.stringify(payload) }),
  updatePurchaseOrderStatus: (id, status) =>
    apiRequest(`/purchases/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  receivePurchaseOrder: (id) =>
    apiRequest(`/purchases/orders/${id}/receive`, { method: 'POST' }),

  // Repairs & Isolated Repair Customers
  getRepairs: () => apiRequest('/repairs'),
  createRepair: (payload) =>
    apiRequest('/repairs', { method: 'POST', body: JSON.stringify(payload) }),
  updateRepairStatus: (id, status) =>
    apiRequest(`/repairs/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  linkRepairBill: (id, payload) =>
    apiRequest(`/repairs/${id}/billed`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getRepairCustomers: () => apiRequest('/repairs/customers'),
  createRepairCustomer: (payload) =>
    apiRequest('/repairs/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateRepairCustomer: (id, payload) =>
    apiRequest(`/repairs/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRepairCustomer: (id) =>
    apiRequest(`/repairs/customers/${id}`, { method: 'DELETE' }),

  // Payments, Cash Adjustments, Expenses
  getPayments: (direction = '') =>
    apiRequest(`/payments${direction ? `?direction=${direction}` : ''}`),
  createPayment: (payload) =>
    apiRequest('/payments', { method: 'POST', body: JSON.stringify(payload) }),
  getCashAdjustments: () => apiRequest('/payments/cash-adjustments'),
  createCashAdjustment: (payload) =>
    apiRequest('/payments/cash-adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getExpenses: () => apiRequest('/payments/expenses'),
  createExpense: (payload) =>
    apiRequest('/payments/expenses', { method: 'POST', body: JSON.stringify(payload) }),

  // Reports, Employees, Shops, Settings
  getProfitLoss: () => apiRequest('/reports/profit-loss'),
  getProfitByItem: () => apiRequest('/reports/profit-by-item'),
  getCashFlow: () => apiRequest('/reports/cash-flow'),
  getEmployees: () => apiRequest('/employees'),
  createEmployee: (payload) =>
    apiRequest('/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (id, payload) =>
    apiRequest(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEmployee: (id) =>
    apiRequest(`/employees/${id}`, { method: 'DELETE' }),
  getShops: () => apiRequest('/shops'),
  createShop: (payload) =>
    apiRequest('/shops', { method: 'POST', body: JSON.stringify(payload) }),
  updateShop: (id, payload) =>
    apiRequest(`/shops/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateSettings: (payload) =>
    apiRequest('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
};
