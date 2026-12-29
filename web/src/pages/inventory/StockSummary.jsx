import React from 'react';
import { useAppSelector } from '../../app/hooks';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId, selectActiveShop } from '../../features/shops/shopSlice';
import { formatCurrency, formatNumber } from '../../utils/formatters';

export const StockSummary = () => {
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const activeShop = useAppSelector(selectActiveShop);

  const visibleShops =
    activeShopId === 'all' ? shops : shops.filter((s) => s.id === activeShopId);

  const getScopedQty = (item) =>
    activeShopId === 'all'
      ? Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0)
      : Number(item.stockByShop?.[activeShopId] || 0);

  // Valuations scoped cleanly to selected branch or Combined when Admin picks Combined View
  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let totalPieces = 0;

  items.forEach((item) => {
    const qty = getScopedQty(item);
    totalPieces += qty;
    totalCostValuation += qty * (Number(item.purchasePrice) || 0);
    totalRetailValuation += qty * (Number(item.wholesalePrice ?? item.salePrice) || 0);
  });

  const potentialGrossProfit = totalRetailValuation - totalCostValuation;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Stock Summary &amp; Valuation</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Inventory asset valuation for <span className="font-semibold text-indigo-600">{activeShop?.name}</span>
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Total Stock Asset Value (Cost)</span>
          <p className="text-2xl font-extrabold text-indigo-600 mt-2">{formatCurrency(totalCostValuation, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Valued at unit purchase price</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Total Retail Value</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{formatCurrency(totalRetailValuation, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Valued at current sale price</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Potential Gross Profit</span>
          <p className="text-2xl font-extrabold text-emerald-600 mt-2">{formatCurrency(potentialGrossProfit, false)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Projected gross realization</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-400">Total Quantity on Hand</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{formatNumber(totalPieces)} units</p>
          <p className="text-[11px] text-slate-400 mt-1">Across {items.length} unique SKUs</p>
        </div>
      </div>

      {/* Multi-Shop Stock Matrix Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">
            {activeShopId === 'all' ? 'Combined Shop-Wise Stock Matrix' : `${activeShop?.name} Stock Valuation`}
          </h3>
          <span className="text-xs text-slate-400">
            {activeShopId === 'all' ? 'Combined view across all branches' : 'Strictly active branch stock'}
          </span>
        </div>
        <div className="overflow-x-auto vy-table-scroll-compact">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4 font-mono">SKU</th>
                <th className="py-3 px-4 text-right">Purchase Price</th>
                {visibleShops.map((s) => (
                  <th key={s.id} className="py-3 px-4 text-center font-semibold">
                    {s.name.split(' ')[0]} Stock
                  </th>
                ))}
                {activeShopId === 'all' && (
                  <th className="py-3 px-4 text-center font-bold text-indigo-700">Combined Stock</th>
                )}
                <th className="py-3 px-4 text-right">Stock Valuation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const scopedQty = getScopedQty(item);
                const itemValuation = scopedQty * (Number(item.purchasePrice) || 0);

                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{item.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{item.sku}</td>
                    <td className="py-3 px-4 text-right text-slate-700">₹{item.purchasePrice}</td>
                    {visibleShops.map((s) => {
                      const shopStock = item.stockByShop?.[s.id] || 0;
                      return (
                        <td key={s.id} className="py-3 px-4 text-center font-medium">
                          <span className={`px-2 py-0.5 rounded text-xs ${shopStock <= 5 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-800'}`}>
                            {shopStock} {item.unit}
                          </span>
                        </td>
                      );
                    })}
                    {activeShopId === 'all' && (
                      <td className="py-3 px-4 text-center font-extrabold text-indigo-600">
                        {scopedQty} {item.unit}
                      </td>
                    )}
                    <td className="py-3 px-4 text-right font-bold text-slate-800">
                      {formatCurrency(itemValuation, false)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
