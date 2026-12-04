import MealImage from './MealImage.jsx';
import QtyStepper from './QtyStepper.jsx';
import { money } from '../lib/cart.js';

// Danh sách món trong giỏ; không truyền onChange -> chỉ xem (không sửa số lượng)
export default function CartList({ cart, onChange }) {
  return <ul className="cart-list">
    {cart.map(item => <li key={item.id}>
      <MealImage meal={item} className="cart-thumb" />
      <div className="cart-line-main">
        <strong>{item.name}</strong>
        <span>{money(item.price)}</span>
      </div>
      {onChange ? <QtyStepper value={item.quantity} onChange={d => onChange(item.id, d)} /> : <span className="cart-x">× {item.quantity}</span>}
      <b className="cart-line-sum">{money(item.price * item.quantity)}</b>
    </li>)}
  </ul>;
}
