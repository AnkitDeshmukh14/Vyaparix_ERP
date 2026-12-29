import { createSlice } from '@reduxjs/toolkit';
import { initialSuppliers } from '../../data/seedData';

const initialState = {
  suppliers: initialSuppliers,
};

export const supplierSlice = createSlice({
  name: 'suppliers',
  initialState,
  reducers: {
    addSupplier: (state, action) => {
      const newSupplier = {
        id: `supp-${Date.now()}`,
        createdAt: new Date().toISOString(),
        ...action.payload,
        openingBalance: Math.max(0, Number(action.payload.openingBalance) || 0),
      };
      state.suppliers.push(newSupplier);
    },
    updateSupplier: (state, action) => {
      const index = state.suppliers.findIndex((s) => s.id === action.payload.id);
      if (index !== -1) {
        state.suppliers[index] = { ...state.suppliers[index], ...action.payload };
      }
    },
    deleteSupplier: (state, action) => {
      state.suppliers = state.suppliers.filter((s) => s.id !== action.payload);
    },
  },
});

export const { addSupplier, updateSupplier, deleteSupplier } = supplierSlice.actions;
export const selectAllSuppliers = (state) => state.suppliers.suppliers;
export const selectSupplierById = (state, supplierId) =>
  state.suppliers.suppliers.find((s) => s.id === supplierId);

export default supplierSlice.reducer;
