import { createSlice } from '@reduxjs/toolkit';
import { initialShops } from '../../data/seedData';

const initialState = {
  shops: initialShops,
  activeShopId: 'shop-1', // Default active shop is Mumbai Central HQ
};

export const shopSlice = createSlice({
  name: 'shops',
  initialState,
  reducers: {
    setActiveShop: (state, action) => {
      state.activeShopId = action.payload;
    },
    addShop: (state, action) => {
      const newShop = {
        id: `shop-${Date.now()}`,
        status: 'Active',
        openingCash: 0,
        openingBank: 0,
        openingUpi: 0,
        ...action.payload,
      };
      state.shops.push(newShop);
    },
    updateShop: (state, action) => {
      const index = state.shops.findIndex((s) => s.id === action.payload.id);
      if (index !== -1) {
        state.shops[index] = { ...state.shops[index], ...action.payload };
      }
    },
  },
});

export const { setActiveShop, addShop, updateShop } = shopSlice.actions;
export const selectAllShops = (state) => state.shops.shops;
export const selectActiveShopId = (state) => state.shops.activeShopId;
export const selectActiveShop = (state) => {
  if (state.shops.activeShopId === 'all') return { id: 'all', name: 'All Shops (Consolidated)' };
  return state.shops.shops.find((s) => s.id === state.shops.activeShopId) || state.shops.shops[0];
};

export default shopSlice.reducer;
