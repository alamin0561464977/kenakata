import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

export function validateEnvironment(environment = process.env) {
  const required = ['MONGODB_URI', 'JWT_SECRET', 'EMAIL_FROM'];
  const missing = required.filter((name) => !environment[name]);
  if (!environment.SENDGRID_API_KEY && !environment.SENDGRID_SMTP_PASS) missing.push('SENDGRID_API_KEY');
  if (missing.length) throw new Error(`${missing.join(', ')} must be configured.`);
  if (environment.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters.');
  const adminEmail = environment.ADMIN_EMAIL?.trim();
  if (adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
}
