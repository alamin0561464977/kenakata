import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import storefrontRoutes from './routes/storefront.js';
import Product from './models/Product.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-key'],
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), authRoutes);
app.use('/api/products/:slug/interest', rateLimit({ windowMs: 60 * 1000, limit: 30 }));
app.use('/api/products', productRoutes);
app.use('/api/orders/:code/verify-delivery', rateLimit({ windowMs: 15 * 60 * 1000, limit: 5 }));
app.use('/api/orders', rateLimit({ windowMs: 15 * 60 * 1000, limit: 40 }), orderRoutes);
app.use('/api/admin', rateLimit({ windowMs: 15 * 60 * 1000, limit: 120 }), adminRoutes);
app.use('/api/storefront', storefrontRoutes);
app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const baseUrl = (process.env.PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const products = await Product.find({ visible: true }).select('slug updatedAt').lean();
    const urls = [
      `<url><loc>${baseUrl}/</loc></url>`,
      ...products.map((product) => `<url><loc>${baseUrl}/products/${encodeURIComponent(product.slug)}</loc><lastmod>${product.updatedAt.toISOString()}</lastmod></url>`),
    ];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  } catch (error) {
    next(error);
  }
});
app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n'));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => {
  if (error?.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' });
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return res.status(400).json({ error: error.message });
  }
  if (error?.name === 'MulterError') return res.status(400).json({ error: error.message });
  if (error?.status === 400) return res.status(400).json({ error: error.message });
  if (error?.status === 409) return res.status(409).json({ error: error.message });
  if (error?.status === 503) return res.status(503).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: 'An unexpected server error occurred.' });
});

if (process.env.NODE_ENV !== 'test') {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET || !process.env.ADMIN_API_KEY) {
    throw new Error('MONGODB_URI, JWT_SECRET and ADMIN_API_KEY must be configured.');
  }
  if (process.env.JWT_SECRET.length < 32 || process.env.ADMIN_API_KEY.length < 32) {
    throw new Error('JWT_SECRET and ADMIN_API_KEY must each contain at least 32 characters.');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, () => console.log(`Kenakata API listening on ${port}`));
}

export default app;
