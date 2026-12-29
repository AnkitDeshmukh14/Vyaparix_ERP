import { createSlice } from '@reduxjs/toolkit';
import { initialSettings } from '../../data/seedData';

const initialState = {
  settings: initialSettings,
};

export const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    updateSettings: (state, action) => {
      state.settings = { ...state.settings, ...action.payload };
    },
    resetSettings: (state) => {
      state.settings = initialSettings;
    },
  },
});

export const { updateSettings, resetSettings } = settingsSlice.actions;
export const selectSettings = (state) => state.settings.settings;

export default settingsSlice.reducer;
