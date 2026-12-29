import { createSlice } from '@reduxjs/toolkit';
import { initialRepairs } from '../../data/seedData';

const initialState = {
  repairs: initialRepairs,
  repairCustomers: [],
};

export const repairSlice = createSlice({
  name: 'repairs',
  initialState,
  reducers: {
    addRepairJob: (state, action) => {
      const serial = (state.repairs.length + 101).toString();
      state.repairs.unshift({
        id: action.payload.id || `rep-${Date.now()}`,
        ticketNumber: action.payload.ticketNumber || `REP-2026-${serial}`,
        date: new Date().toISOString().split('T')[0],
        status: 'Pending',
        brand: '',
        selectedIssues: [],
        selectedParts: [],
        priority: 'Normal',
        deviceImage: '',
        billedInvoiceId: null,
        billedInvoiceNumber: '',
        finalAmount: null,
        ...action.payload,
        estimatedCost: Math.max(0, Number(action.payload.estimatedCost) || 0),
        advancePaid: Math.max(0, Number(action.payload.advancePaid) || 0),
      });
    },
    updateRepairStatus: (state, action) => {
      const { id, status } = action.payload;
      const job = state.repairs.find((r) => r.id === id);
      if (job) {
        job.status = status;
      }
    },
    markRepairBilled: (state, action) => {
      const { id, finalAmount, billedInvoiceId, billedInvoiceNumber } = action.payload;
      const job = state.repairs.find((r) => r.id === id);
      if (job) {
        job.finalAmount = Math.max(0, Number(finalAmount) || Number(job.estimatedCost) || 0);
        job.billedInvoiceId = billedInvoiceId;
        job.billedInvoiceNumber = billedInvoiceNumber;
        job.billedAt = new Date().toISOString();
      }
    },
    deleteRepairJob: (state, action) => {
      state.repairs = state.repairs.filter((r) => r.id !== action.payload);
    },
    addRepairCustomer: (state, action) => {
      if (!Array.isArray(state.repairCustomers)) state.repairCustomers = [];
      const payload = action.payload || {};
      const exists = state.repairCustomers.some(
        (c) =>
          (payload.id && c.id === payload.id) ||
          (payload.name && c.name?.toLowerCase() === payload.name.toLowerCase()) ||
          (payload.phone && c.phone && c.phone === payload.phone)
      );
      if (exists) return;
      state.repairCustomers.unshift({
        id: payload.id || `rcust-${Date.now()}`,
        name: payload.name || '',
        phone: payload.phone || '',
        email: payload.email || '',
        address: payload.address || '',
        notes: payload.notes || '',
        createdAt: new Date().toISOString(),
      });
    },
    updateRepairCustomer: (state, action) => {
      if (!Array.isArray(state.repairCustomers)) state.repairCustomers = [];
      const idx = state.repairCustomers.findIndex((c) => c.id === action.payload?.id);
      if (idx !== -1) {
        state.repairCustomers[idx] = { ...state.repairCustomers[idx], ...action.payload };
      }
    },
    deleteRepairCustomer: (state, action) => {
      if (!Array.isArray(state.repairCustomers)) state.repairCustomers = [];
      state.repairCustomers = state.repairCustomers.filter((c) => c.id !== action.payload);
    },
  },
});

export const {
  addRepairJob,
  updateRepairStatus,
  markRepairBilled,
  deleteRepairJob,
  addRepairCustomer,
  updateRepairCustomer,
  deleteRepairCustomer,
} = repairSlice.actions;
export const selectAllRepairs = (state) => state.repairs?.repairs || [];
export const selectAllRepairCustomers = (state) => state.repairs?.repairCustomers || [];

export default repairSlice.reducer;
