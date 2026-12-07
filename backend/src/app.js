import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import storefrontRoutes from './routes/storefront.js';
import Product from './models/Product.js';
import { isCorsOriginAllowed } from './config/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (isCorsOriginAllowed(origin)) return callback(null, true);
    return callback(Object.assign(new Error(`Origin ${origin} is not allowed by CORS.`), { status: 403 }));
  },
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', rateLimit({ windowMs: 15 * 60 * 1000, limit: 40 }), orderRoutes);
app.use('/api/admin', rateLimit({ windowMs: 15 * 60 * 1000, limit: 120 }), adminRoutes);
app.use('/api/storefront', storefrontRoutes);

app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const baseUrl = (process.env.PUBLIC_SITE_URL || 'http://localhost:5181').replace(/\/+$/, '');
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
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
