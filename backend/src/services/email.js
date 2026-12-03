import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    const error = new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be configured to send email.');
    error.status = 503;
    throw error;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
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
  const subject = purpose === 'password-reset' ? 'Reset your BazarMax password' : 'Verify your BazarMax account';
  const action = purpose === 'password-reset' ? 'reset your password' : 'verify your contact details';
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
