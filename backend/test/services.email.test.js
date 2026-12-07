import test from 'node:test';
import assert from 'node:assert/strict';
import { sendVerificationCode } from '../src/services/email.js';

function preserveEnvironment(names) {
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  return () => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

test('verification OTP is submitted to SendGrid over HTTPS with the configured sender', async () => {
  const restoreEnvironment = preserveEnvironment(['SENDGRID_API_KEY', 'SENDGRID_SMTP_PASS', 'EMAIL_FROM', 'PUBLIC_SITE_URL']);
  const originalFetch = global.fetch;
  let request;
  process.env.SENDGRID_API_KEY = 'test-api-key';
  delete process.env.SENDGRID_SMTP_PASS;
  process.env.EMAIL_FROM = 'BazarMax <no-reply@example.com>';
  process.env.PUBLIC_SITE_URL = 'https://store.example.com';
  global.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 202 };
  };

  try {
    await sendVerificationCode('customer@example.com', '123456', 'signup-email-verify');
    assert.equal(request.url, 'https://api.sendgrid.com/v3/mail/send');
    assert.equal(request.options.headers.Authorization, 'Bearer test-api-key');
    const payload = JSON.parse(request.options.body);
    assert.deepEqual(payload.personalizations, [{ to: [{ email: 'customer@example.com' }] }]);
    assert.deepEqual(payload.from, { email: 'no-reply@example.com', name: 'BazarMax' });
    assert.equal(payload.subject, 'Your BazarMax sign-up code');
    const content = payload.content;
    assert.deepEqual(content[0], {
      type: 'text/plain',
      value: 'Your BazarMax verification code is 123456. Enter it to complete your account registration. This code expires in 10 minutes. If you did not request this, you can ignore this email.',
    });
    assert.equal(content[1].type, 'text/html');
    assert.match(content[1].value, /https:\/\/store\.example\.com\/logo\.svg/);
    assert.match(content[1].value, /@media only screen and \(max-width: 600px\)/);
    assert.match(content[1].value, /BazarMax-এ অ্যাকাউন্ট তৈরি সম্পন্ন করতে/);
    assert.match(content[1].value, />123456</);
  } finally {
    global.fetch = originalFetch;
    restoreEnvironment();
  }
});

test('SendGrid rejection surfaces an actionable sender and API-key error', async () => {
  const restoreEnvironment = preserveEnvironment(['SENDGRID_API_KEY', 'SENDGRID_SMTP_PASS', 'EMAIL_FROM']);
  const originalFetch = global.fetch;
  process.env.SENDGRID_API_KEY = 'test-api-key';
  delete process.env.SENDGRID_SMTP_PASS;
  process.env.EMAIL_FROM = 'no-reply@example.com';
  global.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({
      errors: [{ message: 'Sender customer@example.com is not verified; key test-api-key.' }],
    }),
  });

  try {
    await assert.rejects(
      sendVerificationCode('customer@example.com', '123456', 'signup-email-verify'),
      (error) => error.status === 503
        && error.message.includes('Sender [email] is not verified; key [redacted].')
        && !error.message.includes('customer@example.com')
        && !error.message.includes('test-api-key')
        && error.message.includes('verified EMAIL_FROM sender identity'),
    );
  } finally {
    global.fetch = originalFetch;
    restoreEnvironment();
  }
});
