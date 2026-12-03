import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function firebaseAdminAuth() {
  const existingApp = getApps().find((app) => app.name === '[DEFAULT]');
  if (existingApp) return getAuth(existingApp);

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const credential = serviceAccountJson
    ? cert(parseServiceAccount(serviceAccountJson))
    : applicationDefault();
  return getAuth(initializeApp({ credential }));
}

function parseServiceAccount(value) {
  try {
    return JSON.parse(value);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.');
  }
}

export async function verifyFirebaseIdToken(idToken) {
  return firebaseAdminAuth().verifyIdToken(idToken, true);
}
