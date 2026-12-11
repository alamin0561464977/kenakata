import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProductForWrite } from '../src/services/productNormalization.js';

const imageA = 'https://res.cloudinary.com/demo/image/upload/v1/a.webp';
const imageB = 'https://res.cloudinary.com/demo/image/upload/v1/b.webp';
const video = 'https://cdn.example.com/demo.mp4';

test('create normalization derives image arrays, ordered media, and discounts from supported inputs', () => {
  const product = normalizeProductForWrite({
    name: 'Learning kit',
    price: 800,
    stock: 5,
    images: [imageA, imageB],
    media: [
      { type: 'image', url: imageA },
      { type: 'video', url: video },
      { type: 'image', url: imageB },
    ],
    videoUrl: video,
    discountPercent: 20,
  }, {}, true);

  assert.deepEqual(product.images, [imageA, imageB]);
  assert.deepEqual(product.media.map(({ type }) => type), ['image', 'video', 'image']);
  assert.equal(product.videoUrl, video);
  assert.equal(product.originalPrice, 1000);
  assert.equal(product.compareAtPrice, 1000);
  assert.equal(product.discountPercent, 20);
});

test('category attributes are written on create and omitted from unrelated partial updates', () => {
  const attributes = { size: 'M', color: 'Forest green' };
  const created = normalizeProductForWrite({ name: 'Top', category: 'Fashion', attributes }, {}, true);
  assert.deepEqual(created.attributes, attributes);

  const updated = normalizeProductForWrite({ price: 900 }, {
    category: 'Fashion',
    attributes,
  });
  assert.equal(updated.attributes, undefined);
});

test('pricing normalization derives a percentage from original price and reconciles compare-at fields', () => {
  const product = normalizeProductForWrite({
    price: 750,
    originalPrice: 1000,
    compareAtPrice: 1200,
  }, {}, true);

  assert.equal(product.originalPrice, 1000);
  assert.equal(product.compareAtPrice, 1000);
  assert.equal(product.discountPercent, 25);
});

test('legacy image fields are converted to the strict gallery shape on create', () => {
  const product = normalizeProductForWrite({
    name: 'Legacy listing',
    price: 250,
    stock: 2,
    imageUrl: imageA,
  }, {}, true);

  assert.deepEqual(product.images, [imageA]);
  assert.deepEqual(product.media, [{ type: 'image', url: imageA }]);
});

test('patch normalization promotes a legacy image when updating another field', () => {
  const product = normalizeProductForWrite({ price: 300 }, {
    price: 250,
    imageUrl: imageA,
    images: [],
    media: [],
  });

  assert.deepEqual(product.images, [imageA]);
  assert.deepEqual(product.media, [{ type: 'image', url: imageA }]);
});

test('patch normalization recalculates discounts and removes cleared video media', () => {
  const existing = {
    price: 1000,
    originalPrice: 1500,
    compareAtPrice: 1500,
    discountPercent: 33,
    images: [imageA, imageB],
    media: [{ type: 'image', url: imageA }, { type: 'video', url: video }, { type: 'image', url: imageB }],
    videoUrl: video,
  };
  const priceUpdate = normalizeProductForWrite({ price: 1200 }, existing);
  assert.equal(priceUpdate.originalPrice, 1500);
  assert.equal(priceUpdate.discountPercent, 20);

  const mediaUpdate = normalizeProductForWrite({ videoUrl: null }, existing);
  assert.equal(mediaUpdate.videoUrl, null);
  assert.deepEqual(mediaUpdate.media.map(({ type }) => type), ['image', 'image']);
  assert.deepEqual(mediaUpdate.images, [imageA, imageB]);
});

test('changing only discount percent derives a new original price', () => {
  const product = normalizeProductForWrite({ discountPercent: 20 }, {
    price: 900,
    originalPrice: 1200,
    compareAtPrice: 1200,
    discountPercent: 25,
  });

  assert.equal(product.originalPrice, 1125);
  assert.equal(product.compareAtPrice, 1125);
  assert.equal(product.discountPercent, 20);
});

test('sourcing normalization derives landed cost and margin and recalculates both on price updates', () => {
  const created = normalizeProductForWrite({
    price: 1000,
    sourcing: {
      supplierLocation: 'Dhaka',
      supplierContact: '+8801700000000',
      originalCost: 500,
      shippingCost: 100,
      marketingCost: 50,
    },
  }, {}, true);

  assert.deepEqual(created.sourcing, {
    supplierLocation: 'Dhaka',
    supplierContact: '+8801700000000',
    originalCost: 500,
    shippingCost: 100,
    marketingCost: 50,
    landedCost: 650,
    margin: 35,
  });

  const updated = normalizeProductForWrite({ price: 800 }, { price: 1000, sourcing: created.sourcing });
  assert.equal(updated.sourcing.landedCost, 650);
  assert.equal(updated.sourcing.margin, 18.75);
});
