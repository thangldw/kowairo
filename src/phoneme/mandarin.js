// Mandarin per-syllable scoring from the pinyin-with-tone model: initial, final and tone.

import { scorePhonemes, toneVerdict, verdict } from './align.js';
import { CALIB } from './calib.js';
import { acceptedTones, markedToNumbered, parsePinyin, splitPinyin } from './pinyin.js';

// What the learner is asked to say: [{ shown, numbered }] per syllable, or null if unknown.
// Items carry spoken tones (`tones`, 0 = neutral) next to marked pinyin (`py`); sentences without
// them are split from their reading.
export function spokenPinyin(item) {
  if (item.custom?.pinyin) return item.custom.pinyin.map((n) => ({ shown: n, numbered: n }));
  const marked = item.py || (item.reading ? splitPinyin(item.reading) : null);
  if (!marked?.length) return null;
  const out = marked.map((shown, k) => {
    const n = markedToNumbered(shown);
    return n && { shown, numbered: item.tones ? `${n.slice(0, -1)}${item.tones[k] || 5}` : n };
  });
  return out.every(Boolean) ? out : null;
}

// -n against -ng is the contrast learners most often miss. For "en" the per-sound threshold alone
// caught 74% of -eng said instead (native speakers); asking whether -eng outweighs -en catches 85%
// while flagging 1% of natives (tools/zh-pairs.py). "an", "ang" and "in" gained nothing from it.
const PAIR_TAU = { en: { vs: 'eng', tau: 0.5 } };

// Returns null when a syllable is not in the model's inventory or the take is too short.
// Per syllable: verdict (the worst of the three) and notes naming what was heard instead.
export function scoreMandarin(logp, frames, vocabSize, vocab, target) {
  const idOf = new Map(vocab.map((t, i) => [t, i])), calib = CALIB.zh;
  const syl = parsePinyin(target.map((t) => t.numbered).join(' ')), sets = [], rows = [];
  for (let k = 0; k < syl.length; k++) {
    const s = syl[k];
    // Erhua ("nǎr"): the model has no r-coloured finals, so the syllable is scored without the r.
    if (!s.error && s.final !== 'er' && s.final.endsWith('r') && [1, 2, 3, 4, 5].some((t) => idOf.has(`${s.final.slice(0, -1)}${t}`))) s.final = s.final.slice(0, -1);
    const tones = s.error ? [] : [1, 2, 3, 4, 5].filter((t) => idOf.has(`${s.final}${t}`));
    if (!tones.length || (s.initial && !idOf.has(s.initial))) return null;
    const row = { s, tones, accepted: acceptedTones(syl, k), shown: target[k].shown };
    if (s.initial) { row.ini = sets.length; sets.push([idOf.get(s.initial)]); }
    row.fin = sets.length; sets.push(tones.map((t) => idOf.get(`${s.final}${t}`)));
    rows.push(row);
  }
  const r = scorePhonemes(logp, frames, vocabSize, sets);
  if (!r) return null;
  const thr = (key) => calib.segments[key]?.threshold ?? calib.defaultThreshold;
  const syllables = rows.map((row) => {
    const notes = [];
    const part = (label, v, heard) => { if (v === 'wrong') notes.push(`${label} nghe giống ${heard}`); else if (v === 'unclear') notes.push(`${label} không rõ`); return v; };
    const ini = row.ini === undefined ? 'ok' : part('âm đầu', verdict(r[row.ini], thr(row.s.initial), calib.win), vocab[r[row.ini].heard]);
    let finV = verdict(r[row.fin], thr(row.s.final), calib.win), finHeard = vocab[r[row.fin].heard];
    const pair = PAIR_TAU[row.s.final];
    if (pair && finV !== 'wrong') {
      const other = [1, 2, 3, 4, 5].reduce((a, t) => a + (idOf.has(`${pair.vs}${t}`) ? r[row.fin].all[idOf.get(`${pair.vs}${t}`)] : 0), 0);
      if (other / (r[row.fin].score + other + 1e-9) > pair.tau) { finV = 'wrong'; finHeard = pair.vs; }
    }
    const fin = part('vần', finV, finHeard);
    const shares = Object.fromEntries(row.tones.map((t, i) => [t, r[row.fin].parts[i] / (r[row.fin].score + 1e-9)]));
    // A final the model never saw with this tone (some neutral tones) cannot be judged for tone.
    const tv = !row.accepted.some((t) => row.tones.includes(t)) ? { verdict: 'ok' } : fin === 'wrong' ? { verdict: 'ok' } : toneVerdict(shares, row.accepted, calib.toneOk, calib.toneWin);
    if (tv.verdict === 'wrong') notes.push(`nghe ra thanh ${tv.heard === 5 ? 'nhẹ' : tv.heard}`); else if (tv.verdict === 'unclear') notes.push('thanh không rõ');
    const all = [ini, fin, tv.verdict];
    const toneHeard = Number(Object.keys(shares).sort((x, y) => shares[y] - shares[x])[0]);
    return { shown: row.shown, parts: { initial: row.s.initial || null, final: row.s.final, tone: row.s.tone }, initial: ini, final: fin, tone: tv.verdict, heardTone: tv.heard ?? null, toneHeard, verdict: all.includes('wrong') ? 'wrong' : all.includes('unclear') ? 'unclear' : 'ok', notes };
  });
  return { syllables, ok: syllables.every((x) => x.verdict === 'ok') };
}
