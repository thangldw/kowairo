// Which sounds the learner gets wrong, from per-sound scoring over time. Keys are shared between
// what a take was scored on and what an item contains, so weak sounds can pick the next items.
//   ja: a mora in hiragana, or ー っ ん for the length-only morae
//   zh: i:<initial>, f:<final>, t:<tone 1-4>
//   en: an espeak phoneme

import { kanaToPhonemes, toHiragana } from '../phoneme/kana.js';
import { spokenKana } from '../phoneme/japanese.js';
import { spokenPinyin } from '../phoneme/mandarin.js';
import { parsePinyin } from '../phoneme/pinyin.js';
import { spokenPhones } from '../phoneme/english.js';

const SPECIAL = { long: 'ー', cl: 'っ', N: 'ん' };
const moraKey = (kana, kind) => SPECIAL[kind] || toHiragana(kana);

// Scorer output -> [{ key, ok }].
export function soundResults(lang, scored) {
  if (!scored) return [];
  if (lang === 'ja') return scored.morae.map((m) => ({ key: moraKey(m.kana, m.kind), ok: m.verdict === 'ok' }));
  if (lang === 'en') return scored.sounds.map((s) => ({ key: s.shown, ok: s.verdict === 'ok' }));
  return scored.syllables.flatMap((x) => [
    x.parts.initial ? { key: `i:${x.parts.initial}`, ok: x.initial === 'ok' } : null,
    { key: `f:${x.parts.final}`, ok: x.final === 'ok' },
    x.parts.tone >= 1 && x.parts.tone <= 4 ? { key: `t:${x.parts.tone}`, ok: x.tone === 'ok' } : null,
  ].filter(Boolean));
}

// The sound keys an item trains (empty when the item has no per-sound target).
export function soundKeysOf(lang, item) {
  if (lang === 'ja') {
    const kana = spokenKana(item);
    if (!kana) return [];
    const morae = new Map();
    for (const p of kanaToPhonemes(kana)) if (!morae.has(p.m)) morae.set(p.m, moraKey(p.kana, p.kind));
    return [...new Set(morae.values())];
  }
  if (lang === 'en') return [...new Set(spokenPhones(item) || [])];
  const t = spokenPinyin(item);
  if (!t) return [];
  const keys = [];
  for (const s of parsePinyin(t.map((x) => x.numbered).join(' '))) {
    if (s.error) continue;
    if (s.initial) keys.push(`i:${s.initial}`);
    keys.push(`f:${s.final}`);
    if (s.tone >= 1 && s.tone <= 4) keys.push(`t:${s.tone}`);
  }
  return [...new Set(keys)];
}

export function soundLabel(lang, key) {
  if (lang === 'zh') {
    const [k, v] = key.split(':');
    return k === 'i' ? `âm đầu ${v}` : k === 'f' ? `vần ${v}` : `thanh ${v}`;
  }
  if (lang === 'ja') return key === 'ー' ? 'trường âm ー' : key === 'っ' ? 'âm ngắt っ' : key === 'ん' ? 'âm mũi ん' : key;
  return `/${key}/`;
}

// tally: { key: { h: '1011…' } } (1 = right, most recent last). Weakest first, by the error rate
// over the recent window with one imagined right answer added, so a single miss does not top the list.
export function weakSounds(tally, { min = 6, max = 5, rate = 0.25 } = {}) {
  return Object.entries(tally)
    .map(([key, { h }]) => ({ key, n: h.length, wrong: [...h].filter((c) => c === '0').length }))
    .filter((s) => s.n >= min)
    .map((s) => ({ ...s, rate: s.wrong / (s.n + 1) }))
    .filter((s) => s.rate >= rate)
    .sort((a, b) => b.rate - a.rate || b.n - a.n)
    .slice(0, max);
}

export const HISTORY = 30; // outcomes kept per sound
export function addResults(tally, results) {
  const out = { ...tally };
  for (const r of results) out[r.key] = { h: ((out[r.key]?.h || '') + (r.ok ? '1' : '0')).slice(-HISTORY) };
  return out;
}

// One number for "how much of what I say does the model hear as intended": the share of right
// outcomes over every sound's recent history, 0-100. Needs MIN_INDEX outcomes to mean anything.
// It is this app's own index, not a standard scale.
export const MIN_INDEX = 40;
export function pronunciationIndex(tally) {
  let right = 0, n = 0;
  for (const { h } of Object.values(tally)) for (const c of h) { n++; if (c === '1') right++; }
  return n >= MIN_INDEX ? Math.round((100 * right) / n) : null;
}
