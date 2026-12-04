import { ArrowUpCircle } from 'lucide-react';
import MealCard from '../components/MealCard.jsx';
import CartList from '../components/CartList.jsx';
import { money, sumQty, total } from '../lib/cart.js';

// Sau khi chốt giỏ: ILP2 (nâng cấp combo) + ILP3 (món mua thêm)
export default function Upsell({ cart, upgrade, upsells, info, onUpgrade, onChange, onOpen, onAdd }) {
  const qty = id => cart.find(x => x.id === id)?.quantity || 0;
  upsells = upsells.filter(m => m.price > 0);          // món 0đ là quà tặng khuyến mãi, không gợi ý
  return <section className="screen upsell">
    <div className="upsell-main">
      <span className="eyebrow">Gần xong rồi!</span>
      <h1 className="title title--xl">Ăn kèm thêm nhé?</h1>

      {upgrade && <div className="upgrade">
        <ArrowUpCircle size={44} strokeWidth={1.6} />
        <div className="upgrade-text">
          <strong>Thêm <b>{money(upgrade.extra_cost)}</b> để lên combo</strong>
          <span>{upgrade.cart.map(x => `${x.quantity > 1 ? x.quantity + '× ' : ''}${x.name}`).join(' + ')}</span>
          {Object.keys(upgrade.gained || {}).length > 0 && <span>Bạn được thêm: {Object.entries(upgrade.gained).map(([k, n]) => `${n} ${k}`).join(', ')}</span>}
          {upgrade.over_budget && <em>Tổng {money(upgrade.cost)} sẽ vượt ngân sách {money(info.budget)}</em>}
        </div>
        <button className="btn btn-red" onClick={onUpgrade}>Nâng cấp</button>
      </div>}

      {upsells.length ? <div className="grid grid--3">
        {upsells.map(m => <MealCard key={m.id} meal={m} inCart={qty(m.id)} onOpen={onOpen} onAdd={onAdd} />)}
      </div> : <p className="empty-note">{info.left != null && info.left < 20000
        ? `Giỏ hàng đã gần chạm ngân sách (còn ${money(Math.max(info.left, 0))}), KBuddy không gợi ý thêm để bạn không bị vượt.`
        : 'Hiện chưa có gợi ý bổ sung phù hợp với giỏ hàng này.'}</p>}
    </div>

    <aside className="order-side">
      <h2>Đơn của bạn <span>{sumQty(cart)} món</span></h2>
      <CartList cart={cart} onChange={onChange} />
      <div className="sum-row"><span>Tổng cộng</span><b>{money(total(cart))}</b></div>
    </aside>
  </section>;
}
