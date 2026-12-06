import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function firebaseAdminAuth() {
  const existingApp = getApps().find((app) => app.name === '[DEFAULT]');
  if (existingApp) return getAuth(existingApp);

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const serviceAccount = serviceAccountJson ? parseServiceAccount(serviceAccountJson) : null;
  const projectId = resolveFirebaseProjectId(serviceAccount, process.env);
  const credential = serviceAccount ? cert(serviceAccount) : applicationDefault();
  return getAuth(initializeApp({
    credential,
    ...(projectId ? { projectId } : {}),
  }));
}

function parseServiceAccount(value) {
  try {
    return JSON.parse(value);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.');
  }
}

function resolveFirebaseProjectId(serviceAccount, environment) {
  return serviceAccount?.project_id
    || environment.FIREBASE_PROJECT_ID
    || environment.GOOGLE_CLOUD_PROJECT
    || environment.GCLOUD_PROJECT
    || '';
}

export function firebaseProjectId(serviceAccountJson, environment = process.env) {
  const serviceAccount = serviceAccountJson ? parseServiceAccount(serviceAccountJson) : null;
  return resolveFirebaseProjectId(serviceAccount, environment);
}

export async function verifyFirebaseIdToken(idToken) {
  return firebaseAdminAuth().verifyIdToken(idToken, true);
}

export async function markFirebaseEmailVerified(uid) {
  return firebaseAdminAuth().updateUser(uid, { emailVerified: true });
}
