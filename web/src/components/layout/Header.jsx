import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Building2,
  Search,
  Bell,
  ChevronDown,
  Check,
  LogOut,
  Shield,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectAllShops, selectActiveShopId, setActiveShop } from '../../features/shops/shopSlice';
import { selectCurrentUser, logout } from '../../features/auth/authSlice';
import { selectAllActivities } from '../../features/activity/activitySlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllCustomers } from '../../features/customers/customerSlice';
import { selectAllInvoices } from '../../features/sales/salesSlice';
import { formatDateTime, getWholesalePrice } from '../../utils/formatters';

export const Header = ({ onOpenMobileSidebar }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);
  const activities = useAppSelector(selectAllActivities);
  const items = useAppSelector(selectAllItems);
  const customers = useAppSelector(selectAllCustomers);
  const invoices = useAppSelector(selectAllInvoices);

  const [isShopDropdownOpen, setIsShopDropdownOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const isAdmin = currentUser?.role === 'Admin';
  const canSwitchShops = isAdmin && shops.length > 1;

  // Universal Search scoped cleanly to active shop where applicable
  const searchResults = searchQuery.trim()
    ? {
      items: items
        .filter(
          (i) =>
            i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            i.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
            i.barcode.includes(searchQuery)
        )
        .slice(0, 4),
      customers: customers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (c.phone || '').includes(searchQuery)
        )
        .slice(0, 4),
      invoices: invoices
        .filter(
          (inv) =>
            (activeShopId === 'all' || inv.shopId === activeShopId) &&
            (inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
              (inv.barcodeNumber || '').toLowerCase().includes(searchQuery.toLowerCase()))
        )
        .slice(0, 4),
    }
    : null;

  const currentShopName =
    activeShopId === 'all' && shops.length > 1
      ? 'Combined (All Shops)'
      : shops.find((s) => s.id === activeShopId)?.name || shops[0]?.name || 'Main Shop';

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile menu & Shop Selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onOpenMobileSidebar}
          className="p-2 -ml-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 lg:hidden cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Shop Indicator / Switcher (Single-shop tenants see their shop name directly; multi-branch admins get switcher) */}
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              if (!canSwitchShops) return;
              setIsShopDropdownOpen(!isShopDropdownOpen);
              setIsNotifOpen(false);
            }}
            className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-800 transition-colors ${canSwitchShops ? 'hover:bg-slate-100 cursor-pointer' : 'cursor-default'
              }`}
          >
            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="max-w-[140px] sm:max-w-[230px] truncate">{currentShopName}</span>
            {canSwitchShops && <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          </button>

          {canSwitchShops && isShopDropdownOpen && (
            <div className="absolute left-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Select Shop (Strict Shop Data)
              </div>

              {shops.map((shop) => (
                <button
                  key={shop.id}
                  onClick={() => {
                    dispatch(setActiveShop(shop.id));
                    setIsShopDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left hover:bg-slate-50 cursor-pointer ${activeShopId === shop.id ? 'text-indigo-600 bg-indigo-50/50 font-semibold' : 'text-slate-700'
                    }`}
                >
                  <div>
                    <p className="font-medium">{shop.name}</p>
                    <p className="text-[10px] text-slate-400">{shop.code}</p>
                  </div>
                  {activeShopId === shop.id && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
                </button>
              ))}

              <div className="border-t border-slate-100 my-1" />

              <button
                onClick={() => {
                  dispatch(setActiveShop('all'));
                  setIsShopDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left hover:bg-slate-50 cursor-pointer ${activeShopId === 'all' ? 'text-indigo-600 bg-indigo-50/50 font-semibold' : 'text-slate-700'
                  }`}
              >
                <div>
                  <p className="font-semibold">Combined (Both Shops Reports)</p>
                  <p className="text-[10px] text-slate-400">Cashflow &amp; Profit/Loss overview</p>
                </div>
                {activeShopId === 'all' && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Middle: Universal Search Bar */}
      <div className="flex-1 max-w-md hidden md:block relative">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search items, barcode, customer, invoice #..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setTimeout(() => setIsSearchFocused(false), 180)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-100 hover:bg-slate-200/70 focus:bg-white text-xs rounded-lg border border-transparent focus:border-indigo-400 focus:outline-none transition-all placeholder:text-slate-400"
          />
        </div>

        {isSearchFocused && searchQuery.trim() && searchResults && (
          <div className="absolute left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 max-h-96 overflow-y-auto">
            {searchResults.items.length > 0 && (
              <div className="mb-2">
                <p className="text-[10px] uppercase font-bold text-slate-400 px-2 py-1">Items</p>
                {searchResults.items.map((i) => (
                  <div
                    key={i.id}
                    onMouseDown={() => {
                      navigate('/inventory/items');
                      setSearchQuery('');
                    }}
                    className="p-2 hover:bg-slate-50 rounded-lg cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{i.name}</p>
                      <p className="text-[10px] text-slate-400 font-mono">BC: {i.barcode}</p>
                    </div>
                    <span className="font-bold text-indigo-600">₹{getWholesalePrice(i)}</span>
                  </div>
                ))}
              </div>
            )}

            {searchResults.customers.length > 0 && (
              <div className="mb-2 border-t border-slate-100 pt-1">
                <p className="text-[10px] uppercase font-bold text-slate-400 px-2 py-1">Customers</p>
                {searchResults.customers.map((c) => (
                  <div
                    key={c.id}
                    onMouseDown={() => {
                      navigate(
                        c.customerType === 'Wholesaler' || c.customerType === 'Corporate'
                          ? '/customers/wholesale'
                          : '/customers/retail'
                      );
                      setSearchQuery('');
                    }}
                    className="p-2 hover:bg-slate-50 rounded-lg cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{c.name}</p>
                      <p className="text-[10px] text-slate-400">Ph: {c.phone}</p>
                    </div>
                    <span className="text-[10px] text-slate-500">{c.customerType}</span>
                  </div>
                ))}
              </div>
            )}

            {searchResults.invoices.length > 0 && (
              <div className="border-t border-slate-100 pt-1">
                <p className="text-[10px] uppercase font-bold text-slate-400 px-2 py-1">Invoices</p>
                {searchResults.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    onMouseDown={() => {
                      navigate('/sales/invoices');
                      setSearchQuery('');
                    }}
                    className="p-2 hover:bg-slate-50 rounded-lg cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{inv.invoiceNumber}</p>
                      <p className="text-[10px] text-slate-400">{inv.customerName}</p>
                    </div>
                    <span className="font-bold text-slate-700">₹{inv.grandTotal}</span>
                  </div>
                ))}
              </div>
            )}

            {searchResults.items.length === 0 &&
              searchResults.customers.length === 0 &&
              searchResults.invoices.length === 0 && (
                <p className="p-4 text-xs text-center text-slate-400">No matching records found.</p>
              )}
          </div>
        )}
      </div>

      {/* Right Controls: Notifications & Signed-in User Badge + Sign Out */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative">
          <button
            onClick={() => {
              setIsNotifOpen(!isNotifOpen);
              setIsShopDropdownOpen(false);
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors relative cursor-pointer"
            title="Recent Activity"
          >
            <Bell className="w-4 h-4" />
            {activities.length > 0 && (
              <span className="w-2 h-2 bg-indigo-600 rounded-full absolute top-1.5 right-1.5 ring-2 ring-white" />
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50">
              <div className="px-4 py-1.5 border-b border-slate-100 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900">Recent Audit Activity</p>
                <span className="text-[10px] text-slate-400">{activities.length} logged</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
                {activities.length === 0 ? (
                  <p className="p-4 text-xs text-center text-slate-400">No activity recorded yet.</p>
                ) : (
                  activities.slice(0, 8).map((act) => (
                    <div key={act.id} className="p-3 hover:bg-slate-50 text-xs">
                      <p className="font-semibold text-slate-800">{act.action}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{act.details}</p>
                      <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                        <span>{act.userName}</span>
                        <span>{formatDateTime(act.timestamp)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
          <Shield className="w-3.5 h-3.5 text-indigo-600" />
          <span className="max-w-[100px] truncate">{currentUser?.name}</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 font-bold">
            {currentUser?.role}
          </span>
        </div>

        <button
          onClick={handleLogout}
          title="Sign Out"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
