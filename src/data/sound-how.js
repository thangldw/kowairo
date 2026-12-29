// How to make one sound, for a sound key of src/scoring/sound-profile.js: { how, mouth }, `mouth`
// being a diagram of src/ui/mouth.js. English texts are shared with the practice labs.

import { kanaToPhonemes } from '../phoneme/kana.js';
import { HOW } from './lab/en.js';

// Symbols of the English model that the labs name differently, and the consonants they do not cover.
const EN_AS = { ɛ: 'e', ɔ: 'ɔː', ɐ: 'ə', ɚ: 'ɝː', ɜː: 'ɝː', ɛɹ: 'er', ɪɹ: 'ɪr', ɑːɹ: 'ɑːr', ɔːɹ: 'ɔːr', i: 'iː' };
const EN = {
  ɹ: ['Lưỡi rút về sau và nâng lên, đầu lưỡi không chạm vào đâu, môi hơi tròn.', 'bunched'],
  l: ['Đầu lưỡi chạm lợi trên và ở nguyên đó. Ở cuối từ (all, old) vẫn phải chạm, đừng đổi thành "n" hay "u".', 'alveolar'],
  n: ['Đầu lưỡi chạm lợi trên, hơi ra mũi.', 'alveolar'],
  m: ['Khép môi, hơi ra mũi.'],
  ŋ: ['Gốc lưỡi chạm ngạc mềm như "ng" tiếng Việt.', 'velar'],
  p: ['Khép môi rồi bật hơi mạnh; ở cuối từ vẫn phải khép môi hẳn.'],
  b: ['Khép môi, cổ họng rung; ở cuối từ đừng đổi thành "p".'],
  v: ['Răng trên chạm môi dưới, cổ họng rung.', 'lipTeeth'],
  w: ['Chu tròn môi rồi mở nhanh sang nguyên âm sau.', 'roundBack'],
  j: ['Mặt lưỡi nâng sát vòm cứng rồi trượt nhanh sang nguyên âm sau, không xát thành "d".', 'palatal'],
};

const JA_SPECIAL = {
  ー: ['Giữ nguyên nguyên âm thêm đúng một nhịp. Gõ tay theo mora để không cắt ngắn.'],
  っ: ['Vào sẵn khẩu hình của phụ âm sau, nín trọn một nhịp rồi mới bật ra.'],
  ん: ['Hơi ra mũi trọn một nhịp; khẩu hình theo âm đứng sau.'],
};
// By consonant symbol of the Japanese model; '' is a bare vowel.
const JA = {
  '': ['Nguyên âm ngắn, dứt khoát, đúng một nhịp; u không tròn môi.'],
  k: ['Gốc lưỡi chặn ở ngạc mềm rồi bật nhẹ, ít hơi.', 'velar'], g: ['Gốc lưỡi chặn ở ngạc mềm, cổ họng rung. Chặn hẳn hơi, không xát như "g" tiếng Việt.', 'velar'],
  s: ['Xì hơi qua đầu lưỡi và lợi, không rung.', 'alveolar'], sh: ['Mặt lưỡi nâng sát vòm cứng, xì nhẹ, môi không tròn.', 'palatal'],
  z: ['Đầu lưỡi chạm lợi thật nhanh rồi xì có rung, không đọc thành "gi".', 'alveolar'], j: ['Mặt lưỡi chạm vòm cứng rồi bật ra, cổ họng rung.', 'palatal'],
  t: ['Đầu lưỡi chạm lợi trên rồi bật nhẹ, ít hơi.', 'alveolar'], ts: ['Chặn hơi như "t" rồi xì "s" ngay trong một âm. Đừng bỏ phần chặn.', 'alveolar'],
  ch: ['Mặt lưỡi chặn ở vòm cứng rồi xì ra, môi không tròn.', 'palatal'], d: ['Đầu lưỡi chạm lợi trên, cổ họng rung.', 'alveolar'],
  n: ['Đầu lưỡi chạm lợi trên, hơi ra mũi.', 'alveolar'], h: ['Thở nhẹ ra, không gằn.'], f: ['Thổi hơi qua hai môi khép hờ, răng không chạm môi.', 'lipsNarrow'],
  b: ['Khép môi, cổ họng rung.'], p: ['Khép môi rồi bật nhẹ.'], m: ['Khép môi, hơi ra mũi.'],
  y: ['Mặt lưỡi nâng gần vòm cứng rồi trượt sang nguyên âm, không xát thành じゃ.', 'palatal'],
  r: ['Đầu lưỡi gõ nhẹ một lần vào lợi rồi buông ngay.', 'tap'], w: ['Môi hơi chụm rồi mở ra "a".'],
};

const ZH_TONE = {
  1: ['Lên thẳng mức cao nhất và giữ bằng đến hết âm tiết.'], 2: ['Bắt đầu ở mức giữa rồi đi lên hẳn, đừng cắt ngắn như thanh sắc.'],
  3: ['Hạ xuống thấp nhất và giữ thấp; trước âm tiết khác không nhấc lên.'], 4: ['Bắt đầu thật cao rồi rơi mạnh và nhanh.'],
};
const RETRO = 'Đầu lưỡi cong lên phía sau lợi', FLAT = 'Đầu lưỡi thẳng, sát răng trên', FRONT = 'Đầu lưỡi tì răng dưới, mặt lưỡi nâng lên vòm cứng';
const ZH_INITIAL = {
  zh: [`${RETRO}, chặn rồi xì ra, không bật hơi.`, 'retroflex'], ch: [`${RETRO}, chặn rồi bật hơi mạnh.`, 'retroflex'], sh: [`${RETRO}, xì hơi, không chặn.`, 'retroflex'], r: [`${RETRO} như sh nhưng cổ họng rung.`, 'retroflex'],
  z: [`${FLAT}, chặn rồi xì ra, không bật hơi.`, 'alveolar'], c: [`${FLAT}, chặn rồi bật hơi mạnh.`, 'alveolar'], s: [`${FLAT}, xì hơi.`, 'alveolar'],
  j: [`${FRONT}, chặn rồi xì ra, không bật hơi.`, 'palatal'], q: [`${FRONT}, chặn rồi bật hơi mạnh.`, 'palatal'], x: [`${FRONT}, xì hơi, môi kéo ngang.`, 'palatal'],
  b: ['Khép môi rồi buông, không rung cổ họng và không bật hơi.'], p: ['Khép môi rồi bật hơi mạnh.'], m: ['Khép môi, hơi ra mũi.'], f: ['Răng trên chạm môi dưới, thổi hơi.', 'lipTeeth'],
  d: ['Đầu lưỡi chạm lợi rồi buông, không rung và không bật hơi.', 'alveolar'], t: ['Đầu lưỡi chạm lợi rồi bật hơi mạnh.', 'alveolar'], n: ['Đầu lưỡi chạm lợi, hơi ra mũi.', 'alveolar'], l: ['Đầu lưỡi chạm lợi, hơi ra hai bên.', 'alveolar'],
  g: ['Gốc lưỡi chặn ở ngạc mềm rồi buông, không bật hơi.', 'velar'], k: ['Gốc lưỡi chặn ở ngạc mềm rồi bật hơi mạnh.', 'velar'], h: ['Xát hơi ở ngạc mềm, mạnh hơn "h" tiếng Việt.', 'velar'], w: ['Tròn môi rồi mở nhanh sang nguyên âm sau.', 'roundBack'],
};
// Finals, first match wins. ü is written u: by the model; after j q x y a plain u is ü as well, but
// there the initial is part of the word and the learner sees the pinyin.
const ZH_FINAL = [
  [/^yu|u:/, 'Đặt lưỡi như "i", giữ nguyên rồi tròn môi.', 'roundFront'],
  [/ng$/, 'Kết thúc bằng gốc lưỡi nâng lên, đầu lưỡi nằm dưới, miệng không ngậm.', 'velar'],
  [/^(ian|yan)$/, 'Đọc gần "iên", kết thúc bằng đầu lưỡi chạm lợi.', 'alveolar'],
  [/n$/, 'Kết thúc bằng đầu lưỡi chạm lợi trên.', 'alveolar'],
  [/^(iu|you)$/, 'Lướt qua "ô" ở giữa: i-ô-u.'], [/^ui$/, 'Lướt qua "ê" ở giữa: u-ê-i.'],
  [/^e$/, 'Như "ơ" nhưng lưỡi lùi và cao hơn, môi không tròn.', 'backSpread'],
  [/^i$/, 'Sau zh ch sh r và z c s: giữ nguyên lưỡi của phụ âm rồi rung cổ họng. Sau âm khác: "i" kéo khoé môi.'],
];

export function soundHow(lang, key) {
  let hit;
  if (lang === 'en') hit = EN[key] || HOW[`/${EN_AS[key] || key}/`];
  else if (lang === 'ja') {
    const p = JA_SPECIAL[key] ? null : kanaToPhonemes(key);
    hit = JA_SPECIAL[key] || JA[p.length > 1 ? p[0].p.replace(/^([kgnhbpmr])y$/, '$1') : ''];
  } else {
    const [part, v] = key.split(':', 1).concat(key.slice(2));
    if (part === 't') hit = ZH_TONE[v];
    else if (part === 'i') hit = ZH_INITIAL[v];
    else { const f = ZH_FINAL.find(([re]) => re.test(v)); hit = f ? [f[1], f[2]] : ['Đọc đủ mọi nguyên âm trong vần, đừng cắt ngắn.']; }
  }
  return { how: hit?.[0] || '', mouth: hit?.[1] || null };
}
