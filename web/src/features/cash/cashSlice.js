import { createSlice } from '@reduxjs/toolkit';
import { initialCashAdjustments } from '../../data/seedData';

const initialState = {
  cashAdjustments: initialCashAdjustments,
  reasons: [
    'Partner Capital Infusion',
    'Cash Deposited to Bank Account',
    'Cash Withdrawn from Bank for Counter',
    'Float / Till Discrepancy Correction',
    'Owner Personal Drawing',
    'Petty Cash Top-up',
    'Other Cash Correction',
  ],
};

export const cashSlice = createSlice({
  name: 'cash',
  initialState,
  reducers: {
    addCashAdjustment: (state, action) => {
      const payload = action.payload;
      // Redux-level permission guard
      if (payload.userRole === 'Staff' && !payload.allowStaffOverride) {
        console.error('Permission Denied: Staff users are not authorized to adjust cash.');
        return;
      }

      const serial = (state.cashAdjustments.length + 1).toString().padStart(2, '0');
      const newAdjustment = {
        id: `cadj-${Date.now()}`,
        adjustmentNumber: payload.adjustmentNumber || `CADJ-2026-${serial}`,
        date: payload.date || new Date().toISOString().split('T')[0],
        shopId: payload.shopId || 'shop-1',
        type: payload.type || 'Increase', // Increase | Decrease
        amount: Number(payload.amount) || 0,
        reason: payload.reason || 'Petty Cash Top-up',
        notes: payload.notes || '',
        adjustedBy: payload.adjustedBy || 'System Admin',
        createdAt: new Date().toISOString(),
      };
      state.cashAdjustments.unshift(newAdjustment);
    },
  },
});

export const { addCashAdjustment } = cashSlice.actions;
export const selectAllCashAdjustments = (state) => state.cash.cashAdjustments;
export const selectCashAdjustmentReasons = (state) => state.cash.reasons;

export default cashSlice.reducer;
