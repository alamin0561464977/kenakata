import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthError, AuthLayout, AuthSubmit, AuthTitle, PasswordInput, SocialSignIn } from './AuthLayout';
import { hasValidationErrors, validateSignup } from './validation';
import {
  completeSignup, requestSignupOtp, resendSignupOtp, signInWithSocialProvider, verifySignupOtp,
} from './firebase';
import useAuthError from './useAuthError';

export default function SignupPage({ onAuthenticated }) {
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [visible, setVisible] = useState({ password: false, confirmPassword: false });
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [verificationStep, setVerificationStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpDelivery, setOtpDelivery] = useState(null);
  const [registrationToken, setRegistrationToken] = useState('');
  const [resendSent, setResendSent] = useState(false);
  const { error, clearError, handleError } = useAuthError();
  const validation = validateSignup(values);
  const visibleErrors = Object.fromEntries(Object.entries(validation).map(([field, message]) => [field, touched[field] ? message : '']));
  const update = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearError();
  };
  const submit = async (event) => {
    event.preventDefault();
    clearError();
    if (verificationStep) {
      if (!registrationToken && !/^\d{6}$/.test(otp)) {
        handleError({ code: 'signup/invalid-otp' });
        return;
      }
      setBusy(true);
      try {
        let verifiedRegistrationToken = registrationToken;
        if (!verifiedRegistrationToken) {
          const verification = await verifySignupOtp(values.email, otp);
          verifiedRegistrationToken = verification.registrationToken;
          setRegistrationToken(verifiedRegistrationToken);
        }
        const session = await completeSignup(verifiedRegistrationToken, values);
        onAuthenticated(session);
      } catch (reason) {
        handleError(reason);
      } finally {
        setBusy(false);
      }
      return;
    }

    setTouched({ name: true, email: true, password: true, confirmPassword: true });
    if (hasValidationErrors(validation)) return;
    setBusy(true);
    try {
      const delivery = await requestSignupOtp(values.name, values.email);
      setOtpDelivery(delivery);
      setVerificationStep(true);
    } catch (reason) {
      handleError(reason);
    } finally {
      setBusy(false);
    }
  };
  const resendCode = async () => {
    clearError();
    setResendSent(false);
    setBusy(true);
    try {
      const delivery = await resendSignupOtp(values.name, values.email);
      setOtpDelivery(delivery);
      setResendSent(delivery.sent);
      if (delivery.sent) {
        setOtp('');
        setRegistrationToken('');
      }
    } catch (reason) {
      handleError(reason);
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
    <AuthTitle
      eyebrow={verificationStep ? 'ইমেইল যাচাই করুন' : 'BazarMax-এ যোগ দিন'}
      title={verificationStep
        ? registrationToken ? 'অ্যাকাউন্ট সম্পন্ন করুন' : 'ওটিপি কোড লিখুন'
        : 'নতুন অ্যাকাউন্ট তৈরি করুন'}
      description={verificationStep
        ? registrationToken
          ? 'ইমেইল যাচাই সম্পন্ন হয়েছে। আপনার নিরাপদ অ্যাকাউন্ট তৈরি করা হচ্ছে।'
          : 'আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখে অ্যাকাউন্ট নিশ্চিত করুন।'
        : 'সহজে অর্ডার করুন, পছন্দের পণ্য সংরক্ষণ করুন এবং অর্ডারের আপডেট পান।'} />
    {verificationStep ? <>
      <form className="auth-form" onSubmit={submit} noValidate>
        {registrationToken
          ? <p className="auth-otp-instructions" role="status">ইমেইল যাচাই সফল। নিচের বোতামে চাপ দিয়ে অ্যাকাউন্ট তৈরি সম্পন্ন করুন।</p>
          : <>
            <p className="auth-otp-instructions" role="status">
              <strong>{values.email.trim()}</strong> ঠিকানায়
              {otpDelivery?.sent
                ? ' একটি যাচাইকরণ কোড পাঠানো হয়েছে। কোডটি ১০ মিনিটের মধ্যে লিখুন।'
                : ` সম্প্রতি কোড পাঠানো হয়েছে। আগের কোডটি লিখুন; ${otpDelivery?.retryAfterSeconds || 1} সেকেন্ড পর নতুন কোড চাইতে পারবেন।`}
            </p>
            <label className="auth-field" htmlFor="signup-otp">
              <span>৬ সংখ্যার ওটিপি কোড</span>
              <input id="signup-otp" name="otp" type="text" value={otp}
                onChange={(event) => { setOtp(event.target.value.replace(/\D/g, '').slice(0, 6)); clearError(); }}
                placeholder="••••••" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                pattern="[0-9]{6}" aria-label="৬ সংখ্যার ইমেইল যাচাইকরণ কোড" />
            </label>
          </>}
        <AuthError>{error}</AuthError>
        <AuthSubmit busy={busy}>{registrationToken ? 'অ্যাকাউন্ট তৈরি করুন' : 'ইমেইল নিশ্চিত করুন'}</AuthSubmit>
      </form>
      <button className="auth-forgot-link" type="button" onClick={resendCode} disabled={busy}>কোড পাননি? আবার পাঠান</button>
      {resendSent && <p className="auth-reset-success" role="status">নতুন যাচাইকরণ কোড আপনার ইমেইলে পাঠানো হয়েছে।</p>}
    </> : <>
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
        <AuthError>{error}</AuthError>
        <AuthSubmit busy={busy}>অ্যাকাউন্ট তৈরি করুন</AuthSubmit>
      </form>
      <SocialSignIn onSignIn={socialSignIn} busy={busy} />
      <p className="auth-switch">আগে থেকেই অ্যাকাউন্ট আছে? <Link to={`/login${window.location.search}`}>সাইন ইন করুন</Link></p>
    </>}
  </AuthLayout>;
}
