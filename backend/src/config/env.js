import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

export function validateEnvironment() {
  const required = ['MONGODB_URI', 'JWT_SECRET', 'ADMIN_EMAIL', 'SENDGRID_SMTP_HOST', 'SENDGRID_SMTP_USER', 'SENDGRID_SMTP_PASS'];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`${missing.join(', ')} must be configured.`);
  if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.ADMIN_EMAIL.trim())) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
}
