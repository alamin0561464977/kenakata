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

export async function signUpWithPassword(name, email, password) {
  const auth = getFirebaseAuth();
  const normalizedEmail = email.trim().toLowerCase();
  const currentUser = auth.currentUser;
  const firebaseUser = currentUser
    && currentUser.email?.toLowerCase() === normalizedEmail
    && !currentUser.emailVerified
    ? currentUser
    : (await createUserWithEmailAndPassword(auth, normalizedEmail, password)).user;
  await updateProfile(firebaseUser, { displayName: name });
  return requestSignupOtp(firebaseUser, name);
}

async function requestSignupOtp(firebaseUser, name) {
  const idToken = await firebaseUser.getIdToken(true);
  return apiRequest('/auth/signup/otp/request', {
    method: 'POST',
    body: JSON.stringify({ idToken, name }),
  });
}

export async function resendSignupOtp(name) {
  const firebaseUser = getFirebaseAuth().currentUser;
  if (!firebaseUser || firebaseUser.emailVerified) {
    throw new Error('আপনার নিবন্ধনের জন্য সক্রিয় Firebase সেশন পাওয়া যায়নি। আবার সাইন আপ করুন।');
  }
  await updateProfile(firebaseUser, { displayName: name });
  return requestSignupOtp(firebaseUser, name);
}

export async function verifySignupOtp(code) {
  const firebaseUser = getFirebaseAuth().currentUser;
  if (!firebaseUser) throw new Error('আপনার নিবন্ধনের Firebase সেশন শেষ হয়েছে। আবার সাইন আপ করুন।');
  const idToken = await firebaseUser.getIdToken();
  const session = await apiRequest('/auth/signup/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ idToken, code }),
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
