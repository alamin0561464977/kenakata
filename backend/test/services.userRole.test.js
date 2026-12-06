import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminUser, roleForEmail } from '../src/services/userRole.js';

test('only the configured email is assigned the administrator role', () => {
  assert.equal(roleForEmail(' ADMIN@example.com ', 'admin@example.com'), 'admin');
  assert.equal(roleForEmail('user@example.com', 'admin@example.com'), 'customer');
  assert.equal(roleForEmail('admin@example.com', ''), 'customer');
});

test('administrator API access requires the configured email, verified status, and admin role', () => {
  const adminEmail = 'admin@example.com';
  assert.equal(isAdminUser({
    email: 'ADMIN@example.com',
    emailVerified: true,
    role: 'admin',
  }, adminEmail), true);
  assert.equal(isAdminUser({
    email: adminEmail,
    emailVerified: false,
    role: 'admin',
  }, adminEmail), false);
  assert.equal(isAdminUser({
    email: adminEmail,
    emailVerified: true,
    role: 'customer',
  }, adminEmail), false);
  assert.equal(isAdminUser({
    email: 'other@example.com',
    emailVerified: true,
    role: 'admin',
  }, adminEmail), false);
});
