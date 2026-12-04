import { ArrowRight, ClipboardList, Sparkles } from 'lucide-react';
import Brand, { Stripes } from '../components/Brand.jsx';

// Màn hình chờ + chọn cách đặt món (gộp bước "welcome" và "choice" cũ)
export default function Welcome({ onPick }) {
  return <section className="welcome">
    <div className="welcome-hero">
      <Stripes count={7} className="welcome-stripes" />
      <Brand size="xl" />
      <h1>Hôm nay<br />ăn gì <em>ngon?</em></h1>
      <p>Nói hoặc chạm món bạn thích, KBuddy chọn giúp phần ăn vừa ý, vừa túi tiền.</p>
    </div>
    <div className="welcome-picks">
      <button className="pick-tile pick-tile--red" onClick={() => onPick('suggest')}>
        <span className="pick-ring"><Sparkles size={56} strokeWidth={1.6} /></span>
        <strong>Gợi ý cho tôi</strong>
        <small>Trả lời 4 câu ngắn, nhận 5 món hợp ý</small>
        <span className="pick-go">Bắt đầu <ArrowRight size={22} /></span>
      </button>
      <button className="pick-tile" onClick={() => onPick('planned')}>
        <span className="pick-ring"><ClipboardList size={56} strokeWidth={1.6} /></span>
        <strong>Tôi tự chọn món</strong>
        <small>Xem toàn bộ thực đơn và chọn ngay</small>
        <span className="pick-go">Xem thực đơn <ArrowRight size={22} /></span>
      </button>
    </div>
  </section>;
}
