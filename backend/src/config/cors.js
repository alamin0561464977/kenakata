export const allowedCorsOrigins = new Set([
  ...(process.env.CLIENT_ORIGIN || 'http://localhost:5181')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  'https://www.bazarmex.com',
]);

export function isCorsOriginAllowed(origin) {
  return !origin || allowedCorsOrigins.has(origin);
}
