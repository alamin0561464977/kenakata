import crypto from 'node:crypto';

export function hashOtp(otp) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured before hashing delivery OTPs.');
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(otp).digest('hex');
}

export function cashbackCap(total) {
  if (total >= 100 && total <= 500) return 1000;
  if (total >= 501 && total <= 1000) return 2000;
  if (total >= 1001 && total <= 10000) return 10000;
  return 0;
}

export function drawCashback(total, random) {
  const cap = cashbackCap(total);
  return cap ? (random ? Math.floor(random() * cap) + 1 : crypto.randomInt(1, cap + 1)) : 0;
}
