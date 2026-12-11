import test from 'node:test';
import assert from 'node:assert/strict';
import Product from '../src/models/Product.js';

test('product schema accepts Cloudinary image galleries, HTTPS video, and discount fields', async () => {
  const previousCloudName = process.env.CLOUDINARY_CLOUD_NAME;
  process.env.CLOUDINARY_CLOUD_NAME = 'demo';
  try {
    const product = new Product({
      name: 'Learning kit',
      slug: 'learning-kit',
      category: 'Kids & Learning',
      attributes: { material: 'Bamboo', age_range: '3-6 years' },
      price: 800,
      originalPrice: 1000,
      compareAtPrice: 1000,
      discountPercent: 20,
      stock: 5,
      images: [
        'https://res.cloudinary.com/demo/image/upload/v1/front.webp',
        'https://res.cloudinary.com/demo/image/upload/v1/side.webp',
      ],
      media: [
        { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/front.webp' },
        { type: 'video', url: 'https://cdn.example.com/kit-demo.mp4' },
        { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/side.webp' },
      ],
      videoUrl: 'https://cdn.example.com/kit-demo.mp4',
    });

    await assert.doesNotReject(product.validate());
    assert.deepEqual(product.attributes, { material: 'Bamboo', age_range: '3-6 years' });
  } finally {
    if (previousCloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previousCloudName;
  }
});

test('sourcing metadata is excluded from default product query projections', () => {
  assert.equal(Product.schema.path('sourcing').options.select, false);
});

test('product schema rejects non-HTTPS video URLs and unconfigured image hosts', async () => {
  const previousCloudName = process.env.CLOUDINARY_CLOUD_NAME;
  process.env.CLOUDINARY_CLOUD_NAME = 'demo';
  try {
    const product = new Product({
      name: 'Unsafe media',
      slug: 'unsafe-media',
      category: 'Lifestyle',
      price: 100,
      stock: 1,
      images: ['https://cdn.example.com/image.webp'],
      videoUrl: 'javascript:alert(1)',
    });

    await assert.rejects(product.validate(), (error) => {
      assert.equal(error.name, 'ValidationError');
      assert.ok(error.errors.images || error.errors['images.0']);
      assert.ok(error.errors.videoUrl);
      return true;
    });
  } finally {
    if (previousCloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previousCloudName;
  }
});
