import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'A valid product ID is required.');
const bangladeshPhone = z.string().trim().min(7).max(20).refine((value) => {
  const compact = value.replace(/[\s()-]/g, '');
  return /^01[3-9]\d{8}$/.test(compact)
    || /^8801[3-9]\d{8}$/.test(compact)
    || /^\+8801[3-9]\d{8}$/.test(compact);
}, 'বাংলাদেশের বৈধ মোবাইল নম্বর দিন (01XXXXXXXXX)।');

const httpsUrl = z.string().trim().url().max(2048).refine((value) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}, 'Use an HTTPS URL.');

export const registerBody = z.object({
  name: z.string().trim().min(1).max(100),
  username: z.string().trim().min(3).max(30).optional(),
  email: z.string().trim().email().max(254),
  phone: bangladeshPhone.optional(),
  password: z.string().min(10).max(128),
}).strict();

export const firebaseAuthBody = z.object({
  idToken: z.string().min(1).max(8192),
}).strict();

export const signupOtpRequestBody = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().min(1).max(100),
}).strict();

export const signupOtpVerifyBody = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{6}$/),
}).strict();

export const signupOtpCompleteBody = z.object({
  idToken: z.string().min(1).max(8192),
  registrationToken: z.string().min(1).max(4096),
}).strict();

export const loginBody = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

const preferenceBody = z.object({
  theme: z.enum(['light', 'dark']).optional(),
  searchHistory: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  likedCategories: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  custom: z.record(
    z.string().trim().min(1).max(80),
    z.union([z.string().max(500), z.number().finite(), z.boolean(), z.null()]),
  ).refine((value) => Object.keys(value).length <= 50, 'At most 50 custom preferences are allowed.').optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one preference is required.');

export const profileBody = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  username: z.string().trim().min(3).max(30).optional(),
  preferences: preferenceBody.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one profile field is required.');

export const contactChangeBody = z.discriminatedUnion('type', [
  z.object({ type: z.literal('email'), value: z.string().trim().email().max(254) }).strict(),
  z.object({ type: z.literal('phone'), value: bangladeshPhone }).strict(),
]);

export const contactVerifyBody = z.object({
  type: z.enum(['email', 'phone']),
  code: z.string().regex(/^\d{6}$/),
}).strict();

export const passwordResetRequestBody = z.object({
  email: z.string().trim().email().max(254),
}).strict();

export const passwordResetCompleteBody = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(10).max(128),
}).strict();

export const orderBody = z.object({
  items: z.array(z.object({
    productId: objectId,
    quantity: z.number().int().min(1).max(50),
  }).strict()).min(1).max(30),
  paymentMethod: z.enum(['bkash', 'nagad', 'rocket', 'wallet', 'cod']),
  expectedTotal: z.number().int().positive().optional(),
  shippingAddress: z.object({
    recipient: z.string().trim().min(1, 'প্রাপকের নাম লিখুন।').max(100),
    phone: bangladeshPhone,
    district: z.string().trim().min(1, 'জেলা লিখুন।').max(80),
    thana: z.string().trim().min(1, 'থানার নাম লিখুন।').max(80),
    village: z.string().trim().min(1, 'গ্রাম বা এলাকার নাম লিখুন।').max(120),
    road: z.string().trim().min(1, 'রোড বা বাসার ঠিকানা লিখুন।').max(200),
  }).strict(),
}).strict();

export const checkoutSettingsBody = z.object({
  deliveryChargeEnabled: z.boolean(),
  deliveryCharge: z.number().int().min(0).max(100000),
  codEnabled: z.boolean(),
  bkashEnabled: z.boolean(),
}).strict().refine((settings) => settings.codEnabled || settings.bkashEnabled, {
  message: 'কমপক্ষে একটি পেমেন্ট পদ্ধতি চালু রাখতে হবে।',
});

export const specialCarouselSettingsBody = z.object({
  enabled: z.boolean(),
  title: z.string().trim().min(1).max(60),
  itemCount: z.number().int().min(2).max(25),
  slideDelay: z.number().int().min(1000).max(15000),
  animationSpeed: z.number().int().min(150).max(2000),
}).strict();

export const specialCarouselItemAddBody = z.object({
  productId: objectId,
}).strict();

export const specialCarouselItemUpdateBody = z.object({
  discountPercent: z.number().int().min(0).max(99).optional(),
  image: z.union([httpsUrl, z.literal('')]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one carousel item field is required.');

export const reviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(1000),
  photos: z.array(z.string().url().max(2048).refine((value) => {
    try { return new URL(value).protocol === 'https:'; } catch { return false; }
  }, 'Review photos must use HTTPS.')).max(4).optional(),
}).strict();

const flashSale = z.object({
  active: z.boolean(),
  price: z.number().int().positive().optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
}).strict().refine((sale) => !sale.active || (sale.price && sale.startsAt && sale.endsAt && sale.endsAt > sale.startsAt), 'Active flash sales need a valid price and time window.');

const mediaItem = z.object({
  type: z.enum(['image', 'video']),
  url: httpsUrl,
  poster: httpsUrl.optional(),
}).strict();

const productFields = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().min(1).max(80),
  attributes: z.record(z.string(), z.union([z.string().max(300), z.number(), z.boolean()])).optional(),
  sourcing: z.object({
    supplierLocation: z.string().trim().max(200).optional(),
    supplierContact: z.string().trim().max(100).optional(),
    originalCost: z.number().int().nonnegative().optional(),
    shippingCost: z.number().int().nonnegative().optional(),
    marketingCost: z.number().int().nonnegative().optional(),
  }).strict().optional(),
  price: z.number().int().positive(),
  originalPrice: z.number().int().nonnegative().nullable().optional(),
  compareAtPrice: z.number().int().nonnegative().nullable().optional(),
  discountPercent: z.number().int().min(0).max(99).nullable().optional(),
  stock: z.number().int().nonnegative(),
  images: z.array(httpsUrl).min(1).max(20).optional(),
  media: z.array(mediaItem).max(40).refine((items) => items.filter((item) => item.type === 'image').length <= 20, 'A product can have up to 20 images.').optional(),
  videoUrl: z.union([httpsUrl, z.literal(''), z.null()]).optional(),
  image: httpsUrl.optional(),
  imageUrl: httpsUrl.optional(),
  visible: z.boolean().optional(),
  flashSale: flashSale.optional(),
}).strict();

export const createProductBody = productFields.superRefine((value, context) => {
  const hasImage = value.images?.length
    || value.media?.some((item) => item.type === 'image')
    || value.image
    || value.imageUrl;
  if (!hasImage) context.addIssue({ code: z.ZodIssueCode.custom, path: ['images'], message: 'Upload at least one product image.' });
});

export const updateProductBody = productFields.partial()
  .refine((value) => Object.keys(value).length > 0, 'At least one product field is required.');

export const favoriteProductsBody = z.object({
  favoriteProducts: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(500),
}).strict();

const categoryField = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]*$/).max(60),
  label: z.string().trim().min(1).max(80),
  type: z.enum(['text', 'number', 'select']),
  options: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  required: z.boolean().optional(),
}).strict();

export const categorySchemaBody = z.object({
  category: z.string().trim().min(1).max(80),
  fields: z.array(categoryField).max(30),
}).strict().superRefine(({ fields }, context) => {
  const keys = fields.map((field) => field.key);
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['fields'], message: 'Category schema field keys must be unique.' });
  }
  fields.forEach((field, index) => {
    if (field.type === 'select' && !field.options?.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['fields', index, 'options'], message: 'Select fields need at least one option.' });
    }
  });
});

const homeCategoryBody = z.object({
  category: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  image: z.union([httpsUrl, z.literal('')]).optional(),
  visible: z.boolean(),
  order: z.number().int().min(0).max(10000),
}).strict();

export const homeCategoryConfigBody = z.object({
  categories: z.array(homeCategoryBody).max(80),
}).strict().superRefine(({ categories }, context) => {
  const names = categories.map((item) => item.category.toLowerCase());
  if (new Set(names).size !== names.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['categories'], message: 'Category names must be unique.' });
  }
});

const carouselSlideBody = z.object({
  id: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
  image: z.union([httpsUrl, z.literal('')]).optional(),
  imageUrl: z.union([httpsUrl, z.literal('')]).optional(),
  badge: z.string().trim().max(60).optional(),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(500).optional(),
  showOverlay: z.boolean().optional(),
  showButton: z.boolean().optional(),
  showBadge: z.boolean().optional(),
  active: z.boolean().optional(),
  ctaLabel: z.string().trim().max(60).optional(),
  actionType: z.enum(['shop', 'deals', 'category', 'link']).optional(),
  actionValue: z.string().trim().max(2048).optional(),
  highlightText: z.string().trim().max(70).optional(),
  discountPercent: z.number().int().min(0).max(99).optional(),
  dealsOnly: z.boolean().optional(),
  category: z.string().trim().max(80).optional(),
}).strict().superRefine((slide, context) => {
  const actionType = slide.actionType || (slide.dealsOnly ? 'deals' : slide.category ? 'category' : 'shop');
  if (actionType === 'category' && !(slide.actionValue || slide.category || '').trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['actionValue'], message: 'Choose a category for this slide action.' });
  }
  if (actionType === 'link') {
    const value = slide.actionValue || '';
    const isSafeLocalPath = value.startsWith('/') && !value.startsWith('//');
    let isHttps = false;
    try { isHttps = new URL(value).protocol === 'https:'; } catch { /* Invalid URLs are rejected below. */ }
    if (!isSafeLocalPath && !isHttps) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['actionValue'], message: 'Use an HTTPS URL or a local path.' });
    }
  }
});

export const carouselConfigBody = z.object({
  slides: z.array(carouselSlideBody).min(1).max(3),
}).strict().superRefine(({ slides }, context) => {
  if (!slides.some((slide) => slide.active !== false)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['slides'], message: 'Keep at least one carousel slide active.' });
  }
  const ids = slides.map((slide) => slide.id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['slides'], message: 'Each slide must have a unique ID.' });
  }
});

export const deliveryOtpBody = z.object({ otp: z.string().regex(/^\d{6}$/) }).strict();
export const reviewModerationBody = z.object({ approved: z.boolean() }).strict();
export const adminOrderBody = z.object({
  status: z.enum(['processing', 'shipped', 'out_for_delivery', 'cancelled']).optional(),
  paymentStatus: z.enum(['paid', 'failed']).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one order update is required.');

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Request validation failed.',
        details: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
      });
    }
    req.body = result.data;
    return next();
  };
}
