import { Check } from 'lucide-react';
import { Stripes } from '../components/Brand.jsx';
import { money } from '../lib/cart.js';

export default function Done({ order, count, onHome }) {
  return <section className="done">
    <Stripes count={7} className="done-stripes" />
    <span className="done-check"><Check size={64} strokeWidth={3} /></span>
    <span className="done-label">Số đơn của bạn</span>
    <strong className="done-no">#{order?.order_id}</strong>
    <p>{count} món · <b>{money(order?.total)}</b></p>
    <p className="done-pay">Vui lòng thanh toán tại quầy. Chúc bạn ngon miệng!</p>
    <button className="btn btn-white" onClick={onHome}>Về màn hình chính</button>
  </section>;
}
