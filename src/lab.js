// Questions for the practice labs. Pure functions: the data comes from src/data/lab/, the screen is
// src/ui/lab-screen.js. Everything here is answered by tapping, so it needs no microphone; words
// that were missed are handed on to speaking practice.
//
// Question kinds:
//   oddSound - four words, one whose marked letters are read differently
//   read     - one word: how are the marked letters read?
//   tap      - one word: which syllable is stressed / after which mora does the pitch drop / which tone is spoken
//   pattern  - one word: which drawn pattern is right?
//   oddBeat  - four words of equal length, one with a different pattern

import { splitMorae } from './lang/kana.js';
import { markedToNumbered } from './phoneme/pinyin.js';
import { DRIVERS } from './scoring/langs.js';
import { EN_PRON } from './data/lab/en-pron.js';

export const ROUND = 10;

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const pick = (list, rand) => list[Math.floor(rand() * list.length)];

export const wordsOf = (group) => (group.readings ? group.readings.flatMap((r) => r.words.map((w) => ({ ...w, label: r.label, group }))) : group.items);

// Words of equal length can be compared: syllables (en, zh) or morae with the particle (ja).
export const lengthOf = (lang, item) => (lang === 'en' ? item.syllables.length : lang === 'zh' ? item.tones.length : splitMorae(item.kana + (item.particle || '')).length);
const patternOf = (lang, item) => DRIVERS[lang].expectedId(item);
const headOf = (item) => item.word || item.k || item.hanzi;

// ---------- one question of each kind (null when the group cannot make it) ----------

function oddSound(lang, group, rand) {
  const base = group.readings.filter((r) => r.words.length >= 3);
  if (!base.length) return null;
  const same = pick(base, rand), others = group.readings.filter((r) => r !== same);
  if (!others.length) return null;
  const odd = pick(others, rand);
  const words = [...shuffle(same.words, rand).slice(0, 3).map((w) => ({ ...w, label: same.label, group })), { ...pick(odd.words, rand), label: odd.label, group }];
  if (new Set(words.map((w) => w.show)).size < 4) return null;
  const options = shuffle(words, rand);
  return { kind: 'oddSound', options, answer: options.findIndex((w) => w.label === odd.label), key: options.map((w) => w.show).sort().join() };
}

function read(lang, group, rand) {
  if (group.readings.length < 2) return null;
  const r = pick(group.readings, rand), word = { ...pick(r.words, rand), label: r.label, group };
  // Up to four choices, in the group's own order so they are easy to scan.
  const others = shuffle(group.readings.filter((x) => x !== r), rand).slice(0, 3);
  const options = group.readings.filter((x) => x === r || others.includes(x)).map((x) => x.label);
  return { kind: 'read', word, options, answer: options.indexOf(r.label), key: word.show };
}

function tap(lang, group, rand) {
  const item = pick(group.items, rand);
  if (lang === 'zh') {
    const at = group.at === undefined ? Math.floor(rand() * item.tones.length) : group.at;
    return { kind: 'tap', item, at, options: ['1', '2', '3', '4', '0'], answer: ['1', '2', '3', '4', '0'].indexOf(String(item.tones[at])), key: item.id };
  }
  const options = lang === 'en' ? item.syllables.map((_, i) => String(i))
    : [...splitMorae(item.kana).slice(0, item.particle ? undefined : -1).map((_, i) => String(i + 1)), '0'];
  return { kind: 'tap', item, options, answer: options.indexOf(patternOf(lang, item)), key: item.id };
}

function pattern(lang, group, rand) {
  const item = pick(group.items, rand), right = patternOf(lang, item);
  const distance = (id) => (lang === 'zh' ? [...id].filter((c, i) => c !== right[i]).length : Math.abs(id - right));
  // Two third tones in a row are never spoken (the first becomes a second tone), so they are not offered.
  const others = DRIVERS[lang].candidateIds(item).filter((id) => id !== right && !(lang === 'zh' && id.includes('33')))
    .map((id) => ({ id, d: distance(id) + rand() })).sort((a, b) => a.d - b.d).slice(0, lang === 'en' ? 3 : 2).map((x) => x.id);
  if (!others.length) return null;
  const options = lang === 'zh' ? shuffle([right, ...others], rand) : [right, ...others].sort((a, b) => a - b);
  return { kind: 'pattern', item, options, answer: options.indexOf(right), key: item.id };
}

// Three words with one pattern and one with another; at least one of them comes from `group`.
function oddBeat(lang, group, rand, pool) {
  const usable = (it) => lang !== 'en' || !it.set; // spelled alike, stressed two ways: no single right answer
  const own = shuffle(group.items.filter(usable), rand);
  const all = pool.filter(usable);
  for (const it of own.slice(0, 6)) {
    const len = lengthOf(lang, it), pat = patternOf(lang, it);
    const peers = shuffle(all.filter((x) => lengthOf(lang, x) === len && headOf(x) !== headOf(it)), rand);
    const same = peers.filter((x) => patternOf(lang, x) === pat);
    // This word is the odd one if some other pattern has three words; otherwise one of the three alike.
    const asOdd = () => {
      const byPattern = new Map();
      for (const x of peers) if (patternOf(lang, x) !== pat) byPattern.set(patternOf(lang, x), [...(byPattern.get(patternOf(lang, x)) || []), x]);
      const sets = [...byPattern.values()].filter((l) => new Set(l.map(headOf)).size >= 3);
      return sets.length ? { odd: it, three: uniqueByHead(pick(sets, rand)).slice(0, 3) } : null;
    };
    const asSame = () => {
      const odd = peers.find((x) => patternOf(lang, x) !== pat), two = uniqueByHead(same).slice(0, 2);
      return odd && two.length === 2 ? { odd, three: [it, ...two] } : null;
    };
    const made = rand() < 0.5 ? asOdd() || asSame() : asSame() || asOdd();
    if (!made) continue;
    const options = shuffle([made.odd, ...made.three], rand);
    return { kind: 'oddBeat', options, answer: options.indexOf(made.odd), key: options.map((x) => x.id).sort().join() };
  }
  return null;
}
const uniqueByHead = (list) => list.filter((x, i) => list.findIndex((y) => headOf(y) === headOf(x)) === i);

const KINDS = { sound: [oddSound, read], beat: [tap, pattern, oddBeat] };

// ---------- rounds ----------

// How much a group should come up: groups never tried and groups often missed come first.
export function groupWeight(stat) {
  if (!stat?.[1]) return 2;
  return 0.5 + 3 * (1 - stat[0] / stat[1]);
}

// A round of questions over the given groups. stats: { groupId: [right, total] }.
export function buildRound(lang, which, lab, groups, stats = {}, size = ROUND, rand = Math.random) {
  const pool = which === 'beat' ? lab.groups.flatMap((g) => g.items) : null;
  const out = [], used = new Set(), times = new Map();
  for (let guard = 0; out.length < size && guard < size * 30; guard++) {
    // Weighted draw; a group already drawn this round counts for less each time.
    const w = groups.map((g) => groupWeight(stats[g.id]) / (1 + 2 * (times.get(g) || 0)));
    let x = rand() * w.reduce((a, b) => a + b, 0), gi = 0;
    while (gi < groups.length - 1 && (x -= w[gi]) > 0) gi++;
    const group = groups[gi], kinds = KINDS[which].filter((k) => !(group.skip || []).includes(k.name));
    const q = pick(kinds, rand)(lang, group, rand, pool);
    if (!q || q.answer < 0 || used.has(q.kind + q.key)) continue;
    used.add(q.kind + q.key);
    times.set(group, (times.get(group) || 0) + 1);
    out.push({ ...q, group });
  }
  return out;
}

// Right answers and totals per group, halved past 20 so that old mistakes fade.
export function addStat(stat, ok) {
  let [r, n] = stat || [0, 0];
  if (n >= 20) { r /= 2; n /= 2; }
  return [r + (ok ? 1 : 0), n + 1];
}
export const isSteady = (stat) => !!stat && stat[1] >= 5 && stat[0] / stat[1] >= 0.8;

// ---------- from lab words to speaking practice ----------

// A key that survives edits of the lists. Beat words have one id across the whole lab; a sound word
// is tied to its group, because "cat" is a word for both a and c.
export const wordKey = (which, group, w) => (which === 'sound' ? `sound/${group.id}/${w.show}` : `beat/${w.id}`);

// The word a question was about: the one asked, or for "odd one out" the odd one.
export const wordOf = (q) => q.word || q.item || q.options[q.answer];

const withPhones = (key) => (EN_PRON[key]?.[1] ? { custom: { phones: EN_PRON[key][1].split(' ') } } : {});

// The practice item (src/data/make.js shapes) for a key, or null when the word is no longer listed.
export function practiceItem(lang, lab, key) {
  const [which, ...rest] = key.split('/');
  if (which === 'beat') {
    const id = rest.join('/'), it = lab?.beat.groups.flatMap((g) => g.items).find((x) => x.id === id);
    return it ? { ...it, set: undefined, lab: true, ...(lang === 'en' ? withPhones(it.id.slice(2)) : {}) } : null;
  }
  const [gid, show] = rest, group = lab?.sound.groups.find((g) => g.id === gid);
  const r = group?.readings.find((x) => x.words.some((w) => w.show === show));
  if (!r) return null;
  const w = r.words.find((x) => x.show === show);
  const base = { id: `S:${gid}:${show}`, kind: 'listen', vi: w.vi, note: r.how, mouth: r.mouth, lab: true };
  if (lang === 'en') return { ...base, text: show, reading: EN_PRON[show]?.[0] || '', ...withPhones(show) };
  // One of the two forms is the reading: the marked one, unless the group marks the characters.
  const [text, reading] = group.hide ? [show, w.other] : [w.other || show, show];
  if (lang === 'zh') { const py = reading.split(' '); return { ...base, text, reading, py, tones: py.map((s) => Number(markedToNumbered(s).slice(-1)) % 5) }; }
  // は and へ as particles are written one way and said another.
  return { ...base, text, reading, ...(['wa', 'e'].includes(r.label) ? { custom: { kana: reading.slice(0, w.from) + (r.label === 'wa' ? 'わ' : 'え') + reading.slice(w.to) } } : {}) };
}

const VOWEL = /[aeiouæɑɒɔəɚɛɜɪʊʌᵻɐ]/, SCHWA = /^(ə|ɚ|ɐ)/;
// How to say an English word with the right stress. Only the syllables that really hold /ə/ are to be
// slurred: the first syllable of "unique" is weak but keeps its vowel.
export function stressHow(item) {
  const vowels = (EN_PRON[item.id.slice(2)]?.[1] || '').split(' ').filter((p) => VOWEL.test(p));
  const weak = item.syllables.map((s, i) => ({ s: `「${s}」`, i })).filter((x) => x.i !== item.stress);
  const schwa = weak.filter((x) => SCHWA.test(vowels[x.i])).map((x) => x.s), full = weak.filter((x) => !SCHWA.test(vowels[x.i])).map((x) => x.s);
  return [`Kéo dài 「${item.syllables[item.stress]}」 gấp đôi, đọc to và cao hơn.`,
    schwa.length ? `Đọc lướt ${schwa.join(', ')}, nguyên âm chỉ còn /ə/.` : '',
    full.length ? `${full.join(', ')} ngắn và nhẹ hơn nhưng giữ nguyên âm.` : ''].filter(Boolean).join(' ');
}
