import test from 'node:test';
import assert from 'node:assert/strict';
import { firebaseProjectId } from '../src/services/firebaseAuth.js';

test('Firebase project ID resolves from service account and supported environment variables', () => {
  assert.equal(firebaseProjectId('{"project_id":"service-project"}', {
    FIREBASE_PROJECT_ID: 'env-project',
  }), 'service-project');
  assert.equal(firebaseProjectId('', { FIREBASE_PROJECT_ID: 'firebase-project' }), 'firebase-project');
  assert.equal(firebaseProjectId('', { GOOGLE_CLOUD_PROJECT: 'google-project' }), 'google-project');
  assert.equal(firebaseProjectId('', { GCLOUD_PROJECT: 'gcloud-project' }), 'gcloud-project');
});

test('invalid Firebase service account JSON fails with an actionable message', () => {
  assert.throws(
    () => firebaseProjectId('{'),
    /FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON/,
  );
});
