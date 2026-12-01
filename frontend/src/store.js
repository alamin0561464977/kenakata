import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useStore = create(persist((set, get) => ({
  theme: 'light',
  cart: [],
  wishlist: [],
  comparison: [],
  token: null,
  user: null,
  setSession: (token, user) => set({ token, user }),
  clearSession: () => set({ token: null, user: null }),
  toggleTheme: () => set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' })),
  addToCart: (product) => set((state) => {
    const item = state.cart.find((entry) => entry.id === product.id);
    return { cart: item
      ? state.cart.map((entry) => entry.id === product.id ? { ...entry, quantity: entry.quantity + 1 } : entry)
      : [...state.cart, { ...product, quantity: 1 }] };
  }),
  changeQuantity: (id, delta) => set((state) => ({
    cart: state.cart.map((entry) => entry.id === id ? { ...entry, quantity: entry.quantity + delta } : entry)
      .filter((entry) => entry.quantity > 0),
  })),
  toggleWishlist: (id) => set((state) => ({ wishlist: state.wishlist.includes(id)
    ? state.wishlist.filter((item) => item !== id) : [...state.wishlist, id] })),
  toggleCompare: (id) => set((state) => ({ comparison: state.comparison.includes(id)
    ? state.comparison.filter((item) => item !== id) : [...state.comparison, id].slice(-3) })),
  clearCart: () => set({ cart: [] }),
  cartCount: () => get().cart.reduce((sum, item) => sum + item.quantity, 0),
}), {
  name: 'kenakata-preferences',
  partialize: (state) => ({
    theme: state.theme,
    cart: state.cart,
    wishlist: state.wishlist,
    comparison: state.comparison,
  }),
}));
