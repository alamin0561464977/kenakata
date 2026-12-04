import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  FacebookAuthProvider,
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { apiRequest } from '../api';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let authClient;
const pendingSessionExchanges = new Map();

export function isFirebaseConfigured() {
  return Object.values(config).every((value) => typeof value === 'string' && value.trim());
}

export function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    const error = new Error('firebase/not-configured');
    error.code = 'firebase/not-configured';
    throw error;
  }
  if (!authClient) {
    const app = getApps().length ? getApp() : initializeApp(config);
    authClient = getAuth(app);
  }
  return authClient;
}

export async function exchangeFirebaseSession(firebaseUser, forceRefresh = false) {
  const idToken = await firebaseUser.getIdToken(forceRefresh);
  let request = pendingSessionExchanges.get(idToken);
  if (!request) {
    request = apiRequest('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    pendingSessionExchanges.set(idToken, request);
  }
  try {
    return await request;
  } finally {
    if (pendingSessionExchanges.get(idToken) === request) {
      pendingSessionExchanges.delete(idToken);
    }
  }
}

export async function signInWithPassword(email, password) {
  const credential = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  return exchangeFirebaseSession(credential.user);
}

export async function signUpWithPassword(name, email, password) {
  const credential = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  await updateProfile(credential.user, { displayName: name });
  return exchangeFirebaseSession(credential.user, true);
}

export async function signInWithSocialProvider(providerName) {
  const provider = providerName === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider();
  if (providerName === 'facebook') provider.addScope('email');
  const credential = await signInWithPopup(getFirebaseAuth(), provider);
  return exchangeFirebaseSession(credential.user);
}

export async function requestPasswordReset(email) {
  return sendPasswordResetEmail(getFirebaseAuth(), email);
}

export function subscribeToFirebaseUser(callback, onError) {
  return onAuthStateChanged(getFirebaseAuth(), callback, onError);
}

export function signOutFirebase() {
  if (!isFirebaseConfigured()) return Promise.resolve();
  return signOut(getFirebaseAuth());
}
