// Bộ gõ Telex cho bàn phím ảo (giữ nguyên logic cũ).
const TONE_ROWS = [
  ['a','á','à','ả','ã','ạ'],['ă','ắ','ằ','ẳ','ẵ','ặ'],['â','ấ','ầ','ẩ','ẫ','ậ'],
  ['e','é','è','ẻ','ẽ','ẹ'],['ê','ế','ề','ể','ễ','ệ'],['i','í','ì','ỉ','ĩ','ị'],
  ['o','ó','ò','ỏ','õ','ọ'],['ô','ố','ồ','ổ','ỗ','ộ'],['ơ','ớ','ờ','ở','ỡ','ợ'],
  ['u','ú','ù','ủ','ũ','ụ'],['ư','ứ','ừ','ử','ữ','ự'],['y','ý','ỳ','ỷ','ỹ','ỵ']
];
const TONES = {s:1,f:2,r:3,x:4,j:5};
const MODIFIERS = {aa:'â',aw:'ă',ee:'ê',oo:'ô',ow:'ơ',uw:'ư',dd:'đ'};
const WORD_END = /([A-Za-zÀ-ỹĐđ]+)$/u;
function vowelInfo(c) {
  const lower = c.toLowerCase();
  for (const row of TONE_ROWS) {
    const tone = row.indexOf(lower);
    if (tone !== -1) return {base:row[0], tone};
  }
  return null;
}
function setVowel(c, base, tone) {
  const row = TONE_ROWS.find(r => r[0] === base);
  if (!row) return c;
  const v = row[tone] || row[0];
  return c === c.toUpperCase() ? v.toUpperCase() : v;
}
export function telexKey(text, key) {
  if (key === '⌫') return Array.from(text).slice(0,-1).join('');
  if (key === 'Space') return text + ' ';
  if (key === 'Enter') return text + '\n';
  const match = text.match(WORD_END);
  if (!match || !/^[a-z]$/i.test(key)) return text + key;
  let word = match[1];
  const lowerKey = key.toLowerCase();
  // aa, aw, ee, oo, ow, uw, dd: biến đổi nguyên âm / phụ âm Telex.
  if ('aewoud'.includes(lowerKey)) {
    for (let i = word.length-1; i >= 0; i--) {
      const original = word[i];
      const v = vowelInfo(original);
      const base = v ? v.base : original.toLowerCase();
      const modified = MODIFIERS[base + lowerKey];
      if (modified && (v || base === 'd')) {
        const replacement = v ? setVowel(original, modified, v.tone) :
          (original === original.toUpperCase() ? modified.toUpperCase() : modified);
        return text.slice(0,-word.length) + word.slice(0,i) + replacement + word.slice(i+1);
      }
    }
  }
  // Dấu Telex: s sắc, f huyền, r hỏi, x ngã, j nặng.
  if (TONES[lowerKey]) {
    const nuclei = [];
    for (let i=0;i<word.length;i++) if (vowelInfo(word[i])) nuclei.push(i);
    if (nuclei.length) {
      // Ưu tiên nguyên âm ê/ơ/ô/â/ă/ư, còn lại thường chọn âm cuối của cụm nguyên âm.
      let target = [...nuclei].reverse().find(i => 'êơôâăư'.includes(vowelInfo(word[i]).base));
      if (target === undefined) target = nuclei[nuclei.length-1];
      const info = vowelInfo(word[target]);
      const updated = setVowel(word[target],info.base,TONES[lowerKey]);
      return text.slice(0,-word.length) + word.slice(0,target) + updated + word.slice(target+1);
    }
  }
  return text + key;
}
