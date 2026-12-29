import { createSlice } from '@reduxjs/toolkit';
import { initialExpenses } from '../../data/seedData';

const initialState = {
  expenses: initialExpenses,
  categories: [
    'Shop Rent & Maintenance',
    'Electricity & Utilities',
    'Staff Salaries & Advances',
    'Staff Refreshments & Tea',
    'Courier & Freight Inward',
    'Internet & Telecom',
    'Packaging Materials',
    'Marketing & Advertising',
    'Repairs & Office Upkeep',
    'Government Taxes & Professional Fees',
    'Other Miscellaneous Expenses',
  ],
};

export const expenseSlice = createSlice({
  name: 'expenses',
  initialState,
  reducers: {
    addExpense: (state, action) => {
      const payload = action.payload;
      const serial = (state.expenses.length + 1).toString().padStart(2, '0');
      const isOnline = ['UPI', 'Bank Transfer', 'Card'].includes(payload.paymentMethod);

      const newExpense = {
        id: `exp-${Date.now()}`,
        expenseNumber: `EXP-2026-${serial}`,
        category: payload.category || 'Other Miscellaneous Expenses',
        amount: Number(payload.amount) || 0,
        date: payload.date || new Date().toISOString().split('T')[0],
        paymentMethod: payload.paymentMethod || 'Cash',
        isOnline,
        shopId: payload.shopId || 'shop-1',
        description: payload.description || '',
      };
      state.expenses.unshift(newExpense);
    },
    updateExpense: (state, action) => {
      const index = state.expenses.findIndex((e) => e.id === action.payload.id);
      if (index !== -1) {
        const isOnline = ['UPI', 'Bank Transfer', 'Card'].includes(action.payload.paymentMethod);
        state.expenses[index] = {
          ...state.expenses[index],
          ...action.payload,
          isOnline,
        };
      }
    },
    deleteExpense: (state, action) => {
      state.expenses = state.expenses.filter((e) => e.id !== action.payload);
    },
    addExpenseCategory: (state, action) => {
      if (!state.categories.includes(action.payload)) {
        state.categories.push(action.payload);
      }
    },
  },
});

export const { addExpense, updateExpense, deleteExpense, addExpenseCategory } = expenseSlice.actions;
export const selectAllExpenses = (state) => state.expenses.expenses;
export const selectExpenseCategories = (state) => state.expenses.categories;

export default expenseSlice.reducer;
