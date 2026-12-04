import { Link } from 'react-router-dom';
import { FaFacebookF } from 'react-icons/fa';
import { FiArrowLeft, FiArrowRight, FiEye, FiEyeOff, FiShield, FiTruck } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import { PiLeaf } from 'react-icons/pi';

export function AuthLayout({ children, page }) {
  return <main className={`auth-page auth-page--${page}`}>
    <aside className="auth-story">
      <Link className="auth-brand" to="/">
        <span className="auth-brand-mark"><PiLeaf size={21} /></span>
        <span>BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></span>
      </Link>
      <div className="auth-story-copy">
        <span className="auth-story-kicker"><FiShield size={15} /> বাংলাদেশের বিশ্বস্ত বাজার</span>
        <h1>ভরসার কেনাকাটা,<br /><em>আরও সহজে।</em></h1>
        <p>আপনার পছন্দের পণ্য, যত্নশীল সেবা এবং সারা বাংলাদেশে নির্ভরযোগ্য ডেলিভারি—সবকিছু এক ঠিকানায়।</p>
        <div className="auth-benefits">
          <div><span><FiTruck size={18} /></span><b>সারা দেশে ডেলিভারি<small>আপনার দোরগোড়ায় যত্নের সঙ্গে</small></b></div>
          <div><span><FiShield size={18} /></span><b>নিরাপদ অ্যাকাউন্ট<small>আপনার তথ্য ও কেনাকাটায় নিশ্চিন্ত থাকুন</small></b></div>
        </div>
      </div>
      <p className="auth-story-footer">দেশের কেনাকাটায়, দেশের মানুষের পাশে।</p>
    </aside>
    <section className="auth-form-panel">
      <div className="auth-form-wrap">
        <Link className="auth-back-link" to="/"><FiArrowLeft size={15} /> দোকানে ফিরে যান</Link>
        {children}
        <p className="auth-privacy-note"><FiShield size={14} /> আপনার অ্যাকাউন্টের তথ্য নিরাপদে সংরক্ষিত হয়।</p>
        <Link className="auth-privacy-link" to="/privacy-policy">গোপনীয়তা নীতি</Link>
        <span className="auth-mobile-brand"><PiLeaf size={14} /> BazarMax</span>
      </div>
    </section>
  </main>;
}

export function AuthTitle({ eyebrow, title, description }) {
  return <header className="auth-title">
    <span>{eyebrow}</span>
    <h2>{title}</h2>
    <p>{description}</p>
  </header>;
}

export function SocialSignIn({ onSignIn, busy }) {
  return <div className="auth-social">
    <span className="auth-divider"><i /> অথবা <i /></span>
    <button type="button" onClick={() => onSignIn('google')} disabled={busy} className="auth-social-button">
      <FcGoogle size={18} /> Google দিয়ে চালিয়ে যান
    </button>
    <button type="button" onClick={() => onSignIn('facebook')} disabled={busy} className="auth-social-button">
      <FaFacebookF size={16} color="#1877f2" /> Facebook দিয়ে চালিয়ে যান
    </button>
  </div>;
}

export function PasswordInput({ id, label, value, onChange, onToggleVisibility, onBlur, error, placeholder, autoComplete }) {
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <span className={`auth-password-input ${error ? 'has-error' : ''}`}>
      <input id={id} name={id} type={value.visible ? 'text' : 'password'} value={value.text}
        onChange={(event) => onChange(event.target.value)} onBlur={onBlur}
        placeholder={placeholder} autoComplete={autoComplete} maxLength={128} aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined} />
      <button type="button" aria-label={value.visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
        onClick={onToggleVisibility} className="auth-password-toggle">
        {value.visible ? <FiEyeOff size={17} /> : <FiEye size={17} />}
      </button>
    </span>
    {error && <small className="auth-field-error" id={`${id}-error`} role="alert">{error}</small>}
  </div>;
}

export function AuthError({ children }) {
  return children ? <p className="auth-error-banner" role="alert">{children}</p> : null;
}

export function AuthSubmit({ busy, children }) {
  return <button className="auth-submit" type="submit" disabled={busy}>
    {busy ? 'অপেক্ষা করুন…' : <>{children}<FiArrowRight size={17} /></>}
  </button>;
}
