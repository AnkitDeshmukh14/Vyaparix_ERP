import { configureStore, combineReducers } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import shopReducer from '../features/shops/shopSlice';
import customerReducer from '../features/customers/customerSlice';
import supplierReducer from '../features/suppliers/supplierSlice';
import inventoryReducer from '../features/inventory/inventorySlice';
import salesReducer from '../features/sales/salesSlice';
import purchaseReducer from '../features/purchases/purchaseSlice';
import paymentReducer from '../features/payments/paymentSlice';
import expenseReducer from '../features/expenses/expenseSlice';
import stockTransferReducer from '../features/stockTransfer/stockTransferSlice';
import stockAdjustmentReducer from '../features/stockAdjustment/stockAdjustmentSlice';
import cashReducer from '../features/cash/cashSlice';
import employeeReducer from '../features/employees/employeeSlice';
import repairReducer from '../features/repairs/repairSlice';
import settingsReducer from '../features/settings/settingsSlice';
import activityReducer from '../features/activity/activitySlice';
import { backendSyncMiddleware } from './backendSyncMiddleware';
import { loadStoredState, saveStoredState, clearStoredState } from '../utils/storage';

const appReducer = combineReducers({
  auth: authReducer,
  shops: shopReducer,
  customers: customerReducer,
  suppliers: supplierReducer,
  inventory: inventoryReducer,
  sales: salesReducer,
  purchases: purchaseReducer,
  payments: paymentReducer,
  expenses: expenseReducer,
  stockTransfer: stockTransferReducer,
  stockAdjustment: stockAdjustmentReducer,
  cash: cashReducer,
  employees: employeeReducer,
  repairs: repairReducer,
  settings: settingsReducer,
  activity: activityReducer,
});

const clearBusinessData = (state) => ({
  ...state,
  shops: { ...state?.shops, shops: [], activeShopId: '' },
  customers: { ...state?.customers, customers: [], reminderHistory: [] },
  suppliers: { ...state?.suppliers, suppliers: [] },
  inventory: { ...state?.inventory, items: [], categories: [], units: [] },
  sales: { ...state?.sales, invoices: [], salesOrders: [], salesReturns: [], deliveryChallans: [] },
  purchases: { ...state?.purchases, purchaseBills: [], purchaseOrders: [] },
  payments: { ...state?.payments, payments: [] },
  expenses: {
    ...state?.expenses,
    expenses: [],
    categories: state?.expenses?.categories || [
      'Shop Rent & Maintenance',
      'Electricity & Utilities',
      'Staff Salaries & Advances',
      'Staff Refreshments & Tea',
      'Courier & Freight Inward',
      'Internet & Telecom',
      'Packaging Materials',
      'Marketing & Advertising',
      'Repairs & Office Upkeep',
      'Government Taxes & Professional Fees',
      'Other Miscellaneous Expenses',
    ],
  },
  stockTransfer: { ...state?.stockTransfer, transfers: [] },
  stockAdjustment: {
    ...state?.stockAdjustment,
    adjustments: [],
    reasons: state?.stockAdjustment?.reasons || [
      'Damaged',
      'Lost',
      'Expired',
      'Physical Stock Correction',
      'Sample / Promotion Given',
      'Found Unrecorded',
      'Other',
    ],
  },
  cash: {
    ...state?.cash,
    cashAdjustments: [],
    reasons: state?.cash?.reasons || [
      'Partner Capital Infusion',
      'Cash Deposited to Bank Account',
      'Cash Withdrawn from Bank for Counter',
      'Float / Till Discrepancy Correction',
      'Owner Personal Drawing',
      'Petty Cash Top-up',
      'Other Cash Correction',
    ],
  },
  employees: {
    ...state?.employees,
    employees: [],
    rolesPermissions: state?.employees?.rolesPermissions,
  },
  repairs: { ...state?.repairs, repairs: [], repairCustomers: [] },
  activity: { ...state?.activity, activities: [] },
});

const rootReducer = (state, action) => {
  if (action.type === 'RESET_DEMO_DATA') {
    clearStoredState();
    return appReducer(undefined, action);
  }
  if (action.type === 'CLEAR_TENANT_WORKSPACE' || action.type === 'auth/logout') {
    clearStoredState();
    const nextState = appReducer(state, action);
    return clearBusinessData(nextState);
  }
  if (action.type === 'HYDRATE_SETTINGS') {
    return {
      ...state,
      settings: {
        ...state.settings,
        settings: { ...state.settings.settings, ...(action.payload || {}) },
      },
    };
  }
  if (action.type === 'HYDRATE_FROM_BACKEND') {
    const d = action.payload || {};
    const nextShops = Array.isArray(d.shops) ? d.shops : [];
    const curActive = state.shops?.activeShopId;
    const validActive =
      curActive === 'all'
        ? nextShops.length > 1
          ? 'all'
          : nextShops[0]?.id || ''
        : nextShops.some((s) => s.id === curActive)
        ? curActive
        : nextShops[0]?.id || '';

    return {
      ...state,
      shops: { ...state.shops, shops: nextShops, activeShopId: validActive },
      customers: { ...state.customers, customers: d.customers || [] },
      suppliers: { ...state.suppliers, suppliers: d.suppliers || [] },
      inventory: {
        ...state.inventory,
        items: d.items || [],
        categories: d.categories || [],
        units: d.units || [],
      },
      sales: {
        ...state.sales,
        invoices: d.invoices || [],
        salesOrders: d.salesOrders || [],
        salesReturns: d.salesReturns || [],
        deliveryChallans: d.deliveryChallans || [],
      },
      purchases: {
        ...state.purchases,
        purchaseBills: d.purchaseBills || [],
        purchaseOrders: d.purchaseOrders || [],
      },
      payments: { ...state.payments, payments: d.payments || [] },
      expenses: { ...state.expenses, expenses: d.expenses || [] },
      stockTransfer: { ...state.stockTransfer, transfers: d.stockTransfers || [] },
      stockAdjustment: { ...state.stockAdjustment, adjustments: d.stockAdjustments || [] },
      cash: { ...state.cash, cashAdjustments: d.cashAdjustments || [] },
      employees: {
        ...state.employees,
        employees: d.employees || [],
      },
      repairs: {
        ...state.repairs,
        repairs: d.repairs || [],
        repairCustomers: d.repairCustomers || [],
      },
      settings: {
        ...state.settings,
        settings: { ...state.settings.settings, ...(d.settings || {}) },
      },
      activity: { ...state.activity, activities: d.activities || [] },
    };
  }
  return appReducer(state, action);
};

// Load initial state persisted in LocalStorage if available (acts as offline cache)
const preloadedState = loadStoredState();

export const store = configureStore({
  reducer: rootReducer,
  preloadedState,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({ serializableCheck: false }).concat(backendSyncMiddleware),
});

// Debounced persistence to LocalStorage (secondary cache)
let timeoutId = null;
store.subscribe(() => {
  if (timeoutId) clearTimeout(timeoutId);
  timeoutId = setTimeout(() => {
    saveStoredState(store.getState());
  }, 350);
});

export default store;
