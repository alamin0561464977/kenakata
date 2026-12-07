import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  reload,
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
  if (!credential.user.emailVerified) {
    await signOut(getFirebaseAuth());
    const error = new Error('auth/email-not-verified');
    error.code = 'auth/email-not-verified';
    throw error;
  }
  return exchangeFirebaseSession(credential.user);
}

export async function requestSignupOtp(name, email) {
  return apiRequest('/auth/signup/otp/request', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), name: name.trim() }),
  });
}

export async function resendSignupOtp(name, email) {
  return requestSignupOtp(name, email);
}

export async function verifySignupOtp(email, code) {
  return apiRequest('/auth/signup/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
  });
}

export async function completeSignup(registrationToken, { name, email, password }) {
  const auth = getFirebaseAuth();
  const normalizedEmail = email.trim().toLowerCase();
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  } catch (error) {
    if (error?.code !== 'auth/email-already-in-use') throw error;
    credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  }
  const firebaseUser = credential.user;
  await updateProfile(firebaseUser, { displayName: name.trim() });
  const idToken = await firebaseUser.getIdToken(true);
  const session = await apiRequest('/auth/signup/otp/complete', {
    method: 'POST',
    body: JSON.stringify({ idToken, registrationToken }),
  });
  await reload(firebaseUser);
  await firebaseUser.getIdToken(true);
  return session;
}

export async function signInWithSocialProvider(providerName) {
  if (providerName !== 'google') throw new Error('Unsupported sign-in provider.');
  const provider = new GoogleAuthProvider();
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
