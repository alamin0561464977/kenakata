import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import SpecialCarouselConfig from '../src/models/SpecialCarouselConfig.js';

test('special carousel model defaults to a compact, editable storefront slider', async () => {
  const config = new SpecialCarouselConfig({ key: 'homepage' });
  assert.equal(config.enabled, true);
  assert.equal(config.title, 'Special for You');
  assert.equal(config.itemCount, 10);
  assert.equal(config.slideDelay, 2000);
  assert.equal(config.animationSpeed, 450);
  await assert.doesNotReject(config.validate());
});

test('special carousel model rejects duplicate product IDs and insecure image overrides', async () => {
  const productId = new mongoose.Types.ObjectId();
  const config = new SpecialCarouselConfig({
    key: 'homepage',
    items: [
      { product: productId },
      { product: productId },
    ],
  });
  await assert.rejects(config.validate(), /unique and capped/i);

  const imageConfig = new SpecialCarouselConfig({
    key: 'homepage',
    items: [{ product: new mongoose.Types.ObjectId(), image: 'http://example.com/image.jpg' }],
  });
  await assert.rejects(imageConfig.validate(), /must use HTTPS/i);
});
