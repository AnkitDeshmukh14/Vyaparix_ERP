import { createSlice } from '@reduxjs/toolkit';
import { initialPayments } from '../../data/seedData';

const initialState = {
  payments: initialPayments,
};

export const paymentSlice = createSlice({
  name: 'payments',
  initialState,
  reducers: {
    addPayment: (state, action) => {
      const payload = action.payload;
      const isOnline = ['UPI', 'Bank Transfer', 'Card', 'Cheque'].includes(payload.paymentMethod);
      const isPaymentIn = payload.type === 'Payment In';
      const serial = (state.payments.length + 1).toString().padStart(3, '0');
      const receiptNo = payload.receiptNo || (isPaymentIn ? `REC-2026-${serial}` : `VOU-2026-${serial}`);

      const newPayment = {
        id: `pay-${Date.now()}`,
        receiptNo,
        type: payload.type || 'Payment In',
        date: payload.date || new Date().toISOString().split('T')[0],
        time: payload.time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        partyType: payload.partyType || (isPaymentIn ? 'Customer' : 'Supplier'),
        partyId: payload.partyId,
        partyName: payload.partyName,
        amount: Number(payload.amount) || 0,
        paymentMethod: payload.paymentMethod || 'Cash',
        isOnline,
        shopId: payload.shopId || 'shop-1',
        reference: payload.reference || '',
        notes: payload.notes || '',
      };

      state.payments.unshift(newPayment);
    },
    deletePayment: (state, action) => {
      state.payments = state.payments.filter((p) => p.id !== action.payload);
    },
  },
});

export const { addPayment, deletePayment } = paymentSlice.actions;
export const selectAllPayments = (state) => state.payments.payments;
export const selectPaymentById = (state, id) => state.payments.payments.find((p) => p.id === id);

export default paymentSlice.reducer;
