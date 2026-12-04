import { configureStore, createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'kenakata-preferences';

function readPreferences() {
  if (typeof window === 'undefined') return {};
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return {};
    const state = JSON.parse(saved)?.state;
    if (!state || typeof state !== 'object') return {};
    return {
      ...(state.theme === 'dark' ? { theme: 'dark' } : {}),
      ...(Array.isArray(state.cart) ? { cart: state.cart } : {}),
      ...(Array.isArray(state.wishlist) ? { wishlist: state.wishlist } : {}),
      ...(Array.isArray(state.comparison) ? { comparison: state.comparison } : {}),
    };
  } catch (error) {
    console.warn('Could not restore saved storefront preferences.', error);
    return {};
  }
}

const commerceSlice = createSlice({
  name: 'commerce',
  initialState: {
    theme: 'light',
    cart: [],
    wishlist: [],
    comparison: [],
    token: null,
    user: null,
    ...readPreferences(),
  },
  reducers: {
    setSession: (state, action) => {
      state.token = action.payload.token;
      state.user = action.payload.user;
    },
    clearSession: (state) => {
      state.token = null;
      state.user = null;
    },
    toggleTheme: (state) => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
    },
    addToCart: (state, action) => {
      const item = state.cart.find((entry) => entry.id === action.payload.id);
      if (item) item.quantity += 1;
      else state.cart.push({ ...action.payload, quantity: 1 });
    },
    changeQuantity: (state, action) => {
      const { id, delta } = action.payload;
      const item = state.cart.find((entry) => entry.id === id);
      if (!item) return;
      item.quantity += delta;
      state.cart = state.cart.filter((entry) => entry.quantity > 0);
    },
    toggleWishlist: (state, action) => {
      state.wishlist = state.wishlist.includes(action.payload)
        ? state.wishlist.filter((id) => id !== action.payload)
        : [...state.wishlist, action.payload];
    },
    toggleCompare: (state, action) => {
      state.comparison = state.comparison.includes(action.payload)
        ? state.comparison.filter((id) => id !== action.payload)
        : [...state.comparison, action.payload].slice(-3);
    },
    clearCart: (state) => {
      state.cart = [];
    },
  },
});

export const {
  setSession,
  clearSession,
  toggleTheme,
  addToCart,
  changeQuantity,
  toggleWishlist,
  toggleCompare,
  clearCart,
} = commerceSlice.actions;

export const commerceReducer = commerceSlice.reducer;

export const store = configureStore({
  reducer: { commerce: commerceReducer },
});

store.subscribe(() => {
  if (typeof window === 'undefined') return;
  const { theme, cart, wishlist, comparison } = store.getState().commerce;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      state: { theme, cart, wishlist, comparison },
      version: 0,
    }));
  } catch (error) {
    console.warn('Could not persist storefront preferences.', error);
  }
});
