import test from 'node:test';
import assert from 'node:assert/strict';
import SignupVerification from '../src/models/SignupVerification.js';

test('signup verification stores hashed, bounded, expiring OTP challenges without a user profile', () => {
  const verification = new SignupVerification({
    firebaseUid: 'firebase-user-id',
    email: 'sadia@example.com',
    name: 'Sadia Rahman',
    codeHash: 'a'.repeat(64),
    sentAt: new Date(),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  assert.equal(verification.validateSync(), undefined);
  assert.equal(SignupVerification.schema.path('codeHash').options.select, false);
  assert.equal(SignupVerification.schema.path('user'), undefined);
  assert.ok(SignupVerification.schema.indexes().some(([fields, options]) => (
    fields.expiresAt === 1 && options.expireAfterSeconds === 0
  )));
});

test('signup verification rejects challenges with excessive attempts', () => {
  const verification = new SignupVerification({
    firebaseUid: 'firebase-user-id',
    email: 'sadia@example.com',
    name: 'Sadia Rahman',
    codeHash: 'a'.repeat(64),
    attempts: 6,
    sentAt: new Date(),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const validation = verification.validateSync();
  assert.ok(validation.errors.attempts);
});
