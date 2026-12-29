// The 30-second voice check: read a passage once, see how much of it the phoneme model hears as
// intended and which sounds give the accent away. Pure functions; the screen is
// src/ui/voice-screen.js, the passages are in src/data/passages.js.

import { kanaToPhonemes } from './phoneme/kana.js';
import { markedToNumbered } from './phoneme/pinyin.js';
import { soundResults } from './scoring/sound-profile.js';
import { L1_ERRORS } from './data/l1.js';

// What a word asks for: phonemes (en), spoken kana (ja) or [{ shown, numbered }] (zh).
export function wordTarget(lang, said) {
  if (lang === 'en') return said.split(' ');
  if (lang === 'ja') return said.replace(/は$/, 'わ').replace(/へ$/, 'え');
  return said.split(' ').map((shown) => ({ shown, numbered: markedToNumbered(shown) }));
}
// How many scored units (phonemes, morae, syllables) a word has.
const unitsIn = (lang, target) => (lang === 'ja' ? new Set(kanaToPhonemes(target).map((p) => p.m)).size : target.length);

// The passage as one scoring target, and for every scored unit the word it belongs to.
export function passageTarget(lang, passage) {
  const targets = passage.flatMap((s) => s.words.map((w) => wordTarget(lang, w[1])));
  return {
    target: lang === 'ja' ? targets.join('') : targets.flat(),
    wordOf: targets.flatMap((t, w) => Array(unitsIn(lang, t)).fill(w)),
  };
}

// The entry of L1_ERRORS that covers a sound, or undefined. Japanese entries name one kana and stand
// for its consonant: ざ also covers じ, ず and ぞ, や covers ゆ and よ.
const consonant = (key) => (/^[ーっん]$/.test(key) ? key : kanaToPhonemes(key)[0]?.p.replace(/^j$/, 'z'));
export const typicalError = (l1, lang, key) => (L1_ERRORS[l1]?.[lang] || []).find((e) => e.key === key || (lang === 'ja' && consonant(e.key) === consonant(key)));

const unitsOf = (lang, scored) => (lang === 'ja' ? scored.morae : lang === 'en' ? scored.sounds : scored.syllables);
const wrap = (lang, unit) => (lang === 'ja' ? { morae: [unit] } : lang === 'en' ? { sounds: [unit] } : { syllables: [unit] });
// What was heard instead of the part of `unit` that `key` names, or null when nothing clear was.
function heardFor(lang, unit, key) {
  if (lang !== 'zh') return unit.verdict === 'wrong' ? unit.heard : null;
  const part = { i: 'initial', f: 'final', t: 'tone' }[key[0]], h = unit.heard?.[part];
  return h ? (part === 'tone' ? `thanh ${h === 5 ? 'nhẹ' : h}` : String(h).replace(/[1-5]$/, '').replace('u:', 'ü')) : null;
}

// Below this share of right sounds the take is taken for something other than the passage.
const MIN_SHARE = 0.35;
// A stretch this long (as a share of the passage) with nothing right means words were skipped.
const MAX_GAP = 0.1;
const SHOWN = 5;

// scored: output of scoreEnglish, scoreJapanese or scoreMandarin on the whole passage.
// Returns { problem } when the take is not a reading of the passage, otherwise
// { score, right, total, results, words: [bool per word], sounds: [{ key, wrong, n, typical, heard, timing, words }], typical }.
export function judgeVoice(lang, scored, passage, l1 = 'vi') {
  const { wordOf } = passageTarget(lang, passage), units = scored && unitsOf(lang, scored);
  if (!units || units.length !== wordOf.length) return { problem: 'short' };
  const texts = passage.flatMap((s) => s.words.map((w) => w[0].replace(/^["'“]+/, '')));
  const results = [], words = texts.map(() => true), by = new Map();
  let gap = 0, longest = 0;
  units.forEach((unit, k) => {
    const w = wordOf[k];
    // A pause after a word makes its last mora look long; that is phrasing, not a sound held too long.
    const u = lang === 'ja' && unit.verdict === 'long' && wordOf[k + 1] !== w ? { ...unit, verdict: 'ok' } : unit;
    // A syllable whose final was heard as another sound has no tone to judge.
    const rows = soundResults(lang, wrap(lang, u)).filter((r) => !(lang === 'zh' && u.final === 'wrong' && r.key[0] === 't'));
    results.push(...rows);
    gap = rows.some((r) => r.ok && !r.key.startsWith('t:')) ? 0 : gap + 1;
    longest = Math.max(longest, gap);
    for (const r of rows) {
      const s = by.get(r.key) || { key: r.key, wrong: 0, n: 0, typical: !!typicalError(l1, lang, r.key), heard: [], timing: null, words: [] };
      by.set(r.key, s);
      s.n++;
      if (r.ok) continue;
      s.wrong++; words[w] = false;
      if (u.verdict === 'short' || u.verdict === 'long') s.timing = u.verdict;
      const h = heardFor(lang, u, r.key);
      if (h && !s.heard.includes(h)) s.heard.push(h);
      if (!s.words.includes(texts[w])) s.words.push(texts[w]);
    }
  });
  const right = results.filter((r) => r.ok).length, total = results.length;
  if (right / total < MIN_SHARE) return { problem: 'mismatch' };
  if (longest >= MAX_GAP * units.length) return { problem: 'skipped' };
  // Often wrong first; between equals, the ones speakers of this first language usually miss.
  const weight = (s) => s.wrong / (s.n + 1) + (s.typical ? 0.1 : 0);
  const missed = [...by.values()].filter((s) => s.wrong).sort((a, b) => weight(b) - weight(a) || b.wrong - a.wrong);
  const wrongAll = missed.reduce((a, s) => a + s.wrong, 0), wrongTypical = missed.filter((s) => s.typical).reduce((a, s) => a + s.wrong, 0);
  return { score: Math.round((100 * right) / total), right, total, results, words, sounds: missed.slice(0, SHOWN), more: Math.max(0, missed.length - SHOWN), typical: wrongAll ? wrongTypical / wrongAll : 0 };
}

// ---------- long recordings ----------

export const FRAME = 320; // samples per model frame at 16 kHz
// Where to cut a long recording: pieces of at most maxSec, each cut in the quietest place of its
// second half. The model's memory grows with the square of the length, which matters on a phone.
export function cutPoints(x, sr = 16000, maxSec = 10) {
  const win = Math.round(0.02 * sr), n = Math.floor(x.length / win), e = new Float64Array(n + 1);
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * win; i < (f + 1) * win; i++) s += x[i] * x[i]; e[f + 1] = e[f] + s; }
  const max = Math.round((maxSec * sr) / win), half = 5, cuts = [];
  for (let at = 0; n - at > max;) {
    let best = at + max, low = Infinity;
    for (let f = at + (max >> 1); f <= at + max - half; f++) { const s = e[Math.min(n, f + half)] - e[f - half]; if (s < low) { low = s; best = f; } }
    cuts.push(Math.round((best * win) / FRAME) * FRAME);
    at = best;
  }
  return cuts;
}

// Runs the model piece by piece and joins the frames, so that the whole passage can be aligned at
// once. Every piece is padded by the engine; those frames are cut off again (all but the tail).
export async function runLong(engine, x, padSec, onPiece) {
  const ends = [...cutPoints(x), x.length], pad = Math.round((padSec * 16000) / FRAME), parts = [];
  let from = 0, frames = 0, vocabSize = 0;
  for (const [i, end] of ends.entries()) {
    onPiece?.(i, ends.length);
    const o = await engine.run(x.slice(from, end)), last = i === ends.length - 1;
    vocabSize = o.vocabSize;
    const n = last ? Math.max(0, o.frames - pad) : Math.min((end - from) / FRAME, o.frames - pad);
    parts.push(o.logp.subarray(pad * vocabSize, (pad + n) * vocabSize));
    frames += n;
    from = end;
  }
  const logp = new Float32Array(frames * vocabSize);
  let at = 0;
  for (const p of parts) { logp.set(p, at); at += p.length; }
  return { logp, frames, vocabSize };
}
