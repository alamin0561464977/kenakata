import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthError, AuthLayout, AuthSubmit, AuthTitle, PasswordInput, SocialSignIn } from './AuthLayout';
import { hasValidationErrors, validateLogin } from './validation';
import { requestPasswordReset, signInWithPassword, signInWithSocialProvider } from './firebase';
import useAuthError from './useAuthError';

export default function LoginPage({ onAuthenticated }) {
  const [values, setValues] = useState({ email: '', password: '' });
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { error, clearError, handleError } = useAuthError();
  const validation = validateLogin(values);
  const visibleErrors = Object.fromEntries(Object.entries(validation).map(([field, message]) => [field, touched[field] ? message : '']));
  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setResetSent(false);
    clearError();
  };
  const submit = async (event) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    if (hasValidationErrors(validation)) return;
    setBusy(true);
    let session;
    try {
      session = await signInWithPassword(values.email.trim(), values.password);
    } catch (reason) {
      handleError(reason);
      return;
    } finally {
      setBusy(false);
    }
    onAuthenticated(session);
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
  const sendPasswordReset = async () => {
    setTouched((current) => ({ ...current, email: true }));
    if (validation.email) return;
    clearError();
    setBusy(true);
    try {
      await requestPasswordReset(values.email.trim());
      setResetSent(true);
    } catch (reason) {
      handleError(reason);
    } finally {
      setBusy(false);
    }
  };
  const passwordValue = { text: values.password, visible };

  return <AuthLayout page="login">
    <AuthTitle eyebrow="আপনার BazarMax অ্যাকাউন্ট" title="আবার স্বাগতম"
      description="আপনার অর্ডার ও পছন্দের পণ্য দেখতে সাইন ইন করুন।" />
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="auth-field" htmlFor="login-email">
        <span>ইমেইল ঠিকানা</span>
        <input id="login-email" name="email" type="email" value={values.email}
          onChange={(event) => update('email', event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, email: true }))}
          placeholder="আপনার ইমেইল লিখুন" autoComplete="email" maxLength={254} aria-invalid={Boolean(visibleErrors.email)}
          aria-describedby={visibleErrors.email ? 'login-email-error' : undefined} />
        {visibleErrors.email && <small className="auth-field-error" id="login-email-error" role="alert">{visibleErrors.email}</small>}
      </label>
      <PasswordInput id="login-password" label="পাসওয়ার্ড" value={passwordValue}
        onChange={(next) => update('password', next)}
        onToggleVisibility={() => setVisible((current) => !current)}
        onBlur={() => setTouched((current) => ({ ...current, password: true }))}
        error={visibleErrors.password} placeholder="আপনার পাসওয়ার্ড লিখুন" autoComplete="current-password" />
      {resetSent && <p className="auth-reset-success" role="status">পাসওয়ার্ড রিসেটের নির্দেশনা আপনার ইমেইলে পাঠানো হয়েছে।</p>}
      <AuthError>{error}</AuthError>
      <AuthSubmit busy={busy}>সাইন ইন করুন</AuthSubmit>
    </form>
    <button className="auth-forgot-link" type="button" onClick={sendPasswordReset} disabled={busy}>পাসওয়ার্ড ভুলে গেছেন?</button>
    <SocialSignIn onSignIn={socialSignIn} busy={busy} />
    <p className="auth-switch">নতুন এসেছেন? <Link to={`/signup${window.location.search}`}>অ্যাকাউন্ট তৈরি করুন</Link></p>
  </AuthLayout>;
}
