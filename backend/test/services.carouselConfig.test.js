import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CAROUSEL_SLIDES, normalizeCarouselSlides } from '../src/services/carouselConfig.js';

test('default carousel content promotes trusted Bangladeshi commerce', () => {
  assert.equal(DEFAULT_CAROUSEL_SLIDES.length, 2);
  assert.match(DEFAULT_CAROUSEL_SLIDES[0].title, /বাংলাদেশ/);
  assert.match(DEFAULT_CAROUSEL_SLIDES[0].description, /দেশের অর্থ দেশেই/);
  assert.equal(DEFAULT_CAROUSEL_SLIDES[0].active, true);
});

test('legacy promotion slides normalize to editable actions and highlight badges', () => {
  const [slide] = normalizeCarouselSlides([{
    id: 'old-sale',
    image: 'https://cdn.example.com/banner.webp',
    title: 'Old sale',
    description: 'Legacy message',
    discountPercent: 35,
    dealsOnly: true,
  }]);

  assert.equal(slide.actionType, 'deals');
  assert.equal(slide.showOverlay, true);
  assert.equal(slide.showButton, true);
  assert.equal(slide.showBadge, true);
  assert.equal(slide.highlightText, '35% OFF');
});
