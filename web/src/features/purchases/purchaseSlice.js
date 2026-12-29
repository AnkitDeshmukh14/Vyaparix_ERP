import { createSlice } from '@reduxjs/toolkit';
import { initialPurchaseBills, initialPurchaseOrders } from '../../data/seedData';

const initialState = {
  purchaseBills: initialPurchaseBills,
  purchaseOrders: initialPurchaseOrders,
  purchaseReturns: [],
};

export const purchaseSlice = createSlice({
  name: 'purchases',
  initialState,
  reducers: {
    addPurchaseBill: (state, action) => {
      const payload = action.payload;
      const serial = (state.purchaseBills.length + 101).toString();
      const billNumber = payload.billNumber || `PUR-2026-${serial}`;
      const subtotal = Number(payload.subtotal) || 0;
      const grandTotal = Number(payload.grandTotal) || subtotal;
      const paidAmount = Number(payload.paidAmount) || 0;
      const pendingAmount = Math.max(0, grandTotal - paidAmount);

      const newBill = {
        id: `pur-${Date.now()}`,
        billNumber,
        billDate: payload.billDate || new Date().toISOString().split('T')[0],
        billTime: payload.billTime || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        shopId: payload.shopId,
        supplierId: payload.supplierId,
        supplierName: payload.supplierName,
        items: payload.items || [],
        subtotal,
        grandTotal,
        paymentMethod: payload.paymentMethod || 'Bank Transfer',
        paidAmount,
        pendingAmount,
        status: 'Received',
        attachment: payload.attachment || null,
      };
      state.purchaseBills.unshift(newBill);
    },
    cancelPurchaseBill: (state, action) => {
      const bill = state.purchaseBills.find((b) => b.id === action.payload);
      if (bill) {
        bill.status = 'Cancelled';
      }
    },
    addPurchaseOrder: (state, action) => {
      const serial = (state.purchaseOrders.length + 101).toString();
      state.purchaseOrders.unshift({
        id: `po-${Date.now()}`,
        orderNumber: `PO-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: action.payload.status || 'Pending',
        isReceived: false,
        ...action.payload,
      });
    },
    updatePurchaseOrderStatus: (state, action) => {
      const { id, status } = action.payload;
      const order = state.purchaseOrders.find((po) => po.id === id);
      if (order) {
        order.status = status;
      }
    },
    markPurchaseOrderReceived: (state, action) => {
      const order = state.purchaseOrders.find((po) => po.id === action.payload);
      if (order) {
        order.status = 'Completed';
        order.isReceived = true;
        order.receivedAt = new Date().toISOString();
      }
    },
    addPurchaseReturn: (state, action) => {
      const serial = (state.purchaseReturns.length + 101).toString();
      state.purchaseReturns.unshift({
        id: `pr-${Date.now()}`,
        returnNumber: `PR-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: 'Approved',
        ...action.payload,
      });
    },
  },
});

export const {
  addPurchaseBill,
  cancelPurchaseBill,
  addPurchaseOrder,
  updatePurchaseOrderStatus,
  markPurchaseOrderReceived,
  addPurchaseReturn,
} = purchaseSlice.actions;

export const selectAllPurchaseBills = (state) => state.purchases.purchaseBills;
export const selectPurchaseBillById = (state, id) =>
  state.purchases.purchaseBills.find((b) => b.id === id);
export const selectAllPurchaseOrders = (state) => state.purchases.purchaseOrders;
export const selectAllPurchaseReturns = (state) => state.purchases.purchaseReturns;

export default purchaseSlice.reducer;
