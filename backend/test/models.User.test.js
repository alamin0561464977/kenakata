import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/models/User.js';

test('user schema supplies required identity, verification, role, profile, wallet, and audit fields', () => {
  const user = new User({
    name: 'Sadia Rahman',
    username: 'sadia',
    email: 'sadia@example.com',
    passwordHash: 'hashed-password',
    profileDetails: [{ key: 'pronouns', value: 'she/her' }],
    addressBook: [{ address: 'Dhaka', district: 'Dhaka' }],
  });

  assert.match(user.userId, /^[0-9a-f-]{36}$/i);
  assert.equal(user.emailVerified, false);
  assert.equal(user.role, 'customer');
  assert.deepEqual(user.walletBalances.map(({ currency, balance }) => ({ currency, balance })), [
    { currency: 'BDT', balance: 0 },
  ]);
  assert.deepEqual(user.preferences.searchHistory, []);
  assert.deepEqual(user.preferences.likedCategories, []);
  assert.deepEqual(user.favoriteProducts, []);
  assert.equal(User.schema.options.timestamps, true);
  assert.equal(user.lastLoginAt, null);
  assert.equal(user.validateSync(), undefined);
});

test('user schema rejects unsupported access roles and duplicate wallet currencies', () => {
  const user = new User({
    name: 'Sadia Rahman',
    username: 'sadia',
    email: 'sadia@example.com',
    passwordHash: 'hashed-password',
    role: 'owner',
    walletBalances: [
      { currency: 'BDT', balance: 5 },
      { currency: 'BDT', balance: 10 },
    ],
  });

  const validation = user.validateSync();
  assert.ok(validation.errors.role);
  assert.ok(validation.errors.walletBalances);
});
