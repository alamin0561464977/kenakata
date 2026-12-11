import test from 'node:test';
import assert from 'node:assert/strict';
import {
  carouselConfigBody, categorySchemaBody, homeCategoryConfigBody, contactChangeBody, contactVerifyBody,
  checkoutSettingsBody, createProductBody, favoriteProductsBody, firebaseAuthBody, orderBody, passwordResetCompleteBody, profileBody, registerBody,
  specialCarouselItemAddBody, specialCarouselItemUpdateBody, specialCarouselSettingsBody,
  signupOtpCompleteBody, signupOtpRequestBody, signupOtpVerifyBody,
  reviewBody, updateProductBody,
} from '../src/middleware/validate.js';

test('registration validation rejects unknown fields and weak passwords', () => {
  const valid = { name: 'Sadia Rahman', username: 'sadia', email: 'sadia@example.com', password: 'a-strong-password' };
  assert.equal(registerBody.safeParse(valid).success, true);
  assert.equal(registerBody.safeParse({ name: 'Sadia Rahman', email: 'sadia@example.com', password: 'a-strong-password' }).success, true);
  assert.equal(registerBody.safeParse({ ...valid, phone: '+880 1712 345678' }).success, true);
  assert.equal(registerBody.safeParse({ ...valid, phone: 'not-a-number' }).success, false);
  assert.equal(registerBody.safeParse({ ...valid, isAdmin: true }).success, false);
  assert.equal(registerBody.safeParse({ ...valid, password: 'short' }).success, false);
});

test('Firebase session exchange accepts only a bounded ID token', () => {
  assert.equal(firebaseAuthBody.safeParse({ idToken: 'valid-id-token' }).success, true);
  assert.equal(firebaseAuthBody.safeParse({ idToken: '' }).success, false);
  assert.equal(firebaseAuthBody.safeParse({ idToken: 'valid-id-token', email: 'forged@example.com' }).success, false);
});

test('sign-up OTP validates email and code before accepting Firebase account completion', () => {
  assert.equal(signupOtpRequestBody.safeParse({ email: 'sadia@example.com', name: 'Sadia Rahman' }).success, true);
  assert.equal(signupOtpRequestBody.safeParse({ email: 'sadia@example.com', name: ' ' }).success, false);
  assert.equal(signupOtpRequestBody.safeParse({ email: 'sadia@example.com', name: 'Sadia', role: 'admin' }).success, false);
  assert.equal(signupOtpRequestBody.safeParse({
    email: 'sadia@example.com', name: 'Sadia', idToken: 'must-not-be-sent-before-otp',
  }).success, false);
  assert.equal(signupOtpVerifyBody.safeParse({ email: 'sadia@example.com', code: '123456' }).success, true);
  assert.equal(signupOtpVerifyBody.safeParse({ email: 'sadia@example.com', code: '12345' }).success, false);
  assert.equal(signupOtpVerifyBody.safeParse({ email: 'sadia@example.com', code: '12345a' }).success, false);
  assert.equal(signupOtpCompleteBody.safeParse({
    idToken: 'firebase-id-token', registrationToken: 'verified-registration-ticket',
  }).success, true);
  assert.equal(signupOtpCompleteBody.safeParse({
    idToken: 'firebase-id-token', registrationToken: '',
  }).success, false);
});

test('account contact and password changes require well-formed verification inputs', () => {
  assert.equal(contactChangeBody.safeParse({ type: 'email', value: 'new@example.com' }).success, true);
  assert.equal(contactChangeBody.safeParse({ type: 'phone', value: '01700000000' }).success, true);
  assert.equal(contactChangeBody.safeParse({ type: 'phone', value: 'not-a-number' }).success, false);
  assert.equal(contactVerifyBody.safeParse({ type: 'email', code: '123456' }).success, true);
  assert.equal(contactVerifyBody.safeParse({ type: 'email', code: '12345' }).success, false);
  assert.equal(passwordResetCompleteBody.safeParse({
    email: 'new@example.com', code: '123456', password: 'a-strong-password',
  }).success, true);
  assert.equal(passwordResetCompleteBody.safeParse({
    email: 'new@example.com', code: '123456', password: 'short',
  }).success, false);
  assert.equal(profileBody.safeParse({ name: 'Sadia' }).success, true);
  assert.equal(profileBody.safeParse({ email: 'new@example.com' }).success, false);
  assert.equal(profileBody.safeParse({
    preferences: {
      searchHistory: ['handmade bag'],
      likedCategories: ['Lifestyle'],
      custom: { receivePromotions: false, resultsPerPage: 24 },
    },
  }).success, true);
  assert.equal(profileBody.safeParse({
    preferences: { searchHistory: Array.from({ length: 51 }, (_, index) => `query-${index}`) },
  }).success, false);
  assert.equal(profileBody.safeParse({ preferences: { role: 'admin' } }).success, false);
});

test('order validation requires bounded quantities and a complete address', () => {
  const valid = {
    items: [{ productId: '0123456789abcdef01234567', quantity: 2 }],
    paymentMethod: 'cod',
    shippingAddress: {
      recipient: 'Sadia', phone: '01700000000', district: 'Dhaka', thana: 'Dhanmondi',
      village: 'Road 12', road: 'House 15, Road 8',
    },
  };
  assert.equal(orderBody.safeParse(valid).success, true);
  assert.equal(orderBody.safeParse({ ...valid, items: [{ ...valid.items[0], quantity: 51 }] }).success, false);
  assert.equal(orderBody.safeParse({
    ...valid, shippingAddress: { ...valid.shippingAddress, phone: '01200000000' },
  }).success, false);
  assert.equal(orderBody.safeParse({
    ...valid, shippingAddress: { ...valid.shippingAddress, road: ' ' },
  }).success, false);
  assert.equal(orderBody.safeParse({ ...valid, unexpected: true }).success, false);
});

test('checkout settings require valid charges and at least one payment method', () => {
  const defaults = {
    deliveryChargeEnabled: false,
    deliveryCharge: 0,
    codEnabled: true,
    bkashEnabled: false,
  };
  assert.equal(checkoutSettingsBody.safeParse(defaults).success, true);
  assert.equal(checkoutSettingsBody.safeParse({ ...defaults, deliveryCharge: -1 }).success, false);
  assert.equal(checkoutSettingsBody.safeParse({ ...defaults, codEnabled: false }).success, false);
  assert.equal(checkoutSettingsBody.safeParse({ ...defaults, codEnabled: false, bkashEnabled: true }).success, true);
});

test('special carousel settings and product updates are bounded and strictly typed', () => {
  const settings = {
    enabled: true,
    title: 'Special for You',
    itemCount: 25,
    slideDelay: 2000,
    animationSpeed: 450,
  };
  assert.equal(specialCarouselSettingsBody.safeParse(settings).success, true);
  assert.equal(specialCarouselSettingsBody.safeParse({ ...settings, itemCount: 26 }).success, false);
  assert.equal(specialCarouselSettingsBody.safeParse({ ...settings, slideDelay: 500 }).success, false);
  assert.equal(specialCarouselItemAddBody.safeParse({ productId: '0123456789abcdef01234567' }).success, true);
  assert.equal(specialCarouselItemUpdateBody.safeParse({ discountPercent: 25 }).success, true);
  assert.equal(specialCarouselItemUpdateBody.safeParse({ image: 'http://example.com/image.jpg' }).success, false);
});

test('product creation requires an image and valid active flash-sale window', () => {
  const product = {
    name: 'Handmade tote',
    slug: 'handmade-tote',
    category: 'Lifestyle',
    price: 1200,
    stock: 8,
    images: ['https://res.cloudinary.com/demo/image/upload/v1/tote.webp'],
  };
  assert.equal(createProductBody.safeParse(product).success, true);
  assert.equal(createProductBody.safeParse({ ...product, images: [] }).success, false);
  assert.equal(updateProductBody.safeParse({ stock: 0 }).success, true);
  assert.equal(updateProductBody.safeParse({ visible: true, isAdmin: true }).success, false);
});

test('product validation accepts ordered media, video links, and optional discount inputs', () => {
  const product = {
    name: 'Learning kit',
    slug: 'learning-kit',
    category: 'Kids & Learning',
    price: 800,
    stock: 5,
    media: [
      { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/front.webp' },
      { type: 'video', url: 'https://cdn.example.com/kit-demo.mp4' },
    ],
    videoUrl: 'https://cdn.example.com/kit-demo.mp4',
    discountPercent: 20,
  };
  assert.equal(createProductBody.safeParse(product).success, true);
  assert.equal(createProductBody.safeParse({ ...product, videoUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(createProductBody.safeParse({ ...product, media: [{ type: 'audio', url: 'https://cdn.example.com/a.mp3' }] }).success, false);
  assert.equal(updateProductBody.safeParse({ videoUrl: null, originalPrice: null, discountPercent: 0 }).success, true);
});

test('product sourcing inputs are validated and derived costs cannot be supplied by clients', () => {
  const product = {
    name: 'Handmade tote',
    slug: 'handmade-tote',
    category: 'Lifestyle',
    price: 1200,
    stock: 8,
    images: ['https://res.cloudinary.com/demo/image/upload/v1/tote.webp'],
    sourcing: {
      supplierLocation: 'Dhaka',
      supplierContact: '01700000000',
      originalCost: 500,
      shippingCost: 100,
      marketingCost: 50,
    },
  };
  assert.equal(createProductBody.safeParse(product).success, true);
  assert.equal(createProductBody.safeParse({ ...product, sourcing: { ...product.sourcing, landedCost: 650 } }).success, false);
  assert.equal(updateProductBody.safeParse({ sourcing: { originalCost: -1 } }).success, false);
});

test('favorite product updates accept bounded product IDs only', () => {
  assert.equal(favoriteProductsBody.safeParse({ favoriteProducts: ['0123456789abcdef01234567'] }).success, true);
  assert.equal(favoriteProductsBody.safeParse({ favoriteProducts: ['not-an-object-id'] }).success, false);
  assert.equal(favoriteProductsBody.safeParse({ favoriteProducts: [], extra: true }).success, false);
});

test('category specifications and review photos have bounded, typed inputs', () => {
  const schema = {
    category: 'Fashion',
    fields: [
      { key: 'size', label: 'Size', type: 'select', options: ['S', 'M', 'L'], required: true },
      { key: 'color', label: 'Color', type: 'text' },
    ],
  };
  assert.equal(categorySchemaBody.safeParse(schema).success, true);
  assert.equal(categorySchemaBody.safeParse({ ...schema, fields: [schema.fields[0], schema.fields[0]] }).success, false);
  assert.equal(categorySchemaBody.safeParse({ ...schema, fields: [{ key: 'size', label: 'Size', type: 'select' }] }).success, false);
  assert.equal(createProductBody.safeParse({
    name: 'Cotton shirt',
    slug: 'cotton-shirt',
    category: 'Fashion',
    price: 800,
    stock: 5,
    images: ['https://res.cloudinary.com/demo/image/upload/v1/shirt.webp'],
    attributes: { size: 'M', color: 'Blue' },
  }).success, true);
  assert.equal(reviewBody.safeParse({ rating: 5, comment: 'Lovely', photos: ['https://cdn.example.com/review.webp'] }).success, true);
  assert.equal(reviewBody.safeParse({ rating: 5, comment: 'Lovely', photos: ['http://cdn.example.com/review.webp'] }).success, false);
});

test('carousel configuration validates active slides, safe links, and editable overlay fields', () => {
  const slide = {
    id: 'bangladesh-local',
    image: 'https://cdn.example.com/banner.webp',
    title: 'বাংলাদেশের কেনাকাটা',
    description: 'দেশের অর্থ দেশেই থাকে।',
    showOverlay: true,
    showButton: true,
    showBadge: true,
    active: true,
    ctaLabel: 'পণ্য দেখুন',
    actionType: 'category',
    actionValue: 'Kids & Learning',
    highlightText: 'দেশের টাকা দেশেই',
  };
  assert.equal(carouselConfigBody.safeParse({ slides: [slide] }).success, true);
  assert.equal(carouselConfigBody.safeParse({ slides: [{ ...slide, active: false }] }).success, false);
  assert.equal(carouselConfigBody.safeParse({ slides: [{ ...slide, actionType: 'link', actionValue: 'javascript:alert(1)' }] }).success, false);
  assert.equal(carouselConfigBody.safeParse({ slides: [slide, slide] }).success, false);
  assert.equal(carouselConfigBody.safeParse({ slides: [slide, { ...slide, id: 'slide-2' }, { ...slide, id: 'slide-3' }] }).success, true);
  assert.equal(carouselConfigBody.safeParse({ slides: [slide, { ...slide, id: 'slide-2' }, { ...slide, id: 'slide-3' }, { ...slide, id: 'slide-4' }] }).success, false);
});

test('homepage category configuration validates HTTPS images, visibility and unique categories', () => {
  const category = {
    category: 'Lifestyle',
    title: 'Everyday essentials',
    image: 'https://cdn.example.com/lifestyle.webp',
    visible: true,
    order: 0,
  };
  assert.equal(homeCategoryConfigBody.safeParse({ categories: [category] }).success, true);
  assert.equal(homeCategoryConfigBody.safeParse({ categories: [{ ...category, image: 'http://cdn.example.com/lifestyle.webp' }] }).success, false);
  assert.equal(homeCategoryConfigBody.safeParse({ categories: [category, { ...category, category: 'lifestyle' }] }).success, false);
  assert.equal(homeCategoryConfigBody.safeParse({ categories: [{ ...category, visible: 'yes' }] }).success, false);
});
