import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '../app/hooks';
import { selectCurrentUser } from '../features/auth/authSlice';
import { selectRolesPermissions } from '../features/employees/employeeSlice';
import { hasPermission, isRepairOnlyUser } from '../utils/permissionUtils';
import { AppLayout } from '../components/layout/AppLayout';
import { Dashboard } from '../pages/Dashboard';
import { Customers } from '../pages/parties/Customers';
import { Suppliers } from '../pages/parties/Suppliers';
import { AllItems } from '../pages/inventory/AllItems';
import { Categories } from '../pages/inventory/Categories';
import { Units } from '../pages/inventory/Units';
import { StockSummary } from '../pages/inventory/StockSummary';
import { LowStock } from '../pages/inventory/LowStock';
import { StockAdjustment } from '../pages/inventory/StockAdjustment';
import { StockTransfer } from '../pages/inventory/StockTransfer';
import { PurchaseHistory } from '../pages/inventory/PurchaseHistory';
import { SalesInvoices } from '../pages/sales/SalesInvoices';
import { CreateInvoice } from '../pages/sales/CreateInvoice';
import { SalesWorkflows } from '../pages/sales/SalesWorkflows';
import { PurchaseBills } from '../pages/purchases/PurchaseBills';
import { CreatePurchase } from '../pages/purchases/CreatePurchase';
import { PurchaseOrders } from '../pages/purchases/PurchaseOrders';
import { PaymentsIn } from '../pages/payments/PaymentsIn';
import { PaymentsOut } from '../pages/payments/PaymentsOut';
import { CashBank } from '../pages/payments/CashBank';
import { CashAdjustment } from '../pages/payments/CashAdjustment';
import { Expenses } from '../pages/expenses/Expenses';
import { Reports } from '../pages/reports/Reports';
import { Employees } from '../pages/employees/Employees';
import { Shops } from '../pages/shops/Shops';
import { Settings } from '../pages/settings/Settings';
import { Repairing } from '../pages/repairs/Repairing';
import { Login } from '../pages/auth/Login';
import { Profile } from '../pages/auth/Profile';
// [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
// import { SuperAdminDashboard } from '../pages/saas/SuperAdminDashboard';
// import { SubscriptionPage } from '../pages/saas/SubscriptionPage';

/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
const SuperAdminGuard = () => {
  const currentUser = useAppSelector(selectCurrentUser);
  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role !== 'SuperAdmin') return <Navigate to="/" replace />;
  return <SuperAdminDashboard />;
};
*/

const TenantRouteGuard = ({ children, allowRepairBilling = false }) => {
  const location = useLocation();
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  if (!currentUser) return <Navigate to="/login" replace />;
  /* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  if (currentUser.role === 'SuperAdmin') return <Navigate to="/super-admin" replace />;
  if (currentUser.subscription && currentUser.subscription.canBrowseApp === false) {
    return <Navigate to="/subscription" replace />;
  }
  */
  if (isRepairOnlyUser(currentUser, rolesPermissions)) {
    const allowedFromRepairDesk =
      allowRepairBilling &&
      location.state?.repairJob &&
      hasPermission(currentUser, 'bill_repairs', rolesPermissions);
    if (!allowedFromRepairDesk) {
      return <Navigate to="/repairing" replace />;
    }
  }
  return children;
};

// Permission Guard component specifically enforcing HIDE PROFIT & LOSS FROM STAFF
const ProfitLossGuard = () => {
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  if (!hasPermission(currentUser, 'view_profit_loss', rolesPermissions)) {
    return <Navigate to="/reports/sales" replace />;
  }
  return <Reports initialTab="profit-loss" />;
};

const BillWiseProfitGuard = () => {
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  if (!hasPermission(currentUser, 'view_profit_loss', rolesPermissions)) {
    return <Navigate to="/reports/sales" replace />;
  }
  return <Reports initialTab="bill-wise-profit" />;
};

const ProfitByItemGuard = () => {
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  if (!hasPermission(currentUser, 'view_profit_loss', rolesPermissions)) {
    return <Navigate to="/reports/sales" replace />;
  }
  return <Reports initialTab="profit-by-item" />;
};

export const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE] <Route path="/super-admin" element={<SuperAdminGuard />} /> */}

      <Route path="/" element={<AppLayout />}>
        {/* [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE] <Route path="subscription" element={<SubscriptionPage />} /> */}

        {/* 1. Dashboard */}
        <Route index element={<TenantRouteGuard><Dashboard /></TenantRouteGuard>} />

        {/* 2. Parties */}
        <Route path="customers" element={<Navigate to="/customers/retail" replace />} />
        <Route path="customers/retail" element={<TenantRouteGuard><Customers mode="retail" /></TenantRouteGuard>} />
        <Route path="customers/wholesale" element={<TenantRouteGuard><Customers mode="wholesale" /></TenantRouteGuard>} />
        <Route path="suppliers" element={<TenantRouteGuard><Suppliers /></TenantRouteGuard>} />

        {/* 3. Items & Inventory */}
        <Route path="inventory">
          <Route path="items" element={<TenantRouteGuard><AllItems /></TenantRouteGuard>} />
          <Route path="categories" element={<TenantRouteGuard><Categories /></TenantRouteGuard>} />
          <Route path="units" element={<TenantRouteGuard><Units /></TenantRouteGuard>} />
          <Route path="stock-summary" element={<TenantRouteGuard><StockSummary /></TenantRouteGuard>} />
          <Route path="low-stock" element={<TenantRouteGuard><LowStock /></TenantRouteGuard>} />
          <Route path="stock-adjustment" element={<TenantRouteGuard><StockAdjustment /></TenantRouteGuard>} />
          <Route path="stock-transfer" element={<TenantRouteGuard><StockTransfer /></TenantRouteGuard>} />
          <Route path="purchase-history" element={<TenantRouteGuard><PurchaseHistory /></TenantRouteGuard>} />
        </Route>

        {/* 4. Sales (Quotation removed as per requirement 8) */}
        <Route path="sales">
          <Route path="invoices" element={<TenantRouteGuard><SalesInvoices /></TenantRouteGuard>} />
          <Route path="invoices/new" element={<TenantRouteGuard allowRepairBilling><CreateInvoice /></TenantRouteGuard>} />
          <Route path="orders" element={<TenantRouteGuard><SalesWorkflows initialTab="orders" /></TenantRouteGuard>} />
          <Route path="returns" element={<TenantRouteGuard><SalesWorkflows initialTab="returns" /></TenantRouteGuard>} />
          <Route path="challans" element={<TenantRouteGuard><SalesWorkflows initialTab="challans" /></TenantRouteGuard>} />
        </Route>

        {/* 5. Purchases */}
        <Route path="purchases">
          <Route path="bills" element={<TenantRouteGuard><PurchaseBills /></TenantRouteGuard>} />
          <Route path="bills/new" element={<TenantRouteGuard><CreatePurchase /></TenantRouteGuard>} />
          <Route path="orders" element={<TenantRouteGuard><PurchaseOrders /></TenantRouteGuard>} />
          <Route path="returns" element={<TenantRouteGuard><PurchaseBills /></TenantRouteGuard>} />
        </Route>

        {/* 6. Payments */}
        <Route path="payments">
          <Route path="in" element={<TenantRouteGuard><PaymentsIn /></TenantRouteGuard>} />
          <Route path="out" element={<TenantRouteGuard><PaymentsOut /></TenantRouteGuard>} />
          <Route path="cash-bank" element={<TenantRouteGuard><CashBank /></TenantRouteGuard>} />
          <Route path="cash-adjustment" element={<TenantRouteGuard><CashAdjustment /></TenantRouteGuard>} />
        </Route>

        {/* 7. Expenses */}
        <Route path="expenses" element={<TenantRouteGuard><Expenses /></TenantRouteGuard>} />

        {/* 8. Reports (9 Dedicated Working Reports) */}
        <Route path="reports">
          <Route index element={<TenantRouteGuard><Reports initialTab="sales" /></TenantRouteGuard>} />
          <Route path="sales" element={<TenantRouteGuard><Reports initialTab="sales" /></TenantRouteGuard>} />
          <Route path="purchases" element={<TenantRouteGuard><Reports initialTab="purchases" /></TenantRouteGuard>} />
          <Route path="all-transactions" element={<TenantRouteGuard><Reports initialTab="all-transactions" /></TenantRouteGuard>} />
          <Route path="profit-loss" element={<TenantRouteGuard><ProfitLossGuard /></TenantRouteGuard>} />
          <Route path="bill-wise-profit" element={<TenantRouteGuard><BillWiseProfitGuard /></TenantRouteGuard>} />
          <Route path="cash-flow" element={<TenantRouteGuard><Reports initialTab="cash-flow" /></TenantRouteGuard>} />
          <Route path="party-wise-pnl" element={<TenantRouteGuard><Reports initialTab="party-wise-pnl" /></TenantRouteGuard>} />
          <Route path="all-parties" element={<TenantRouteGuard><Reports initialTab="all-parties" /></TenantRouteGuard>} />
          <Route path="party-by-item" element={<TenantRouteGuard><Reports initialTab="party-by-item" /></TenantRouteGuard>} />
          <Route path="profit-by-item" element={<TenantRouteGuard><ProfitByItemGuard /></TenantRouteGuard>} />
          {/* Legacy fallback aliases */}
          <Route path="cash-bank" element={<TenantRouteGuard><Reports initialTab="cash-flow" /></TenantRouteGuard>} />
          <Route path="stock" element={<TenantRouteGuard><Reports initialTab="sales" /></TenantRouteGuard>} />
          <Route path="outstanding" element={<TenantRouteGuard><Reports initialTab="all-parties" /></TenantRouteGuard>} />
          <Route path="customers" element={<TenantRouteGuard><Reports initialTab="all-parties" /></TenantRouteGuard>} />
          <Route path="employee-activity" element={<TenantRouteGuard><Reports initialTab="all-transactions" /></TenantRouteGuard>} />
        </Route>

        {/* 9. Employees & Permissions */}
        <Route path="employees" element={<TenantRouteGuard><Employees /></TenantRouteGuard>} />

        {/* 10. Shops / Branches */}
        <Route path="shops" element={<TenantRouteGuard><Shops /></TenantRouteGuard>} />

        {/* 11. Settings */}
        <Route path="settings" element={<TenantRouteGuard><Settings /></TenantRouteGuard>} />

        {/* 12. Repairing Desk (Sub-sections) */}
        <Route path="repairing" element={<Repairing initialView="jobs" />} />
        <Route path="repairing/new" element={<Repairing initialView="new" />} />
        <Route path="repairing/customers" element={<Repairing initialView="customers" />} />

        {/* 13. Account Profile */}
        <Route path="profile" element={<Profile />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
