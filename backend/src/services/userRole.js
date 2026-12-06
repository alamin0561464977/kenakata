export function roleForEmail(email, adminEmail = process.env.ADMIN_EMAIL) {
  const configuredEmail = typeof adminEmail === 'string' ? adminEmail.trim().toLowerCase() : '';
  return configuredEmail && email?.trim().toLowerCase() === configuredEmail ? 'admin' : 'customer';
}

export function isAdminUser(user, adminEmail = process.env.ADMIN_EMAIL) {
  const configuredEmail = typeof adminEmail === 'string' ? adminEmail.trim().toLowerCase() : '';
  return Boolean(configuredEmail && user?.emailVerified && user.role === 'admin'
    && user.email?.trim().toLowerCase() === configuredEmail);
}
