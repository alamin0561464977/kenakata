import { configureStore, createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'kenakata-preferences';

function cartOwnerFor(user) {
  const identity = user?.id || user?._id || user?.email;
  return identity ? `user:${String(identity).trim().toLowerCase()}` : 'guest';
}

function copyCart(cart) {
  return Array.isArray(cart) ? cart.map((item) => ({ ...item })) : [];
}

function readPreferences() {
  if (typeof window === 'undefined') return {};
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return {};
    const state = JSON.parse(saved)?.state;
    if (!state || typeof state !== 'object') return {};
    const cartsByOwner = state.cartsByOwner && typeof state.cartsByOwner === 'object'
      ? Object.fromEntries(Object.entries(state.cartsByOwner).map(([owner, cart]) => [owner, copyCart(cart)]))
      : {};
    return {
      ...(state.theme === 'dark' ? { theme: 'dark' } : {}),
      cartOwner: 'guest',
      cartsByOwner,
      cart: copyCart(cartsByOwner.guest),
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
    cartOwner: 'guest',
    cartsByOwner: {},
    wishlist: [],
    comparison: [],
    token: null,
    user: null,
    ...readPreferences(),
  },
  reducers: {
    setSession: (state, action) => {
      state.cartsByOwner[state.cartOwner] = copyCart(state.cart);
      state.cartOwner = cartOwnerFor(action.payload.user);
      state.cart = copyCart(state.cartsByOwner[state.cartOwner]);
      state.token = action.payload.token;
      state.user = action.payload.user;
    },
    clearSession: (state) => {
      state.cartsByOwner[state.cartOwner] = copyCart(state.cart);
      state.cartOwner = 'guest';
      state.cart = copyCart(state.cartsByOwner.guest);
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
      state.cartsByOwner[state.cartOwner] = copyCart(state.cart);
    },
    changeQuantity: (state, action) => {
      const { id, delta } = action.payload;
      const item = state.cart.find((entry) => entry.id === id);
      if (!item) return;
      item.quantity += delta;
      state.cart = state.cart.filter((entry) => entry.quantity > 0);
      state.cartsByOwner[state.cartOwner] = copyCart(state.cart);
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
      state.cartsByOwner[state.cartOwner] = [];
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
  const { theme, cart, cartsByOwner, wishlist, comparison } = store.getState().commerce;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      state: {
        theme,
        cart: copyCart(cartsByOwner.guest),
        cartsByOwner,
        wishlist,
        comparison,
      },
      version: 0,
    }));
  } catch (error) {
    console.warn('Could not persist storefront preferences.', error);
  }
});
