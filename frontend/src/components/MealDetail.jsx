import { useState } from 'react';
import Modal from './Modal.jsx';
import MealImage from './MealImage.jsx';
import QtyStepper from './QtyStepper.jsx';
import { money } from '../lib/cart.js';

// Popup chi tiết món: ảnh lớn, mô tả, chọn số lượng
export default function MealDetail({ meal, onAdd, onClose }) {
  const [qty, setQty] = useState(1);
  return <Modal title={meal.name} onClose={onClose}
    actions={<button className="btn btn-red btn-block" onClick={() => { onAdd(meal, qty); onClose(); }}>
      Thêm vào giỏ · <b>{money(meal.price * qty)}</b>
    </button>}>
    <div className="detail">
      <div className="detail-price">{money(meal.price)}</div>
      <MealImage meal={meal} className="detail-img" />
      {meal.description && <p className="detail-desc">{meal.description}</p>}
      <QtyStepper size="lg" value={qty} onChange={d => setQty(q => Math.max(1, q + d))} />
    </div>
  </Modal>;
}
