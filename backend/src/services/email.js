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

function publicLogoUrl() {
  const siteUrl = process.env.PUBLIC_SITE_URL || process.env.CLIENT_ORIGIN || 'https://www.bazarmex.com';
  try {
    const url = new URL(siteUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported site URL protocol.');
    return new URL('/logo.svg', url).toString();
  } catch (cause) {
    const error = new Error('PUBLIC_SITE_URL must be a valid HTTP(S) URL to load the logo in OTP emails.');
    error.status = 503;
    error.cause = cause;
    throw error;
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderOtpEmail(code, purpose) {
  const logoUrl = escapeHtml(publicLogoUrl());
  const safeCode = escapeHtml(code);
  const isSignup = purpose === 'signup-email-verify';
  const title = isSignup ? 'ইমেইল যাচাই করুন' : 'আপনার যাচাইকরণ কোড';
  const description = isSignup
    ? 'BazarMax-এ অ্যাকাউন্ট তৈরি সম্পন্ন করতে নিচের একবার ব্যবহারযোগ্য কোডটি লিখুন।'
    : 'আপনার অনুরোধটি নিরাপদে সম্পন্ন করতে নিচের একবার ব্যবহারযোগ্য কোডটি লিখুন।';
  return `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${title}</title>
    <style>
      @media only screen and (max-width: 600px) {
        .email-shell { width: 100% !important; }
        .email-card { padding: 28px 22px !important; }
        .email-code { font-size: 30px !important; letter-spacing: 8px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#f4f6f3;font-family:Arial,'Noto Sans Bengali',sans-serif;color:#202720;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">আপনার BazarMax যাচাইকরণ কোড ${safeCode}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f6f3;">
      <tr><td align="center" style="padding:36px 14px;">
        <table class="email-shell" role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
          <tr><td align="center" style="padding:0 0 22px;">
            <img src="${logoUrl}" width="190" alt="BazarMax" style="display:block;width:190px;max-width:80%;height:auto;border:0;">
          </td></tr>
          <tr><td class="email-card" style="padding:40px 46px;background:#ffffff;border:1px solid #e6e9e3;border-radius:18px;">
            <p style="margin:0 0 10px;color:#52705e;font-size:12px;font-weight:700;letter-spacing:1.6px;text-align:center;text-transform:uppercase;">SECURE EMAIL VERIFICATION</p>
            <h1 style="margin:0 0 14px;color:#193b2e;font-size:26px;line-height:1.35;text-align:center;">${title}</h1>
            <p style="margin:0;color:#58635a;font-size:15px;line-height:1.8;text-align:center;">${description}</p>
            <div class="email-code" style="margin:28px 0;padding:20px 12px;border:1px solid #e9e4c9;border-radius:12px;background:#fffdf2;color:#193b2e;font-family:Arial,sans-serif;font-size:34px;font-weight:700;letter-spacing:10px;text-align:center;">${safeCode}</div>
            <p style="margin:0;color:#626d64;font-size:14px;line-height:1.7;text-align:center;">কোডটির মেয়াদ <strong>১০ মিনিট</strong>। কাউকে এই কোড দেবেন না।</p>
            <hr style="height:1px;margin:28px 0;border:0;background:#edf0eb;">
            <p style="margin:0;color:#7a837c;font-size:12px;line-height:1.7;text-align:center;">আপনি এই অনুরোধ না করলে ইমেইলটি উপেক্ষা করুন। আপনার অ্যাকাউন্ট নিরাপদ থাকবে।</p>
          </td></tr>
          <tr><td align="center" style="padding:20px 12px 0;color:#849087;font-size:11px;line-height:1.7;">
            BazarMax · Thoughtful finds, made close<br>
            স্বয়ংক্রিয় বার্তা—অনুগ্রহ করে সরাসরি উত্তর দেবেন না।
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

export function isEmailConfigured() {
  return Boolean((process.env.SENDGRID_API_KEY || process.env.SENDGRID_SMTP_PASS) && process.env.EMAIL_FROM);
}

async function sendEmail({ to, subject, text, html }) {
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
        content: [
          { type: 'text/plain', value: text },
          ...(html ? [{ type: 'text/html', value: html }] : []),
        ],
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
    html: renderOtpEmail(code, purpose),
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
