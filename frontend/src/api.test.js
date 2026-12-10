import test from 'node:test';
import assert from 'node:assert/strict';
import {
  carouselSlidesFromApi,
  apiClient,
  apiRequest,
  apiRequestWithRetry,
  normalizeApiBaseUrl,
  PRODUCT_BATCH_SIZE,
  productDiscountPercent,
  productFromApi,
  productMediaFrom,
  productPageFromApi,
} from './api.js';

test('API requests use Axios and preserve JSON auth headers', async () => {
  const originalAdapter = apiClient.defaults.adapter;
  let requestConfig;
  apiClient.defaults.adapter = async (config) => {
    requestConfig = config;
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
  };

  try {
    const body = JSON.stringify({ idToken: 'firebase-token' });
    const result = await apiRequest('/auth/firebase', {
      method: 'POST',
      body,
      token: 'backend-token',
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(requestConfig.url, '/auth/firebase');
    assert.equal(requestConfig.method, 'post');
    assert.equal(requestConfig.data, body);
    assert.equal(requestConfig.headers.get('Content-Type'), 'application/json');
    assert.equal(requestConfig.headers.get('Authorization'), 'Bearer backend-token');
    assert.equal(requestConfig.headers.has('x-admin-key'), false);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }
});

test('API requests expose backend error messages and response status', async () => {
  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    throw Object.assign(new Error('Request failed'), {
      response: { status: 503, data: { error: 'Service unavailable' }, config },
    });
  };

  try {
    await assert.rejects(apiRequest('/auth/me'), (error) => {
      assert.equal(error.message, 'Service unavailable');
      assert.equal(error.response.status, 503);
      return true;
    });
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }
});

test('storefront requests retry transient failures automatically', async () => {
  const originalAdapter = apiClient.defaults.adapter;
  let calls = 0;
  apiClient.defaults.adapter = async (config) => {
    calls += 1;
    if (calls === 1) {
      throw Object.assign(new Error('Temporary outage'), {
        response: { status: 503, data: { error: 'Temporary outage' }, config },
      });
    }
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
  };

  try {
    assert.deepEqual(await apiRequestWithRetry('/storefront/home-categories', {}, 2), { ok: true });
    assert.equal(calls, 2);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }
});

test('API base URLs always include the backend /api prefix', () => {
  assert.equal(normalizeApiBaseUrl(undefined), '/api');
  assert.equal(normalizeApiBaseUrl('/api/'), '/api');
  assert.equal(normalizeApiBaseUrl('https://kenakata-nxrv.vercel.app'), 'https://kenakata-nxrv.vercel.app/api');
  assert.equal(normalizeApiBaseUrl('https://api.example.com/api/'), 'https://api.example.com/api');
});

test('carousel normalization preserves legacy promotions and supplies Bengali defaults', () => {
  const defaults = carouselSlidesFromApi(null);
  assert.equal(defaults[0].active, true);
  assert.match(defaults[0].title, /বাংলাদেশ/);
  assert.match(defaults[0].description, /দেশের অর্থ দেশেই/);

  const [legacy] = carouselSlidesFromApi([{
    id: 'legacy-sale',
    imageUrl: 'https://cdn.example.com/banner.webp',
    title: 'Old promotion',
    description: 'Legacy copy',
    discountPercent: 35,
    dealsOnly: true,
  }]);
  assert.equal(legacy.image, 'https://cdn.example.com/banner.webp');
  assert.equal(legacy.actionType, 'deals');
  assert.equal(legacy.highlightText, '35% OFF');
});

test('product pages honor backend pagination metadata and slice unpaginated arrays in batches', () => {
  const serverPage = productPageFromApi({
    items: Array.from({ length: PRODUCT_BATCH_SIZE }, (_, index) => ({ id: index })),
    page: 2,
    pages: 3,
    total: 65,
  }, 2);
  assert.equal(serverPage.items.length, 30);
  assert.deepEqual({ page: serverPage.page, pages: serverPage.pages, total: serverPage.total }, {
    page: 2,
    pages: 3,
    total: 65,
  });

  const clientPage = productPageFromApi({
    items: Array.from({ length: 65 }, (_, index) => ({ id: index })),
  }, 3);
  assert.deepEqual(clientPage.items.map((item) => item.id), [60, 61, 62, 63, 64]);
  assert.equal(clientPage.pages, 3);
  assert.equal(clientPage.total, 65);
});

test('legacy single-image products normalize to one playable image slide', () => {
  const product = productFromApi({
    _id: 'legacy-product',
    name: 'Legacy product',
    price: 1250,
    image: 'https://cdn.example.com/legacy.webp',
  });

  assert.equal(product.image, 'https://cdn.example.com/legacy.webp');
  assert.deepEqual(product.media, [{ type: 'image', url: 'https://cdn.example.com/legacy.webp' }]);
  assert.equal(product.discountPercent, 0);

  const imageUrlProduct = productFromApi({
    id: 'legacy-image-url',
    name: 'Image URL product',
    price: 300,
    imageUrl: 'https://cdn.example.com/image-url.webp',
  });
  assert.equal(imageUrlProduct.image, 'https://cdn.example.com/image-url.webp');
  assert.deepEqual(imageUrlProduct.media, [{ type: 'image', url: 'https://cdn.example.com/image-url.webp' }]);
});

test('product media combines ordered media, image fields, and a legacy video URL without duplicates', () => {
  const media = productMediaFrom({
    imageUrl: 'https://cdn.example.com/cover.webp',
    images: ['https://cdn.example.com/cover.webp', 'https://cdn.example.com/side.webp'],
    videoUrl: 'https://cdn.example.com/demo.mp4',
    media: [
      { type: 'video', url: 'https://cdn.example.com/demo.mp4', poster: 'https://cdn.example.com/poster.webp' },
      { type: 'image', url: 'https://cdn.example.com/cover.webp' },
      { type: 'video', url: 'javascript:invalid' },
    ],
  });

  assert.deepEqual(media, [
    { type: 'video', url: 'https://cdn.example.com/demo.mp4', poster: 'https://cdn.example.com/poster.webp' },
    { type: 'image', url: 'https://cdn.example.com/cover.webp' },
    { type: 'image', url: 'https://cdn.example.com/side.webp' },
  ]);
});

test('active flash-sale and original-price discounts normalize to a safe percentage', () => {
  const now = Date.now();
  const product = productFromApi({
    _id: 'sale-product',
    price: 1000,
    compareAtPrice: 1400,
    flashSale: {
      active: true,
      price: 700,
      startsAt: new Date(now - 60_000),
      endsAt: new Date(now + 60_000),
    },
  });

  assert.equal(product.price, 700);
  assert.equal(product.originalPrice, 1000);
  assert.equal(product.discountPercent, 30);
  assert.equal(productDiscountPercent({ price: 100, originalPrice: 0 }), 0);
});

test('discount percentage supplies a strikethrough price when no original price is present', () => {
  const product = productFromApi({
    _id: 'percent-discount',
    price: 750,
    discountPercent: 25,
    imageUrl: 'https://cdn.example.com/item.webp',
  });

  assert.equal(product.originalPrice, 1000);
  assert.equal(product.oldPrice, 1000);
  assert.equal(product.discountPercent, 25);
});

test('storefront normalization exposes canonical media and compare-at pricing', () => {
  const product = productFromApi({
    _id: 'media-only-video',
    name: 'Media-only video',
    price: 600,
    compareAtPrice: 800,
    media: [
      { type: 'image', url: 'https://cdn.example.com/item.webp' },
      { type: 'video', url: 'https://cdn.example.com/item.mp4' },
    ],
  });

  assert.equal(product.videoUrl, 'https://cdn.example.com/item.mp4');
  assert.equal(product.originalPrice, 800);
  assert.equal(product.compareAtPrice, 800);
  assert.equal(product.discountPercent, 25);
});
