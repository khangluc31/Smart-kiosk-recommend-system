import { useState } from 'react';
import { CupSoda, Drumstick, IceCreamCone, Popcorn, Salad, Sandwich, Soup, Utensils, Egg } from 'lucide-react';

// Biểu tượng nét đỏ dùng khi món chưa có ảnh (hoặc ảnh tải lỗi)
const ICONS = [
  [/burger|sandwich|wrap|bánh mì/, Sandwich], [/pepsi|7up|lipton|trà|nước|coca|mirinda|aquafina|sữa|cà phê/, CupSoda],
  [/kem|sundae|cone/, IceCreamCone], [/khoai|popcorn|tôm|phô mai que/, Popcorn], [/súp|soup/, Soup],
  [/salad|bắp cải|rau/, Salad], [/bánh trứng|tart|trứng/, Egg], [/cơm|mì|pasta/, Utensils],
];
export function mealIcon(name = '') {
  const low = name.toLowerCase();
  return (ICONS.find(([re]) => re.test(low)) || [null, Drumstick])[1];
}

// Ảnh thật từ menu KFC (trường `image` của /api/meals); không có ảnh -> biểu tượng
export default function MealImage({ meal, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (meal.image && !failed) {
    return <img className={`meal-img ${className}`} src={meal.image} alt={meal.name} loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
  }
  const Icon = mealIcon(meal.name);
  return <span className={`meal-img meal-img--icon ${className}`} role="img" aria-label={meal.name}>
    <Icon strokeWidth={1.4} />
  </span>;
}
