import { createSlice } from '@reduxjs/toolkit';
import { initialActivities } from '../../data/seedData';

const initialState = {
  activities: initialActivities,
};

export const activitySlice = createSlice({
  name: 'activity',
  initialState,
  reducers: {
    logActivity: (state, action) => {
      state.activities.unshift({
        id: `act-${Date.now()}`,
        timestamp: new Date().toISOString(),
        ...action.payload,
      });
      // Keep recent 100 activities
      if (state.activities.length > 100) {
        state.activities.pop();
      }
    },
    clearActivities: (state) => {
      state.activities = [];
    },
  },
});

export const { logActivity, clearActivities } = activitySlice.actions;
export const selectAllActivities = (state) => state.activity.activities;

export default activitySlice.reducer;
