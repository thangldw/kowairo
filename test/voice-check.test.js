import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { PASSAGES } from '../src/data/passages.js';
import { soundHow } from '../src/data/sound-how.js';
import { L1_ERRORS } from '../src/data/l1.js';
import { parseLexicon } from '../src/g2p/index.js';
import { scoreEnglish } from '../src/phoneme/english.js';
import { isKana, scoreJapanese } from '../src/phoneme/japanese.js';
import { kanaToPhonemes } from '../src/phoneme/kana.js';
import { scoreMandarin } from '../src/phoneme/mandarin.js';
import { parsePinyin } from '../src/phoneme/pinyin.js';
import { MOUTH } from '../src/ui/mouth.js';
import { cutPoints, FRAME, judgeVoice, passageTarget, runLong, typicalError } from '../src/voice-check.js';

const LANGS = ['en', 'ja', 'zh'];
const PAD = 0.2;
const SCORE = { en: scoreEnglish, ja: scoreJapanese, zh: scoreMandarin };

// The symbols a perfect reader of the passage makes, in order, with the unit each belongs to.
function symbolsOf(lang, target) {
  if (lang === 'en') return target.map((p, unit) => ({ p, unit }));
  if (lang === 'ja') return kanaToPhonemes(target).map((x) => ({ p: x.p, unit: x.m }));
  return parsePinyin(target.map((t) => t.numbered).join(' ')).flatMap((s, unit) => [...(s.initial ? [{ p: s.initial, unit, part: 'i' }] : []), { p: `${s.final}${s.tone}`, unit, part: 'f' }]);
}
// A stand-in for the model: every sample carries the id of the symbol being said, so running it on
// pieces of a "recording" shows whether cutting and joining keeps every frame in place.
function reading(lang, change = (x) => x, { gapAfter = null } = {}) {
  const { target, wordOf } = passageTarget(lang, PASSAGES[lang]);
  const said = symbolsOf(lang, target).map(change).filter(Boolean);
  const vocab = ['<blank>', ...new Set([...symbolsOf(lang, target).map((s) => s.p), ...said.map((s) => s.p), 'XX', 'eng1', 'a1'])];
  const ids = [];
  said.forEach((s, i) => {
    // Japanese morae are equally long, however many sounds they hold.
    const len = lang === 'ja' ? Math.round(10 / said.filter((o) => o.unit === s.unit).length) : 5;
    ids.push(...Array(len - 2).fill(vocab.indexOf(s.p)), 0, 0);
    if (s.unit !== said[i + 1]?.unit && (wordOf[s.unit] !== wordOf[s.unit + 1]) && gapAfter?.(wordOf[s.unit])) ids.push(...Array(40).fill(0));
  });
  const x = new Float32Array(ids.length * FRAME);
  ids.forEach((id, f) => x.fill(id / 1000, f * FRAME, (f + 1) * FRAME));
  const runs = [], pad = Math.round((PAD * 16000) / FRAME);
  const engine = { vocab, async run(piece) {
    runs.push(piece.length);
    const frames = Math.ceil(piece.length / FRAME) + 2 * pad - 1, V = vocab.length, logp = new Float32Array(frames * V).fill(Math.log(0.05 / V));
    for (let t = 0; t < frames; t++) { const i = (t - pad) * FRAME; logp[t * V + (i >= 0 && i < piece.length ? Math.round(piece[i] * 1000) : 0)] = Math.log(0.95); }
    return { logp, frames, vocabSize: V };
  } };
  return { x, engine, runs, target };
}
async function check(lang, change, opts) {
  const r = reading(lang, change, opts), o = await runLong(r.engine, r.x, PAD);
  return { ...r, out: judgeVoice(lang, SCORE[lang](o.logp, o.frames, o.vocabSize, r.engine.vocab, r.target), PASSAGES[lang]) };
}

test('passages: readings are well formed and cover the sounds Vietnamese speakers miss', () => {
  const lexicon = parseLexicon(readFileSync(new URL('../data/en-lexicon.txt', import.meta.url), 'utf8'));
  const WEAK = new Set(['last', 'friends', 'a', 'just', 'and', 'for', 'next']); // said weakly, or with a dropped stop
  for (const s of PASSAGES.en) for (const [t, said] of s.words) {
    const w = t.toLowerCase().replace(/"/g, '');
    if (!WEAK.has(w)) assert.equal(said, lexicon.get(w), t);
  }
  for (const s of PASSAGES.ja) for (const [t, said] of s.words) assert.ok(isKana(said), t);
  for (const s of PASSAGES.zh) for (const [t, said] of s.words) assert.equal(said.split(' ').length, [...t].length, t);
  assert.ok(parsePinyin(passageTarget('zh', PASSAGES.zh).target.map((x) => x.numbered).join(' ')).every((s) => !s.error));
  const has = { en: (k) => passageTarget('en', PASSAGES.en).target.includes(k), zh: (k) => parsePinyin(passageTarget('zh', PASSAGES.zh).target.map((x) => x.numbered).join(' ')).some((s) => [`i:${s.initial}`, `f:${s.final}`, `t:${s.tone}`].includes(k)) };
  for (const lang of ['en', 'zh']) for (const e of L1_ERRORS.vi[lang]) assert.ok(has[lang](e.key), `${lang} ${e.key}`);
  for (const lang of LANGS) assert.ok(PASSAGES[lang].every((s) => s.vi));
});

test('voice check: a perfect reading scores 100, cut into pieces or not', async () => {
  for (const lang of LANGS) {
    const { out, runs, x } = await check(lang);
    assert.ok(runs.length >= 2 && Math.max(...runs) <= 10 * 16000 + FRAME, `${lang}: pieces ${runs}`);
    assert.equal(runs.reduce((a, b) => a + b, 0), x.length);
    assert.equal(out.score, 100, lang);
    assert.deepEqual([out.sounds, out.typical], [[], 0]);
    assert.ok(out.words.every(Boolean));
  }
});

test('voice check: names the sounds that were said differently, the usual ones first', async () => {
  const en = (await check('en', (s) => (s.p === 'θ' ? { ...s, p: 't' } : s.p === 'aʊ' ? { ...s, p: 'æ' } : s))).out;
  assert.ok(en.score < 100 && en.score > 90);
  assert.deepEqual(en.sounds.map((s) => [s.key, s.wrong, s.n, s.typical]), [['θ', 4, 4, true], ['aʊ', 1, 1, false]]);
  assert.deepEqual([en.sounds[0].heard, en.sounds[0].words], [['t'], ['Thursday', 'three', 'think', 'month']]);
  assert.equal(en.typical, 0.8);
  assert.deepEqual(PASSAGES.en.flatMap((s) => s.words).filter((_, i) => !en.words[i]).map((w) => w[0]), ['Thursday', 'three', 'about', 'think', 'month']);

  const zh = (await check('zh', (s) => (s.p === 'zh' ? { ...s, p: 'XX' } : s.part === 'f' && s.p.endsWith('1') && s.p.startsWith('ian') ? { ...s, p: 'eng1' } : s))).out;
  assert.equal(zh.sounds[0].key, 'i:zh');
  assert.ok(zh.sounds.some((s) => s.key === 'f:ian' && s.heard.includes('eng')));
  // The tone of a final that was heard as another sound is not counted either way.
  assert.equal(zh.total, zh.results.length);

  const ja = (await check('ja', (s) => (s.p === 'ts' ? { ...s, p: 'ch' } : s))).out;
  assert.equal(ja.sounds[0].key, 'つ');
  assert.ok(ja.sounds[0].typical);
  // A Japanese entry stands for its consonant; the length sounds stand only for themselves.
  for (const [key, entry] of [['ず', 'ざ'], ['じ', 'ざ'], ['ぞ', 'ざ'], ['ゆ', 'や'], ['しょ', 'し'], ['ー', 'ー'], ['っ', 'っ'], ['か', undefined], ['た', undefined]]) assert.equal(typicalError('vi', 'ja', key)?.key, entry, key);
});

test('voice check: pauses between words do not make a Japanese mora too long', async () => {
  const { out } = await check('ja', undefined, { gapAfter: (w) => w % 4 === 3 });
  assert.equal(out.score, 100);
});

test('voice check: refuses takes that are not a reading of the passage', async () => {
  for (const lang of LANGS) {
    const units = passageTarget(lang, PASSAGES[lang]).wordOf.length;
    assert.equal((await check(lang, (s) => ({ ...s, p: 'XX' }))).out.problem, 'mismatch', lang);
    assert.equal((await check(lang, (s) => (s.unit > units * 0.3 && s.unit < units * 0.55 ? { ...s, p: 'XX' } : s))).out.problem, 'skipped', lang);
  }
  assert.equal(judgeVoice('en', null, PASSAGES.en).problem, 'short');
});

test('long recordings are cut in quiet places, on frame boundaries', () => {
  const x = new Float32Array(16000 * 27).map((_, i) => (Math.floor(i / 16000) % 7 === 6 ? 0 : Math.sin(i / 9) * 0.3));
  const cuts = cutPoints(x);
  let from = 0;
  for (const c of [...cuts, x.length]) { assert.ok(c - from <= 160000 + FRAME); from = c; }
  for (const c of cuts) { assert.equal(c % FRAME, 0); assert.equal(Math.floor(c / 16000) % 7, 6, `cut at ${c / 16000}s is inside speech`); }
  assert.deepEqual(cutPoints(new Float32Array(16000 * 9)), []);
});

test('every sound of the passages has advice, and a diagram that exists', async () => {
  for (const lang of LANGS) for (const { key } of (await check(lang)).out.results) {
    const { how, mouth } = soundHow(lang, key);
    assert.ok(how, `${lang} ${key}`);
    if (mouth) assert.ok(MOUTH[mouth], `${lang} ${key}: ${mouth}`);
  }
});

test('readings are kept per language, one a day', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const { getReadings, saveReading, getVoiceChecks, saveVoiceCheck } = await import('../src/store.js');
  for (let i = 1; i <= 14; i++) saveReading('en', { day: `2027-01-${String(i).padStart(2, '0')}`, score: 60 + i });
  saveReading('en', { day: '2027-01-14', score: 90 });
  assert.equal(getReadings('en').length, 12);
  assert.deepEqual(getReadings('en').at(-1), { day: '2027-01-14', score: 90 });
  assert.deepEqual(getReadings('ja'), []);
  // A reading is not a voice check, and the other way round.
  assert.deepEqual(getVoiceChecks('en'), []);
  saveVoiceCheck('en', { day: '2027-01-14', levels: { ear: 2 } });
  assert.equal(getVoiceChecks('en').length, 1);
  assert.equal(getReadings('en').length, 12);
  // A check made while both were kept in one list survives a reading on the same day.
  mem.set('kowairo.progress.v1', JSON.stringify({ voice: { ja: [{ day: '2027-01-14', levels: { ear: 1 } }] } }));
  saveReading('ja', { day: '2027-01-14', score: 70 });
  assert.equal(getVoiceChecks('ja')[0].levels.ear, 1);
  assert.equal(getReadings('ja').length, 1);
});
