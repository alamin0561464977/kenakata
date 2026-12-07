export default function BrandLogo({ className = '' }) {
  return <img
    className={`brand-logo ${className}`.trim()}
    src="/logo.svg"
    alt=""
    aria-hidden="true"
  />;
}
