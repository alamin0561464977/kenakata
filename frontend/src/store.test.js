import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToCart,
  clearSession,
  commerceReducer,
  setSession,
  store,
  toggleWishlist,
} from './store.js';

test('cart contents persist per signed-in user and guest session', () => {
  let state = commerceReducer(undefined, { type: 'test/init' });
  state = commerceReducer(state, addToCart({ id: 'guest-item', name: 'Guest tea', price: 250 }));
  state = commerceReducer(state, setSession({ token: 'user-1-token', user: { id: 'user-1' } }));
  assert.equal(state.token, 'user-1-token');
  assert.deepEqual(state.cart, []);

  state = commerceReducer(state, addToCart({ id: 'user-1-item', name: 'User one tea', price: 300 }));
  state = commerceReducer(state, setSession({ token: 'user-2-token', user: { id: 'user-2' } }));
  assert.deepEqual(state.cart, []);

  state = commerceReducer(state, addToCart({ id: 'user-2-item', name: 'User two tea', price: 350 }));
  state = commerceReducer(state, clearSession());
  assert.equal(state.token, null);
  assert.equal(state.user, null);
  assert.deepEqual(state.cart.map((item) => item.id), ['guest-item']);

  state = commerceReducer(state, setSession({ token: 'user-1-token', user: { id: 'user-1' } }));
  assert.deepEqual(state.cart.map((item) => item.id), ['user-1-item']);
  assert.equal(state.cartsByOwner['user:user-2'][0].id, 'user-2-item');
});

test('local storage persists guest and account carts under separate owner keys', () => {
  const previousWindow = globalThis.window;
  const entries = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => entries.get(key) || null,
      setItem: (key, value) => entries.set(key, value),
    },
  };

  try {
    store.dispatch(addToCart({ id: 'guest-item', name: 'Guest tea', price: 250 }));
    store.dispatch(setSession({ token: 'user-1-token', user: { id: 'user-1' } }));
    store.dispatch(addToCart({ id: 'user-1-item', name: 'User one tea', price: 300 }));
    const saved = JSON.parse(entries.get('kenakata-preferences')).state;

    assert.deepEqual(saved.cartsByOwner.guest.map((item) => item.id), ['guest-item']);
    assert.deepEqual(saved.cartsByOwner['user:user-1'].map((item) => item.id), ['user-1-item']);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('wishlist products stay isolated by account and are hydrated from the signed-in profile', () => {
  let state = commerceReducer(undefined, { type: 'test/init' });
  state = commerceReducer(state, toggleWishlist('guest-favorite'));
  state = commerceReducer(state, setSession({
    token: 'user-1-token',
    user: { id: 'user-1', favoriteProducts: ['server-favorite'] },
  }));
  assert.deepEqual(state.wishlist, ['server-favorite']);

  state = commerceReducer(state, toggleWishlist('user-1-favorite'));
  state = commerceReducer(state, setSession({
    token: 'user-2-token',
    user: { id: 'user-2', favoriteProducts: ['user-2-favorite'] },
  }));
  assert.deepEqual(state.wishlist, ['user-2-favorite']);

  state = commerceReducer(state, clearSession());
  assert.deepEqual(state.wishlist, ['guest-favorite']);
  state = commerceReducer(state, setSession({
    token: 'user-1-token',
    user: { id: 'user-1', favoriteProducts: ['server-favorite', 'user-1-favorite'] },
  }));
  assert.deepEqual(state.wishlist, ['server-favorite', 'user-1-favorite']);
});
