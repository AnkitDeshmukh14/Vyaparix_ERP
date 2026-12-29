import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingCart,
  Truck,
  CreditCard,
  Receipt,
  BarChart3,
  UserCheck,
  Settings,
  ChevronDown,
  ChevronRight,
  ArrowRightLeft,
  Sliders,
  Clock,
  Building2,
  Lock,
  Boxes,
  Wrench,
  Crown,
} from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectSettings } from '../../features/settings/settingsSlice';
import { hasPermission } from '../../utils/permissionUtils';

export const Sidebar = ({ isMobileOpen, onCloseMobile }) => {
  const navigate = useNavigate();
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const items = useAppSelector(selectAllItems);
  const settings = useAppSelector(selectSettings);

  // Calculate low stock alert count
  const lowStockCount = items.filter((item) => {
    const totalStock = Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0);
    return totalStock <= (Number(item.minStock) || 5);
  }).length;

  // On login: all collapsible sections closed so only Dashboard is active; only 1 open at a time (accordion)
  const [openSections, setOpenSections] = useState({
    parties: false,
    inventory: false,
    sales: false,
    purchases: false,
    payments: false,
    reports: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => {
      const nextVal = !prev[key];
      return {
        parties: false,
        inventory: false,
        sales: false,
        purchases: false,
        payments: false,
        reports: false,
        [key]: nextVal,
      };
    });
  };

  const canAccess = (perm) => hasPermission(currentUser, perm, rolesPermissions);

  const navItemClass = ({ isActive }) =>
    `flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${isActive
      ? 'bg-indigo-50 text-indigo-700 font-semibold border-l-3 border-indigo-600'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  const subNavItemClass = ({ isActive }) =>
    `flex items-center justify-between px-3 py-1.5 text-xs rounded-md transition-colors pl-8 ${isActive
      ? 'text-indigo-600 font-semibold bg-indigo-50/70'
      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
    }`;

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        {/* Brand Header (Dynamic Logo & Name from Settings) */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100 bg-white shrink-0">
          <NavLink to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-sm shadow-indigo-200 overflow-hidden shrink-0">
              {settings?.logoUrl ? (
                <img src={settings.logoUrl} alt={settings.appName || 'Logo'} className="w-full h-full object-contain bg-white p-0.5" />
              ) : (
                <Boxes className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-tight text-slate-900 truncate">
                  {settings?.appName || 'Vyaparix'}
                </span>
                {settings?.appBadge !== '' && (
                  <span className="text-[10px] uppercase font-bold tracking-wider bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded shrink-0">
                    {settings?.appBadge || 'OS'}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 font-medium truncate">
                {settings?.appSubtitle || 'Business & Inventory ERP'}
              </p>
            </div>
          </NavLink>
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1 text-sm">
          {/* 1. Dashboard */}
          <NavLink to="/" end className={navItemClass} onClick={onCloseMobile}>
            <LayoutDashboard className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Dashboard</span>
          </NavLink>

          {/* 2. Parties */}
          <div>
            <button
              onClick={() => toggleSection('parties')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Parties</span>
              </div>
              {openSections.parties ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.parties && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/customers/retail" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Retail &amp; Repair Customers</span>
                </NavLink>
                <NavLink to="/customers/wholesale" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Wholesale &amp; Business</span>
                </NavLink>
                <NavLink to="/suppliers" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Suppliers</span>
                </NavLink>
              </div>
            )}
          </div>

          {/* 3. Items & Inventory */}
          <div>
            <button
              onClick={() => toggleSection('inventory')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Items & Inventory</span>
              </div>
              {openSections.inventory ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.inventory && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/inventory/items" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>All Items</span>
                </NavLink>
                <NavLink to="/inventory/categories" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Categories</span>
                </NavLink>
                <NavLink to="/inventory/units" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Units</span>
                </NavLink>
                <NavLink to="/inventory/stock-summary" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Stock Summary</span>
                </NavLink>
                <NavLink to="/inventory/low-stock" className={subNavItemClass} onClick={onCloseMobile}>
                  <div className="flex items-center gap-1.5">
                    <span>Low Stock</span>
                  </div>
                  {lowStockCount > 0 && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-rose-100 text-rose-700">
                      {lowStockCount}
                    </span>
                  )}
                </NavLink>

                {/* Stock Adjustment (Strictly hidden from unauthorized staff) */}
                {canAccess('stock_adjustment') ? (
                  <NavLink to="/inventory/stock-adjustment" className={subNavItemClass} onClick={onCloseMobile}>
                    <div className="flex items-center gap-1.5">
                      <Sliders className="w-3 h-3 text-indigo-500" />
                      <span>Stock Adjustment</span>
                    </div>
                  </NavLink>
                ) : (
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs rounded-md pl-8 text-slate-300 cursor-not-allowed select-none" title="Restricted for Staff role">
                    <span className="flex items-center gap-1.5">
                      <span>Stock Adjustment</span>
                    </span>
                    <Lock className="w-3 h-3 text-slate-300" />
                  </div>
                )}

                {/* Stock Transfer */}
                <NavLink to="/inventory/stock-transfer" className={subNavItemClass} onClick={onCloseMobile}>
                  <div className="flex items-center gap-1.5">
                    <ArrowRightLeft className="w-3 h-3 text-indigo-500" />
                    <span>Stock Transfer</span>
                  </div>
                </NavLink>

                {/* Purchase History with Batches */}
                <NavLink to="/inventory/purchase-history" className={subNavItemClass} onClick={onCloseMobile}>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-indigo-500" />
                    <span>Purchase History</span>
                  </div>
                </NavLink>
              </div>
            )}
          </div>

          {/* 4. Sales */}
          <div>
            <button
              onClick={() => toggleSection('sales')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Sales</span>
              </div>
              {openSections.sales ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.sales && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/sales/invoices" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Sale Invoices</span>
                </NavLink>
                <NavLink to="/payments/in" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Payment In</span>
                </NavLink>
                <NavLink to="/sales/orders" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Sale Orders</span>
                </NavLink>
                <NavLink to="/sales/returns" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Sale Returns</span>
                </NavLink>
              </div>
            )}
          </div>

          {/* 5. Purchases (Requirement 4: Purchase Bills, Payment Out, Purchase Orders) */}
          <div>
            <button
              onClick={() => toggleSection('purchases')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Purchases</span>
              </div>
              {openSections.purchases ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.purchases && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/purchases/bills" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Purchase Bills</span>
                </NavLink>
                <NavLink to="/payments/out" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Payment Out</span>
                </NavLink>
                <NavLink to="/purchases/orders" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Purchase Orders</span>
                </NavLink>
              </div>
            )}
          </div>

          {/* 6. Payments */}
          <div>
            <button
              onClick={() => toggleSection('payments')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <CreditCard className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Payments & Cash</span>
              </div>
              {openSections.payments ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.payments && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/payments/in" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Payment In (Customer)</span>
                </NavLink>
                <NavLink to="/payments/out" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Payment Out (Supplier)</span>
                </NavLink>
                <NavLink to="/payments/cash-bank" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>Cash & Bank</span>
                </NavLink>

                {/* Cash Adjustment (Strictly hidden from unauthorized staff) */}
                {canAccess('cash_adjustment') ? (
                  <NavLink to="/payments/cash-adjustment" className={subNavItemClass} onClick={onCloseMobile}>
                    <div className="flex items-center gap-1.5">
                      <Sliders className="w-3 h-3 text-indigo-500" />
                      <span>Cash Adjustment</span>
                    </div>
                  </NavLink>
                ) : (
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs rounded-md pl-8 text-slate-300 cursor-not-allowed select-none" title="Admin only">
                    <span>Cash Adjustment</span>
                    <Lock className="w-3 h-3 text-slate-300" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 7. Expenses */}
          <NavLink to="/expenses" className={navItemClass} onClick={onCloseMobile}>
            <Receipt className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Expenses</span>
          </NavLink>

          {/* 8. Repairing */}
          <NavLink to="/repairing" className={navItemClass} onClick={onCloseMobile}>
            <Wrench className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Repairing</span>
          </NavLink>

          {/* 8. Reports */}
          <div>
            <button
              onClick={() => toggleSection('reports')}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Reports</span>
              </div>
              {openSections.reports ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {openSections.reports && (
              <div className="mt-0.5 space-y-0.5">
                <NavLink to="/reports/sales" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>1. Sale Report</span>
                </NavLink>
                <NavLink to="/reports/purchases" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>2. Purchase Report</span>
                </NavLink>
                <NavLink to="/reports/all-transactions" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>3. All Transactions</span>
                </NavLink>
                {canAccess('view_profit_loss') && (
                  <NavLink to="/reports/profit-loss" className={subNavItemClass} onClick={onCloseMobile}>
                    <span>4. Profit & Loss</span>
                  </NavLink>
                )}
                {canAccess('view_profit_loss') && (
                  <NavLink to="/reports/bill-wise-profit" className={subNavItemClass} onClick={onCloseMobile}>
                    <span>5. Bill Wise Profit</span>
                  </NavLink>
                )}
                <NavLink to="/reports/cash-flow" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>6. Cash Flow</span>
                </NavLink>
                <NavLink to="/reports/party-wise-pnl" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>7. Party Wise P&L</span>
                </NavLink>
                <NavLink to="/reports/all-parties" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>8. All Parties</span>
                </NavLink>
                <NavLink to="/reports/party-by-item" className={subNavItemClass} onClick={onCloseMobile}>
                  <span>9. Party Report by Item</span>
                </NavLink>
                {canAccess('view_profit_loss') && (
                  <NavLink to="/reports/profit-by-item" className={subNavItemClass} onClick={onCloseMobile}>
                    <span>10. P&L by Item</span>
                  </NavLink>
                )}
              </div>
            )}
          </div>

          {/* 9. Employees & Permissions */}
          {canAccess('view_employees') && (
            <NavLink to="/employees" className={navItemClass} onClick={onCloseMobile}>
              <UserCheck className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Employees & Roles</span>
            </NavLink>
          )}

          {/* 10. Shops / Branches */}
          <NavLink to="/shops" className={navItemClass} onClick={onCloseMobile}>
            <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Shops & Branches</span>
          </NavLink>

          {/* 11. Settings */}
          {canAccess('view_settings') && (
            <NavLink to="/settings" className={navItemClass} onClick={onCloseMobile}>
              <Settings className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Settings</span>
            </NavLink>
          )}

          {/* 12. My Subscription & License (Admin) */}
          {currentUser?.role === 'Admin' && (
            <NavLink to="/subscription" className={navItemClass} onClick={onCloseMobile}>
              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Subscription &amp; Plan</span>
            </NavLink>
          )}
        </div>

        {/* Clickable User Profile Card at bottom -> Opens dedicated Profile page */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/70 shrink-0">
          <button
            type="button"
            onClick={() => {
              navigate('/profile');
              onCloseMobile?.();
            }}
            title="View Profile & Change Password"
            className="w-full flex items-center gap-3 p-1.5 -m-1.5 rounded-xl hover:bg-indigo-50/80 transition-colors text-left cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs uppercase shrink-0 overflow-hidden group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              {currentUser?.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser?.name} className="w-full h-full object-cover" />
              ) : (
                currentUser?.name?.slice(0, 2) || 'AD'
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-800 truncate">{currentUser?.name}</p>
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${currentUser?.role === 'Admin' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-700'
                  }`}>
                  {currentUser?.role}
                </span>
                <span className="text-[10px] text-slate-400">@{currentUser?.username}</span>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0" />
          </button>
        </div>
      </aside>
    </>
  );
};
