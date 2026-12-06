import test from 'node:test';
import assert from 'node:assert/strict';
import { signupResendDelaySeconds } from '../src/services/signupVerification.js';

test('signup resend cooldown reports remaining seconds and expires after one minute', () => {
  const sentAt = new Date('2026-12-07T00:00:00.000Z');
  assert.equal(signupResendDelaySeconds(sentAt, sentAt.getTime() + 30_000), 30);
  assert.equal(signupResendDelaySeconds(sentAt, sentAt.getTime() + 60_000), 0);
  assert.equal(signupResendDelaySeconds(sentAt, sentAt.getTime() + 60_001), 0);
});
