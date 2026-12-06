import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isAdminUser } from '../services/userRole.js';

export function requireAuth(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session is invalid or expired.' });
  }
}

export async function requireAdmin(req, res, next) {
  try {
    const user = await User.findById(req.auth.sub).select('email emailVerified role');
    if (!isAdminUser(user)) {
      return res.status(403).json({ error: 'Admin authorization is required.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
