import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import UserVerification from '../models/UserVerification.js';

const challengeLifetimeMs = 10 * 60 * 1000;
const resendCooldownMs = 60 * 1000;
const maxAttempts = 5;

function hashCode({ userId, purpose, target, code }) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(`${userId}:${purpose}:${target}:${code}`)
    .digest('hex');
}

export async function createUserVerification({ userId, purpose, target, invalidatePurposes = [] }) {
  const now = new Date();
  const protectedPurposes = [...new Set([purpose, ...invalidatePurposes])];
  const previous = await UserVerification.findOne({ user: userId, purpose: { $in: protectedPurposes } })
    .sort({ sentAt: -1 }).select('sentAt').lean();
  if (previous?.sentAt && now.getTime() - new Date(previous.sentAt).getTime() < resendCooldownMs) {
    const error = new Error('Wait one minute before requesting another verification code.');
    error.status = 429;
    throw error;
  }

  if (invalidatePurposes.length) {
    await UserVerification.deleteMany({
      user: userId,
      purpose: { $in: invalidatePurposes.filter((entry) => entry !== purpose) },
    });
  }

  const code = String(randomInt(100000, 1000000));
  const verification = await UserVerification.findOneAndUpdate(
    { user: userId, purpose },
    {
      $set: {
        target,
        codeHash: hashCode({ userId, purpose, target, code }),
        attempts: 0,
        sentAt: now,
        expiresAt: new Date(now.getTime() + challengeLifetimeMs),
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
  );
  return { code, verificationId: verification.id };
}

export async function consumeUserVerification({ userId, purpose, target, code }) {
  const verification = await UserVerification.findOneAndUpdate(
    {
      user: userId,
      purpose,
      target,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: maxAttempts },
    },
    { $inc: { attempts: 1 } },
    { new: true },
  ).select('+codeHash');
  if (!verification) {
    const error = new Error('Verification code is invalid or expired. Request a new code and try again.');
    error.status = 400;
    throw error;
  }

  const supplied = Buffer.from(hashCode({ userId, purpose, target, code }), 'hex');
  const expected = Buffer.from(verification.codeHash, 'hex');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    const error = new Error('Verification code is invalid or expired. Request a new code and try again.');
    error.status = 400;
    throw error;
  }

  const consumed = await UserVerification.findOneAndDelete({
    _id: verification._id,
    attempts: verification.attempts,
  });
  if (!consumed) {
    const error = new Error('This verification code has already been used.');
    error.status = 400;
    throw error;
  }
}

export function normalizeBangladeshPhone(value) {
  const compact = String(value || '').replace(/[\s()-]/g, '');
  if (/^01[3-9]\d{8}$/.test(compact)) return `+88${compact}`;
  if (/^8801[3-9]\d{8}$/.test(compact)) return `+${compact}`;
  if (/^\+8801[3-9]\d{8}$/.test(compact)) return compact;
  return null;
}

export function bangladeshPhoneLookupValues(value) {
  const normalized = normalizeBangladeshPhone(value);
  if (!normalized) return [];
  return [...new Set([normalized, normalized.slice(1), normalized.slice(3)])];
}
