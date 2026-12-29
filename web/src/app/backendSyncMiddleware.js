import { toast } from 'sonner';
import { apiRequest, apiFetchBootstrap, getAuthToken, setAuthToken, emitSubscriptionGate } from '../services/api';

const GUARDED_BUSINESS_PREFIXES = [
  'customers/',
  'suppliers/',
  'inventory/',
  'sales/',
  'purchases/',
  'payments/',
  'expenses/',
  'stockTransfer/',
  'stockAdjustment/',
  'cash/',
  'employees/',
  'repairs/',
  'settings/',
];

const isGuardedBusinessMutation = (actionType) => {
  if (!actionType) return false;
  if (actionType === 'shops/addShop' || actionType === 'shops/updateShop') return true;
  return GUARDED_BUSINESS_PREFIXES.some((prefix) => actionType.startsWith(prefix));
};

const syncQueue = async (storeAPI, requestFn, errorLabel) => {
  const token = getAuthToken();
  if (!token) return;
  const shopScope = storeAPI.getState().shops?.activeShopId || 'all';
  try {
    await requestFn(shopScope);
  } catch (err) {
    // Only warn/rehydrate on real server rejection (avoid noise if server is offline)
    if (err.status) {
      toast.error(`${errorLabel}: ${err.message}`);
      try {
        const fresh = await apiFetchBootstrap(shopScope);
        storeAPI.dispatch({ type: 'HYDRATE_FROM_BACKEND', payload: fresh });
      } catch {
        // ignore rehydration error
      }
    }
  }
};

export const backendSyncMiddleware = (storeAPI) => (next) => (action) => {
  const prevState = storeAPI.getState();
  /* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  const currentUser = prevState.auth?.currentUser;
  const sub = currentUser?.subscription;

  // Enforce Browse-Only mode & Plan feature gating across ALL modules on any write attempt
  if (
    currentUser &&
    currentUser.role !== 'SuperAdmin' &&
    isGuardedBusinessMutation(action.type)
  ) {
    if (sub && !sub.canPerformActions) {
      emitSubscriptionGate({
        code: sub.canStartTrial ? 'TRIAL_OR_PLAN_REQUIRED' : 'SUBSCRIPTION_REQUIRED',
        canStartTrial: Boolean(sub.canStartTrial),
        hasUsedTrial: Boolean(sub.hasUsedTrial),
        subscription: sub,
        message: sub.canStartTrial
          ? 'You are in Browse-Only mode. Start your 3-Day Free Trial or Buy a Plan to perform tasks.'
          : 'Your 3-day free trial has already been used or expired. Please purchase a plan to continue.',
      });
      return;
    }

    const caps = sub?.capabilities || {};
    if (sub && !sub.isExempt && sub.status === 'Active') {
      if (action.type.startsWith('repairs/') && caps.repairModule === false) {
        emitSubscriptionGate({
          code: 'PLAN_FEATURE_LOCKED',
          subscription: sub,
          message: `Repairing Desk is not included in your current "${sub.planName}" plan. Upgrade to Growth Business or Yearly Pro to unlock it.`,
        });
        return;
      }
      if (action.type.startsWith('stockTransfer/') && caps.stockTransfer === false) {
        emitSubscriptionGate({
          code: 'PLAN_FEATURE_LOCKED',
          subscription: sub,
          message: `Inter-Shop Stock Transfer is not included in your current "${sub.planName}" plan. Upgrade to Growth Business or Yearly Pro to unlock it.`,
        });
        return;
      }
      if (action.type === 'shops/addShop' && prevState.shops?.shops?.length >= (Number(caps.maxShops) || 1)) {
        emitSubscriptionGate({
          code: 'PLAN_LIMIT_REACHED',
          subscription: sub,
          message: `Your current "${sub.planName}" plan allows up to ${caps.maxShops || 1} branch(es). Upgrade your plan to add more shops.`,
        });
        return;
      }
      if (action.type === 'employees/addEmployee' && prevState.employees?.employees?.length >= (Number(caps.maxEmployees) || 3)) {
        emitSubscriptionGate({
          code: 'PLAN_LIMIT_REACHED',
          subscription: sub,
          message: `Your current "${sub.planName}" plan allows up to ${caps.maxEmployees || 3} staff accounts. Upgrade your plan to add more employees.`,
        });
        return;
      }
    }
  }
  */

  const result = next(action);
  const nextState = storeAPI.getState();

  switch (action.type) {
    case 'auth/logout':
      setAuthToken(null);
      break;

    // Settings (Dynamic Logo & Software Name)
    case 'settings/updateSettings':
      syncQueue(
        storeAPI,
        () => apiRequest('/settings', { method: 'PUT', body: JSON.stringify(nextState.settings.settings) }),
        'Failed to save settings to MySQL'
      );
      break;

    // Shops
    case 'shops/addShop': {
      const created = nextState.shops.shops[nextState.shops.shops.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/shops', { method: 'POST', body: JSON.stringify(created) }), 'Shop save error');
      }
      break;
    }
    case 'shops/updateShop':
      syncQueue(
        storeAPI,
        () => apiRequest(`/shops/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Shop update error'
      );
      break;

    // Customers
    case 'customers/addCustomer': {
      const created = nextState.customers.customers[nextState.customers.customers.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/parties/customers', { method: 'POST', body: JSON.stringify(created) }), 'Customer save error');
      }
      break;
    }
    case 'customers/updateCustomer':
      syncQueue(
        storeAPI,
        () => apiRequest(`/parties/customers/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Customer update error'
      );
      break;
    case 'customers/deleteCustomer':
      syncQueue(
        storeAPI,
        () => apiRequest(`/parties/customers/${action.payload}`, { method: 'DELETE' }),
        'Customer delete error'
      );
      break;

    // Suppliers
    case 'suppliers/addSupplier': {
      const created = nextState.suppliers.suppliers[nextState.suppliers.suppliers.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/parties/suppliers', { method: 'POST', body: JSON.stringify(created) }), 'Supplier save error');
      }
      break;
    }
    case 'suppliers/updateSupplier':
      syncQueue(
        storeAPI,
        () => apiRequest(`/parties/suppliers/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Supplier update error'
      );
      break;
    case 'suppliers/deleteSupplier':
      syncQueue(
        storeAPI,
        () => apiRequest(`/parties/suppliers/${action.payload}`, { method: 'DELETE' }),
        'Supplier delete error'
      );
      break;

    // Items, Categories & Units
    case 'inventory/addItem': {
      const created = nextState.inventory.items[0];
      if (created) {
        syncQueue(
          storeAPI,
          () =>
            apiRequest('/items', {
              method: 'POST',
              body: JSON.stringify({
                ...created,
                openingStock: Number(action.payload.openingStock) || 0,
                initialShopId: action.payload.initialShopId || 'shop-1',
              }),
            }),
          'Item save error'
        );
      }
      break;
    }
    case 'inventory/updateItem':
      syncQueue(
        storeAPI,
        () => apiRequest(`/items/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Item update error'
      );
      break;
    case 'inventory/deleteItem':
      syncQueue(
        storeAPI,
        () => apiRequest(`/items/${action.payload}`, { method: 'DELETE' }),
        'Item delete error'
      );
      break;
    case 'inventory/addCategory': {
      const created = nextState.inventory.categories[nextState.inventory.categories.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/items/meta/categories', { method: 'POST', body: JSON.stringify(created) }), 'Category save error');
      }
      break;
    }
    case 'inventory/updateCategory':
      syncQueue(
        storeAPI,
        () => apiRequest(`/items/meta/categories/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Category update error'
      );
      break;
    case 'inventory/deleteCategory':
      syncQueue(
        storeAPI,
        () => apiRequest(`/items/meta/categories/${action.payload}`, { method: 'DELETE' }),
        'Category delete error'
      );
      break;
    case 'inventory/addUnit': {
      const created = nextState.inventory.units[nextState.inventory.units.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/items/meta/units', { method: 'POST', body: JSON.stringify(created) }), 'Unit save error');
      }
      break;
    }
    case 'inventory/deleteUnit':
      syncQueue(
        storeAPI,
        () => apiRequest(`/items/meta/units/${action.payload}`, { method: 'DELETE' }),
        'Unit delete error'
      );
      break;

    // Sales Invoices, Orders, Returns & Challans
    case 'sales/addInvoice': {
      const created = nextState.sales.invoices[0];
      if (created) {
        syncQueue(
          storeAPI,
          () => apiRequest('/sales/invoices', { method: 'POST', body: JSON.stringify(created) }),
          'Sales invoice error'
        );
      }
      break;
    }
    case 'sales/cancelInvoice':
      syncQueue(
        storeAPI,
        () => apiRequest(`/sales/invoices/${action.payload}/cancel`, { method: 'POST' }),
        'Cancel invoice error'
      );
      break;
    case 'sales/addSalesOrder': {
      const created = nextState.sales.salesOrders[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/sales/orders', { method: 'POST', body: JSON.stringify(created) }), 'Sale order save error');
      }
      break;
    }
    case 'sales/updateSalesOrderStatus':
      syncQueue(
        storeAPI,
        () =>
          apiRequest(`/sales/orders/${action.payload.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: action.payload.status }),
          }),
        'Sale order status error'
      );
      break;
    case 'sales/addSalesReturn': {
      const created = nextState.sales.salesReturns[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/sales/returns', { method: 'POST', body: JSON.stringify(created) }), 'Sale return error');
      }
      break;
    }
    case 'sales/addDeliveryChallan': {
      const created = nextState.sales.deliveryChallans[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/sales/challans', { method: 'POST', body: JSON.stringify(created) }), 'Delivery challan error');
      }
      break;
    }

    // Purchases & Purchase Orders
    case 'purchases/addPurchaseBill': {
      const created = nextState.purchases.purchaseBills[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/purchases/bills', { method: 'POST', body: JSON.stringify(created) }), 'Purchase bill error');
      }
      break;
    }
    case 'purchases/cancelPurchaseBill':
      syncQueue(
        storeAPI,
        () => apiRequest(`/purchases/bills/${action.payload}/cancel`, { method: 'POST' }),
        'Cancel purchase error'
      );
      break;
    case 'purchases/addPurchaseOrder': {
      const created = nextState.purchases.purchaseOrders[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/purchases/orders', { method: 'POST', body: JSON.stringify(created) }), 'Purchase order error');
      }
      break;
    }
    case 'purchases/updatePurchaseOrderStatus':
      syncQueue(
        storeAPI,
        () =>
          apiRequest(`/purchases/orders/${action.payload.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: action.payload.status }),
          }),
        'PO status error'
      );
      break;
    case 'purchases/markPurchaseOrderReceived':
      syncQueue(
        storeAPI,
        () => apiRequest(`/purchases/orders/${action.payload}/receive`, { method: 'POST' }),
        'Receive PO error'
      );
      break;

    // Stock Transfer & Adjustments
    case 'stockTransfer/createTransfer': {
      const created = nextState.stockTransfer.transfers[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/stock/transfers', { method: 'POST', body: JSON.stringify(created) }), 'Stock transfer error');
      }
      break;
    }
    case 'stockTransfer/updateTransferStatus':
      if (action.payload.status === 'Completed') {
        syncQueue(
          storeAPI,
          () => apiRequest(`/stock/transfers/${action.payload.id}/receive`, { method: 'PUT' }),
          'Transfer receive error'
        );
      } else if (action.payload.status === 'Cancelled') {
        syncQueue(
          storeAPI,
          () => apiRequest(`/stock/transfers/${action.payload.id}/cancel`, { method: 'PUT' }),
          'Transfer cancel error'
        );
      }
      break;
    case 'stockTransfer/cancelTransfer':
      syncQueue(
        storeAPI,
        () => apiRequest(`/stock/transfers/${action.payload}/cancel`, { method: 'PUT' }),
        'Transfer cancel error'
      );
      break;
    case 'stockAdjustment/addAdjustment': {
      const created = nextState.stockAdjustment.adjustments[0];
      const prevLen = prevState.stockAdjustment.adjustments.length;
      if (created && nextState.stockAdjustment.adjustments.length > prevLen) {
        syncQueue(storeAPI, () => apiRequest('/stock/adjustments', { method: 'POST', body: JSON.stringify(created) }), 'Stock adjustment error');
      }
      break;
    }

    // Payments, Cash Adjustments, Expenses
    case 'payments/addPayment': {
      const created = nextState.payments.payments[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/payments', { method: 'POST', body: JSON.stringify(created) }), 'Payment save error');
      }
      break;
    }
    case 'payments/deletePayment':
      syncQueue(storeAPI, () => apiRequest(`/payments/${action.payload}`, { method: 'DELETE' }), 'Payment delete error');
      break;
    case 'cash/addCashAdjustment': {
      const created = nextState.cash.cashAdjustments[0];
      const prevLen = prevState.cash.cashAdjustments.length;
      if (created && nextState.cash.cashAdjustments.length > prevLen) {
        syncQueue(storeAPI, () => apiRequest('/payments/cash-adjustments', { method: 'POST', body: JSON.stringify(created) }), 'Cash adjustment error');
      }
      break;
    }
    case 'expenses/addExpense': {
      const created = nextState.expenses.expenses[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/payments/expenses', { method: 'POST', body: JSON.stringify(created) }), 'Expense save error');
      }
      break;
    }
    case 'expenses/updateExpense':
      syncQueue(
        storeAPI,
        () => apiRequest(`/payments/expenses/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Expense update error'
      );
      break;
    case 'expenses/deleteExpense':
      syncQueue(
        storeAPI,
        () => apiRequest(`/payments/expenses/${action.payload}`, { method: 'DELETE' }),
        'Expense delete error'
      );
      break;

    // Mobile Repairing Desk
    case 'repairs/addRepairJob': {
      const created = nextState.repairs.repairs[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/repairs', { method: 'POST', body: JSON.stringify(created) }), 'Repair job save error');
      }
      break;
    }
    case 'repairs/updateRepairStatus':
      syncQueue(
        storeAPI,
        () =>
          apiRequest(`/repairs/${action.payload.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: action.payload.status }),
          }),
        'Repair status error'
      );
      break;
    case 'repairs/markRepairBilled':
      syncQueue(
        storeAPI,
        () =>
          apiRequest(`/repairs/${action.payload.id}/billed`, {
            method: 'PATCH',
            body: JSON.stringify(action.payload),
          }),
        'Repair billing link error'
      );
      break;
    case 'repairs/deleteRepairJob':
      syncQueue(storeAPI, () => apiRequest(`/repairs/${action.payload}`, { method: 'DELETE' }), 'Repair delete error');
      break;
    case 'repairs/addRepairCustomer': {
      const created = nextState.repairs.repairCustomers?.[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/repairs/customers', { method: 'POST', body: JSON.stringify(created) }), 'Repair customer save error');
      }
      break;
    }
    case 'repairs/updateRepairCustomer':
      syncQueue(
        storeAPI,
        () => apiRequest(`/repairs/customers/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Repair customer update error'
      );
      break;
    case 'repairs/deleteRepairCustomer':
      syncQueue(
        storeAPI,
        () => apiRequest(`/repairs/customers/${action.payload}`, { method: 'DELETE' }),
        'Repair customer delete error'
      );
      break;

    // Employees & Permissions
    case 'employees/addEmployee': {
      const created = nextState.employees.employees[nextState.employees.employees.length - 1];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/employees', { method: 'POST', body: JSON.stringify(created) }), 'Employee save error');
      }
      break;
    }
    case 'employees/updateEmployee':
      syncQueue(
        storeAPI,
        () => apiRequest(`/employees/${action.payload.id}`, { method: 'PUT', body: JSON.stringify(action.payload) }),
        'Employee update error'
      );
      break;
    case 'employees/deleteEmployee':
      syncQueue(storeAPI, () => apiRequest(`/employees/${action.payload}`, { method: 'DELETE' }), 'Employee delete error');
      break;

    // Activity Log
    case 'activity/logActivity': {
      const created = nextState.activity.activities[0];
      if (created) {
        syncQueue(storeAPI, () => apiRequest('/bootstrap/activity', { method: 'POST', body: JSON.stringify(created) }), 'Activity log error');
      }
      break;
    }

    default:
      break;
  }

  return result;
};
