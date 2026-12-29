import { createSlice } from '@reduxjs/toolkit';
import { initialStockAdjustments } from '../../data/seedData';

const initialState = {
  adjustments: initialStockAdjustments,
  reasons: [
    'Damaged',
    'Lost',
    'Expired',
    'Physical Stock Correction',
    'Sample / Promotion Given',
    'Found Unrecorded',
    'Other',
  ],
};

export const stockAdjustmentSlice = createSlice({
  name: 'stockAdjustment',
  initialState,
  reducers: {
    addAdjustment: (state, action) => {
      const payload = action.payload;
      // Redux-level permission guard
      if (payload.userRole === 'Staff' && !payload.allowStaffOverride) {
        console.error('Permission Denied: Staff users are not authorized to adjust stock.');
        return;
      }

      const serial = (state.adjustments.length + 1).toString().padStart(2, '0');
      const newAdjustment = {
        id: `adj-${Date.now()}`,
        adjustmentNumber: payload.adjustmentNumber || `ADJ-2026-${serial}`,
        date: payload.date || new Date().toISOString().split('T')[0],
        itemId: payload.itemId,
        itemName: payload.itemName,
        sku: payload.sku,
        shopId: payload.shopId,
        type: payload.type, // 'Increase' | 'Decrease'
        quantity: Number(payload.quantity) || 0,
        reason: payload.reason || 'Physical Stock Correction',
        notes: payload.notes || '',
        adjustedBy: payload.adjustedBy || 'System Admin',
        createdAt: new Date().toISOString(),
      };
      state.adjustments.unshift(newAdjustment);
    },
  },
});

export const { addAdjustment } = stockAdjustmentSlice.actions;
export const selectAllAdjustments = (state) => state.stockAdjustment.adjustments;
export const selectAdjustmentReasons = (state) => state.stockAdjustment.reasons;

export default stockAdjustmentSlice.reducer;
