import { ChevronUp, ShoppingBasket } from 'lucide-react';
import { money, sumQty, total } from '../lib/cart.js';

// Thanh giỏ hàng cố định ở đáy màn hình
export default function BasketBar({ cart, budget, onOpen, onNext, nextLabel, busy }) {
  const sum = total(cart);
  const over = budget && sum > budget;
  return <div className="basket-bar">
    <button className="basket-toggle" onClick={onOpen} disabled={!cart.length}>
      <span className="basket-icon"><ShoppingBasket size={30} strokeWidth={1.8} />{cart.length > 0 && <i>{sumQty(cart)}</i>}</span>
      <span className="basket-label">Giỏ hàng <ChevronUp size={20} /></span>
    </button>
    {budget ? <span className={`basket-budget ${over ? 'is-over' : ''}`}>Ngân sách {money(budget)}{over ? ' · vượt' : ''}</span> : null}
    <button className="btn btn-red basket-next" onClick={onNext} disabled={!cart.length || busy}>
      <span>{busy ? 'Đang xử lý...' : nextLabel}</span><b>{money(sum)}</b>
    </button>
  </div>;
}
