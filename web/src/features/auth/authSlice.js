import { createSlice } from '@reduxjs/toolkit';
import { initialEmployees } from '../../data/seedData';

const initialState = {
  currentUser: null,
  demoAccounts: initialEmployees,
  isAuthenticated: false,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login: (state, action) => {
      const { username, pin } = action.payload;
      const user = state.demoAccounts.find(
        (acc) => (acc.username === username || acc.email === username) && acc.pin === pin
      );
      if (user) {
        state.currentUser = user;
        state.isAuthenticated = true;
      }
    },
    switchUser: (state, action) => {
      if (typeof action.payload === 'object' && action.payload?.id) {
        state.currentUser = action.payload;
        state.isAuthenticated = true;
        return;
      }
      const targetUser = state.demoAccounts.find(
        (acc) => acc.id === action.payload || acc.role === action.payload
      );
      if (targetUser) {
        state.currentUser = targetUser;
        state.isAuthenticated = true;
      }
    },
    updateCurrentUserProfile: (state, action) => {
      if (state.currentUser) {
        state.currentUser = { ...state.currentUser, ...action.payload };
        const idx = state.demoAccounts.findIndex((a) => a.id === state.currentUser.id);
        if (idx !== -1) {
          state.demoAccounts[idx] = { ...state.demoAccounts[idx], ...action.payload };
        }
      }
    },
    syncCurrentUserWithEmployee: (state, action) => {
      if (state.currentUser && state.currentUser.id === action.payload.id) {
        state.currentUser = { ...state.currentUser, ...action.payload };
      }
      const idx = state.demoAccounts.findIndex((a) => a.id === action.payload.id);
      if (idx !== -1) {
        state.demoAccounts[idx] = { ...state.demoAccounts[idx], ...action.payload };
      }
    },
    setCurrentSubscription: (state, action) => {
      if (state.currentUser) {
        state.currentUser = { ...state.currentUser, subscription: action.payload };
      }
    },
    logout: (state) => {
      state.currentUser = null;
      state.isAuthenticated = false;
    },
  },
});

export const {
  login,
  switchUser,
  updateCurrentUserProfile,
  syncCurrentUserWithEmployee,
  setCurrentSubscription,
  logout,
} = authSlice.actions;

export const selectCurrentUser = (state) => state.auth.currentUser;
export const selectDemoAccounts = (state) => state.auth.demoAccounts;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;

export default authSlice.reducer;
