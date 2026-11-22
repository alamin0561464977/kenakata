import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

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

export function requireAdmin(req, res, next) {
  const configuredKey = process.env.ADMIN_API_KEY;
  const providedKey = req.get('x-admin-key');
  const configured = Buffer.from(configuredKey || '');
  const provided = Buffer.from(providedKey || '');
  if (!configuredKey || !providedKey || configured.length !== provided.length || !crypto.timingSafeEqual(configured, provided)) {
    return res.status(403).json({ error: 'Admin authorization is required.' });
  }
  return next();
}
