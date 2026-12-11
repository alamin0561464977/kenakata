import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSpecialCarouselPricing,
  isSpecialCarouselFlashSaleActive,
  normalizeSpecialCarouselSettings,
} from '../src/services/specialCarousel.js';

test('special carousel settings stay within supported item and animation limits', () => {
  assert.deepEqual(normalizeSpecialCarouselSettings(), {
    enabled: true,
    title: 'Special for You',
    itemCount: 10,
    slideDelay: 2000,
    animationSpeed: 450,
  });
  assert.deepEqual(normalizeSpecialCarouselSettings({
    enabled: false,
    title: '  Handpicked  ',
    itemCount: 99,
    slideDelay: 200,
    animationSpeed: 9000,
  }), {
    enabled: false,
    title: 'Handpicked',
    itemCount: 25,
    slideDelay: 1000,
    animationSpeed: 2000,
  });
});

test('carousel discounts update the real product price and can be reverted to the original', () => {
  assert.deepEqual(calculateSpecialCarouselPricing({ price: 800, originalPrice: 1000 }, 20), {
    price: 800,
    originalPrice: 1000,
    compareAtPrice: 1000,
    discountPercent: 20,
  });
  assert.deepEqual(calculateSpecialCarouselPricing({ price: 800, originalPrice: 1000 }, 0), {
    price: 1000,
    originalPrice: null,
    compareAtPrice: null,
    discountPercent: 0,
  });
  assert.throws(() => calculateSpecialCarouselPricing({ price: 10 }, 99), /too small/i);
});

test('a timed product sale is detected before allowing persistent carousel pricing changes', () => {
  const now = new Date('2026-01-01T12:00:00Z');
  assert.equal(isSpecialCarouselFlashSaleActive({
    active: true,
    price: 800,
    startsAt: new Date('2026-01-01T11:00:00Z'),
    endsAt: new Date('2026-01-01T13:00:00Z'),
  }, now), true);
  assert.equal(isSpecialCarouselFlashSaleActive({
    active: true,
    price: 800,
    startsAt: new Date('2026-01-01T13:00:00Z'),
    endsAt: new Date('2026-01-01T14:00:00Z'),
  }, now), false);
});
