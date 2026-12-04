import { Minus, Plus } from 'lucide-react';

export default function QtyStepper({ value, onChange, size = 'md' }) {
  return <div className={`qty qty--${size}`}>
    <button onClick={() => onChange(-1)} aria-label="Giảm"><Minus size={size === 'lg' ? 22 : 16} strokeWidth={2.6} /></button>
    <b>{value}</b>
    <button onClick={() => onChange(1)} aria-label="Tăng"><Plus size={size === 'lg' ? 22 : 16} strokeWidth={2.6} /></button>
  </div>;
}
