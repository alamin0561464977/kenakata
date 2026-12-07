function sendGridApiKey() {
  const apiKey = process.env.SENDGRID_API_KEY || process.env.SENDGRID_SMTP_PASS;
  if (!apiKey) {
    const error = new Error('SENDGRID_API_KEY must be configured to send email.');
    error.status = 503;
    throw error;
  }
  return apiKey;
}

function senderIdentity() {
  const value = process.env.EMAIL_FROM?.trim();
  if (!value) {
    const error = new Error('EMAIL_FROM must match a verified SendGrid sender identity.');
    error.status = 503;
    throw error;
  }

  const formatted = value.match(/^(.*?)\s*<([^<>]+)>$/);
  if (!formatted) return { email: value };
  const name = formatted[1].trim().replace(/^["']|["']$/g, '');
  return { email: formatted[2].trim(), ...(name ? { name } : {}) };
}

export function isEmailConfigured() {
  return Boolean((process.env.SENDGRID_API_KEY || process.env.SENDGRID_SMTP_PASS) && process.env.EMAIL_FROM);
}

async function sendEmail({ to, subject, text }) {
  const apiKey = sendGridApiKey();
  const from = senderIdentity();
  let response;
  try {
    response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from,
        subject,
        content: [{ type: 'text/plain', value: text }],
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (cause) {
    const error = new Error('Could not connect to the SendGrid API over HTTPS.');
    error.status = 503;
    error.cause = cause;
    throw error;
  }

  if (!response.ok) {
    let messages = [];
    try {
      const payload = await response.json();
      if (Array.isArray(payload.errors)) {
        messages = payload.errors
          .map((entry) => (typeof entry?.message === 'string' ? entry.message : ''))
          .filter(Boolean);
      }
    } catch (cause) {
      console.error(`Could not parse SendGrid error response (HTTP ${response.status}):`, cause.name);
    }
    const details = messages.join('; ')
      .replaceAll(apiKey, '[redacted]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
      .slice(0, 500);
    console.error('SendGrid rejected email:', { status: response.status, details });
    const error = new Error(`SendGrid rejected the email (HTTP ${response.status})${details ? `: ${details}` : ''}. Verify SENDGRID_API_KEY Mail Send permission and the verified EMAIL_FROM sender identity.`);
    error.status = 503;
    throw error;
  }
}

export async function sendDeliveryOtp(email, orderCode, otp) {
  await sendEmail({
    to: email,
    subject: `Your delivery code for order ${orderCode}`,
    text: `Your one-time delivery confirmation code is ${otp}. Share it only with the delivery agent when your order arrives.`,
  });
}

export async function sendWelcomeEmail(email, name) {
  await sendEmail({
    to: email,
    subject: 'Welcome to BazarMax',
    text: `Hello ${name}, welcome to BazarMax. We’re glad you’re here. Sign in to explore thoughtful finds from local makers across Bangladesh.`,
  });
}

export async function sendVerificationCode(email, code, purpose) {
  const isSignup = purpose === 'signup-email-verify';
  const subject = purpose === 'password-reset'
    ? 'Reset your BazarMax password'
    : isSignup ? 'Your BazarMax sign-up code' : 'Verify your BazarMax account';
  const action = purpose === 'password-reset'
    ? 'reset your password'
    : isSignup ? 'complete your account registration' : 'verify your contact details';
  await sendEmail({
    to: email,
    subject,
    text: `Your BazarMax verification code is ${code}. Enter it to ${action}. This code expires in 10 minutes. If you did not request this, you can ignore this email.`,
  });
}

export async function sendOrderConfirmation(email, order) {
  const lines = order.items.map((item) => `${item.quantity} × ${item.name} — ৳${item.unitPrice * item.quantity}`);
  await sendEmail({
    to: email,
    subject: `Order ${order.code} confirmed`,
    text: `Thank you for your order.\n\n${lines.join('\n')}\n\nTotal: ৳${order.total}\nPayment: Cash on delivery\n\nWe’ll let you know when your delivery is on its way.`,
  });
}

export async function sendDeliveryThankYou(email, orderCode, cashback) {
  await sendEmail({
    to: email,
    subject: `Your order ${orderCode} was delivered`,
    text: `Thank you for shopping with BazarMax. Your delivery was confirmed. ${cashback > 0 ? `৳${cashback} cashback has been added to your wallet.` : 'Your wallet reward for this order was ৳0.'}`,
  });
}
