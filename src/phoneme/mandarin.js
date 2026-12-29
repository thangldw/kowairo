// Mandarin per-syllable scoring from the pinyin-with-tone model: initial, final and tone.

import { scorePhonemes, toneVerdict, verdict } from './align.js';
import { CALIB } from './calib.js';
import { l1Of, zhFix, zhNote } from '../data/l1.js';
import { L1_PAIRS } from '../data/l1-pairs.js';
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

// Share of `vs` in the probability of `target` and `vs` together, over one aligned segment.
const share = (a, b) => b / (a + b + 1e-9);

// Returns null when a syllable is not in the model's inventory or the take is too short.
// Per syllable: verdict (the worst of the three), notes naming what was heard instead (in the
// learner's first language, opts.l1) and a tip for the confusions in src/data/l1.js.
// opts.pairs replaces the first language's extra checks (L1_PAIRS); opts.probs keeps each
// syllable's segment probabilities (for tools/zh-train/l1/).
export function scoreMandarin(logp, frames, vocabSize, vocab, target, opts = {}) {
  const l1 = l1Of(opts.l1), pairs = opts.pairs ?? L1_PAIRS[l1] ?? [];
  const idOf = new Map(vocab.map((t, i) => [t, i])), calib = CALIB.zh;
  const sumFinal = (all, fin) => [1, 2, 3, 4, 5].reduce((a, t) => a + (idOf.has(`${fin}${t}`) ? all[idOf.get(`${fin}${t}`)] : 0), 0);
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
    const notes = [], tips = [], heard = {};
    const rule = (p) => pairs.filter((x) => x.part === p);
    const part = (key, v, h, tgt) => {
      if (v === 'wrong') {
        heard[key] = h; notes.push(zhNote(l1, key, h));
        const tip = zhFix(l1, key, tgt, typeof h === 'string' ? h.replace(/[1-5]$/, '') : h);
        if (tip && !tips.includes(tip)) tips.push(tip);
      } else if (v === 'unclear') notes.push(zhNote(l1, key, null));
      return v;
    };
    let iniV = 'ok', iniHeard = null;
    if (row.ini !== undefined) {
      const seg = r[row.ini];
      iniV = verdict(seg, thr(row.s.initial), calib.win); iniHeard = vocab[seg.heard];
      for (const p of rule('initial')) {
        if (iniV === 'wrong' || p.target !== row.s.initial || !idOf.has(p.vs)) continue;
        if (share(seg.score, seg.all[idOf.get(p.vs)]) > p.tau) { iniV = 'wrong'; iniHeard = p.vs; }
      }
    }
    const ini = row.ini === undefined ? 'ok' : part('initial', iniV, iniHeard, row.s.initial);
    let finV = verdict(r[row.fin], thr(row.s.final), calib.win), finHeard = vocab[r[row.fin].heard];
    for (const p of [PAIR_TAU[row.s.final] && { target: row.s.final, ...PAIR_TAU[row.s.final] }, ...rule('final')]) {
      // A rule on "an" also covers "yan" (the y-syllables are single symbols in the model).
      const vs = !p ? null : p.target === row.s.final ? p.vs : `y${p.target}` === row.s.final ? `y${p.vs}` : null;
      if (!vs || finV === 'wrong') continue;
      if (share(r[row.fin].score, sumFinal(r[row.fin].all, vs)) > p.tau) { finV = 'wrong'; finHeard = vs; }
    }
    const fin = part('final', finV, finHeard, row.s.final);
    const shares = Object.fromEntries(row.tones.map((t, i) => [t, r[row.fin].parts[i] / (r[row.fin].score + 1e-9)]));
    // A final the model never saw with this tone (some neutral tones) cannot be judged for tone.
    let tv = !row.accepted.some((t) => row.tones.includes(t)) ? { verdict: 'ok' } : fin === 'wrong' ? { verdict: 'ok' } : toneVerdict(shares, row.accepted, calib.toneOk, calib.toneWin);
    if (tv.verdict !== 'wrong' && fin !== 'wrong' && row.accepted.length === 1) {
      for (const p of rule('tone')) {
        if (p.target !== row.accepted[0] || !(p.vs in shares)) continue;
        if (share(shares[p.target] || 0, shares[p.vs]) > p.tau) { tv = { verdict: 'wrong', heard: p.vs }; break; }
      }
    }
    part('tone', tv.verdict, tv.heard, row.accepted[0]);
    const all = [ini, fin, tv.verdict];
    const toneHeard = Number(Object.keys(shares).sort((x, y) => shares[y] - shares[x])[0]);
    const out = { shown: row.shown, parts: { initial: row.s.initial || null, final: row.s.final, tone: row.s.tone }, initial: ini, final: fin, tone: tv.verdict, heardTone: tv.heard ?? null, toneHeard, heard, verdict: all.includes('wrong') ? 'wrong' : all.includes('unclear') ? 'unclear' : 'ok', notes, tips };
    if (opts.probs) out.probs = { ini: row.ini === undefined ? null : r[row.ini].all, fin: r[row.fin].all, shares };
    return out;
  });
  return { syllables, ok: syllables.every((x) => x.verdict === 'ok') };
}
