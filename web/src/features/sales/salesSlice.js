import { createSlice } from '@reduxjs/toolkit';
import {
  initialSalesInvoices,
  initialSalesOrders,
  initialSalesReturns,
  initialDeliveryChallans,
} from '../../data/seedData';

const initialState = {
  invoices: initialSalesInvoices,
  salesOrders: initialSalesOrders,
  salesReturns: initialSalesReturns,
  deliveryChallans: initialDeliveryChallans,
};

export const salesSlice = createSlice({
  name: 'sales',
  initialState,
  reducers: {
    addInvoice: (state, action) => {
      const payload = action.payload;
      const serial = (state.invoices.length + 101).toString();
      const invoiceNumber = payload.invoiceNumber || `INV-2026-${serial}`;
      const barcodeNumber = payload.barcodeNumber || invoiceNumber.replace(/[^A-Za-z0-9]/g, '');

      // Tax-free calculation: Subtotal - Discount = Grand Total
      const subtotal = Number(payload.subtotal) || 0;
      const totalDiscount = Number(payload.totalDiscount) || 0;
      const grandTotal = Number(payload.grandTotal) || Math.max(0, subtotal - totalDiscount);
      const paidAmount = Number(payload.paidAmount) || 0;
      const pendingAmount = Math.max(0, grandTotal - paidAmount);

      const newInvoice = {
        id: payload.id || `inv-${Date.now()}`,
        invoiceNumber,
        barcodeNumber,
        invoiceDate: payload.invoiceDate || new Date().toISOString().split('T')[0],
        invoiceTime: payload.invoiceTime || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        shopId: payload.shopId,
        shopName: payload.shopName,
        customerId: payload.customerId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        items: payload.items || [],
        subtotal,
        totalDiscount,
        grandTotal,
        paymentBreakdown: payload.paymentBreakdown || {
          cash: 0,
          upi: 0,
          bank: 0,
          card: 0,
        },
        paidAmount,
        pendingAmount,
        paymentStatus: pendingAmount <= 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Unpaid'),
        status: 'Active',
        priceMode: payload.priceMode || 'Wholesale',
        notes: payload.notes || '',
        attachment: payload.attachment || null,
      };

      state.invoices.unshift(newInvoice);
    },
    updateInvoice: (state, action) => {
      const index = state.invoices.findIndex((inv) => inv.id === action.payload.id);
      if (index !== -1) {
        state.invoices[index] = { ...state.invoices[index], ...action.payload };
      }
    },
    cancelInvoice: (state, action) => {
      const invoice = state.invoices.find((inv) => inv.id === action.payload);
      if (invoice) {
        invoice.status = 'Cancelled';
        invoice.pendingAmount = 0;
      }
    },
    addSalesOrder: (state, action) => {
      const serial = (state.salesOrders.length + 101).toString();
      state.salesOrders.unshift({
        id: `so-${Date.now()}`,
        orderNumber: `SO-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: action.payload.status || 'Pending',
        ...action.payload,
      });
    },
    updateSalesOrderStatus: (state, action) => {
      const { id, status } = action.payload;
      const order = state.salesOrders.find((so) => so.id === id);
      if (order) {
        order.status = status;
      }
    },
    addSalesReturn: (state, action) => {
      const serial = (state.salesReturns.length + 101).toString();
      state.salesReturns.unshift({
        id: `sr-${Date.now()}`,
        returnNumber: `SR-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: 'Approved',
        ...action.payload,
      });
    },
    addDeliveryChallan: (state, action) => {
      const serial = (state.deliveryChallans.length + 101).toString();
      state.deliveryChallans.unshift({
        id: `dc-${Date.now()}`,
        challanNumber: `DC-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: 'Dispatched',
        ...action.payload,
      });
    },
  },
});

export const {
  addInvoice,
  updateInvoice,
  cancelInvoice,
  addSalesOrder,
  updateSalesOrderStatus,
  addSalesReturn,
  addDeliveryChallan,
} = salesSlice.actions;

export const selectAllInvoices = (state) => state.sales.invoices;
export const selectInvoiceById = (state, id) =>
  state.sales.invoices.find((inv) => inv.id === id);
export const selectInvoiceByBarcode = (state, barcode) =>
  state.sales.invoices.find((inv) => inv.barcodeNumber === barcode || inv.invoiceNumber === barcode);
export const selectAllSalesOrders = (state) => state.sales.salesOrders;
export const selectAllSalesReturns = (state) => state.sales.salesReturns;
export const selectAllDeliveryChallans = (state) => state.sales.deliveryChallans;

export default salesSlice.reducer;
