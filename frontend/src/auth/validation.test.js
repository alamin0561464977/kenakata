import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidationErrors, validateLogin, validateSignup } from './validation.js';
import { authErrorMessage } from './useAuthError.js';

test('login validation reports missing and malformed fields in Bengali', () => {
  const missing = validateLogin({ email: '', password: '' });
  assert.match(missing.email, /ইমেইল/);
  assert.match(missing.password, /পাসওয়ার্ড/);
  assert.equal(hasValidationErrors(missing), true);

  const malformed = validateLogin({ email: 'not-an-email', password: 'anything' });
  assert.match(malformed.email, /সঠিক ইমেইল/);
  assert.equal(malformed.password, '');
});

test('signup validation requires a strong password and matching confirmation', () => {
  const missing = validateSignup({ name: '', email: '', password: '', confirmPassword: '' });
  assert.match(missing.name, /নাম/);
  assert.match(missing.confirmPassword, /আবার/);

  const tooShort = validateSignup({
    name: 'Sadia Rahman',
    email: 'sadia@example.com',
    password: 'Short1!',
    confirmPassword: 'Short1!',
  });
  assert.match(tooShort.password, /১০ অক্ষরের/);

  const weak = validateSignup({
    name: 'Sadia Rahman',
    email: 'sadia@example.com',
    password: 'alllowercase123!',
    confirmPassword: 'alllowercase123!',
  });
  assert.match(weak.password, /বড় ও ছোট/);

  const mismatch = validateSignup({
    name: 'Sadia Rahman',
    email: 'sadia@example.com',
    password: 'StrongPass123!',
    confirmPassword: 'DifferentPass123!',
  });
  assert.match(mismatch.confirmPassword, /মিলছে না/);

  const valid = validateSignup({
    name: 'Sadia Rahman',
    email: 'sadia@example.com',
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
  });
  assert.equal(hasValidationErrors(valid), false);
});

test('auth errors replace generic network failures with Bengali guidance', () => {
  assert.match(authErrorMessage(new TypeError('fetch failed')), /সার্ভারের সঙ্গে সংযোগ/);
  assert.match(authErrorMessage({ code: 'auth/invalid-credential' }), /ইমেইল অথবা পাসওয়ার্ড/);
});
