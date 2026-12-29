import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ShoppingCart, Plus, ArrowRight } from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectActiveShopId, selectActiveShop } from '../../features/shops/shopSlice';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';

export const LowStock = () => {
  const navigate = useNavigate();
  const items = useAppSelector(selectAllItems);
  const activeShopId = useAppSelector(selectActiveShopId);
  const activeShop = useAppSelector(selectActiveShop);

  const lowStockItems = items.filter((item) => {
    const stock = activeShopId === 'all'
      ? Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0)
      : Number(item.stockByShop?.[activeShopId] || 0);
    return stock <= (Number(item.minStock) || 5);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Low Stock Reorder Alerts</h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">
              {lowStockItems.length} Critical
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing items below minimum threshold for <span className="font-semibold">{activeShop.name}</span>
          </p>
        </div>
        <Button
          icon={Plus}
          onClick={() => navigate('/purchases/bills/new')}
        >
          Create Inward Purchase Bill
        </Button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto vy-table-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4 font-mono">SKU</th>
                <th className="py-3 px-4 text-center">Available Stock</th>
                <th className="py-3 px-4 text-center">Min Threshold</th>
                <th className="py-3 px-4 text-center">Deficit Units</th>
                <th className="py-3 px-4 text-right">Estimated Cost to Restock</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lowStockItems.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400">
                    🎉 Excellent! No items are currently below minimum stock levels.
                  </td>
                </tr>
              ) : (
                lowStockItems.map((item) => {
                  const stock = activeShopId === 'all'
                    ? Object.values(item.stockByShop || {}).reduce((a, b) => a + Number(b || 0), 0)
                    : Number(item.stockByShop?.[activeShopId] || 0);
                  const min = Number(item.minStock) || 5;
                  const deficit = Math.max(0, min - stock);
                  const restockCost = deficit * (Number(item.purchasePrice) || 0);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="text-[10px] text-slate-400">{item.categoryName} • Brand: {item.brand}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{item.sku}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full font-extrabold text-xs bg-rose-100 text-rose-700">
                          {stock} {item.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-600">
                        {min} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-rose-600">
                        +{deficit} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        ₹{restockCost.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate('/purchases/bills/new')}
                        >
                          Restock
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
