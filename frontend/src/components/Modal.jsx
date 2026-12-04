import { X } from 'lucide-react';
import { Stripes } from './Brand.jsx';

// Popup kiểu kiosk: dải sọc đỏ trên đầu, tiêu đề in hoa, nút chính màu đỏ ở đáy
export default function Modal({ title, children, actions, onClose, wide = false }) {
  return <div className="modal-backdrop" onClick={onClose}>
    <div className={`modal ${wide ? 'modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
      <div className="modal-head"><Stripes count={5} className="modal-stripes" /></div>
      {onClose && <button className="modal-close" onClick={onClose} aria-label="Đóng"><X size={22} /></button>}
      <h2 className="modal-title">{title}</h2>
      <div className="modal-body">{children}</div>
      {actions && <div className="modal-actions">{actions}</div>}
    </div>
  </div>;
}
