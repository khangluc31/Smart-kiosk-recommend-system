import { useState } from 'react';
import { Delete, X } from 'lucide-react';
import { telexKey } from '../lib/telex.js';

// Bàn phím ảo cho màn hình cảm ứng: chữ (gõ Telex) hoặc số điện thoại
const TEXT_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];
const PHONE_ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['+', '0', '⌫']];

export default function VirtualKeyboard({ value, onChange, onClose, mode = 'text', title = 'Nhập câu trả lời' }) {
  const [shift, setShift] = useState(false);
  const rows = mode === 'phone' ? PHONE_ROWS : TEXT_ROWS;

  const press = key => {
    if (key === 'Shift') { setShift(s => !s); return; }
    if (mode === 'phone' && value.length >= 12 && key !== '⌫') return;
    const typed = shift && key.length === 1 ? key.toUpperCase() : key;
    let next;
    if (typed === '⌫') next = Array.from(value).slice(0, -1).join('');
    else if (typed === 'Space') next = value + ' ';
    else if (mode === 'text') next = telexKey(value, typed);
    else next = value + typed;
    onChange(next);
    if (shift) setShift(false);
  };

  return <div className="kb-backdrop" onMouseDown={e => e.preventDefault()} onClick={onClose}>
    <div className={`kb kb--${mode}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
      <div className="kb-head">
        <strong>{title}</strong>
        <button type="button" className="kb-done" onClick={onClose}>Xong <X size={18} /></button>
      </div>
      <div className="kb-preview">{value || <span>Chạm phím để nhập...</span>}</div>
      <div className="kb-keys">
        {rows.map((row, i) => <div className="kb-row" key={i}>
          {row.map(key => <button type="button" key={key} onClick={() => press(key)}>
            {key === '⌫' ? <Delete size={22} /> : shift ? key.toUpperCase() : key}
          </button>)}
        </div>)}
        {mode === 'text' && <div className="kb-row">
          <button type="button" className={`kb-wide ${shift ? 'is-on' : ''}`} onClick={() => press('Shift')}>⇧</button>
          <button type="button" onClick={() => press(',')}>,</button>
          <button type="button" className="kb-space" onClick={() => press('Space')}>Dấu cách</button>
          <button type="button" onClick={() => press('.')}>.</button>
          <button type="button" className="kb-wide" onClick={() => press('⌫')}><Delete size={22} /></button>
        </div>}
      </div>
    </div>
  </div>;
}
