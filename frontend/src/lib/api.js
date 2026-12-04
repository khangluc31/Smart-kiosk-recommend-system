// Gọi backend FastAPI + đọc giọng nói bằng TTS của backend (Edge-TTS qua /api/tts, giọng vi-VN-HoaiMyNeural).
//   VITE_API_URL: địa chỉ backend. Bỏ trống khi chạy local (vite proxy /api -> :8000)
export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api';

export async function api(path, body) {
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra backend (uvicorn api:app) đã chạy chưa.');
  }
  if (!res.ok) {
    let message = '';
    try { message = (await res.json()).detail || ''; } catch { /* backend trả HTML/text, không phải JSON */ }
    if (typeof message !== 'string') message = JSON.stringify(message);
    // Ghi kèm mã lỗi + đường dẫn để biết lỗi nằm ở bước nào (xem log uvicorn để có traceback)
    throw new Error(`${message || 'Máy chủ gặp lỗi'} (${res.status} ${path})`);
  }
  return res.json();
}

// ---------------------------------------------------------------------------
// TTS: phát file mp3 do backend tạo (/api/tts). Không dùng speechSynthesis của trình duyệt.
// Chrome chặn tự phát âm thanh khi khách chưa chạm màn hình lần nào (autoplay policy),
// nên câu chào đầu tiên có thể bị chặn: khi đó giữ lại câu đó và phát ngay ở lần chạm đầu tiên.
// (Máy kiosk có thể bỏ chặn hẳn bằng cờ Chrome --autoplay-policy=no-user-gesture-required)
// ---------------------------------------------------------------------------
let currentAudio = null;
let pending = null;          // câu bị chặn tự phát, chờ lần chạm đầu tiên
let unlocked = false;

function onFirstTouch() {
  unlocked = true;
  window.removeEventListener('pointerdown', onFirstTouch, true);
  window.removeEventListener('keydown', onFirstTouch, true);
  if (pending) { const text = pending; pending = null; speak(text); }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', onFirstTouch, true);
  window.addEventListener('keydown', onFirstTouch, true);
}

export const ttsUrl = text => API_BASE + '/tts?text=' + encodeURIComponent(text);

export function stopSpeaking() {
  pending = null;
  if (currentAudio) { currentAudio.pause(); currentAudio.currentTime = 0; currentAudio = null; }
}

export function speak(text) {
  if (!text) return;
  stopSpeaking();
  const audio = new Audio(ttsUrl(text));
  currentAudio = audio;
  audio.play().catch(err => {
    if (currentAudio !== audio) return;                // đã có câu khác thay thế
    if (err?.name === 'NotAllowedError' && !unlocked) pending = text;
    else console.warn('Không phát được TTS từ backend:', err);
  });
}

// Tạo sẵn file mp3 ở backend để lúc cần đọc không phải chờ Edge-TTS
export function preloadSpeech(texts) {
  texts.filter(Boolean).forEach(t => { fetch(ttsUrl(t)).catch(() => {}); });
}
