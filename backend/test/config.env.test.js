import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnvironment } from '../src/config/env.js';

const requiredEnvironment = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/kenakata',
  JWT_SECRET: 'a'.repeat(32),
  SENDGRID_API_KEY: 'sendgrid-test-key',
  EMAIL_FROM: 'BazarMax <no-reply@example.com>',
};

test('environment validation allows deployment without admin access configured', () => {
  assert.doesNotThrow(() => validateEnvironment(requiredEnvironment));
  assert.doesNotThrow(() => validateEnvironment({
    ...requiredEnvironment,
    ADMIN_EMAIL: 'admin@example.com',
  }));
  assert.throws(() => validateEnvironment({
    ...requiredEnvironment,
    ADMIN_EMAIL: 'not-an-email',
  }), /ADMIN_EMAIL must be a valid email address/);
});

test('environment validation requires a SendGrid API key', () => {
  const environment = { ...requiredEnvironment };
  delete environment.SENDGRID_API_KEY;
  assert.throws(() => validateEnvironment(environment), /SENDGRID_API_KEY must be configured/);
  assert.doesNotThrow(() => validateEnvironment({ ...environment, SENDGRID_SMTP_PASS: 'legacy-test-key' }));
});
