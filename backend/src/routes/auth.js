import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { randomBytes, randomUUID } from 'node:crypto';
import User from '../models/User.js';
import Product from '../models/Product.js';
import SignupVerification from '../models/SignupVerification.js';
import UserVerification from '../models/UserVerification.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { requireAuth } from '../middleware/auth.js';
import {
  validateBody, loginBody, profileBody, favoriteProductsBody, contactChangeBody,
  contactVerifyBody, passwordResetRequestBody, passwordResetCompleteBody, firebaseAuthBody,
  signupOtpRequestBody, signupOtpVerifyBody, signupOtpCompleteBody,
} from '../middleware/validate.js';
import { sendVerificationCode } from '../services/email.js';
import { sendVerificationSms } from '../services/sms.js';
import {
  bangladeshPhoneLookupValues, consumeUserVerification, createUserVerification,
  normalizeBangladeshPhone,
} from '../services/userVerification.js';
import { uploadUserAvatar } from '../services/cloudinary.js';
import { markFirebaseEmailVerified, verifyFirebaseIdToken } from '../services/firebaseAuth.js';
import { consumeSignupVerification, createSignupVerification } from '../services/signupVerification.js';
import { roleForEmail } from '../services/userRole.js';

const router = Router();
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Choose a JPEG, PNG, WebP or AVIF profile photo.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

function issueToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '12h' });
}

function generatedUsername() {
  return `customer-${randomBytes(10).toString('hex')}`;
}

router.post('/register', (_req, res) => {
  return res.status(410).json({ error: 'Request and verify an email OTP before completing account registration.' });
});

router.post('/signup/otp/request', validateBody(signupOtpRequestBody), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'This email is already linked to an account. Sign in instead.' });

    const challenge = await createSignupVerification({
      email,
      name: req.body.name,
    });
    if (!challenge.sent) {
      return res.json({
        sent: false,
        retryAfterSeconds: challenge.retryAfterSeconds,
        message: 'A verification code was sent recently. Enter that code or wait before requesting another.',
      });
    }
    try {
      await sendVerificationCode(email, challenge.code, 'signup-email-verify');
    } catch (deliveryError) {
      await SignupVerification.deleteOne({ _id: challenge.verificationId });
      throw deliveryError;
    }

    return res.json({
      sent: true,
      retryAfterSeconds: 0,
      message: 'A one-time verification code was sent to your email address.',
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/signup/otp/verify', validateBody(signupOtpVerifyBody), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const profile = await consumeSignupVerification({
      email,
      code: req.body.code,
    });
    const registrationToken = jwt.sign(
      { purpose: 'signup-registration', email: profile.email, name: profile.name },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '15m' },
    );
    return res.json({ registrationToken, expiresInSeconds: 900 });
  } catch (error) {
    return next(error);
  }
});

router.post('/signup/otp/complete', validateBody(signupOtpCompleteBody), async (req, res, next) => {
  try {
    const identity = await verifyFirebaseIdToken(req.body.idToken);
    const email = identity.email?.toLowerCase().trim();
    if (!email || !identity.uid) {
      return res.status(400).json({ error: 'A valid Firebase email account is required to complete registration.' });
    }

    let registration;
    try {
      registration = jwt.verify(req.body.registrationToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (cause) {
      const error = new Error('Your verified signup session expired or is invalid. Request a new email code and try again.');
      error.status = 401;
      error.code = 'signup/registration-token-invalid';
      error.cause = cause;
      throw error;
    }
    if (registration.purpose !== 'signup-registration'
      || registration.email !== email
      || typeof registration.name !== 'string') {
      const error = new Error('The verified email does not match this signup session.');
      error.status = 403;
      throw error;
    }

    let user = await User.findOne({ $or: [{ firebaseUid: identity.uid }, { email }] }).select('+firebaseUid');
    if (user) {
      if (user.firebaseUid !== identity.uid || user.email.toLowerCase() !== email) {
        return res.status(409).json({ error: 'This email or Firebase account is already linked to another user.' });
      }
      await markFirebaseEmailVerified(identity.uid);
      user.emailVerified = true;
      user.lastLoginAt = new Date();
      await user.save();
      return res.json({ token: issueToken(user), user: publicUser(user) });
    }

    await markFirebaseEmailVerified(identity.uid);
    const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    try {
      user = await User.create({
        name: registration.name,
        username: generatedUsername(),
        email,
        emailVerified: true,
        avatarUrl: identity.picture || '',
        firebaseUid: identity.uid,
        passwordHash,
        role: roleForEmail(email),
        lastLoginAt: new Date(),
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      user = await User.findOne({ firebaseUid: identity.uid }).select('+firebaseUid');
      if (!user || user.email.toLowerCase() !== email) {
        return res.status(409).json({ error: 'This email was registered by another account. Sign in instead.' });
      }
    }

    return res.json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post('/firebase', validateBody(firebaseAuthBody), async (req, res, next) => {
  try {
    const identity = await verifyFirebaseIdToken(req.body.idToken);
    const email = identity.email?.toLowerCase().trim();
    if (!email || !identity.uid) return res.status(400).json({ error: 'A verified email is required for this sign-in method.' });
    if (!identity.email_verified) return res.status(403).json({ error: 'Verify your email address before signing in.' });

    let user = await User.findOne({ firebaseUid: identity.uid }).select('+firebaseUid');
    if (!user) {
      user = await User.findOne({ email }).select('+firebaseUid');
      if (user && user.firebaseUid && user.firebaseUid !== identity.uid) {
        return res.status(409).json({ error: 'This email is already linked to another sign-in method.' });
      }
    }

    if (!user) {
      const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
      user = await User.create({
        name: identity.name?.trim() || email.split('@')[0],
        username: generatedUsername(),
        email,
        emailVerified: true,
        avatarUrl: identity.picture || '',
        firebaseUid: identity.uid,
        passwordHash,
        role: roleForEmail(email),
        lastLoginAt: new Date(),
      });
    } else {
      const updates = {
        firebaseUid: identity.uid,
        emailVerified: true,
        role: roleForEmail(email),
        lastLoginAt: new Date(),
        walletBalances: walletBalancesWithLegacyBalance(user),
      };
      if (user.email.toLowerCase() !== email) updates.email = email;
      if (!await User.exists({ _id: user._id, userId: { $exists: true } })) updates.userId = randomUUID();
      if (!user.avatarUrl && identity.picture) updates.avatarUrl = identity.picture;
      user = await User.findByIdAndUpdate(
        user._id,
        { $set: updates },
        { new: true, runValidators: true, strict: 'throw' },
      ).select('+firebaseUid');
      if (!user) return res.status(404).json({ error: 'Account not found.' });
    }

    return res.json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post('/login', validateBody(loginBody), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Email and password are required.' });
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    if (!user.emailVerified) return res.status(403).json({ error: 'Verify your email address before signing in.' });
    user.role = roleForEmail(user.email);
    user.lastLoginAt = new Date();
    if (!await User.exists({ _id: user._id, userId: { $exists: true } })) user.userId = randomUUID();
    user.walletBalances = walletBalancesWithLegacyBalance(user);
    await user.save();
    return res.json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.auth.sub);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    const transactions = await WalletTransaction.find({ user: user.id }).sort({ createdAt: -1 }).limit(50).lean();
    return res.json({ user: publicUser(user), transactions });
  } catch (error) {
    return next(error);
  }
});

router.put('/me/favorites', requireAuth, validateBody(favoriteProductsBody), async (req, res, next) => {
  try {
    const favoriteProducts = [...new Set(req.body.favoriteProducts)];
    const existingProducts = await Product.countDocuments({ _id: { $in: favoriteProducts } });
    if (existingProducts !== favoriteProducts.length) {
      return res.status(400).json({ error: 'One or more favorite products no longer exist.' });
    }
    const user = await User.findByIdAndUpdate(
      req.auth.sub,
      { favoriteProducts },
      { new: true, runValidators: true, strict: 'throw' },
    );
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/me', requireAuth, validateBody(profileBody), async (req, res, next) => {
  try {
    const allowed = ['name', 'username', 'preferences'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    if (Object.keys(updates).length !== Object.keys(req.body).length) return res.status(400).json({ error: 'One or more profile fields cannot be changed.' });
    if (updates.username) updates.username = updates.username.toLowerCase().trim();
    const user = await User.findByIdAndUpdate(req.auth.sub, updates, { new: true, runValidators: true, strict: 'throw' });
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post('/me/avatar', requireAuth, avatarUpload.single('avatar'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a profile photo to upload.' });
    const uploaded = await uploadUserAvatar(req.file.buffer);
    const user = await User.findByIdAndUpdate(
      req.auth.sub,
      { avatarUrl: uploaded.url },
      { new: true, runValidators: true, strict: 'throw' },
    );
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post('/me/contacts/request', requireAuth, validateBody(contactChangeBody), async (req, res, next) => {
  try {
    const user = await User.findById(req.auth.sub);
    if (!user) return res.status(404).json({ error: 'Account not found.' });

    const type = req.body.type;
    const target = type === 'email'
      ? req.body.value.toLowerCase().trim()
      : normalizeBangladeshPhone(req.body.value);
    if (!target) return res.status(400).json({ error: 'Enter a valid Bangladesh mobile number, such as 01XXXXXXXXX.' });

    const currentTarget = type === 'email'
      ? user.email.toLowerCase()
      : normalizeBangladeshPhone(user.phone);
    const isCurrentContact = target === currentTarget;
    const isVerified = type === 'email' ? user.emailVerified : user.phoneVerified;
    if (isCurrentContact && isVerified) return res.status(409).json({ error: 'This contact detail is already verified.' });

    if (!isCurrentContact) {
      const conflict = type === 'email'
        ? await User.exists({ email: target, _id: { $ne: user._id } })
        : await User.exists({ phone: { $in: bangladeshPhoneLookupValues(target) }, _id: { $ne: user._id } });
      if (conflict) return res.status(409).json({ error: `That ${type} is already linked to another account.` });
    }

    const purpose = `${type}-${isCurrentContact ? 'verify' : 'change'}`;
    const { code, verificationId } = await createUserVerification({
      userId: user._id,
      purpose,
      target,
      invalidatePurposes: [`${type}-verify`, `${type}-change`],
    });
    try {
      if (type === 'email') await sendVerificationCode(target, code, purpose);
      else await sendVerificationSms(target, code);
    } catch (deliveryError) {
      await UserVerification.deleteOne({ _id: verificationId });
      throw deliveryError;
    }

    return res.json({
      message: `A verification code was sent to your ${type === 'email' ? 'email address' : 'mobile number'}.`,
      maskedTarget: type === 'email' ? maskEmail(target) : maskPhone(target),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/me/contacts/verify', requireAuth, validateBody(contactVerifyBody), async (req, res, next) => {
  try {
    const user = await User.findById(req.auth.sub);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    const type = req.body.type;
    const verification = await UserVerification.findOne({
      user: user._id,
      purpose: { $in: [`${type}-verify`, `${type}-change`] },
      expiresAt: { $gt: new Date() },
    }).select('target purpose');
    if (!verification) return res.status(400).json({ error: 'No active verification request. Request a new code and try again.' });

    const purpose = verification.purpose;
    await consumeUserVerification({
      userId: user._id,
      purpose,
      target: verification.target,
      code: req.body.code,
    });

    if (type === 'email') {
      const conflict = await User.exists({ email: verification.target, _id: { $ne: user._id } });
      if (conflict) return res.status(409).json({ error: 'That email is already linked to another account.' });
      user.email = verification.target;
      user.emailVerified = true;
      user.role = roleForEmail(user.email);
    } else {
      const conflict = await User.exists({
        phone: { $in: bangladeshPhoneLookupValues(verification.target) },
        _id: { $ne: user._id },
      });
      if (conflict) return res.status(409).json({ error: 'That mobile number is already linked to another account.' });
      user.phone = verification.target;
      user.phoneVerified = true;
    }
    await user.save();
    return res.json({ user: publicUser(user), message: `${type === 'email' ? 'Email address' : 'Mobile number'} verified and updated.` });
  } catch (error) {
    return next(error);
  }
});

router.post('/password-reset/request', validateBody(passwordResetRequestBody), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email }).select('_id').lean();
    const resetMessage = 'If an account exists for that email, follow the reset instructions sent to its inbox.';
    if (!user) return res.status(202).json({ message: resetMessage });

    let challenge;
    try {
      challenge = await createUserVerification({
        userId: user._id,
        purpose: 'password-reset',
        target: email,
      });
    } catch (verificationError) {
      if (verificationError.status === 429) {
        return res.status(202).json({ message: resetMessage });
      }
      throw verificationError;
    }
    const { code, verificationId } = challenge;
    try {
      await sendVerificationCode(email, code, 'password-reset');
    } catch (deliveryError) {
      await UserVerification.deleteOne({ _id: verificationId });
      console.error('Password reset email delivery failed:', deliveryError);
    }
    return res.status(202).json({ message: resetMessage });
  } catch (error) {
    return next(error);
  }
});

router.post('/password-reset/complete', validateBody(passwordResetCompleteBody), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) return res.status(400).json({ error: 'The reset code is invalid or expired.' });
    await consumeUserVerification({
      userId: user._id,
      purpose: 'password-reset',
      target: email,
      code: req.body.code,
    });
    user.passwordHash = await bcrypt.hash(req.body.password, 12);
    await user.save();
    await UserVerification.deleteMany({ user: user._id });
    return res.json({ message: 'Your password has been reset. Sign in with your new password.' });
  } catch (error) {
    return next(error);
  }
});

function publicUser(user) {
  return {
    id: user.id,
    userId: user.userId || user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    emailVerified: user.emailVerified,
    role: user.role,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    avatarUrl: user.avatarUrl,
    walletBalance: user.walletBalance,
    walletBalances: user.walletBalances,
    profileDetails: user.profileDetails,
    addressBook: user.addressBook,
    preferences: user.preferences,
    favoriteProducts: (user.favoriteProducts || []).map((product) => String(product._id || product)),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function walletBalancesWithLegacyBalance(user) {
  const balances = (user.walletBalances || []).map(({ currency, balance }) => ({ currency, balance }));
  const bdtWallet = balances.find(({ currency }) => currency === 'BDT');
  if (!bdtWallet) balances.push({ currency: 'BDT', balance: user.walletBalance || 0 });
  else if (bdtWallet.balance === 0 && user.walletBalance > 0) bdtWallet.balance = user.walletBalance;
  return balances;
}

function maskEmail(email) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(2, name.length - 1))}@${domain}`;
}

function maskPhone(phone) {
  return `${phone.slice(0, 5)}${'*'.repeat(Math.max(0, phone.length - 9))}${phone.slice(-4)}`;
}

export default router;
