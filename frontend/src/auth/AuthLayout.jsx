import { ArrowLeft, ArrowRight, Facebook, Eye, EyeOff, Leaf, ShieldCheck, Truck } from 'lucide-react';

export function AuthLayout({ children }) {
  return <main className="auth-page">
    <aside className="auth-story">
      <button className="auth-brand" type="button" onClick={() => { window.location.href = '/'; }}>
        <span className="auth-brand-mark"><Leaf size={21} /></span>
        <span>BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></span>
      </button>
      <div className="auth-story-copy">
        <span className="auth-story-kicker"><ShieldCheck size={15} /> বাংলাদেশের বিশ্বস্ত বাজার</span>
        <h1>ভরসার কেনাকাটা,<br /><em>আরও সহজে।</em></h1>
        <p>আপনার পছন্দের পণ্য, যত্নশীল সেবা এবং সারা বাংলাদেশে নির্ভরযোগ্য ডেলিভারি—সবকিছু এক ঠিকানায়।</p>
        <div className="auth-benefits">
          <div><span><Truck size={18} /></span><b>সারা দেশে ডেলিভারি<small>আপনার দোরগোড়ায় যত্নের সঙ্গে</small></b></div>
          <div><span><ShieldCheck size={18} /></span><b>নিরাপদ অ্যাকাউন্ট<small>আপনার তথ্য ও কেনাকাটায় নিশ্চিন্ত থাকুন</small></b></div>
        </div>
      </div>
      <p className="auth-story-footer">দেশের কেনাকাটায়, দেশের মানুষের পাশে।</p>
    </aside>
    <section className="auth-form-panel">
      <div className="auth-form-wrap">
        <button className="auth-back-link" type="button" onClick={() => { window.location.href = '/'; }}>
          <ArrowLeft size={15} /> দোকানে ফিরে যান
        </button>
        {children}
        <p className="auth-privacy-note"><ShieldCheck size={14} /> আপনার অ্যাকাউন্টের তথ্য নিরাপদে সংরক্ষিত হয়।</p>
        <a className="auth-privacy-link" href="/privacy-policy">গোপনীয়তা নীতি</a>
        <span className="auth-mobile-brand"><Leaf size={14} /> BazarMax</span>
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
      <span className="google-mark">G</span> Google দিয়ে চালিয়ে যান
    </button>
    <button type="button" onClick={() => onSignIn('facebook')} disabled={busy} className="auth-social-button">
      <Facebook size={17} fill="#1877f2" color="#1877f2" /> Facebook দিয়ে চালিয়ে যান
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
        {value.visible ? <EyeOff size={17} /> : <Eye size={17} />}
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
    {busy ? 'অপেক্ষা করুন…' : <>{children}<ArrowRight size={17} /></>}
  </button>;
}
