import { createSlice } from '@reduxjs/toolkit';
import { initialStockTransfers } from '../../data/seedData';

const initialState = {
  transfers: initialStockTransfers,
};

export const stockTransferSlice = createSlice({
  name: 'stockTransfer',
  initialState,
  reducers: {
    createTransfer: (state, action) => {
      const payload = action.payload;
      const serial = (state.transfers.length + 1).toString().padStart(3, '0');
      const newTransfer = {
        id: `trf-${Date.now()}`,
        transferNumber: payload.transferNumber || `TRF-2026-${serial}`,
        fromShopId: payload.fromShopId,
        fromShopName: payload.fromShopName,
        toShopId: payload.toShopId,
        toShopName: payload.toShopName,
        transferDate: payload.transferDate || new Date().toISOString().split('T')[0],
        status: payload.status || 'In Transit', // Draft, In Transit, Completed, Cancelled
        notes: payload.notes || '',
        items: payload.items || [],
        createdAt: new Date().toISOString(),
      };
      state.transfers.unshift(newTransfer);
    },
    updateTransferStatus: (state, action) => {
      const { id, status } = action.payload;
      const transfer = state.transfers.find((t) => t.id === id);
      if (transfer) {
        transfer.status = status;
      }
    },
    cancelTransfer: (state, action) => {
      const transfer = state.transfers.find((t) => t.id === action.payload);
      if (transfer && transfer.status !== 'Completed') {
        transfer.status = 'Cancelled';
      }
    },
  },
});

export const { createTransfer, updateTransferStatus, cancelTransfer } = stockTransferSlice.actions;
export const selectAllTransfers = (state) => state.stockTransfer.transfers;
export const selectTransferById = (state, id) => state.stockTransfer.transfers.find((t) => t.id === id);

export default stockTransferSlice.reducer;
