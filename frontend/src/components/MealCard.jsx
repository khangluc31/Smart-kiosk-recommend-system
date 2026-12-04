import { Plus } from 'lucide-react';
import MealImage from './MealImage.jsx';
import { money } from '../lib/cart.js';

// Ô món trong lưới. Chạm vào ô -> mở chi tiết; nút + -> thêm nhanh.
export default function MealCard({ meal, onOpen, onAdd, inCart = 0, featured = false, rank }) {
  return <article className={`meal-card ${featured ? 'meal-card--featured' : ''} ${inCart ? 'meal-card--in' : ''}`}>
    <button className="meal-card-hit" onClick={() => onOpen(meal)} aria-label={`Xem ${meal.name}`}>
      <div className="meal-card-art">
        <MealImage meal={meal} />
        {rank && <span className="meal-rank">#{rank}</span>}
        {meal.is_hot && <span className="meal-tag">BÁN CHẠY</span>}
      </div>
      <div className="meal-card-name">{meal.name}</div>
      {featured && meal.description && <div className="meal-card-desc">{meal.description}</div>}
    </button>
    <div className="meal-card-foot">
      <b>{money(meal.price)}</b>
      <button className="add-btn" onClick={() => onAdd(meal)} aria-label={`Thêm ${meal.name}`}>
        {inCart ? <span className="add-count">{inCart}</span> : <Plus size={22} strokeWidth={2.6} />}
      </button>
    </div>
  </article>;
}
