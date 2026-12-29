import { createSlice } from '@reduxjs/toolkit';
import { initialCustomers } from '../../data/seedData';

const initialState = {
  customers: initialCustomers,
  reminderHistory: [],
};

export const customerSlice = createSlice({
  name: 'customers',
  initialState,
  reducers: {
    addCustomer: (state, action) => {
      const newCust = {
        id: action.payload.id || `cust-${Date.now()}`,
        name: action.payload.name,
        phone: action.payload.phone || '',
        email: action.payload.email || '',
        address: action.payload.address || '',
        customerType: action.payload.customerType || 'Retailer',
        openingBalance: Math.max(0, Number(action.payload.openingBalance) || 0),
        creditLimit: Math.max(0, Number(action.payload.creditLimit) || 50000),
        notes: action.payload.notes || '',
        createdAt: new Date().toISOString(),
      };
      state.customers.push(newCust);
    },
    updateCustomer: (state, action) => {
      const index = state.customers.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        state.customers[index] = { ...state.customers[index], ...action.payload };
      }
    },
    deleteCustomer: (state, action) => {
      state.customers = state.customers.filter((c) => c.id !== action.payload);
    },
    recordReminder: (state, action) => {
      state.reminderHistory.unshift({
        id: `rem-${Date.now()}`,
        sentAt: new Date().toISOString(),
        ...action.payload,
      });
    },
  },
});

export const { addCustomer, updateCustomer, deleteCustomer, recordReminder } = customerSlice.actions;
export const selectAllCustomers = (state) => state.customers.customers;
export const selectCustomerById = (state, customerId) =>
  state.customers.customers.find((c) => c.id === customerId);
export const selectReminderHistory = (state) => state.customers.reminderHistory;

export default customerSlice.reducer;
