import { useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import BasketBar from './components/BasketBar.jsx';
import CartList from './components/CartList.jsx';
import ErrorToast from './components/ErrorToast.jsx';
import MealDetail from './components/MealDetail.jsx';
import Modal from './components/Modal.jsx';
import VirtualKeyboard from './components/VirtualKeyboard.jsx';
import Welcome from './screens/Welcome.jsx';
import Login from './screens/Login.jsx';
import Questions from './screens/Questions.jsx';
import Menu, { ALL, RECS } from './screens/Menu.jsx';
import Optimize from './screens/Optimize.jsx';
import Upsell from './screens/Upsell.jsx';
import Done from './screens/Done.jsx';
import { api } from './lib/api.js';
import { addMeal, money, sumQty, toLines, total } from './lib/cart.js';
import { EMPTY_ANSWERS, QUESTIONS } from './lib/content.js';

// Luồng: welcome -> login -> questions (nếu chọn "gợi ý") -> menu -> optimize -> upsell -> done
export default function App() {
  const [step, setStep] = useState('welcome');
  const [choice, setChoice] = useState('suggest');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [keyboardTarget, setKeyboardTarget] = useState(null);
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [qIndex, setQIndex] = useState(0);
  const [session, setSession] = useState(null);        // {session_id, budget, route, ...} từ /session
  const [meals, setMeals] = useState([]);
  const [category, setCategory] = useState(RECS);
  const [recs, setRecs] = useState([]);
  const [cart, setCart] = useState([]);
  const [basketOpen, setBasketOpen] = useState(false);
  const [detail, setDetail] = useState(null);          // món đang xem chi tiết
  const [optimized, setOptimized] = useState(null);    // kết quả ILP1 từ /optimize-cart
  const [upgrade, setUpgrade] = useState(null);        // ILP2: lên combo
  const [upsells, setUpsells] = useState([]);          // ILP3: món mua thêm
  const [upsellInfo, setUpsellInfo] = useState({});    // {budget, left}
  const [upsellBase, setUpsellBase] = useState([]);    // giỏ lúc gọi /upsell: ILP2 tính trên giỏ này
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => () => { recognitionRef.current?.abort(); }, []);

  function go(next) { setError(''); setKeyboardTarget(null); setBasketOpen(false); setStep(next); }
  function add(meal, qty = 1) { setCart(prev => addMeal(prev, meal, qty)); }
  function change(id, diff) {
    if (diff < 0 && step === 'upsell') setUpgrade(null);   // bớt món -> gợi ý combo cũ không còn đúng
    setCart(prev => prev.map(x => x.id === id ? { ...x, quantity: x.quantity + diff } : x).filter(x => x.quantity > 0));
  }
  function setAnswer(value) { setAnswers(prev => ({ ...prev, [QUESTIONS[qIndex].key]: value })); }
  function reset() {
    const rec = recognitionRef.current; recognitionRef.current = null; rec?.abort(); setRecording(false);
    setCart([]); setAnswers(EMPTY_ANSWERS); setQIndex(0); setFullName(''); setPhoneNumber('');
    setSession(null); setRecs([]); setOptimized(null); setUpgrade(null); setUpsells([]); setUpsellBase([]); setOrder(null);
    setDetail(null); setCategory(RECS); go('welcome');
  }
  async function run(fn) {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  // Bước 1: tạo phiên + lấy top 5 gợi ý (two tower / LinUCB + ranker)
  function startRecommendations(allAnswers, asGuest) {
    return run(async () => {
      const login = asGuest ? {} : { name: fullName.trim(), phone: phoneNumber.trim() };
      const [menu, res] = await Promise.all([api('/meals'), api('/session', { ...login, answers: allAnswers })]);
      setMeals(menu.meals || []); setRecs(res.meals || []); setSession(res);
      setCategory(res.meals?.length ? RECS : ALL); go('menu');
    });
  }
  // Bước 2: ILP1 — giỏ rẻ nhất có đúng những món khách chọn
  function optimizeCart() {
    return run(async () => {
      const res = await api('/optimize-cart', { session_id: session.session_id, cart: toLines(cart) });
      setOptimized(res); go('optimize');
    });
  }
  // Bước 3: ILP2 (lên combo) + Item2vec + ILP3 (mua thêm) trên giỏ đã chốt
  function goUpsell(useOptimized) {
    const finalCart = useOptimized ? optimized.cart : cart;
    setCart(finalCart); setUpsellBase(finalCart);
    return run(async () => {
      const res = await api('/upsell', { session_id: session.session_id, cart: toLines(finalCart) });
      setUpgrade(res.upgrade); setUpsells(res.meals || []); setUpsellInfo({ budget: res.budget, left: res.left }); go('upsell');
    });
  }
  // upgrade.cart được tính trên giỏ lúc vào màn upsell -> cộng lại những món khách thêm sau đó
  function applyUpgrade() {
    setCart(prev => prev.reduce((next, item) => {
      const extra = item.quantity - (upsellBase.find(x => x.id === item.id)?.quantity || 0);
      if (extra <= 0) return next;
      return next.some(x => x.id === item.id)
        ? next.map(x => x.id === item.id ? { ...x, quantity: x.quantity + extra } : x)
        : [...next, { ...item, quantity: extra }];
    }, upgrade.cart));
    setUpgrade(null);
  }
  // Bước 4: lưu đơn vào database (LinUCB học từ đơn này)
  function finish() {
    return run(async () => {
      const res = await api('/checkout', { session_id: session.session_id, cart: toLines(cart) });
      setOrder({ ...res, count: sumQty(cart) }); go('done');
    });
  }

  // Nhận giọng nói bằng Web Speech API của trình duyệt (Chrome / Edge)
  function recordVoice() {
    if (recording) { recognitionRef.current?.stop(); return; }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setError('Trình duyệt không hỗ trợ nhận giọng nói. Hãy dùng Chrome/Edge hoặc chạm để chọn.'); return; }
    const key = QUESTIONS[qIndex].key;
    const rec = new Recognition();
    let heard = false;
    rec.lang = 'vi-VN'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = event => {
      const text = Array.from(event.results).map(r => r[0].transcript).join(' ');
      heard = heard || Boolean(text.trim());
      setAnswers(prev => ({ ...prev, [key]: text }));
    };
    rec.onerror = event => { if (event.error !== 'no-speech') heard = true; setError(event.error === 'not-allowed' ? 'Không có quyền dùng micro. Vui lòng chạm hoặc gõ câu trả lời.' : 'Không nhận diện được giọng nói, bạn thử lại nhé.'); };
    rec.onend = () => { setRecording(false); if (!heard && recognitionRef.current === rec) setError('Không nghe rõ, bạn nói lại hoặc chạm để chọn nhé.'); };
    recognitionRef.current = rec; rec.start(); setRecording(true); setError('');
  }

  function afterLogin(asGuest) {
    setKeyboardTarget(null); setQIndex(0);
    if (choice === 'planned') startRecommendations(EMPTY_ANSWERS, asGuest);
    else { setSession(asGuest ? { guest: true } : null); go('questions'); }
  }

  const keyboard = keyboardTarget && {
    phone: { mode: 'phone', title: 'Nhập số điện thoại', value: phoneNumber, onChange: setPhoneNumber },
    name: { mode: 'text', title: 'Nhập họ và tên', value: fullName, onChange: setFullName },
    answer: { mode: 'text', title: QUESTIONS[qIndex].title, value: answers[QUESTIONS[qIndex].key], onChange: setAnswer },
  }[keyboardTarget];
  const withBasket = ['menu', 'optimize', 'upsell'].includes(step);

  return <div className={`app step-${step}`}>
    {step !== 'welcome' && step !== 'done' && <Header showReset onReset={reset} />}

    <main className="stage">
      {step === 'welcome' && <Welcome onPick={c => { setChoice(c); go('login'); }} />}

      {step === 'login' && <Login name={fullName} phone={phoneNumber} setName={setFullName} setPhone={setPhoneNumber}
        onKeyboard={setKeyboardTarget} onContinue={afterLogin} onBack={() => go('welcome')} busy={busy} />}

      {step === 'questions' && <Questions index={qIndex} answers={answers} setAnswer={setAnswer} busy={busy}
        recording={recording} onMic={recordVoice} onKeyboard={() => setKeyboardTarget('answer')}
        onBack={() => qIndex ? setQIndex(qIndex - 1) : go('login')}
        onNext={() => {
          if (qIndex < QUESTIONS.length - 1) return setQIndex(qIndex + 1);
          startRecommendations(answers, session?.guest);
        }} />}

      {(step === 'menu' || step === 'optimize') && <Menu meals={meals} recs={recs} session={session} cart={cart}
        category={category} setCategory={setCategory} onOpen={setDetail} onAdd={add} />}

      {step === 'upsell' && <Upsell cart={cart} upgrade={upgrade} upsells={upsells} info={upsellInfo}
        onUpgrade={applyUpgrade} onChange={change} onOpen={setDetail} onAdd={add} />}

      {step === 'done' && <Done order={order} count={order?.count} onHome={reset} />}
    </main>

    {withBasket && <BasketBar cart={cart} budget={session?.budget} busy={busy}
      onOpen={() => setBasketOpen(true)}
      nextLabel={step === 'upsell' ? 'Hoàn tất đặt món' : 'Tiếp tục'}
      onNext={step === 'upsell' ? finish : optimizeCart} />}

    {step === 'optimize' && optimized && <Optimize result={optimized} busy={busy}
      onAccept={() => goUpsell(true)} onKeep={() => goUpsell(false)} onBack={() => go('menu')} />}

    {basketOpen && <Modal title="Giỏ hàng của bạn" onClose={() => setBasketOpen(false)}
      actions={<button className="btn btn-red btn-block" onClick={() => setBasketOpen(false)}>Tiếp tục chọn món</button>}>
      {cart.length ? <>
        <CartList cart={cart} onChange={change} />
        <div className="sum-rows"><div className="sum-row"><span>Tổng cộng</span><b>{money(total(cart))}</b></div></div>
      </> : <p className="modal-lead">Giỏ hàng đang trống.</p>}
    </Modal>}

    {detail && <MealDetail meal={detail} onAdd={add} onClose={() => setDetail(null)} />}

    {keyboard && <VirtualKeyboard key={keyboardTarget === 'answer' ? `answer-${qIndex}` : keyboardTarget}
      {...keyboard} onClose={() => setKeyboardTarget(null)} />}

    <ErrorToast message={error} onClose={() => setError('')} />
  </div>;
}