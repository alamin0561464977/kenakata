import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import Product from '../models/Product.js';
import CategorySchema from '../models/CategorySchema.js';
import Order from '../models/Order.js';
import ProductReview from '../models/ProductReview.js';
import ProductInterest from '../models/ProductInterest.js';
import CarouselConfig from '../models/CarouselConfig.js';
import HomeCategoryConfig from '../models/HomeCategoryConfig.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { uploadProductImage } from '../services/cloudinary.js';
import { normalizeProductForWrite } from '../services/productNormalization.js';
import { DEFAULT_CAROUSEL_SLIDES, normalizeCarouselSlides } from '../services/carouselConfig.js';
import { mergeHomeCategories, normalizeHomeCategories } from '../services/homeCategories.js';
import { canonicalCategoryName } from '../services/categoryNames.js';
import { validateBody, createProductBody, updateProductBody, categorySchemaBody, homeCategoryConfigBody, carouselConfigBody, reviewModerationBody, adminOrderBody } from '../middleware/validate.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Only JPEG, PNG, WebP or AVIF images are allowed.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

router.use(requireAuth, requireAdmin);

async function productAttributesError(category, attributes = {}) {
  const schema = await CategorySchema.findOne({ category }).lean();
  if (!schema) return null;
  for (const field of schema.fields) {
    const value = attributes[field.key];
    if (field.required && (value == null || value === '')) return `${field.label} is required for ${category}.`;
    if (value == null || value === '') continue;
    if (field.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) return `${field.label} must be a number.`;
    if (field.type === 'text' && typeof value !== 'string') return `${field.label} must be text.`;
    if (field.type === 'select' && !field.options.includes(String(value))) return `Choose a valid ${field.label}.`;
  }
  return null;
}

router.get('/analytics', async (_req, res, next) => {
  try {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const month = new Date(now.getFullYear(), now.getMonth(), 1);
    const [todaySales, monthly, orderVolume, dailyRevenue, topProducts, interest] = await Promise.all([
      Order.aggregate([{ $match: { createdAt: { $gte: today }, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.aggregate([{ $match: { createdAt: { $gte: month }, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.countDocuments({ createdAt: { $gte: month } }),
      Order.aggregate([
        { $match: { createdAt: { $gte: new Date(now.getTime() - 30 * 86400000) }, paymentStatus: 'paid' } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, revenue: { $sum: '$total' } } },
        { $sort: { _id: 1 } },
      ]),
      Product.find({ visible: true }).sort({ unitsSold: -1 }).limit(10).select('name slug price stock unitsSold flashSale').lean(),
      ProductInterest.aggregate([
        { $match: { day: { $gte: new Date(Date.now() - 30 * 86400000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$day' } }, views: { $sum: '$views' } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    return res.json({
      todaySales: todaySales[0]?.total || 0,
      monthlyRevenue: monthly[0]?.total || 0,
      monthlyOrderVolume: orderVolume,
      dailyRevenue,
      topProducts,
      interest,
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/products/:id/analytics', async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const interest = await ProductInterest.aggregate([
      { $match: { product: product._id, day: { $gte: new Date(Date.now() - 30 * 86400000) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$day' } }, views: { $sum: '$views' } } },
      { $sort: { _id: 1 } },
    ]);
    return res.json({ product, totalUnitsSold: product.unitsSold, inventory: product.stock, interest });
  } catch (error) {
    return next(error);
  }
});

router.get('/products', async (_req, res, next) => {
  try {
    const items = await Product.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.get('/category-schemas', async (_req, res, next) => {
  try {
    const schemas = await CategorySchema.find({}).sort({ category: 1 }).lean();
    return res.json({ schemas });
  } catch (error) {
    return next(error);
  }
});

router.put('/category-schemas', validateBody(categorySchemaBody), async (req, res, next) => {
  try {
    const schema = await CategorySchema.findOneAndUpdate(
      { category: req.body.category },
      { $set: { fields: req.body.fields } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
    );
    return res.json({ schema });
  } catch (error) {
    return next(error);
  }
});

router.delete('/category-schemas/:category', async (req, res, next) => {
  try {
    const schema = await CategorySchema.findOneAndDelete({ category: req.params.category });
    if (!schema) return res.status(404).json({ error: 'Category schema not found.' });
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/orders', async (_req, res, next) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 }).limit(200).lean();
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.get('/carousel', async (_req, res, next) => {
  try {
    const config = await CarouselConfig.findOne({ key: 'homepage' }).lean();
    return res.json({
      slides: normalizeCarouselSlides(config?.slides || DEFAULT_CAROUSEL_SLIDES),
      configured: Boolean(config),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/home-categories', async (_req, res, next) => {
  try {
    const [config, productCategories] = await Promise.all([
      HomeCategoryConfig.findOne({ key: 'homepage' }).lean(),
      Product.distinct('category'),
    ]);
    return res.json({ categories: mergeHomeCategories(config?.categories, productCategories.map(canonicalCategoryName)) });
  } catch (error) {
    return next(error);
  }
});

router.put('/home-categories', validateBody(homeCategoryConfigBody), async (req, res, next) => {
  try {
    const categories = normalizeHomeCategories(req.body.categories);
    const config = await HomeCategoryConfig.findOneAndUpdate(
      { key: 'homepage' },
      { $set: { categories } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
    );
    return res.json({ categories: normalizeHomeCategories(config.categories) });
  } catch (error) {
    return next(error);
  }
});

router.put('/carousel', validateBody(carouselConfigBody), async (req, res, next) => {
  try {
    const slides = normalizeCarouselSlides(req.body.slides);
    const config = await CarouselConfig.findOneAndUpdate(
      { key: 'homepage' },
      { $set: { slides } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, strict: 'throw' },
    );
    return res.json({ slides: normalizeCarouselSlides(config.slides), configured: true });
  } catch (error) {
    return next(error);
  }
});

router.post('/products', validateBody(createProductBody), async (req, res, next) => {
  try {
    const attributesError = await productAttributesError(req.body.category, req.body.attributes);
    if (attributesError) return res.status(400).json({ error: attributesError });
    const product = await Product.create(normalizeProductForWrite(req.body, {}, true));
    return res.status(201).json({ product });
  } catch (error) {
    return next(error);
  }
});

router.patch('/products/:id', validateBody(updateProductBody), async (req, res, next) => {
  try {
    const existing = await Product.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Product not found.' });
    const attributesError = await productAttributesError(
      req.body.category || existing.category,
      req.body.attributes || existing.attributes,
    );
    if (attributesError) return res.status(400).json({ error: attributesError });
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      normalizeProductForWrite(req.body, existing),
      { new: true, runValidators: true, strict: 'throw' },
    );
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ product });
  } catch (error) {
    return next(error);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

router.patch('/reviews/:id', validateBody(reviewModerationBody), async (req, res, next) => {
  try {
    if (typeof req.body.approved !== 'boolean') return res.status(400).json({ error: 'An approved boolean is required.' });
    const review = await ProductReview.findByIdAndUpdate(
      req.params.id,
      { approved: req.body.approved },
      { new: true, runValidators: true },
    );
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    return res.json({ review });
  } catch (error) {
    return next(error);
  }
});

router.patch('/orders/:code', validateBody(adminOrderBody), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const allowedStatuses = ['processing', 'shipped', 'out_for_delivery', 'cancelled'];
    const updates = {};
    if (req.body.status !== undefined) {
      if (!allowedStatuses.includes(req.body.status)) {
        return res.status(400).json({ error: 'Delivery completion must use OTP verification; this status cannot be set here.' });
      }
      updates.status = req.body.status;
    }
    if (req.body.paymentStatus !== undefined) {
      if (!['paid', 'failed'].includes(req.body.paymentStatus)) return res.status(400).json({ error: 'Only verified payment status updates are accepted.' });
      updates.paymentStatus = req.body.paymentStatus;
    }
    if (Object.keys(updates).length !== Object.keys(req.body).length || Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Provide an allowed order or verified payment status.' });
    }
    let result;
    await session.withTransaction(async () => {
      const order = await Order.findOne({ code: req.params.code }).session(session);
      if (!order) {
        result = { status: 404, body: { error: 'Order not found.' } };
        return;
      }
      if (updates.paymentStatus === 'paid' && (order.status === 'cancelled' || updates.status === 'cancelled')) {
        result = { status: 409, body: { error: 'A cancelled order cannot be marked paid.' } };
        return;
      }
      if (updates.status === 'cancelled') {
        if (order.status === 'delivered' || order.status === 'cancelled' || order.paymentStatus === 'paid') {
          result = { status: 409, body: { error: 'Delivered, already-cancelled, or paid orders cannot be cancelled here.' } };
          return;
        }
        order.status = 'cancelled';
        for (const item of order.items) {
          await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        }
      } else if (updates.status && (order.status === 'delivered' || order.status === 'cancelled')) {
        result = { status: 409, body: { error: 'This order can no longer change delivery status.' } };
        return;
      }
      if (updates.paymentStatus) order.paymentStatus = updates.paymentStatus;
      if (updates.status && updates.status !== 'cancelled') order.status = updates.status;
      await order.save({ session });
      result = { status: 200, body: { order } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
});

router.post('/media', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
    const result = await uploadProductImage(req.file.buffer);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
});

export default router;
