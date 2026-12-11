import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import Product from '../models/Product.js';
import CategorySchema from '../models/CategorySchema.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import ProductReview from '../models/ProductReview.js';
import ProductInterest from '../models/ProductInterest.js';
import CarouselConfig from '../models/CarouselConfig.js';
import SpecialCarouselConfig from '../models/SpecialCarouselConfig.js';
import HomeCategoryConfig from '../models/HomeCategoryConfig.js';
import CheckoutConfig from '../models/CheckoutConfig.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { uploadProductImage } from '../services/cloudinary.js';
import { normalizeProductForWrite } from '../services/productNormalization.js';
import {
  calculateSpecialCarouselPricing,
  DEFAULT_SPECIAL_CAROUSEL_SETTINGS,
  isSpecialCarouselFlashSaleActive,
  normalizeSpecialCarouselSettings,
} from '../services/specialCarousel.js';
import { isBkashConfigured } from '../services/bkash.js';
import { DEFAULT_CHECKOUT_SETTINGS, normalizeCheckoutSettings } from '../services/checkoutSettings.js';
import { DEFAULT_CAROUSEL_SLIDES, normalizeCarouselSlides } from '../services/carouselConfig.js';
import { mergeHomeCategories, normalizeHomeCategories } from '../services/homeCategories.js';
import { canonicalCategoryName } from '../services/categoryNames.js';
import {
  bangladeshDateKey, previousBangladeshMonthToDate, startOfBangladeshDay,
  startOfBangladeshMonth, startOfBangladeshWeek,
} from '../services/bangladeshTime.js';
import {
  validateBody, createProductBody, updateProductBody, categorySchemaBody, homeCategoryConfigBody,
  carouselConfigBody, reviewModerationBody, adminOrderBody, checkoutSettingsBody,
  specialCarouselItemAddBody, specialCarouselItemUpdateBody, specialCarouselSettingsBody,
} from '../middleware/validate.js';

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

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getOrCreateSpecialCarousel(session) {
  let config = await SpecialCarouselConfig.findOne({ key: 'homepage' }).session(session);
  if (!config) {
    config = new SpecialCarouselConfig({
      key: 'homepage',
      ...DEFAULT_SPECIAL_CAROUSEL_SETTINGS,
      items: [],
    });
    await config.save({ session });
  }
  return config;
}

async function resolveSpecialCarouselItems(items) {
  if (!items.length) return [];
  const products = await Product.find({ _id: { $in: items.map((item) => item.product) } }).lean();
  const productsById = new Map(products.map((product) => [String(product._id), product]));
  return items.flatMap((item) => {
    const product = productsById.get(String(item.product));
    return product
      ? [{ product: withoutPrivateProductFields(product), image: item.image || '' }]
      : [];
  });
}

function withoutPrivateProductFields(product) {
  const result = product?.toObject ? product.toObject() : { ...product };
  delete result.sourcing;
  return result;
}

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
    const today = startOfBangladeshDay(now);
    const month = startOfBangladeshMonth(now);
    const { start: previousMonth, end: previousMonthEnd } = previousBangladeshMonthToDate(now);
    const monthToDateStart = new Date(today.getTime() - 29 * 86400000);
    const weeklyStart = new Date(today.getTime() - 6 * 86400000);
    const [todaySales, monthly, previousMonthly, orderVolume, dailyRevenue, paymentMethods, topProducts, interest] = await Promise.all([
      Order.aggregate([{ $match: { createdAt: { $gte: today }, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.aggregate([{ $match: { createdAt: { $gte: month }, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.aggregate([{ $match: { createdAt: { $gte: previousMonth, $lt: previousMonthEnd }, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.countDocuments({ createdAt: { $gte: month } }),
      Order.aggregate([
        { $match: { createdAt: { $gte: monthToDateStart }, paymentStatus: 'paid' } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Dhaka' } }, revenue: { $sum: '$total' } } },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: { createdAt: { $gte: monthToDateStart } } },
        { $group: { _id: '$paymentMethod', orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] } } } },
        { $sort: { orders: -1, _id: 1 } },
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
      previousMonthlyRevenue: previousMonthly[0]?.total || 0,
      monthlyOrderVolume: orderVolume,
      dailyRevenue,
      weeklyRevenue: dailyRevenue.filter(({ _id }) => _id >= bangladeshDateKey(weeklyStart)),
      paymentMethods,
      topProducts,
      interest,
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/checkout-settings', async (_req, res, next) => {
  try {
    const config = await CheckoutConfig.findOne({ key: 'checkout' }).lean();
    return res.json({
      settings: normalizeCheckoutSettings(config || DEFAULT_CHECKOUT_SETTINGS),
      bkashConfigured: isBkashConfigured(),
    });
  } catch (error) {
    return next(error);
  }
});

router.put('/checkout-settings', validateBody(checkoutSettingsBody), async (req, res, next) => {
  try {
    if (req.body.bkashEnabled && !isBkashConfigured()) {
      return res.status(409).json({ error: 'bKash চালু করতে সার্ভারে বৈধ মার্চেন্ট ক্রেডেনশিয়াল ও HTTPS callback URL কনফিগার করুন।' });
    }
    const settings = normalizeCheckoutSettings(req.body);
    const config = await CheckoutConfig.findOneAndUpdate(
      { key: 'checkout' },
      { $set: settings, $setOnInsert: { key: 'checkout' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    return res.json({ settings: normalizeCheckoutSettings(config), bkashConfigured: isBkashConfigured() });
  } catch (error) {
    return next(error);
  }
});

router.get('/special-carousel', async (_req, res, next) => {
  try {
    const config = await SpecialCarouselConfig.findOne({ key: 'homepage' }).lean();
    return res.json({
      settings: normalizeSpecialCarouselSettings(config || DEFAULT_SPECIAL_CAROUSEL_SETTINGS),
      items: await resolveSpecialCarouselItems(config?.items || []),
    });
  } catch (error) {
    return next(error);
  }
});

router.put('/special-carousel', validateBody(specialCarouselSettingsBody), async (req, res, next) => {
  try {
    const config = await SpecialCarouselConfig.findOneAndUpdate(
      { key: 'homepage' },
      { $set: normalizeSpecialCarouselSettings(req.body), $setOnInsert: { key: 'homepage' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    return res.json({ settings: normalizeSpecialCarouselSettings(config) });
  } catch (error) {
    return next(error);
  }
});

router.post('/special-carousel/items', validateBody(specialCarouselItemAddBody), async (req, res, next) => {
  const productId = req.body.productId;
  try {
    const product = await Product.findOne({ _id: productId, visible: true }).lean();
    if (!product) return res.status(404).json({ error: 'Choose a visible product to add to the carousel.' });
    const session = await mongoose.startSession();
    let response;
    try {
      await session.withTransaction(async () => {
        const config = await getOrCreateSpecialCarousel(session);
        const existing = config.items.find((item) => String(item.product) === productId);
        if (existing) {
          response = {
            item: { product: withoutPrivateProductFields(product), image: existing.image || '' },
            alreadyAdded: true,
          };
          return;
        }
        if (config.items.length >= 25) {
          const error = new Error('The Special for You carousel supports at most 25 products.');
          error.status = 409;
          throw error;
        }
        config.items.push({ product: product._id, image: '' });
        config.itemCount = Math.max(config.itemCount, config.items.length);
        await config.save({ session });
        response = { item: { product: withoutPrivateProductFields(product), image: '' }, alreadyAdded: false };
      });
    } finally {
      await session.endSession();
    }
    return res.status(response.alreadyAdded ? 200 : 201).json(response);
  } catch (error) {
    return next(error);
  }
});

router.put('/special-carousel/items/:productId', validateBody(specialCarouselItemUpdateBody), async (req, res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.productId)) {
    return res.status(400).json({ error: 'A valid product ID is required.' });
  }
  const session = await mongoose.startSession();
  let response;
  try {
    await session.withTransaction(async () => {
      const config = await SpecialCarouselConfig.findOne({ key: 'homepage' }).session(session);
      const item = config?.items.find((entry) => String(entry.product) === req.params.productId);
      if (!item) {
        const error = new Error('That product is not in the Special for You carousel.');
        error.status = 404;
        throw error;
      }

      let product;
      if (req.body.discountPercent !== undefined) {
        product = await Product.findById(req.params.productId).select('+sourcing').session(session);
        if (!product) {
          const error = new Error('The carousel product could not be found.');
          error.status = 404;
          throw error;
        }
        if (isSpecialCarouselFlashSaleActive(product.flashSale)) {
          const error = new Error('Pause this product’s timed flash sale before setting a persistent carousel discount.');
          error.status = 409;
          throw error;
        }
        let pricing;
        try {
          pricing = calculateSpecialCarouselPricing(product, req.body.discountPercent);
        } catch (pricingError) {
          pricingError.status = 400;
          throw pricingError;
        }
        const updates = normalizeProductForWrite(pricing, product.toObject(), false);
        product.set({ ...updates, discountPercent: pricing.discountPercent });
        await product.save({ session });
      } else {
        product = await Product.findById(req.params.productId).session(session);
      }
      if (!product) {
        const error = new Error('The carousel product could not be found.');
        error.status = 404;
        throw error;
      }

      if (req.body.image !== undefined) item.image = req.body.image;
      await config.save({ session });
      response = {
        item: {
          product: withoutPrivateProductFields(product.toObject()),
          image: item.image || '',
        },
      };
    });
    return res.json(response);
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
});

router.delete('/special-carousel/items/:productId', async (req, res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.productId)) {
    return res.status(400).json({ error: 'A valid product ID is required.' });
  }
  try {
    const config = await SpecialCarouselConfig.findOneAndUpdate(
      { key: 'homepage' },
      { $pull: { items: { product: req.params.productId } } },
      { new: true },
    ).lean();
    if (!config) return res.status(404).json({ error: 'Carousel configuration not found.' });
    return res.json({
      settings: normalizeSpecialCarouselSettings(config),
      items: await resolveSpecialCarouselItems(config.items),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const now = new Date();
    const today = startOfBangladeshDay(now);
    const week = startOfBangladeshWeek(now);
    const month = startOfBangladeshMonth(now);
    const createdWithin = typeof req.query.createdWithin === 'string' ? req.query.createdWithin : '';
    if (createdWithin && !['today', 'week', 'month'].includes(createdWithin)) {
      return res.status(400).json({ error: 'Choose a supported account creation period.' });
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const limit = 50;
    const createdAfter = { today, week, month }[createdWithin];
    const filters = {
      role: 'customer',
      ...(createdAfter ? { createdAt: { $gte: createdAfter } } : {}),
      ...(search ? {
        $or: ['name', 'email', 'phone'].map((field) => ({ [field]: { $regex: escapeRegex(search), $options: 'i' } })),
      } : {}),
    };
    const [total, users, totalCustomers, signupsToday, signupsThisWeek, signupsThisMonth] = await Promise.all([
      User.countDocuments(filters),
      User.find(filters)
        .select('name email phone createdAt favoriteProducts')
        .populate('favoriteProducts', 'name slug')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'customer', createdAt: { $gte: today } }),
      User.countDocuments({ role: 'customer', createdAt: { $gte: week } }),
      User.countDocuments({ role: 'customer', createdAt: { $gte: month } }),
    ]);
    return res.json({
      users,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      signups: { total: totalCustomers, today: signupsToday, week: signupsThisWeek, month: signupsThisMonth },
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'A valid customer ID is required.' });
    const userId = new mongoose.Types.ObjectId(req.params.id);
    const [user, orders, orderCount] = await Promise.all([
      User.findById(userId)
        .select('name username email phone emailVerified phoneVerified avatarUrl walletBalance walletBalances profileDetails addressBook createdAt lastLoginAt favoriteProducts role')
        .populate('favoriteProducts', 'name slug images')
        .lean(),
      Order.find({ user: userId })
        .select('code total status paymentStatus paymentMethod createdAt items')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.countDocuments({ user: userId }),
    ]);
    if (!user || user.role === 'admin') return res.status(404).json({ error: 'Customer not found.' });
    return res.json({ user, orders, orderCount });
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
    const items = await Product.find({}).select('+sourcing').sort({ createdAt: -1 }).lean();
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
    const orders = await Order.find({})
      .populate('user', 'name email phone')
      .populate('items.product', 'attributes')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.get('/orders/:code', async (req, res, next) => {
  try {
    const order = await Order.findOne({ code: req.params.code })
      .populate('user', 'name email phone createdAt')
      .populate('items.product', 'attributes')
      .lean();
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    order.items = order.items.map((item) => ({
      ...item,
      attributes: Object.keys(item.attributes || {}).length
        ? item.attributes
        : item.product?.attributes || {},
      product: item.product?._id || item.product,
    }));
    return res.json({ order });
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
    const existing = await Product.findById(req.params.id).select('+sourcing').lean();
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
    ).select('+sourcing');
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
