import { Router } from 'express';
import CarouselConfig from '../models/CarouselConfig.js';
import SpecialCarouselConfig from '../models/SpecialCarouselConfig.js';
import CategorySchema from '../models/CategorySchema.js';
import HomeCategoryConfig from '../models/HomeCategoryConfig.js';
import Product from '../models/Product.js';
import ProductReview from '../models/ProductReview.js';
import Order from '../models/Order.js';
import CheckoutConfig from '../models/CheckoutConfig.js';
import { requireAuth } from '../middleware/auth.js';
import { DEFAULT_CAROUSEL_SLIDES, normalizeCarouselSlides } from '../services/carouselConfig.js';
import { isBkashConfigured } from '../services/bkash.js';
import { DEFAULT_CHECKOUT_SETTINGS, publicCheckoutSettings } from '../services/checkoutSettings.js';
import { DEFAULT_SPECIAL_CAROUSEL_SETTINGS, normalizeSpecialCarouselSettings } from '../services/specialCarousel.js';
import { canonicalCategoryName, categoryQueryValues } from '../services/categoryNames.js';
import { mergeHomeCategories } from '../services/homeCategories.js';

const router = Router();

router.get('/checkout-settings', async (_req, res, next) => {
  try {
    const config = await CheckoutConfig.findOne({ key: 'checkout' }).lean();
    return res.json({
      settings: publicCheckoutSettings(config || DEFAULT_CHECKOUT_SETTINGS, isBkashConfigured()),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/carousel', async (_req, res, next) => {
  try {
    const config = await CarouselConfig.findOne({ key: 'homepage' }).lean();
    const savedSlides = normalizeCarouselSlides(config?.slides || DEFAULT_CAROUSEL_SLIDES);
    const activeSlides = savedSlides.filter((slide) => slide.active);
    return res.json({
      slides: activeSlides.length ? activeSlides : DEFAULT_CAROUSEL_SLIDES,
      configured: Boolean(config),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/special-carousel', async (_req, res, next) => {
  try {
    const config = await SpecialCarouselConfig.findOne({ key: 'homepage' }).lean();
    const settings = normalizeSpecialCarouselSettings(config || DEFAULT_SPECIAL_CAROUSEL_SETTINGS);
    if (!settings.enabled || !config?.items?.length) {
      return res.json({ settings, items: [] });
    }

    const selected = config.items.slice(0, settings.itemCount);
    const products = await Product.find({
      _id: { $in: selected.map((item) => item.product) },
      visible: true,
      stock: { $gt: 0 },
    }).lean();
    const productsById = new Map(products.map((product) => [String(product._id), product]));
    const items = selected.flatMap((item) => {
      const product = productsById.get(String(item.product));
      return product ? [{ product, image: item.image || '' }] : [];
    });
    return res.json({ settings, items });
  } catch (error) {
    return next(error);
  }
});

router.get('/home-categories', async (_req, res, next) => {
  try {
    const [config, productCategories] = await Promise.all([
      HomeCategoryConfig.findOne({ key: 'homepage' }).lean(),
      Product.distinct('category', { visible: true }),
    ]);
    const availableNames = new Set(productCategories.map((category) => canonicalCategoryName(category).toLowerCase()));
    const categories = mergeHomeCategories(config?.categories, productCategories.map(canonicalCategoryName))
      .filter((item) => availableNames.has(canonicalCategoryName(item.category).toLowerCase()));
    return res.json({ categories });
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

router.get('/recommendations', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.auth.sub, status: { $ne: 'cancelled' } })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('items.product')
      .lean();
    const purchasedIds = [...new Set(orders.flatMap((order) => order.items.map((item) => String(item.product))))];
    const purchasedProducts = purchasedIds.length
      ? await Product.find({ _id: { $in: purchasedIds }, visible: true }).select('category').lean()
      : [];
    const categoryScores = new Map();
    purchasedProducts.forEach(({ category }) => {
      const canonical = canonicalCategoryName(category);
      categoryScores.set(canonical, (categoryScores.get(canonical) || 0) + 1);
    });

    let categories = [...categoryScores.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([category]) => category)
      .slice(0, 4);
    const personalized = categories.length > 0;
    if (!categories.length) {
      const trends = await Product.aggregate([
        { $match: { visible: true, stock: { $gt: 0 } } },
        { $group: { _id: '$category', sold: { $sum: '$unitsSold' }, count: { $sum: 1 } } },
        { $sort: { sold: -1, count: -1, _id: 1 } },
        { $limit: 4 },
      ]);
      categories = trends.map((entry) => entry._id);
    }

    const items = categories.length ? await Product.find({
      visible: true,
      category: { $in: [...new Set(categories.flatMap(categoryQueryValues))] },
      ...(purchasedIds.length ? { _id: { $nin: purchasedIds } } : {}),
    }).sort({ unitsSold: -1, createdAt: -1 }).limit(24).lean() : [];
    const ratings = items.length ? await ProductReview.aggregate([
      { $match: { approved: true, product: { $in: items.map((item) => item._id) } } },
      { $group: { _id: '$product', average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]) : [];
    const ratingByProduct = new Map(ratings.map((entry) => [String(entry._id), entry]));
    const itemsByCategory = new Map(categories.map((category) => [category, []]));
    items.forEach((product) => {
      const group = itemsByCategory.get(canonicalCategoryName(product.category));
      if (group && group.length < 6) {
        const rating = ratingByProduct.get(String(product._id));
        group.push({ ...product, rating: rating?.average || 0, reviewCount: rating?.count || 0 });
      }
    });
    return res.json({
      personalized,
      categories: categories.map((category) => ({ category, items: itemsByCategory.get(category) || [] })),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
