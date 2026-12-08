import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeHomeCategories, normalizeHomeCategories } from '../src/services/homeCategories.js';

test('homepage categories preserve admin settings and append newly available product categories', () => {
  const categories = mergeHomeCategories([
    { category: 'Lifestyle', title: 'Everyday essentials', image: 'https://cdn.example.com/lifestyle.webp', visible: false, order: 0 },
  ], ['Fashion', 'Lifestyle']);

  assert.deepEqual(categories.map(({ category }) => category), ['Lifestyle', 'Fashion']);
  assert.equal(categories[0].title, 'Everyday essentials');
  assert.equal(categories[0].visible, false);
  assert.equal(categories[1].title, 'Fashion');
  assert.equal(categories[1].visible, true);
  assert.match(categories[1].image, /^https:\/\//);
});

test('homepage categories normalize ordering and discard incomplete entries', () => {
  const categories = normalizeHomeCategories([
    { category: 'Later', title: 'Later', visible: true, order: 3 },
    { category: 'First', title: 'First', visible: true, order: 0 },
    { category: '', title: 'Missing category' },
  ]);

  assert.deepEqual(categories.map(({ category }) => category), ['First', 'Later']);
});
