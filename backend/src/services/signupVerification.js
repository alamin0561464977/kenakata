import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import SignupVerification from '../models/SignupVerification.js';

const challengeLifetimeMs = 10 * 60 * 1000;
const resendCooldownMs = 60 * 1000;
const maxAttempts = 5;

function hashCode({ firebaseUid, email, code }) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(`signup:${firebaseUid}:${email}:${code}`)
    .digest('hex');
}

export function signupResendDelaySeconds(sentAt, now = Date.now()) {
  return Math.max(0, Math.ceil((resendCooldownMs - (now - new Date(sentAt).getTime())) / 1000));
}

export async function createSignupVerification({ firebaseUid, email, name }) {
  const now = new Date();
  const previous = await SignupVerification.findOne({ firebaseUid }).select('sentAt').lean();
  const retryAfterSeconds = previous?.sentAt ? signupResendDelaySeconds(previous.sentAt, now.getTime()) : 0;
  if (retryAfterSeconds > 0) {
    return {
      sent: false,
      retryAfterSeconds,
    };
  }

  const code = String(randomInt(100000, 1000000));
  await SignupVerification.findOneAndUpdate(
    { firebaseUid },
    {
      $set: {
        email,
        name,
        codeHash: hashCode({ firebaseUid, email, code }),
        attempts: 0,
        sentAt: now,
        expiresAt: new Date(now.getTime() + challengeLifetimeMs),
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
  );
  return { code, sent: true, retryAfterSeconds: 0 };
}

export async function consumeSignupVerification({ firebaseUid, email, code }) {
  const verification = await SignupVerification.findOneAndUpdate(
    {
      firebaseUid,
      email,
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

  const supplied = Buffer.from(hashCode({ firebaseUid, email, code }), 'hex');
  const expected = Buffer.from(verification.codeHash, 'hex');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    const error = new Error('Verification code is invalid or expired. Request a new code and try again.');
    error.status = 400;
    throw error;
  }

  const consumed = await SignupVerification.findOneAndDelete({
    _id: verification._id,
    attempts: verification.attempts,
  });
  if (!consumed) {
    const error = new Error('This verification code has already been used.');
    error.status = 400;
    throw error;
  }
  return { name: verification.name, email: verification.email };
}
