import assert from 'node:assert/strict';
import test from 'node:test';
import { isCorsOriginAllowed } from '../src/config/cors.js';

test('CORS allows the BazarMax production origin and rejects unlisted origins', () => {
  assert.equal(isCorsOriginAllowed('https://www.bazarmex.com'), true);
  assert.equal(isCorsOriginAllowed('https://untrusted.example'), false);
  assert.equal(isCorsOriginAllowed(undefined), true);
});
