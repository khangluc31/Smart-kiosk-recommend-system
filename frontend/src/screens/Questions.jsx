import { ArrowLeft, ArrowRight, Check, Keyboard, Mic } from 'lucide-react';
import { QUESTIONS, hasPick, togglePick } from '../lib/content.js';

// 4 câu hỏi: chạm nút chọn nhanh, nói (mic) hoặc gõ (bàn phím ảo)
export default function Questions({ index, answers, setAnswer, recording, onMic, onKeyboard, onBack, onNext, busy }) {
  const q = QUESTIONS[index];
  const value = answers[q.key];
  const last = index === QUESTIONS.length - 1;

  const tap = pick => {
    if (q.mode === 'single') setAnswer(value === pick ? '' : pick);
    else if (pick === q.none) setAnswer(value === q.none ? '' : q.none);
    else setAnswer(togglePick(value === q.none ? '' : value, pick));
  };
  const picked = pick => q.mode === 'single' ? value === pick : hasPick(value, pick);

  return <section className="screen questions">
    <ol className="q-steps">
      {QUESTIONS.map((x, i) => <li key={x.key} className={i < index ? 'is-done' : i === index ? 'is-now' : ''}>
        <span>{i < index ? <Check size={16} strokeWidth={3} /> : i + 1}</span>{x.short}
      </li>)}
    </ol>

    <div className="q-body">
      <span className="eyebrow">Câu {index + 1} / {QUESTIONS.length}</span>
      <h1 className="title title--xl">{q.title}</h1>
      <p className="lead">{q.hint}</p>

      <div className="q-picks">
        {q.none && <button className={`q-pick q-pick--none ${value === q.none ? 'is-on' : ''}`} onClick={() => tap(q.none)}>{q.none}</button>}
        {q.picks.map(p => <button key={p} className={`q-pick ${picked(p) ? 'is-on' : ''}`} onClick={() => tap(p)}>
          {picked(p) && <Check size={18} strokeWidth={3} />}{p}
        </button>)}
      </div>

      <div className="q-answer">
        <button className={`mic ${recording ? 'mic--on' : ''}`} onClick={onMic} disabled={busy} aria-label="Trả lời bằng giọng nói">
          <Mic size={34} />
        </button>
        <div className="q-text" onClick={onKeyboard}>
          <small>{recording ? 'Đang nghe... chạm mic để dừng' : 'Câu trả lời của bạn'}</small>
          <div className={value ? '' : 'is-empty'}>{value || q.placeholder}</div>
        </div>
        <button className="icon-btn" onClick={onKeyboard} aria-label="Gõ bằng bàn phím"><Keyboard size={26} /></button>
      </div>
    </div>

    <div className="action-bar">
      <button className="btn btn-outline" onClick={onBack}><ArrowLeft size={22} /> Quay lại</button>
      <button className="btn btn-red" disabled={busy} onClick={onNext}>
        {busy ? 'Đang tìm món...' : last ? 'Xem món gợi ý' : value ? 'Tiếp theo' : 'Bỏ qua'} <ArrowRight size={22} />
      </button>
    </div>
  </section>;
}
