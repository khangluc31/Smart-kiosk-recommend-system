// Nội dung câu hỏi + các lựa chọn chạm nhanh.
// Khách thường chỉ liệt kê món ("gà rán, khoai tây, pepsi") nên mỗi câu có sẵn nút chạm;
// nút được nối vào câu trả lời dạng danh sách, khách vẫn nói/gõ thêm được.
// `say` là câu KBuddy đọc bằng TTS backend (giữ đúng lời thoại gốc của kiosk), `title` là chữ ngắn trên màn hình.
export const QUESTIONS = [
  {
    key: 'want', short: 'Món muốn ăn', mode: 'list',
    say: 'Hôm nay anh/chị muốn dùng món gì ạ?',
    title: 'Hôm nay bạn muốn ăn gì?',
    hint: 'Chạm các món bên dưới, hoặc nói / gõ tên món.',
    placeholder: 'Ví dụ: gà rán, burger, pepsi',
    picks: ['Gà rán', 'Gà cay', 'Burger', 'Cơm gà', 'Mì Ý', 'Khoai tây chiên', 'Pepsi', 'Kem', 'Bánh trứng', 'Combo'],
  },
  {
    key: 'avoid', short: 'Không ăn', mode: 'list',
    say: 'Anh/chị có lưu ý gì về dị ứng hoặc thành phần nào không muốn dùng hôm nay không ạ?',
    title: 'Có món hay thành phần nào bạn không ăn không?',
    hint: 'Chạm “Không có” nếu bạn ăn được tất cả.',
    placeholder: 'Ví dụ: cay, nước ngọt',
    none: 'Không có',
    picks: ['Cay', 'Nước ngọt', 'Phô mai', 'Hành', 'Bò', 'Đồ chiên'],
  },
  {
    key: 'party', short: 'Số người', mode: 'single',
    say: 'Dạ hôm nay nhà mình/nhóm mình đi bao nhiêu người ạ?',
    title: 'Bạn đi mấy người?',
    hint: 'Để KBuddy gợi ý khẩu phần vừa đủ.',
    placeholder: 'Ví dụ: 2 người',
    picks: ['1 người', '2 người', '3 người', '4 người', '5 người', '6 người trở lên'],
  },
  {
    key: 'budget', short: 'Ngân sách', mode: 'single',
    say: 'Anh/chị dự định chi tiêu trong tầm giá khoảng bao nhiêu cho bữa ăn hôm nay ạ?',
    title: 'Bạn muốn chi khoảng bao nhiêu?',
    hint: 'Chạm một mức, hoặc nói số tiền.',
    placeholder: 'Ví dụ: 200.000',
    // ghi kèm "nghìn" để khớp regex ngân sách trong AI/context.py
    picks: ['50 nghìn', '100 nghìn', '150 nghìn', '200 nghìn', '300 nghìn', '500 nghìn'],
  },
];
export const EMPTY_ANSWERS = { want: '', avoid: '', party: '', budget: '' };

// Lời thoại KBuddy đọc bằng TTS của backend (/api/tts)
export const SAY = {
  welcome: 'Chào mừng bạn đến với KFC! KBuddy xin chào. Hôm nay chúng mình có thể giúp gì cho bạn?',
  optimized: 'Đây là thực đơn đã được chúng tôi tối ưu hóa cho bạn. Anh chị có đồng ý không ạ?',
  alreadyBest: 'Giỏ hàng của bạn đã là lựa chọn tiết kiệm nhất.',
  upsell: 'Dựa trên giỏ hàng của bạn, chúng tớ gợi ý các món sau. Bạn có muốn dùng thử không ạ?',
  upgraded: 'Đã nâng cấp lên combo cho bạn.',
  done: 'Cảm ơn bạn đã lựa chọn KFC. Chúc bạn ngon miệng!',
  thanks: 'Em cảm ơn thông tin của anh/chị! Hệ thống đang chọn lọc các món phù hợp nhất, anh/chị đợi em một chút nhé.',
  repeat: 'Dạ em chưa nghe rõ, anh chị nói lại giúp em nhé.',
};

// Nối / bỏ một lựa chọn trong câu trả lời dạng "a, b, c"
export function togglePick(text, pick) {
  const parts = text.split(',').map(s => s.trim()).filter(Boolean);
  const i = parts.findIndex(p => p.toLowerCase() === pick.toLowerCase());
  if (i >= 0) parts.splice(i, 1); else parts.push(pick);
  return parts.join(', ');
}
export const hasPick = (text, pick) =>
  text.split(',').some(s => s.trim().toLowerCase() === pick.toLowerCase());
