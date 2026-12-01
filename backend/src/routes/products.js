import { Router } from 'express';
import Product from '../models/Product.js';
import ProductReview from '../models/ProductReview.js';
import Order from '../models/Order.js';
import ProductInterest from '../models/ProductInterest.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, reviewBody } from '../middleware/validate.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const filter = { visible: true };
    if (typeof req.query.category === 'string' && req.query.category.trim()) filter.category = req.query.category.trim();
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
        .select('rating comment verifiedPurchase createdAt')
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
    const { rating, comment } = req.body;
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
      verifiedPurchase,
    });
    return res.status(201).json({ review: { id: review.id, rating: review.rating, comment: review.comment, verifiedPurchase: review.verifiedPurchase, approved: false } });
  } catch (error) {
    return next(error);
  }
});

export default router;
