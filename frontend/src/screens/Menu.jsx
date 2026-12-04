import { useMemo } from 'react';
import { LayoutGrid, Sparkles } from 'lucide-react';
import MealCard from '../components/MealCard.jsx';
import MealImage from '../components/MealImage.jsx';
import { money } from '../lib/cart.js';

export const RECS = '__recs__';
export const ALL = '__all__';

// Thực đơn: thanh danh mục bên trái, lưới món lớn bên phải
export default function Menu({ meals: allMeals, recs: allRecs, session, category, setCategory, cart, onOpen, onAdd }) {
  // món 0đ ("Tặng 1 lon Pepsi"...) là quà khuyến mãi đi kèm combo, không bán lẻ nên không hiện
  const meals = useMemo(() => allMeals.filter(m => m.price > 0), [allMeals]);
  const recs = useMemo(() => allRecs.filter(m => m.price > 0), [allRecs]);
  const categories = useMemo(() => [...new Set(meals.map(m => m.category).filter(Boolean))], [meals]);
  const firstOf = useMemo(() => Object.fromEntries(categories.map(c => [c, meals.find(m => m.category === c)])), [categories, meals]);
  const qty = id => cart.find(x => x.id === id)?.quantity || 0;
  const showRecs = category === RECS && recs.length > 0;
  const shown = category === ALL || category === RECS ? meals : meals.filter(m => m.category === category);

  const side = [
    ...(recs.length ? [{ id: RECS, label: 'Gợi ý cho bạn', icon: <Sparkles size={28} /> }] : []),
    { id: ALL, label: 'Tất cả món', icon: <LayoutGrid size={28} /> },
    ...categories.map(c => ({ id: c, label: c, meal: firstOf[c] })),
  ];

  return <section className="menu">
    <nav className="menu-side" aria-label="Danh mục">
      {side.map(s => <button key={s.id} className={`side-item ${category === s.id ? 'is-on' : ''} ${s.id === RECS ? 'side-item--recs' : ''}`}
        onClick={() => setCategory(s.id)}>
        <span className="side-art">{s.meal ? <MealImage meal={s.meal} /> : s.icon}</span>
        <span className="side-label">{s.label}</span>
      </button>)}
    </nav>

    <div className="menu-main">
      {showRecs ? <>
        <header className="menu-head">
          <span className="eyebrow">{session?.is_regular ? 'Theo những lần bạn đã gọi' : 'KBuddy chọn cho bạn'}</span>
          <h1 className="title title--xl">Top {recs.length} món cho bạn</h1>
          {(session?.budget || session?.unwant?.length > 0) && <div className="menu-notes">
            {session.budget ? <span>Ngân sách <b>{money(session.budget)}</b></span> : null}
            {session.unwant?.length > 0 && <span>Không dùng <b>{session.unwant.join(', ')}</b></span>}
          </div>}
        </header>
        <div className="grid grid--recs">
          {recs.map((m, i) => <MealCard key={m.id} meal={m} rank={i + 1} featured={i === 0} inCart={qty(m.id)} onOpen={onOpen} onAdd={onAdd} />)}
        </div>
        <h2 className="sub-title">Toàn bộ thực đơn</h2>
      </> : <header className="menu-head">
        <h1 className="title title--xl">{category === ALL || category === RECS ? 'Thực đơn' : category}</h1>
      </header>}
      <div className="grid">
        {shown.map(m => <MealCard key={m.id} meal={m} inCart={qty(m.id)} onOpen={onOpen} onAdd={onAdd} />)}
      </div>
    </div>
  </section>;
}
