import React, { useState } from 'react';
import { Clock, Search, Filter, History, Calendar, Package } from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { formatDate } from '../../utils/formatters';

export const PurchaseHistory = () => {
  const items = useAppSelector(selectAllItems);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);

  const [selectedItemId, setSelectedItemId] = useState('All');
  const [search, setSearch] = useState('');

  // Collect all purchase batches across items
  const allBatches = items.flatMap((item) =>
    (item.purchaseBatches || []).map((batch) => ({
      ...batch,
      itemId: item.id,
      itemName: item.name,
      itemSku: item.sku,
      unit: item.unit,
      shopName: shops.find((s) => s.id === batch.shopId)?.name || 'Mumbai Central HQ',
    }))
  );

  // Filter batches
  const filteredBatches = allBatches.filter((batch) => {
    const matchesItem = selectedItemId === 'All' || batch.itemId === selectedItemId;
    const matchesShop = activeShopId === 'all' || batch.shopId === activeShopId;
    const matchesSearch =
      batch.itemName.toLowerCase().includes(search.toLowerCase()) ||
      batch.batchId.toLowerCase().includes(search.toLowerCase()) ||
      batch.invoiceNo.toLowerCase().includes(search.toLowerCase()) ||
      batch.supplierName.toLowerCase().includes(search.toLowerCase());
    return matchesItem && matchesShop && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Purchase Inward Batches & Timestamps</h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700">
            {allBatches.length} Total Batches
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Dedicated timestamp audit trail for stock batches procured across different dates and times
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by batch ID, item, supplier, or bill #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-50 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500 font-sans"
          />
        </div>

        {/* Item Selector */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-semibold text-slate-500 shrink-0">Filter by SKU:</span>
          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500 max-w-[220px] truncate cursor-pointer"
          >
            <option value="All">All Products ({items.length})</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 font-mono">Batch ID</th>
                <th className="py-3 px-4">Item & SKU</th>
                <th className="py-3 px-4">Purchase Date & Time</th>
                <th className="py-3 px-4">Supplier Firm</th>
                <th className="py-3 px-4">Inward Bill #</th>
                <th className="py-3 px-4">Shop / Branch</th>
                <th className="py-3 px-4 text-right">Inward Qty</th>
                <th className="py-3 px-4 text-right">Unit Rate (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-slate-400">
                    No purchase history batches found.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => (
                  <tr key={batch.batchId} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {batch.batchId}
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <p className="font-semibold text-slate-900 truncate">{batch.itemName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{batch.itemSku}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{formatDate(batch.purchaseDate)}</p>
                      <p className="text-[10px] text-indigo-600 font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {batch.purchaseTime}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{batch.supplierName}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{batch.invoiceNo}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-700">
                        {batch.shopName}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700">
                      +{batch.quantity} {batch.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      ₹{batch.purchasePrice.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
