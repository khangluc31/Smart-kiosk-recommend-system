import { ArrowLeft, ArrowRight, Phone, UserRound } from 'lucide-react';

const PHONE_RE = /^(0|\+84)[0-9]{9}$/;

// Đăng nhập bằng họ tên + SĐT (để nhận gợi ý theo lịch sử) hoặc bỏ qua
export default function Login({ name, phone, setName, setPhone, onKeyboard, onContinue, onBack, busy }) {
  const phoneOk = PHONE_RE.test(phone.trim());
  return <section className="screen screen--center">
    <div className="panel login">
      <span className="eyebrow">Khách quen của KFC?</span>
      <h1 className="title">Nhập số điện thoại<br />để nhận gợi ý riêng</h1>
      <p className="lead">KBuddy nhớ món bạn hay gọi để lần sau gợi ý nhanh hơn.</p>

      <label className="field" onClick={() => onKeyboard('name')}>
        <UserRound size={22} />
        <input type="text" inputMode="none" placeholder="Họ và tên" value={name}
          onChange={e => setName(e.target.value)} onFocus={() => onKeyboard('name')} />
      </label>
      <label className={`field ${phone && !phoneOk ? 'field--bad' : ''}`} onClick={() => onKeyboard('phone')}>
        <Phone size={22} />
        <input type="tel" inputMode="none" placeholder="Số điện thoại" value={phone}
          onChange={e => setPhone(e.target.value.replace(/[^\d+]/g, ''))} onFocus={() => onKeyboard('phone')} />
      </label>
      {phone && !phoneOk && <p className="field-error">Số điện thoại gồm 10 số, bắt đầu bằng 0 hoặc +84.</p>}

      <button className="btn btn-red btn-block" disabled={!name.trim() || !phoneOk || busy} onClick={() => onContinue(false)}>
        {busy ? 'Đang tải...' : 'Tiếp tục'} <ArrowRight size={22} />
      </button>
      <div className="or"><span>hoặc</span></div>
      <button className="btn btn-outline btn-block" disabled={busy} onClick={() => onContinue(true)}>
        Đặt món không cần đăng nhập
      </button>
    </div>
    <button className="back-link" onClick={onBack}><ArrowLeft size={20} /> Quay lại</button>
  </section>;
}
