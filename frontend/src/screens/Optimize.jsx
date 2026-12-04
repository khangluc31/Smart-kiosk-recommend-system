import Modal from '../components/Modal.jsx';
import CartList from '../components/CartList.jsx';
import { money } from '../lib/cart.js';

// Kết quả ILP1: gộp món lẻ thành combo rẻ hơn (popup trên thực đơn)
export default function Optimize({ result, onAccept, onKeep, onBack, busy }) {
  const changed = result.changed;
  return <Modal title={changed ? 'Gộp combo, tiết kiệm hơn' : 'Giỏ hàng đã tối ưu'} onClose={onBack}
    actions={changed ? <>
      <button className="btn btn-black" disabled={busy} onClick={onKeep}>Giữ giỏ cũ</button>
      <button className="btn btn-red" disabled={busy} onClick={onAccept}>{busy ? 'Đang xử lý...' : <>Đồng ý · tiết kiệm <b>{money(result.saving)}</b></>}</button>
    </> : <>
      <button className="btn btn-black" disabled={busy} onClick={onBack}>Chọn thêm món</button>
      <button className="btn btn-red" disabled={busy} onClick={onKeep}>{busy ? 'Đang xử lý...' : 'Tiếp tục'}</button>
    </>}>
    <p className="modal-lead">{changed
      ? <>Vẫn đúng những món bạn chọn, nhưng gộp thành combo sẽ rẻ hơn <b>{money(result.saving)}</b>.</>
      : 'Không có cách gộp combo nào rẻ hơn cho những món bạn chọn.'}</p>
    <CartList cart={result.cart} />
    <div className="sum-rows">
      {changed && <div className="sum-row sum-row--muted"><span>Giỏ hiện tại</span><s>{money(result.original_cost)}</s></div>}
      <div className="sum-row"><span>Tổng cộng</span><b>{money(result.cost)}</b></div>
      {result.over_budget && <div className="sum-warn">Vượt ngân sách {money(result.budget)}</div>}
    </div>
  </Modal>;
}
