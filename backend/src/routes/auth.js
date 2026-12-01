import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, registerBody, loginBody, profileBody } from '../middleware/validate.js';
import { sendWelcomeEmail } from '../services/email.js';

const router = Router();

function issueToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '12h' });
}

router.post('/register', validateBody(registerBody), async (req, res, next) => {
  try {
    const { name, username, email, phone, password } = req.body;
    if (![name, username, email, password].every((value) => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ error: 'Name, username, email and password are required.' });
    }
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Password must be 10–128 characters.' });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, username, email, phone, passwordHash });
    try {
      await sendWelcomeEmail(user.email, user.name);
    } catch (emailError) {
      console.error('Welcome email failed:', emailError);
    }
    return res.status(201).json({ token: issueToken(user), user: publicUser(user) });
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

router.patch('/me', requireAuth, validateBody(profileBody), async (req, res, next) => {
  try {
    const allowed = ['name', 'username', 'email', 'phone', 'preferences'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    if (Object.keys(updates).length !== Object.keys(req.body).length) return res.status(400).json({ error: 'One or more profile fields cannot be changed.' });
    if (updates.email) updates.email = updates.email.toLowerCase().trim();
    if (updates.username) updates.username = updates.username.toLowerCase().trim();
    const user = await User.findByIdAndUpdate(req.auth.sub, updates, { new: true, runValidators: true, strict: 'throw' });
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

function publicUser(user) {
  return { id: user.id, name: user.name, username: user.username, email: user.email, phone: user.phone, walletBalance: user.walletBalance, preferences: user.preferences };
}

export default router;
