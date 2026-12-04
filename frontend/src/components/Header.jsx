import { RotateCcw } from 'lucide-react';
import Brand, { Stripes } from './Brand.jsx';

export default function Header({ onReset, showReset }) {
  return <header className="topbar">
    <Brand />
    <Stripes count={4} className="topbar-stripes" />
    {showReset && <button className="topbar-reset" onClick={onReset}><RotateCcw size={18} /> Bắt đầu lại</button>}
  </header>;
}
