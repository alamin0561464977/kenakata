import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHECKOUT_SETTINGS, normalizeCheckoutSettings, publicCheckoutSettings } from '../src/services/checkoutSettings.js';

test('checkout defaults preserve COD and free delivery', () => {
  assert.deepEqual(normalizeCheckoutSettings(), DEFAULT_CHECKOUT_SETTINGS);
  assert.deepEqual(publicCheckoutSettings(DEFAULT_CHECKOUT_SETTINGS, false), {
    deliveryChargeEnabled: false,
    deliveryCharge: 0,
    paymentMethods: ['cod'],
  });
});

test('public checkout settings expose only enabled and configured payment methods', () => {
  const settings = normalizeCheckoutSettings({
    deliveryChargeEnabled: true,
    deliveryCharge: 75,
    codEnabled: false,
    bkashEnabled: true,
  });
  assert.deepEqual(publicCheckoutSettings(settings, false), {
    deliveryChargeEnabled: true,
    deliveryCharge: 75,
    paymentMethods: [],
  });
  assert.deepEqual(publicCheckoutSettings(settings, true).paymentMethods, ['bkash']);
  assert.equal(normalizeCheckoutSettings({ deliveryCharge: -5 }).deliveryCharge, 0);
});
