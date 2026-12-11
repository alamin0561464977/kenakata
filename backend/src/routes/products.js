import { Router } from 'express';
import multer from 'multer';
import Product from '../models/Product.js';
import ProductReview from '../models/ProductReview.js';
import Order from '../models/Order.js';
import ProductInterest from '../models/ProductInterest.js';
import CategorySchema from '../models/CategorySchema.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, reviewBody } from '../middleware/validate.js';
import { uploadProductImage } from '../services/cloudinary.js';
import { canonicalCategoryName, categoryQueryValues } from '../services/categoryNames.js';

const router = Router();
const reviewUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Only JPEG, PNG, WebP or AVIF review photos are allowed.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

router.post('/:slug/review-media', requireAuth, reviewUpload.array('images', 4), async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, visible: true }).select('_id').lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!req.files?.length) return res.status(400).json({ error: 'Choose at least one review photo.' });
    const uploads = await Promise.all(req.files.map((file) => uploadProductImage(file.buffer)));
    return res.status(201).json({ images: uploads.map(({ url }) => url) });
  } catch (error) {
    return next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    if (typeof req.query.ids === 'string') {
      const ids = [...new Set(req.query.ids.split(',').map((id) => id.trim().toLowerCase()).filter(Boolean))];
      if (!ids.length || ids.length > 30 || ids.some((id) => !/^[a-f\d]{24}$/.test(id))) {
        return res.status(400).json({ error: 'Provide up to 30 valid product IDs.' });
      }
      const items = await Product.find({ _id: { $in: ids }, visible: true }).lean();
      return res.json({ items, page: 1, limit: ids.length, total: items.length, pages: 1 });
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const filter = { visible: true };
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = { $in: categoryQueryValues(req.query.category) };
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) filter.$text = { $search: req.query.q.trim() };
    const [items, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    const reviewSummary = await ProductReview.aggregate([
      { $match: { product: { $in: items.map((item) => item._id) }, approved: true } },
      { $group: { _id: '$product', count: { $sum: 1 }, average: { $avg: '$rating' } } },
    ]);
    const summariesByProduct = new Map(reviewSummary.map((summary) => [String(summary._id), summary]));
    const results = items.map((item) => {
      const summary = summariesByProduct.get(String(item._id));
      return { ...item, rating: summary?.average || 0, reviewCount: summary?.count || 0 };
    });
    return res.json({ items: results, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    return next(error);
  }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Product.distinct('category', { visible: true });
    const normalized = [...new Set(categories.map(canonicalCategoryName))];
    return res.json({ categories: normalized.sort((left, right) => left.localeCompare(right)) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, visible: true }).lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ product });
  } catch (error) {
    return next(error);
  }
});

router.get('/:slug/reviews', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, visible: true }).select('_id').lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const [reviews, summary] = await Promise.all([
      ProductReview.find({ product: product._id, approved: true })
        .select('rating comment photos verifiedPurchase createdAt')
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      ProductReview.aggregate([
        { $match: { product: product._id, approved: true } },
        { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } },
      ]),
    ]);
    return res.json({ reviews, summary: summary[0] || { count: 0, average: 0 } });
  } catch (error) {
    return next(error);
  }
});

router.post('/:slug/interest', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, visible: true }).select('_id').lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const now = new Date();
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    await ProductInterest.updateOne(
      { product: product._id, day },
      { $inc: { views: 1 }, $setOnInsert: { product: product._id, day } },
      { upsert: true, runValidators: true },
    );
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.post('/:slug/reviews', requireAuth, validateBody(reviewBody), async (req, res, next) => {
  try {
    const { rating, comment, photos = [] } = req.body;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || typeof comment !== 'string' || !comment.trim() || comment.length > 1000) {
      return res.status(400).json({ error: 'Provide a rating from 1–5 and a review up to 1,000 characters.' });
    }
    const product = await Product.findOne({ slug: req.params.slug, visible: true }).select('_id').lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const verifiedPurchase = Boolean(await Order.exists({
      user: req.auth.sub,
      status: 'delivered',
      'items.product': product._id,
    }));
    const review = await ProductReview.create({
      product: product._id,
      user: req.auth.sub,
      rating,
      comment: comment.trim(),
      photos,
      verifiedPurchase,
    });
    return res.status(201).json({ review: { id: review.id, rating: review.rating, comment: review.comment, verifiedPurchase: review.verifiedPurchase, approved: false } });
  } catch (error) {
    return next(error);
  }
});

export default router;
