import test from 'node:test';
import assert from 'node:assert/strict';
import { rankFeaturedProducts } from './recommendations.js';

const products = [
  { id: 'rated-low', name: 'Rated low', category: 'Home', rating: 4.6, reviews: 15, stock: 8, sold: 12 },
  { id: 'rated-high', name: 'Rated high', category: 'Home', rating: 4.9, reviews: 50, stock: 5, sold: 20 },
  { id: 'discount', name: 'Search match bag', category: 'Bags', rating: 0, reviews: 0, stock: 3, sold: 2, price: 80, originalPrice: 100 },
  { id: 'empty-stock', name: 'Unavailable', category: 'Home', rating: 5, reviews: 200, stock: 0, sold: 100 },
];

test('featured products prefer saved, viewed, ordered and searched products for the session', () => {
  const ranked = rankFeaturedProducts(products, {
    favoriteIds: ['rated-low'],
    viewedIds: ['discount'],
    orderedIds: ['rated-high'],
    searchTerms: ['bag'],
  });
  assert.deepEqual(ranked.slice(0, 3).map((product) => product.id), ['rated-low', 'discount', 'rated-high']);
  assert.equal(ranked.some((product) => product.id === 'empty-stock'), false);
});

test('featured products fall back to reviewed items, then deals and best sellers', () => {
  assert.equal(rankFeaturedProducts(products)[0].id, 'rated-high');
  const deals = rankFeaturedProducts([products[2], { ...products[0], rating: 0, reviews: 0 }]);
  assert.equal(deals[0].id, 'discount');
  const sellers = rankFeaturedProducts([{ ...products[0], rating: 0, reviews: 0 }, { ...products[1], rating: 0, reviews: 0 }]);
  assert.equal(sellers[0].id, 'rated-high');
});
