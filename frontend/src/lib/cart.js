export const money = n => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
export const total = cart => cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
export const sumQty = cart => cart.reduce((sum, item) => sum + item.quantity, 0);
export const toLines = cart => cart.map(x => ({ id: x.id, quantity: x.quantity }));   // dạng backend nhận
export const addMeal = (items, meal, qty = 1) => items.some(x => x.id === meal.id)
  ? items.map(x => x.id === meal.id ? { ...x, quantity: x.quantity + qty } : x)
  : [...items, { ...meal, quantity: qty }];
