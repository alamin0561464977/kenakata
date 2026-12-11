import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBangladeshPhone, validateCheckoutFields } from './checkoutValidation.js';

test('checkout phone validation accepts Bangladesh mobile formats and Bengali digits', () => {
  assert.equal(normalizeBangladeshPhone('01712345678'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('+880 1712345678'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('০১৭১২৩৪৫৬৭৮'), '+8801712345678');
  assert.equal(normalizeBangladeshPhone('01212345678'), null);
  assert.equal(normalizeBangladeshPhone('+14155552671'), null);
});

test('checkout field validation returns descriptive Bengali errors', () => {
  const errors = validateCheckoutFields({
    recipient: ' ',
    phone: '123',
    district: '',
    thana: '',
    village: '',
    road: '',
  });
  assert.match(errors.phone, /বাংলাদেশের বৈধ মোবাইল নম্বর/);
  assert.match(errors.road, /ঠিকানা/);
  assert.equal(Object.keys(errors).length, 6);
});
