import { createSlice } from '@reduxjs/toolkit';
import { initialCategories, initialItems, initialUnits } from '../../data/seedData';

const initialState = {
  items: initialItems,
  categories: initialCategories,
  units: initialUnits,
};

export const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    addItem: (state, action) => {
      const payload = action.payload;
      const initialShopId = payload.initialShopId || 'shop-1';
      const openingStock = Number(payload.openingStock) || 0;

      // If product with this barcode or SKU already exists, reuse existing identity (Requirement 1)
      const existingItem = state.items.find(
        (i) => (payload.barcode && i.barcode === payload.barcode) ||
               (payload.sku && i.sku.toLowerCase() === payload.sku.toLowerCase())
      );
      if (existingItem) {
        if (!existingItem.stockByShop) existingItem.stockByShop = {};
        const curr = Number(existingItem.stockByShop[initialShopId] || 0);
        existingItem.stockByShop[initialShopId] = curr + Math.max(0, openingStock);
        if (payload.salePrice || payload.wholesalePrice) {
          const wp = Math.max(0, Number(payload.wholesalePrice ?? payload.salePrice) || 0);
          existingItem.salePrice = wp;
          existingItem.wholesalePrice = wp;
        }
        if (payload.retailPrice) existingItem.retailPrice = Math.max(0, Number(payload.retailPrice));
        if (payload.purchasePrice) existingItem.purchasePrice = Math.max(0, Number(payload.purchasePrice));
        if (payload.minWholesaleQty) existingItem.minWholesaleQty = Math.max(1, Number(payload.minWholesaleQty));
        if (openingStock > 0) {
          if (!existingItem.purchaseBatches) existingItem.purchaseBatches = [];
          existingItem.purchaseBatches.unshift({
            batchId: `BATCH-${Date.now().toString().slice(-6)}`,
            supplierId: payload.supplierId || 'supp-1',
            supplierName: payload.supplierName || 'Initial Stock Batch',
            invoiceNo: 'OPENING-STOCK',
            purchaseDate: new Date().toISOString().split('T')[0],
            purchaseTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            quantity: openingStock,
            purchasePrice: Number(payload.purchasePrice || existingItem.purchasePrice) || 0,
            shopId: initialShopId,
          });
        }
        return;
      }

      const wholesale = Math.max(0, Number(payload.wholesalePrice ?? payload.salePrice) || 0);
      const retail =
        Math.max(0, Number(payload.retailPrice) || Math.round(wholesale * 1.15) || 0);
      const minWholesaleQty = Math.max(1, Number(payload.minWholesaleQty) || 1);

      const newItem = {
        id: `item-${Date.now()}`,
        name: payload.name,
        sku: payload.sku || `SKU-${Date.now().toString().slice(-6)}`,
        barcode: payload.barcode || `${Math.floor(1000000000000 + Math.random() * 9000000000000)}`,
        categoryId: payload.categoryId,
        categoryName: payload.categoryName || 'General',
        brand: payload.brand || 'Generic',
        unit: payload.unit || 'Pcs',
        mrp: Math.max(0, Number(payload.mrp) || Math.round(retail * 1.1) || 0),
        salePrice: wholesale,
        wholesalePrice: wholesale,
        retailPrice: retail,
        purchasePrice: Math.max(0, Number(payload.purchasePrice) || 0),
        minWholesaleQty,
        minStock: Math.max(0, Number(payload.minStock) || 5),
        description: payload.description || '',
        stockByShop: {
          [initialShopId]: openingStock,
          ...(payload.stockByShop || {}),
        },
        purchaseBatches: openingStock > 0 ? [
          {
            batchId: `BATCH-${Date.now().toString().slice(-6)}`,
            supplierId: payload.supplierId || 'supp-1',
            supplierName: payload.supplierName || 'Initial Stock Batch',
            invoiceNo: 'OPENING-STOCK',
            purchaseDate: new Date().toISOString().split('T')[0],
            purchaseTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            quantity: openingStock,
            purchasePrice: Number(payload.purchasePrice) || 0,
            shopId: initialShopId,
          }
        ] : [],
      };
      state.items.unshift(newItem);
    },
    updateItem: (state, action) => {
      const index = state.items.findIndex((item) => item.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = {
          ...state.items[index],
          ...action.payload,
          stockByShop: action.payload.stockByShop || state.items[index].stockByShop,
          purchaseBatches: action.payload.purchaseBatches || state.items[index].purchaseBatches,
        };
      }
    },
    deleteItem: (state, action) => {
      state.items = state.items.filter((item) => item.id !== action.payload);
    },
    adjustStock: (state, action) => {
      const { itemId, shopId, type, quantity } = action.payload;
      const item = state.items.find((i) => i.id === itemId);
      if (item) {
        if (!item.stockByShop) item.stockByShop = {};
        const current = Number(item.stockByShop[shopId] || 0);
        const change = Number(quantity) || 0;
        if (type === 'Increase') {
          item.stockByShop[shopId] = current + change;
        } else {
          item.stockByShop[shopId] = Math.max(0, current - change);
        }
      }
    },
    deductStockForSale: (state, action) => {
      const { shopId, items } = action.payload;
      items.forEach((line) => {
        const item = state.items.find((i) => i.id === line.itemId);
        if (item) {
          if (!item.stockByShop) item.stockByShop = {};
          const current = Number(item.stockByShop[shopId] || 0);
          item.stockByShop[shopId] = Math.max(0, current - Number(line.quantity));
        }
      });
    },
    restoreStockForInvoice: (state, action) => {
      const { shopId, items } = action.payload;
      items.forEach((line) => {
        const item = state.items.find((i) => i.id === line.itemId);
        if (item) {
          if (!item.stockByShop) item.stockByShop = {};
          const current = Number(item.stockByShop[shopId] || 0);
          item.stockByShop[shopId] = current + Number(line.quantity);
        }
      });
    },
    transferStockBetweenShops: (state, action) => {
      const { fromShopId, toShopId, items } = action.payload;
      items.forEach((line) => {
        const item = state.items.find((i) => i.id === line.itemId);
        if (item) {
          if (!item.stockByShop) item.stockByShop = {};
          const fromCurrent = Number(item.stockByShop[fromShopId] || 0);
          const toCurrent = Number(item.stockByShop[toShopId] || 0);
          const transferQty = Number(line.quantity) || 0;

          item.stockByShop[fromShopId] = Math.max(0, fromCurrent - transferQty);
          item.stockByShop[toShopId] = toCurrent + transferQty;
        }
      });
    },
    addPurchaseStockAndBatch: (state, action) => {
      const { shopId, items, invoiceNo, purchaseDate, purchaseTime, supplierId, supplierName } = action.payload;
      items.forEach((line) => {
        const item = state.items.find((i) => i.id === line.itemId);
        if (item) {
          if (!item.stockByShop) item.stockByShop = {};
          const current = Number(item.stockByShop[shopId] || 0);
          item.stockByShop[shopId] = current + Number(line.quantity);

          if (!item.purchaseBatches) item.purchaseBatches = [];
          item.purchaseBatches.unshift({
            batchId: line.batchId || `BATCH-${Date.now().toString().slice(-4)}`,
            supplierId,
            supplierName,
            invoiceNo,
            purchaseDate,
            purchaseTime,
            quantity: Number(line.quantity),
            purchasePrice: Number(line.purchasePrice),
            shopId,
          });
        }
      });
    },
    addCategory: (state, action) => {
      const newCategory = {
        id: `cat-${Date.now()}`,
        name: action.payload.name,
      };
      state.categories.push(newCategory);
    },
    updateCategory: (state, action) => {
      const index = state.categories.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        state.categories[index] = { ...state.categories[index], ...action.payload };
      }
    },
    deleteCategory: (state, action) => {
      state.categories = state.categories.filter((c) => c.id !== action.payload);
    },
    addUnit: (state, action) => {
      const newUnit = {
        id: `unit-${Date.now()}`,
        name: action.payload.name,
        shortName: action.payload.shortName,
        precision: action.payload.precision || 0,
      };
      state.units.push(newUnit);
    },
    deleteUnit: (state, action) => {
      state.units = state.units.filter((u) => u.id !== action.payload);
    },
  },
});

export const {
  addItem,
  updateItem,
  deleteItem,
  adjustStock,
  deductStockForSale,
  restoreStockForInvoice,
  transferStockBetweenShops,
  addPurchaseStockAndBatch,
  addCategory,
  updateCategory,
  deleteCategory,
  addUnit,
  deleteUnit,
} = inventorySlice.actions;

export const selectAllItems = (state) => state.inventory.items;
export const selectAllCategories = (state) => state.inventory.categories;
export const selectAllUnits = (state) => state.inventory.units;
export const selectItemById = (state, id) => state.inventory.items.find((i) => i.id === id);

export default inventorySlice.reducer;
