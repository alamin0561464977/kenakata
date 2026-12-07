import { useState } from 'react';

const errorMessages = {
  'firebase/not-configured': 'অ্যাকাউন্ট সেবা এখনো সেটআপ করা হয়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
  'auth/email-already-in-use': 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট আছে। সাইন ইন করুন।',
  'auth/invalid-email': 'সঠিক ইমেইল ঠিকানা লিখুন।',
  'auth/invalid-credential': 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
  'auth/email-not-verified': 'সাইন ইন করার আগে আপনার ইমেইল যাচাই করুন।',
  'auth/user-not-found': 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।',
  'auth/wrong-password': 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
  'auth/weak-password': 'আরও শক্তিশালী পাসওয়ার্ড ব্যবহার করুন।',
  'auth/user-disabled': 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। সহায়তার জন্য যোগাযোগ করুন।',
  'auth/popup-blocked': 'ব্রাউজার পপ-আপ আটকে দিয়েছে। পপ-আপ চালু করে আবার চেষ্টা করুন।',
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
  'auth/account-exists-with-different-credential': 'এই ইমেইল অন্য একটি সাইন-ইন পদ্ধতির সঙ্গে যুক্ত।',
  'auth/operation-not-allowed': 'এই সাইন-ইন পদ্ধতিটি এখন চালু নেই। সহায়তার জন্য যোগাযোগ করুন।',
  'auth/unauthorized-domain': 'এই ওয়েবসাইটের ডোমেইন Firebase-এ অনুমোদিত নয়।',
  'auth/network-request-failed': 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
  'auth/too-many-requests': 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  'signup/invalid-otp': 'ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।',
  'signup/registration-token-invalid': 'যাচাইকরণ সেশনের মেয়াদ শেষ। নতুন কোড নিয়ে আবার যাচাই করুন।',
};

export function authErrorMessage(error) {
  const code = error?.code;
  if (Object.prototype.hasOwnProperty.call(errorMessages, code)) return errorMessages[code];
  if (error?.response?.status === 429) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।';

  const message = String(error?.response?.data?.error || error?.message || '').toLowerCase();
  if (code === 'ERR_NETWORK' || code === 'ECONNABORTED' || message.includes('fetch failed')
    || message.includes('failed to fetch') || message.includes('networkerror') || message === 'network error') {
    return 'সার্ভারের সঙ্গে সংযোগ করা যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  }
  if (message.includes('already linked') || message.includes('already exists')
    || message.includes('registered by another account') || message.includes('duplicate')) {
    return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট আছে। সাইন ইন করুন।';
  }
  if (message.includes('verification code is invalid') || message.includes('code is invalid or expired')) {
    return 'কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে। নতুন কোড নিয়ে আবার চেষ্টা করুন।';
  }
  if (message.includes('verified signup session expired')) {
    return 'যাচাইকরণ সেশনের মেয়াদ শেষ। নতুন কোড নিয়ে আবার যাচাই করুন।';
  }
  if (message.includes('wait one minute')) return 'নতুন কোড চাওয়ার আগে এক মিনিট অপেক্ষা করুন।';
  if (message.includes('smtp_host') || message.includes('send email')) {
    return 'ইমেইল কোড পাঠানো যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন বা সহায়তায় যোগাযোগ করুন।';
  }
  if (message.includes('sendgrid')) {
    return 'ইমেইল পাঠানো যায়নি। SendGrid API key-এর Mail Send অনুমতি এবং যাচাইকৃত sender email পরীক্ষা করুন।';
  }
  if (message.includes('verified email') || message.includes('verify your email')) return 'এই সাইন-ইন পদ্ধতি ব্যবহার করতে আগে ইমেইল যাচাই করুন।';
  if (message.includes('email or password is incorrect')) return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।';
  return 'দুঃখিত, সাময়িক সমস্যা হয়েছে। আবার চেষ্টা করুন।';
}

export default function useAuthError() {
  const [error, setError] = useState('');
  return {
    error,
    clearError: () => setError(''),
    handleError: (reason) => setError(authErrorMessage(reason)),
  };
}
