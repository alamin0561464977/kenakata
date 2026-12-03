export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
}

export function errorHandler(error, _req, res, _next) {
  if (error?.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' });
  if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ error: error.message });
  if (error?.name === 'MulterError') return res.status(400).json({ error: error.message });
  if ([400, 403, 409, 429, 503].includes(error?.status)) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: 'An unexpected server error occurred.' });
}
