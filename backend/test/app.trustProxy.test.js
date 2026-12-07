import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';

test('Express trusts the Render proxy hop for client IP rate limiting', () => {
  assert.equal(app.get('trust proxy'), 1);
});
