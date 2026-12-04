import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToCart,
  clearSession,
  commerceReducer,
  setSession,
} from './store.js';

test('Redux commerce state preserves cart data when clearing an auth session', () => {
  let state = commerceReducer(undefined, { type: 'test/init' });
  state = commerceReducer(state, addToCart({ id: 'item-1', name: 'Tea', price: 250 }));
  state = commerceReducer(state, setSession({ token: 'session-token', user: { id: 'user-1' } }));
  assert.equal(state.token, 'session-token');
  assert.equal(state.user.id, 'user-1');

  state = commerceReducer(state, clearSession());
  assert.equal(state.token, null);
  assert.equal(state.user, null);
  assert.deepEqual(state.cart, [{ id: 'item-1', name: 'Tea', price: 250, quantity: 1 }]);
});
