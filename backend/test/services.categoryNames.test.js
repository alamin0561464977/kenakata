import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalCategoryName, categoryQueryValues } from '../src/services/categoryNames.js';

test('core categories normalize legacy singular names and query matching aliases', () => {
  assert.equal(canonicalCategoryName('electronic'), 'Electronics');
  assert.equal(canonicalCategoryName('TOY'), 'Toys');
  assert.deepEqual(categoryQueryValues('Electronics'), ['Electronics', 'electronics', 'electronic']);
  assert.deepEqual(categoryQueryValues('Toys'), ['Toys', 'toys', 'toy']);
});
