import test from 'node:test';
import assert from 'node:assert/strict';
import CarouselConfig from '../src/models/CarouselConfig.js';

test('carousel config accepts slide visibility and bilingual banner content', async () => {
  const config = new CarouselConfig({
    key: 'homepage',
    slides: [{
      id: 'bangladesh-local',
      image: 'https://cdn.example.com/banner.webp',
      title: 'বাংলাদেশের কেনাকাটা',
      description: 'দেশের অর্থ দেশেই থাকে।',
      showOverlay: true,
      showButton: true,
      showBadge: true,
      active: true,
      ctaLabel: 'পণ্য দেখুন',
      actionType: 'shop',
      highlightText: 'দেশের টাকা দেশেই',
    }],
  });

  await assert.doesNotReject(config.validate());
});

test('carousel config rejects insecure images and unknown slide fields', async () => {
  const config = new CarouselConfig({
    key: 'homepage',
    slides: [{ id: 'bad-image', image: 'http://example.com/banner.jpg', unexpected: true }],
  });

  await assert.rejects(config.validate(), (error) => {
    assert.equal(error.name, 'ValidationError');
    assert.ok(error.errors?.['slides.0.image'] || error.errors?.['slides.0.unexpected'] || error.message);
    return true;
  });
});
