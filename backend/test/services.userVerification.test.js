import test from 'node:test';
import assert from 'node:assert/strict';
import { bangladeshPhoneLookupValues, normalizeBangladeshPhone } from '../src/services/userVerification.js';

test('Bangladesh mobile numbers normalize to E.164 and reject invalid prefixes', () => {
  assert.equal(normalizeBangladeshPhone('01712-345678'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('+880 1712 345678'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('8801712345678'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('02123456789'), null);
  assert.equal(normalizeBangladeshPhone('+1 202 555 0199'), null);
  assert.deepEqual(bangladeshPhoneLookupValues('+8801712345678'), [
    '+8801712345678', '8801712345678', '01712345678',
  ]);
});
