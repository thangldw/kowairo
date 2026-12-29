// Per-language drivers. Each one turns a lesson item into the closed set of prosodic patterns
// it could be confused with, and into the target contour for any of those patterns.
// Contour shapes are textbook citation forms, not fitted to data.

import { isHeavyTail, splitMorae } from '../lang/kana.js';

// ---------- Japanese: Tokyo pitch accent ----------

const JA_H = 2.5, JA_L = -2.5, JA_DECLINE = 0.2;

export function jaLevels(morae, accent) {
  return morae.map((_, i) => {
    if (accent === 0) return i === 0 ? 'L' : 'H';
    if (accent === 1) return i === 0 ? 'H' : 'L';
    return i === 0 ? 'L' : i < accent ? 'H' : 'L';
  });
}

export const ja = {
  code: 'ja',
  ttsLang: 'ja-JP',
  unitSec: 0.19,
  smoothing: 0.6,
  energyWeight: 0,
  wordMorae: (item) => splitMorae(item.kana),
  allMorae: (item) => [...splitMorae(item.kana), ...splitMorae(item.particle || '')],
  expectedId: (item) => String(item.accent),
  candidateIds(item) {
    const m = this.wordMorae(item);
    // Without a following particle, odaka (accent on the last mora) sounds identical to heiban.
    const max = item.particle ? m.length : m.length - 1;
    const ids = [];
    for (let k = 0; k <= max; k++) if (k === 0 || !isHeavyTail(m, k - 1)) ids.push(String(k));
    return ids;
  },
  units(item, id) {
    const morae = this.allMorae(item);
    const levels = jaLevels(morae, Number(id));
    return morae.map((label, i) => {
      let st = levels[i] === 'H' ? JA_H : JA_L;
      if (i === 0 && levels[0] === 'L' && isHeavyTail(morae, 1)) st = 0;
      st -= JA_DECLINE * i;
      return { label, dur: 1, pts: [[0, st], [1, st]] };
    });
  },
  patternName(item, id) {
    const k = Number(id), n = this.wordMorae(item).length;
    const name = k === 0 ? '平板型' : k === 1 ? '頭高型' : k === n ? '尾高型' : '中高型';
    return `${name} [${k}]`;
  },
  feedback(item, expId, detId) {
    const m = this.wordMorae(item), e = Number(expId), d = Number(detId);
    if (e === 0) {
      const keep = item.particle ? `, kể cả trợ từ 「${item.particle}」` : '';
      return `Bạn hạ giọng sau 「${m[d - 1]}」. Từ này không hạ giọng: lên cao từ mora thứ hai và giữ đến hết${keep}.`;
    }
    if (d === 0) return `Chưa nghe thấy chỗ hạ giọng. Cần hạ giọng ngay sau 「${m[e - 1]}」.`;
    return `Bạn hạ giọng sau 「${m[d - 1]}」, cần hạ ngay sau 「${m[e - 1]}」.`;
  },
  // Which skill a take exercises and whether it was right; feeds the weakness profile.
  skillResults(item, expId, detId) {
    const k = Number(expId), n = this.wordMorae(item).length;
    const [key, label] = k === 0 ? ['heiban', '平板型: không hạ giọng'] : k === 1 ? ['atamadaka', '頭高型: hạ sau mora đầu']
      : k === n ? ['odaka', '尾高型: hạ sau mora cuối'] : ['nakadaka', '中高型: hạ ở giữa từ'];
    return [{ key, label, ok: expId === detId }];
  },
  unitStates(item, expId, detId) {
    const all = this.allMorae(item);
    const want = jaLevels(all, Number(expId)), said = jaLevels(all, Number(detId));
    const name = { H: 'cao', L: 'thấp' };
    return all.map((label, i) => ({ label, ok: want[i] === said[i], want: name[want[i]], said: name[said[i]] }));
  },
  // Concrete steps to get from what was said to what is needed.
  fix(item, expId) {
    const all = this.allMorae(item), e = Number(expId);
    if (e === 0) {
      return [
        `Đọc 「${all[0]}」 thấp, rồi nâng giọng lên ở 「${all[1]}」.`,
        'Từ đó giữ nguyên độ cao như đang ngân một nốt nhạc, không thả giọng xuống ở cuối.',
        'Đọc thật chậm một lần, tay đưa ngang theo giọng để giữ cho nó không rơi.',
      ];
    }
    const high = all.slice(0, e).join(''), low = all.slice(e).join('');
    const steps = [low
      ? `Đọc 「${high}」 ở trên cao, rồi bước hẳn xuống một bậc khi sang 「${low}」.`
      : `Đọc 「${high}」 ở trên cao và dừng ở đó.`];
    if (e > 1) steps.push(`Mora đầu 「${all[0]}」 hơi thấp; từ mora thứ hai giọng lên cao và giữ đến hết mora thứ ${e} 「${all[e - 1]}」.`);
    steps.push('Phóng đại lên: nói cao hơn và thấp hơn hẳn bình thường, tay gật xuống đúng chỗ hạ giọng. Khi đã đúng thì thu nhỏ lại.');
    return steps;
  },
};

// ---------- Mandarin: lexical tones on Chao's five-level scale ----------

const ZH_ST_PER_LEVEL = 2.4;
const lv = (pts) => pts.map(([f, l]) => [f, (l - 3) * ZH_ST_PER_LEVEL]);
const NEUTRAL_AFTER = {
  1: [[0, 3], [1, 2.2]],
  2: [[0, 3.4], [1, 2.6]],
  3: [[0, 3.4], [1, 3.8]],
  4: [[0, 1.6], [1, 1]],
};

export function zhToneUnit(tone, prev, isFinal) {
  switch (tone) {
    case 1: return { dur: 1, pts: lv([[0, 5], [1, 5]]) };
    case 2: return { dur: 1, pts: lv([[0, 3], [0.35, 3.1], [1, 5]]) };
    // Before another syllable the third tone stays low (half third tone).
    case 3: return isFinal
      ? { dur: 1.15, pts: lv([[0, 2.6], [0.45, 1], [1, 3.2]]) }
      : { dur: 1, pts: lv([[0, 2.6], [0.5, 1], [1, 1.3]]) };
    case 4: return { dur: 1, pts: lv([[0, 5], [1, 1.2]]) };
    default: return { dur: 0.6, pts: lv(NEUTRAL_AFTER[prev] || NEUTRAL_AFTER[1]) };
  }
}

const ZH_HINT = {
  1: 'cao và bằng',
  2: 'đi lên',
  3: 'xuống thấp',
  4: 'rơi mạnh từ cao xuống',
};

const ZH_FIX = {
  0: () => 'đọc ngắn và nhẹ, buông giọng ngay, không kéo dài và không nhấn.',
  1: () => 'lên thẳng mức cao nhất của giọng và giữ đều như ngân một nốt nhạc, không để rơi ở cuối.',
  2: () => 'bắt đầu ở mức giữa rồi đi lên, như khi hỏi lại "hả?".',
  3: (last) => (last
    ? 'hạ xuống mức thấp nhất của giọng, giữ ở đó, cuối cùng mới hơi nhấc lên.'
    : 'hạ xuống mức thấp nhất của giọng và giữ thấp, không nhấc lên lại.'),
  4: () => 'bắt đầu thật cao rồi rơi mạnh và nhanh, như ra lệnh "Đi!". Đừng bắt đầu từ thấp như thanh huyền.',
};

export const zh = {
  code: 'zh',
  ttsLang: 'zh-CN',
  unitSec: 0.4,
  smoothing: 0.15,
  energyWeight: 0,
  expectedId: (item) => item.tones.join(''),
  candidateIds(item) {
    // The neutral tone is lexical, so it stays fixed; every full tone can be any of the four.
    let ids = [''];
    for (const t of item.tones) {
      const opts = t === 0 ? ['0'] : ['1', '2', '3', '4'];
      ids = ids.flatMap((p) => opts.map((o) => p + o));
    }
    return ids;
  },
  units(item, id) {
    const tones = id.split('').map(Number);
    return tones.map((t, i) => ({
      label: item.py[i],
      ...zhToneUnit(t, tones[i - 1], i === tones.length - 1),
    }));
  },
  patternName: (item, id) => `thanh ${id.split('').join('-')}`,
  feedback(item, expId, detId) {
    const chars = [...item.hanzi];
    const parts = [];
    for (let i = 0; i < expId.length; i++) {
      if (expId[i] === detId[i]) continue;
      parts.push(`「${chars[i]}」 nghe giống thanh ${detId[i]}, cần thanh ${expId[i]} (${ZH_HINT[expId[i]]})`);
    }
    return parts.join('; ') + '.';
  },
  skillResults(item, expId, detId) {
    return [...expId].map((t, i) => ({ key: `t${t}`, label: `Thanh ${t}`, ok: t === detId[i] })).filter((r) => r.key !== 't0');
  },
  unitStates(item, expId, detId) {
    const name = (t) => (t === '0' ? 'thanh nhẹ' : `thanh ${t}`);
    return [...item.hanzi].map((label, i) => ({ label, sub: item.py[i], ok: expId[i] === detId[i], want: name(expId[i]), said: name(detId[i]) }));
  },
  fix(item, expId, detId) {
    const chars = [...item.hanzi];
    const steps = [];
    for (let i = 0; i < expId.length; i++) {
      if (expId[i] === detId[i]) continue;
      const last = i === expId.length - 1;
      steps.push(`「${chars[i]}」 (${item.py[i]}): ${ZH_FIX[expId[i]](last)}`);
    }
    steps.push(expId.length > 1
      ? 'Đọc riêng từng âm tiết thật chậm cho đúng, sau đó ghép lại mà không đổi hướng đi của từng thanh.'
      : 'Phóng đại lên: đi cao hơn và thấp hơn hẳn bình thường, tay vẽ theo hướng của thanh. Khi đã đúng thì thu nhỏ lại.');
    return steps;
  },
};

// ---------- English: lexical stress in citation form ----------

export const en = {
  code: 'en',
  ttsLang: 'en-US',
  unitSec: 0.3,
  smoothing: 0.3,
  energyWeight: 0.125, // 2 dB of loudness counts like 1 st of pitch
  expectedId: (item) => String(item.stress),
  candidateIds: (item) => item.syllables.map((_, i) => String(i)),
  units(item, id) {
    const s = Number(id), n = item.syllables.length;
    return item.syllables.map((label, i) => {
      if (i < s) return { label, dur: 0.8, pts: [[0, 0], [1, 0.5]], en: -4 };
      if (i === s) {
        // A stressed final syllable carries both the peak and the fall.
        return i === n - 1
          ? { label, dur: 1.5, pts: [[0, 2.5], [0.3, 4], [1, -3.5]], en: 0 }
          : { label, dur: 1.3, pts: [[0, 2.5], [0.5, 4], [1, 3]], en: 0 };
      }
      return { label, dur: 0.8, pts: i === s + 1 ? [[0, -1], [1, -3]] : [[0, -3], [1, -3.5]], en: -8 };
    });
  },
  patternName: (item, id) =>
    item.syllables.map((syl, i) => (i === Number(id) ? syl.toUpperCase() : syl.toLowerCase())).join('·'),
  feedback(item, expId, detId) {
    const s = item.syllables;
    return `Trọng âm đang rơi vào 「${s[Number(detId)]}」, cần nhấn vào 「${s[Number(expId)]}」: cao hơn, dài hơn và to hơn các âm tiết còn lại.`;
  },
  skillResults(item, expId, detId) {
    const s = Number(expId);
    const [key, label] = s === 0 ? ['s1', 'Nhấn âm tiết đầu'] : s === 1 ? ['s2', 'Nhấn âm tiết thứ hai'] : ['s3', 'Nhấn âm tiết thứ ba trở đi'];
    return [{ key, label, ok: expId === detId }];
  },
  unitStates(item, expId, detId) {
    const name = (on) => (on ? 'nhấn' : 'nhẹ');
    return item.syllables.map((label, i) => {
      const want = i === Number(expId), said = i === Number(detId);
      return { label, ok: want === said, want: name(want), said: name(said) };
    });
  },
  fix(item, expId) {
    const strong = item.syllables[Number(expId)];
    const weak = item.syllables.filter((_, i) => i !== Number(expId)).join(', ');
    return [
      `Kéo dài 「${strong}」 gấp đôi bình thường và nâng giọng lên ở đó.`,
      `Đọc ${weak} thật nhanh và nhẹ, nguyên âm gần như chữ "ơ".`,
      `Vỗ tay một cái đúng vào 「${strong}」 khi đọc. Khi đã đúng thì bỏ vỗ tay.`,
    ];
  },
};

export const DRIVERS = { ja, zh, en };
