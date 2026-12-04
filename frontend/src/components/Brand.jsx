// Logo KBuddy + dải sọc đỏ trắng
export function Stripes({ count = 3, className = '' }) {
  return <span className={`stripes ${className}`} aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} />)}</span>;
}

export default function Brand({ size = 'md' }) {
  return <div className={`brand brand--${size}`}>
    <span className="brand-word">KBUDDY</span>
    <span className="brand-sub">KFC Smart Kiosk</span>
  </div>;
}
