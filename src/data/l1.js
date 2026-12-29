// The learner's first language (L1): Vietnamese, Japanese or English. It picks the language of the
// Mandarin per-sound feedback and tips, and the list of sounds that speakers of that L1 tend to get
// wrong. The scoring itself is the same for every L1: tools/zh-train/l1/ found that extra per-L1
// checks catch no more of the typical confusions (README there). The rest of the interface is in
// Vietnamese.

import { VI_ERRORS } from './vi-errors.js';

export const L1S = { vi: 'Tiếng Việt', ja: '日本語', en: 'English' };
export const DEFAULT_L1 = 'vi';
export const l1Of = (x) => (Object.hasOwn(L1S, x) ? x : DEFAULT_L1);

// Per-syllable notes for Mandarin. part: initial | final | tone; heard: a model symbol or a tone (5 = neutral).
const NOTES = {
  vi: {
    initial: (h) => (h ? `âm đầu nghe giống ${h}` : 'âm đầu không rõ'),
    final: (h) => (h ? `vần nghe giống ${h}` : 'vần không rõ'),
    tone: (h) => (h ? `nghe ra thanh ${h === 5 ? 'nhẹ' : h}` : 'thanh không rõ'),
  },
  ja: {
    initial: (h) => (h ? `声母が ${h} に聞こえる` : '声母がはっきりしない'),
    final: (h) => (h ? `韻母が ${h} に聞こえる` : '韻母がはっきりしない'),
    tone: (h) => (h ? (h === 5 ? '軽声に聞こえる' : `第${h}声に聞こえる`) : '声調がはっきりしない'),
  },
  en: {
    initial: (h) => (h ? `initial sounds like ${h}` : 'initial unclear'),
    final: (h) => (h ? `final sounds like ${h}` : 'final unclear'),
    tone: (h) => (h ? (h === 5 ? 'heard neutral tone' : `heard tone ${h}`) : 'tone unclear'),
  },
};
export const zhNote = (l1, part, heard) => NOTES[l1Of(l1)][part](heard ?? null);

// How to fix the confusions listed in tools/zh-train/l1/confusions.json, keyed by the kind of
// contrast. Each says what to do, in the learner's L1.
const ASPIRATED = new Set(['p', 't', 'k', 'q', 'ch', 'c']);
const PAIR_OF = { p: 'b', t: 'd', k: 'g', q: 'j', ch: 'zh', c: 'z' };
const RETRO = new Set(['zh', 'ch', 'sh']), DENTAL = { zh: 'z', ch: 'c', sh: 's' }, PALATAL = { zh: 'j', ch: 'q', sh: 'x' };
const FIX = {
  vi: {
    't1>4': 'Thanh 1 cao và phẳng tới hết âm tiết, đừng hạ giọng ở cuối.',
    't4>1': 'Thanh 4 bắt đầu cao rồi rơi mạnh xuống thấp, dứt khoát.',
    't3>2': 'Thanh 3 giữ giọng thấp, đừng kéo lên cao như thanh 2.',
    't2>3': 'Thanh 2 đi lên đều từ giữa lên cao như dấu sắc, không chùng xuống trước.',
    '-n': 'Kết thúc -n bằng đầu lưỡi chạm lợi trên, như "an" tiếng Việt.',
    '-ng': 'Kết thúc -ng bằng cuống lưỡi nâng lên chạm vòm mềm, như "ang" tiếng Việt; đầu lưỡi để thấp.',
    'u:': 'ü: đặt lưỡi như khi nói "i" rồi chu tròn môi.',
    aspirated: (t) => `${t} bật hơi mạnh: để tay trước miệng phải thấy luồng hơi, như "th" tiếng Việt.`,
    'retro>dental': 'zh, ch, sh: cong đầu lưỡi lên phía sau lợi trên, không để đầu lưỡi sau răng.',
    'retro>palatal': 'zh, ch, sh dùng đầu lưỡi cong lên, không dùng mặt lưỡi như j, q, x.',
    'palatal>retro': 'j, q, x: đầu lưỡi tì răng cửa dưới, mặt lưỡi áp lên vòm cứng, môi dẹt như khi cười.',
    'x>s': 'x đọc bằng mặt lưỡi, đầu lưỡi tì răng dưới; không phải s.',
    'c>s': 'c là "ts" có bật hơi: chặn đầu lưỡi sau răng rồi bật ra, không xát nhẹ như s.',
    'c>k': 'c trong pinyin là "ts" bật hơi, không phải k.',
    'r>l': 'r: cong lưỡi như khi nói sh rồi rung thanh; đầu lưỡi không chạm lợi như l.',
  },
  ja: {
    't1>4': '第1声は高く平らなまま最後まで保ち、語尾を下げない。',
    't4>1': '第4声は高いところから一気に低く下げる。',
    't3>2': '第3声は低く抑えたまま。第2声のように上げない。',
    't2>3': '第2声は中くらいの高さからまっすぐ上げる。最初に下げない。',
    '-n': '-n は舌先を上の歯茎につけて終える（「あんない」の「ん」）。',
    '-ng': '-ng は舌の奥を上あごの奥につけて終え、舌先はどこにもつけない（「まんが」の「ん」）。',
    'u:': 'ü は「イ」の舌の形のまま唇を丸める。',
    aspirated: (t) => `${t} は有気音。口の前に手をかざし、強い息を感じるように出す。`,
    'retro>dental': 'zh・ch・sh は舌先を反らせて歯茎の後ろに近づける。舌先を歯の裏に置かない。',
    'retro>palatal': 'zh・ch・sh は舌先を反らせる。j・q・x のように舌の前面を上あごにつけない。',
    'palatal>retro': 'j・q・x は舌先を下の前歯の裏につけ、舌の前面を上あごに近づける。舌は反らさない。',
    'x>s': 'x は舌先を下の前歯につけ、舌の前面で出す「シ」に近い音。「ス」にしない。',
    'c>s': 'c は「ツ」に強い息を加えた音。「ス」にしない。',
    'c>k': 'ピンインの c は「ツ」＋強い息で、k ではない。',
    'r>l': 'r は sh の舌の形のまま声を出す。舌先を歯茎につけない（「ラ」にしない）。',
  },
  en: {
    't1>4': 'Keep tone 1 high and level to the very end; don\'t let it fall.',
    't4>1': 'Start tone 4 high and drop it sharply, like a firm "No!".',
    't3>2': 'Keep tone 3 low; don\'t let it rise like tone 2.',
    't2>3': 'Tone 2 rises steadily from mid to high, like a surprised "What?"; don\'t dip first.',
    '-n': 'End -n with the tongue tip on the ridge behind your upper teeth, as in "ban".',
    '-ng': 'End -ng with the back of the tongue raised, as in "song"; keep the tip down.',
    'u:': 'For ü, say "ee" and round your lips without moving your tongue.',
    aspirated: (t) => `${t} needs a strong puff of air; hold a hand in front of your mouth to feel it.`,
    'retro>dental': 'For zh, ch, sh curl the tongue tip up behind the gum ridge; don\'t keep it behind the teeth.',
    'retro>palatal': 'zh, ch, sh use a curled-up tongue tip, not the flat front of the tongue as in j, q, x.',
    'palatal>retro': 'For j, q, x put the tongue tip behind your lower front teeth and raise the front of the tongue; no curling.',
    'x>s': 'x is close to "sh" in "sheep" said with a smile, tongue tip down; not "s".',
    'c>s': 'c sounds like "ts" in "cats" with a puff of air; not "s".',
    'c>k': 'Pinyin c is "ts" plus air, as in "cats", never "k".',
    'r>l': 'r: shape the tongue as for sh and add voice; the tip doesn\'t touch the gum ridge as in l.',
  },
};

// The fix for a confusion (part, target symbol, heard symbol without its tone), or null.
export function zhFix(l1, part, target, heard) {
  const f = FIX[l1Of(l1)];
  if (part === 'tone') return f[`t${target}>${heard}`] || null;
  if (part === 'final') {
    const base = (s) => s.replace(/^y(?=[aeiou])/, '');
    const t = base(target), h = base(heard);
    if (/n$/.test(t) && h === `${t}g`) return f['-n'];
    if (/ng$/.test(t) && h === t.slice(0, -1)) return f['-ng'];
    if (t === 'u:' && h === 'u') return f['u:'];
    return null;
  }
  if (ASPIRATED.has(target) && PAIR_OF[target] === heard) return f.aspirated(target);
  if (RETRO.has(target) && DENTAL[target] === heard) return f['retro>dental'];
  if (RETRO.has(target) && PALATAL[target] === heard) return f['retro>palatal'];
  if (['j', 'q', 'x'].includes(target) && RETRO.has(heard) && PALATAL[heard] === target) return f['palatal>retro'];
  return f[`${target}>${heard}`] || null;
}

// Sounds that speakers of each L1 are widely reported to find hard in Mandarin, as sound keys (see
// scoring/sound-profile.js), with one line in that L1. From teaching literature and studies of
// learners' errors (sources in tools/zh-train/l1/README.md), not measured with this app.
export const L1_ERRORS = {
  vi: VI_ERRORS,
  ja: {
    zh: [
      { key: 'i:zh', why: 'そり舌音は日本語にないため、z（ツ・ズ）や j（チ）に近くなりやすい。' },
      { key: 'i:sh', why: 'sh は「シ」とも「ス」とも違うそり舌音。x や s と混ざりやすい。' },
      { key: 'i:r', why: 'ラ行で代用しがち。r はそり舌のまま声を出す音。' },
      { key: 'i:q', why: '日本語には有気・無気の区別がなく、q の息が弱いと j に聞こえる。' },
      { key: 'i:t', why: 't は強い息を伴う有気音。息が弱いと d に聞こえる。' },
      { key: 'f:ang', why: '日本語の「ん」は -n と -ng を区別しないため、an と ang が混ざりやすい。' },
      { key: 'f:eng', why: 'eng と en の区別。終わりの舌の位置（奥か舌先か）に注意。' },
      { key: 't:3', why: '第3声が第2声のように上がりやすい。特に2音節語の後ろの音節。' },
      { key: 't:2', why: '第2声と第3声は日本語話者が最も取り違えやすい組み合わせ。' },
    ],
  },
  en: {
    zh: [
      { key: 't:2', why: 'Tones 2 and 3 are the pair English speakers mix up most; tone 2 rises without a dip.' },
      { key: 't:3', why: 'In running speech tone 3 is mostly low; a big dip-and-rise can be heard as tone 2.' },
      { key: 't:4', why: 'Tones 1 and 4 are also easy to confuse: tone 4 falls all the way, tone 1 stays level.' },
      { key: 'i:x', why: 'x is neither English s nor sh: tongue tip down, front of the tongue raised.' },
      { key: 'i:q', why: 'q is not English ch or k: it is like j with a strong puff of air.' },
      { key: 'i:zh', why: 'zh is not English j: curl the tongue tip back. Pinyin j and zh are different sounds.' },
      { key: 'i:c', why: 'Pinyin c is "ts" plus a puff of air, as in "cats", never "k" or "s".' },
      { key: 'i:r', why: 'Mandarin r is nearer the s in "vision" with the tongue curled than English r.' },
    ],
  },
};

// The panel that lists those sounds, in the learner's L1.
export const L1_PANEL = {
  vi: { title: 'Âm người Việt hay sai', drill: 'Luyện', note: 'Danh sách theo tài liệu giảng dạy, không phải đo từ giọng bạn. Khi mục "Âm bạn hay sai" đã có dữ liệu thì ưu tiên mục đó.' },
  ja: { title: '日本語話者が間違えやすい音', drill: '練習', note: '教材や研究にもとづく一般的な傾向で、あなたの声を測ったものではありません。「Âm bạn hay sai」に記録がたまったら、そちらを優先してください。' },
  en: { title: 'Sounds English speakers often get wrong', drill: 'Practise', note: 'General tendencies from teaching materials and studies, not measured from your voice. Once "Âm bạn hay sai" has your own data, go by that.' },
};

// A Mandarin sound key ("i:zh", "f:ang", "t:3") named in the learner's L1.
export function zhSoundLabel(l1, key) {
  const [k, v] = key.split(':');
  const name = { vi: { i: `âm đầu ${v}`, f: `vần ${v}`, t: `thanh ${v}` }, ja: { i: `声母 ${v}`, f: `韻母 ${v}`, t: `第${v}声` }, en: { i: `initial ${v}`, f: `final ${v}`, t: `tone ${v}` } }[l1Of(l1)];
  return name[k] ?? key;
}
