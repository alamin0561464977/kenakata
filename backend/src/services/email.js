import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  if (!process.env.SENDGRID_SMTP_HOST || !process.env.SENDGRID_SMTP_USER || !process.env.SENDGRID_SMTP_PASS) {
    const error = new Error('SENDGRID_SMTP_HOST, SENDGRID_SMTP_USER and SENDGRID_SMTP_PASS must be configured to send email.');
    error.status = 503;
    throw error;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SENDGRID_SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SENDGRID_SMTP_USER, pass: process.env.SENDGRID_SMTP_PASS },
    });
  }
  return transporter;
}

export async function sendDeliveryOtp(email, orderCode, otp) {
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'BazarMax <no-reply@bazarmex.com>',
    to: email,
    subject: `Your delivery code for order ${orderCode}`,
    text: `Your one-time delivery confirmation code is ${otp}. Share it only with the delivery agent when your order arrives.`,
  });
}

export async function sendWelcomeEmail(email, name) {
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'BazarMax <no-reply@bazarmex.com>',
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
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'BazarMax <no-reply@bazarmex.com>',
    to: email,
    subject,
    text: `Your BazarMax verification code is ${code}. Enter it to ${action}. This code expires in 10 minutes. If you did not request this, you can ignore this email.`,
  });
}

export async function sendOrderConfirmation(email, order) {
  const lines = order.items.map((item) => `${item.quantity} × ${item.name} — ৳${item.unitPrice * item.quantity}`);
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'BazarMax <no-reply@bazarmex.com>',
    to: email,
    subject: `Order ${order.code} confirmed`,
    text: `Thank you for your order.\n\n${lines.join('\n')}\n\nTotal: ৳${order.total}\nPayment: Cash on delivery\n\nWe’ll let you know when your delivery is on its way.`,
  });
}

export async function sendDeliveryThankYou(email, orderCode, cashback) {
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'BazarMax <no-reply@bazarmex.com>',
    to: email,
    subject: `Your order ${orderCode} was delivered`,
    text: `Thank you for shopping with BazarMax. Your delivery was confirmed. ${cashback > 0 ? `৳${cashback} cashback has been added to your wallet.` : 'Your wallet reward for this order was ৳0.'}`,
  });
}
