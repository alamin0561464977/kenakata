import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import SignupVerification from '../models/SignupVerification.js';

const challengeLifetimeMs = 10 * 60 * 1000;
const resendCooldownMs = 60 * 1000;
const maxAttempts = 5;

function hashCode({ challengeId, email, code }) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(`signup:${challengeId}:${email}:${code}`)
    .digest('hex');
}

export function signupResendDelaySeconds(sentAt, now = Date.now()) {
  return Math.max(0, Math.ceil((resendCooldownMs - (now - new Date(sentAt).getTime())) / 1000));
}

export async function createSignupVerification({ email, name }) {
  const now = new Date();
  const challengeId = `signup:${email}`;
  const code = String(randomInt(100000, 1000000));
  let challenge;
  try {
    challenge = await SignupVerification.findOneAndUpdate(
      { firebaseUid: challengeId, sentAt: { $lte: new Date(now.getTime() - resendCooldownMs) } },
      {
        $set: {
          firebaseUid: challengeId,
          email,
          name,
          codeHash: hashCode({ challengeId, email, code }),
          attempts: 0,
          sentAt: now,
          expiresAt: new Date(now.getTime() + challengeLifetimeMs),
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const previous = await SignupVerification.findOne({ firebaseUid: challengeId }).select('sentAt').lean();
    if (!previous?.sentAt) throw error;
    const retryAfterSeconds = signupResendDelaySeconds(previous.sentAt, now.getTime());
    if (retryAfterSeconds <= 0) throw error;
    return { sent: false, retryAfterSeconds };
  }

  return {
    verificationId: challenge._id.toString(),
    code,
    sent: true,
    retryAfterSeconds: 0,
  };
}

export async function consumeSignupVerification({ email, code }) {
  const challengeId = `signup:${email}`;
  const verification = await SignupVerification.findOneAndUpdate(
    {
      firebaseUid: challengeId,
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

  const supplied = Buffer.from(hashCode({ challengeId, email, code }), 'hex');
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
