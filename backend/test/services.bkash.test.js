import test from 'node:test';
import assert from 'node:assert/strict';
import { createBkashPayment, isBkashConfigured } from '../src/services/bkash.js';

const keys = [
  'BKASH_BASE_URL',
  'BKASH_APP_KEY',
  'BKASH_APP_SECRET',
  'BKASH_USERNAME',
  'BKASH_PASSWORD',
  'PUBLIC_API_URL',
  'PUBLIC_SITE_URL',
];

test('bKash creates payments only with secure configuration and trusted redirect URLs', async () => {
  const originalEnvironment = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    Object.assign(process.env, {
      BKASH_BASE_URL: 'https://tokenized.sandbox.bka.sh/v2/tokenized-checkout',
      BKASH_APP_KEY: 'test-app-key-one',
      BKASH_APP_SECRET: 'test-app-secret',
      BKASH_USERNAME: 'test-user',
      BKASH_PASSWORD: 'test-password',
      PUBLIC_API_URL: 'https://api.example.com',
      PUBLIC_SITE_URL: 'https://shop.example.com',
    });
    assert.equal(isBkashConfigured(), true);
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      const payload = calls.length === 1
        ? { id_token: 'test-id-token', expires_in: 3600 }
        : {
          paymentId: 'payment-123',
          bKashURL: 'https://sandbox.payment.bkash.com/checkout/payment-123',
        };
      return { ok: true, json: async () => payload };
    };

    const payment = await createBkashPayment({ amount: 1250, orderCode: 'KK-ABCD1234' });
    assert.deepEqual(payment, {
      paymentId: 'payment-123',
      paymentUrl: 'https://sandbox.payment.bkash.com/checkout/payment-123',
    });
    assert.match(calls[0].url, /\/auth\/grant-token$/);
    assert.match(calls[1].url, /\/payment\/create$/);
    assert.equal(JSON.parse(calls[1].options.body).amount, '1250.00');
    assert.equal(JSON.parse(calls[1].options.body).currency, 'BDT');
    assert.match(JSON.parse(calls[1].options.body).callbackURL, /^https:\/\/api\.example\.com\/api\/orders\/bkash\/callback/);

    process.env.BKASH_APP_KEY = 'test-app-key-two';
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => body.app_secret
          ? { id_token: 'another-test-token', expires_in: 3600 }
          : { paymentId: 'payment-456', bKashURL: 'https://example.net/fake-checkout' },
      };
    };
    await assert.rejects(createBkashPayment({ amount: 50, orderCode: 'KK-1234ABCD' }), /unexpected payment response/i);

    process.env.BKASH_BASE_URL = 'https://tokenized.sandbox.bka.sh/unexpected';
    assert.equal(isBkashConfigured(), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      if (originalEnvironment[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnvironment[key];
    }
  }
});
