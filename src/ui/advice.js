// Words for what the sentence scorer found. One thing at a time.
import { esc } from './notation.js';

export const AXIS_NAME = { intonation: 'Ngữ điệu câu', rhythm: 'Nhịp và ngắt', sounds: 'Từng âm', ear: 'Tai nghe' };
export const axisName = (axis, lang) => (axis === 'word' ? { ja: 'Cao độ từ', zh: 'Thanh điệu', en: 'Trọng âm từ' }[lang] : AXIS_NAME[axis]);
export const LEVEL_NAME = ['chưa đo', 'cần tập', 'đang lên', 'tốt'];

const bare = (s) => s.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '');
// -> [title, body] as HTML.
export function adviceText({ key, unit }, units, lang) {
  const w = unit === null || unit === undefined ? null : `<span lang="${lang}">“${esc(bare(units[unit][0]))}”</span>`;
  switch (key) {
    case 'good': return ['Lên xuống đúng chỗ', 'Giọng bạn bám được giai điệu của câu. Nói thêm một lần cho quen miệng, hoặc sang câu khác.'];
    case 'flat': return w ? [`Đẩy ${w} lên cao hơn`, `Giọng bạn đang đi ngang. Vút lên ở ${w} rồi thả xuống, hơi quá một chút cũng được.`]
      : ['Cho giọng lên xuống nhiều hơn', 'Giọng bạn đang đi ngang cả câu. Nghe lại mẫu, bắt chước chỗ cao nhất và chỗ thấp nhất.'];
    case 'up': return [`Lên cao hơn ở ${w}`, `Người mẫu nâng giọng ở ${w}, còn bạn đang để thấp.`];
    case 'down': return [`Hạ xuống ở ${w}`, `Người mẫu thả giọng thấp ở ${w}, còn bạn đang giữ cao.`];
    case 'pause': return ['Nói liền hơi hơn', 'Bạn dừng nhiều hơn người mẫu. Nói từng cụm một hơi, chỉ nghỉ ở chỗ người mẫu nghỉ.'];
    case 'slow': return ['Nhanh hơn một chút', 'Bạn nói chậm hơn mẫu khá nhiều. Nghe lại rồi nói cùng lúc với người mẫu một, hai lần.'];
    default: return ['Chưa so được từng chữ', 'App chưa khớp được câu bạn nói với câu mẫu. Nói lại đủ cả câu, rõ và gần micro hơn.'];
  }
}

// The same for one phrase of a sentence.
export function phraseText(advice, units, lang) {
  if (advice.key === 'good') return ['Cụm này được rồi', 'Giọng bạn đi cùng hướng với người mẫu.'];
  if (advice.key === 'unsure') return ['Chưa nhận ra cụm này', 'Nói đủ các chữ trên màn hình, liền một hơi. App nghe cụm ngắn đôi khi cũng sót, nên thấy ổn thì cứ sang cụm sau.'];
  if (advice.key === 'flat' && advice.unit === null) return ['Cho giọng lên xuống nhiều hơn', 'Cụm này bạn đang nói đều. Bắt chước chỗ cao nhất của người mẫu, hơi quá một chút cũng được.'];
  return adviceText(advice, units, lang);
}
