import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthError, AuthLayout, AuthSubmit, AuthTitle, PasswordInput, SocialSignIn } from './AuthLayout';
import { hasValidationErrors, validateSignup } from './validation';
import { signInWithSocialProvider, signUpWithPassword } from './firebase';
import useAuthError from './useAuthError';

export default function SignupPage({ onAuthenticated }) {
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [visible, setVisible] = useState({ password: false, confirmPassword: false });
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const { error, clearError, handleError } = useAuthError();
  const validation = validateSignup(values);
  const visibleErrors = Object.fromEntries(Object.entries(validation).map(([field, message]) => [field, touched[field] ? message : '']));
  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setVerificationSent(false);
    clearError();
  };
  const submit = async (event) => {
    event.preventDefault();
    setTouched({ name: true, email: true, password: true, confirmPassword: true });
    if (hasValidationErrors(validation)) return;
    setBusy(true);
    try {
      await signUpWithPassword(values.name.trim(), values.email.trim(), values.password);
      setVerificationSent(true);
    } catch (reason) {
      handleError(reason);
      return;
    } finally {
      setBusy(false);
    }
  };
  const socialSignIn = async (provider) => {
    clearError();
    setBusy(true);
    let session;
    try {
      session = await signInWithSocialProvider(provider);
    } catch (reason) {
      handleError(reason);
      return;
    } finally {
      setBusy(false);
    }
    onAuthenticated(session);
  };

  const passwordInput = (field, label, placeholder) => <PasswordInput
    id={`signup-${field}`} label={label}
    value={{ text: values[field], visible: visible[field] }}
    onChange={(next) => update(field, next)}
    onToggleVisibility={() => setVisible((current) => ({ ...current, [field]: !current[field] }))}
    onBlur={() => setTouched((current) => ({ ...current, [field]: true }))}
    error={visibleErrors[field]} placeholder={placeholder}
    autoComplete="new-password" />;

  return <AuthLayout page="signup">
    <AuthTitle eyebrow="BazarMax-এ যোগ দিন" title="নতুন অ্যাকাউন্ট তৈরি করুন"
      description="সহজে অর্ডার করুন, পছন্দের পণ্য সংরক্ষণ করুন এবং অর্ডারের আপডেট পান।" />
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="auth-field" htmlFor="signup-name">
        <span>আপনার পূর্ণ নাম</span>
        <input id="signup-name" name="name" type="text" value={values.name}
          onChange={(event) => update('name', event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, name: true }))}
          placeholder="আপনার নাম লিখুন" autoComplete="name" maxLength={100} aria-invalid={Boolean(visibleErrors.name)}
          aria-describedby={visibleErrors.name ? 'signup-name-error' : undefined} />
        {visibleErrors.name && <small className="auth-field-error" id="signup-name-error" role="alert">{visibleErrors.name}</small>}
      </label>
      <label className="auth-field" htmlFor="signup-email">
        <span>ইমেইল ঠিকানা</span>
        <input id="signup-email" name="email" type="email" value={values.email}
          onChange={(event) => update('email', event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, email: true }))}
          placeholder="আপনার ইমেইল লিখুন" autoComplete="email" maxLength={254} aria-invalid={Boolean(visibleErrors.email)}
          aria-describedby={visibleErrors.email ? 'signup-email-error' : undefined} />
        {visibleErrors.email && <small className="auth-field-error" id="signup-email-error" role="alert">{visibleErrors.email}</small>}
      </label>
      {passwordInput('password', 'পাসওয়ার্ড', 'কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড')}
      {passwordInput('confirmPassword', 'পাসওয়ার্ড নিশ্চিত করুন', 'পাসওয়ার্ডটি আবার লিখুন')}
      {verificationSent && <p className="auth-reset-success" role="status">আপনার ইমেইলে যাচাইকরণ লিংক পাঠানো হয়েছে। ইমেইল যাচাই করার পর সাইন ইন করুন।</p>}
      <AuthError>{error}</AuthError>
      {!verificationSent && <AuthSubmit busy={busy}>অ্যাকাউন্ট তৈরি করুন</AuthSubmit>}
    </form>
    <SocialSignIn onSignIn={socialSignIn} busy={busy} />
    <p className="auth-switch">আগে থেকেই অ্যাকাউন্ট আছে? <Link to={`/login${window.location.search}`}>সাইন ইন করুন</Link></p>
  </AuthLayout>;
}
