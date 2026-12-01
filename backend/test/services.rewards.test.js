import test from 'node:test';
import assert from 'node:assert/strict';
import { cashbackCap, drawCashback, hashOtp } from '../src/services/rewards.js';

process.env.JWT_SECRET = 'unit-test-secret-that-is-never-used-outside-tests';

test('cashback tiers have clear, non-overlapping boundaries', () => {
  assert.equal(cashbackCap(99), 0);
  assert.equal(cashbackCap(100), 1000);
  assert.equal(cashbackCap(500), 1000);
  assert.equal(cashbackCap(501), 2000);
  assert.equal(cashbackCap(1000), 2000);
  assert.equal(cashbackCap(1001), 10000);
  assert.equal(cashbackCap(10000), 10000);
  assert.equal(cashbackCap(10001), 0);
});

test('cashback draw stays inside the selected tier', () => {
  assert.equal(drawCashback(1000, () => 0), 1);
  assert.equal(drawCashback(1000, () => 0.999999), 2000);
  assert.equal(drawCashback(10001, () => 0.5), 0);
});

test('OTP hashing is deterministic and does not expose the original OTP', () => {
  assert.equal(hashOtp('123456'), hashOtp('123456'));
  assert.notEqual(hashOtp('123456'), '123456');
  assert.notEqual(hashOtp('123456'), hashOtp('654321'));
});
