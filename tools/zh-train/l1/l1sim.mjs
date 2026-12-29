// Simulated learner errors by first language, on native Mandarin (FLEURS), with the app's own scorer.
//
// A learner asked for X who says Y is imitated by a native syllable where Y was said, scored against
// a target with X in its place (only where the result is a syllable that occurs in the corpus). For
// each confusion in confusions.json this measures how often the app calls that part wrong
// ("caught"), wrong or unclear, and whether the note names Y ("named"); and, on natives saying X,
// how often the app flags X. It then tries one extra check per confusion, "wrong when Y takes more
// than tau of P(X) + P(Y)", with tau set on dev natives (99th percentile, at least TAU_MIN), keeps
// it when it catches at least GAIN more on dev at no more than MAX_FLAG extra native flags, and
// reports everything on test.
//
// usage: node l1sim.mjs <dev labels.json> <dev lp dir> <test labels.json> <test lp dir> <vocab.json> <confusions.json> <out dir>
//   labels: tools/zh-train/l2/fleurs.py labels; lp dirs: float16 log-probabilities (infer.py).
// Writes <out>/l1sim.json, <out>/l1sim.md and <out>/l1-pairs.json (the checks that passed the bar,
// per L1; the app would need them added to scoreMandarin, and none passed on 2026-12-29).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parsePinyin } from '../../../src/phoneme/pinyin.js';
import { scoreMandarin } from '../../../src/phoneme/mandarin.js';

const TAU_MIN = 0.25, GAIN = 0.1, MAX_FLAG = 0.01, CAP = Number(process.env.CAP || 400);
const [devLab, devLp, testLab, testLp, vocabPath, confPath, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const vj = JSON.parse(readFileSync(vocabPath, 'utf8'));
const vocab = []; for (const [t, i] of Object.entries(vj)) vocab[i] = t;
const idOf = new Map(vocab.map((t, i) => [t, i]));
const conf = JSON.parse(readFileSync(confPath, 'utf8'));
const L1 = Object.keys(conf).filter((k) => !k.startsWith('_'));
const keyOf = ([part, x, y]) => `${part}:${x}>${y}`;
const CONF = new Map(L1.flatMap((l) => conf[l].map((c) => [keyOf(c), c])));

// .npy (float16, C order, 2-D) to a Float32Array (as in ../l2/score.mjs).
function readNpy(path) {
  const b = readFileSync(path), hlen = b.readUInt16LE(8), header = b.toString('latin1', 10, 10 + hlen);
  if (!header.includes("'<f2'") || header.includes('True')) throw new Error(`${path}: expected little-endian float16, C order`);
  const [rows, cols] = header.match(/\((\d+),\s*(\d+)\)/).slice(1).map(Number);
  const u = new Uint16Array(b.buffer.slice(b.byteOffset + 10 + hlen, b.byteOffset + 10 + hlen + rows * cols * 2));
  const f = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) {
    const h = u[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    f[i] = e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + m / 1024);
  }
  return [f, rows, cols];
}

const splits = { dev: [JSON.parse(readFileSync(devLab, 'utf8')), devLp], test: [JSON.parse(readFileSync(testLab, 'utf8')), testLp] };
// Syllables (initial + final, no tone) that occur anywhere: a substitution must make one of these.
const VALID = new Set(Object.values(splits).flatMap(([lab]) => Object.values(lab).flatMap((u) => parsePinyin(u.pinyin.join(' ')).map((s) => `${s.initial || ''}${s.final}`))));
const yFinal = (f, x) => (f === x ? x : f === `y${x}` ? f : null); // "an" also covers "yan"
const strip = (h) => (typeof h === 'string' ? h.replace(/[1-5]$/, '') : h);
const share = (a, b) => b / (a + b + 1e-9);
const sumFinal = (all, fin) => [1, 2, 3, 4, 5].reduce((a, t) => a + (idOf.has(`${fin}${t}`) ? all[idOf.get(`${fin}${t}`)] : 0), 0);

// Share of Y against X in one scored syllable (null where the syllable has no such slot).
function ratio(part, x, y, syl, s) {
  if (part === 'initial') return syl.probs.ini && idOf.has(y) ? share(syl.probs.ini[idOf.get(x)], syl.probs.ini[idOf.get(y)]) : null;
  if (part === 'final') { const p = s.final === x ? '' : 'y'; return share(sumFinal(syl.probs.fin, p + x), sumFinal(syl.probs.fin, p + y)); }
  return y in syl.probs.shares ? share(syl.probs.shares[x] || 0, syl.probs.shares[y]) : null;
}

// Where syllable k said y (natives: as labelled) and can be asked for x instead: the new pinyin.
function substitute(py, syls, k, [part, x, y]) {
  const s = syls[k];
  if (s.error) return null;
  if (part === 'tone') {
    if (s.tone !== y || x === y || !idOf.has(`${s.final}${x}`)) return null;
    const prev = syls[k - 1]?.tone, next = syls[k + 1]?.tone;
    if ([x, y].includes(3) && (prev === 3 || next === 3)) return null; // third-tone sandhi: leave alone
    return py.map((p, i) => (i === k ? p.replace(/[1-5]$/, String(x)) : p));
  }
  let ini = s.initial || '', fin = s.final;
  if (part === 'initial') { if (ini !== y) return null; ini = x; }
  else { const f = yFinal(fin, y); if (!f) return null; fin = f === y ? x : `y${x}`; }
  if (!VALID.has(`${ini}${fin}`) || (ini && !idOf.has(ini)) || !idOf.has(`${fin}${s.tone}`)) return null;
  return py.map((p, i) => (i === k ? `${ini}${fin.replace('u:', 'v')}${s.tone}` : p)); // ü is typed v in pinyin
}

const res = {}; // split -> key -> { nat: [{v, r}], sim: [{v, named, r}] }
for (const [split, [labels, lpDir]] of Object.entries(splits)) {
  const R = res[split] = Object.fromEntries([...CONF.keys()].map((k) => [k, { nat: [], sim: [] }]));
  let n = 0;
  for (const [key, u] of Object.entries(labels)) {
    if (!existsSync(`${lpDir}/${key}.npy`)) continue;
    const [logp, frames, V] = readNpy(`${lpDir}/${key}.npy`);
    const tgt = (py) => py.map((p) => ({ shown: p, numbered: p }));
    const base = scoreMandarin(logp, frames, V, vocab, tgt(u.pinyin), { probs: true });
    if (!base) continue;
    const syls = parsePinyin(u.pinyin.join(' '));
    if (syls.length !== base.syllables.length) continue;
    n++;
    for (const [ck, c] of CONF) {
      const [part, x, y] = c;
      for (let k = 0; k < syls.length; k++) {
        const s = syls[k], b = base.syllables[k];
        // Natives saying x where x is asked for.
        const hasX = part === 'tone' ? s.tone === x && b.parts.tone === x && !(x === 3 && syls[k + 1]?.tone === 3)
          : part === 'initial' ? s.initial === x : !!yFinal(s.final, x);
        if (hasX) { const r = ratio(part, x, y, b, s); if (r !== null) R[ck].nat.push({ v: b[part], r }); }
        if (R[ck].sim.length >= CAP) continue;
        const py = substitute(u.pinyin, syls, k, c);
        if (!py) continue;
        const sub = scoreMandarin(logp, frames, V, vocab, tgt(py), { probs: true });
        if (!sub) continue;
        const ss = parsePinyin(py[k])[0], sy = sub.syllables[k], r = ratio(part, x, y, sy, ss);
        if (r === null) continue;
        const named = part === 'tone' ? sy.heard.tone === y : part === 'initial' ? sy.heard.initial === y : [y, `y${y}`].includes(strip(sy.heard.final));
        R[ck].sim.push({ v: sy[part], named, r });
      }
    }
    if (n % 100 === 0) console.log(split, n, 'clips', new Date().toISOString());
  }
  console.log(split, n, 'clips scored');
}

const q = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
function stats({ nat, sim }, tau) {
  const fire = (o) => tau !== null && o.v !== 'wrong' && o.r > tau;
  const m = (xs, f) => (xs.length ? xs.filter(f).length / xs.length : null);
  return {
    sim: sim.length, natives: nat.length,
    caught: m(sim, (o) => o.v === 'wrong'), caughtAny: m(sim, (o) => o.v !== 'ok'), named: m(sim, (o) => o.v === 'wrong' && o.named),
    nativeFlagged: m(nat, (o) => o.v === 'wrong'), nativeFlaggedAny: m(nat, (o) => o.v !== 'ok'),
    withRule: tau === null ? null : { caught: m(sim, (o) => o.v === 'wrong' || fire(o)), named: m(sim, (o) => (o.v === 'wrong' && o.named) || fire(o)), nativeFlagged: m(nat, (o) => o.v === 'wrong' || fire(o)) },
  };
}

const out = { tauMin: TAU_MIN, gain: GAIN, maxFlag: MAX_FLAG, cap: CAP, confusions: {}, l1: {} };
const pairs = Object.fromEntries(L1.map((l) => [l, []]));
for (const [ck, [part, x, y]] of CONF) {
  const dev = res.dev[ck], test = res.test[ck];
  const tau = dev.nat.length >= 20 ? Math.max(TAU_MIN, q(dev.nat.map((o) => o.r), 0.99)) : null;
  const d = stats(dev, tau), t = stats(test, tau);
  const enough = dev.sim.length >= 20 && test.sim.length >= 20;
  const keep = enough && tau !== null && tau < 0.95 && d.withRule.caught - d.caught >= GAIN && d.withRule.nativeFlagged - d.nativeFlagged <= MAX_FLAG;
  out.confusions[ck] = { part, target: x, said: y, tau: tau === null ? null : Number(tau.toFixed(3)), keep, enough, dev: d, test: t };
  for (const l of L1) if (keep && conf[l].some((c) => keyOf(c) === ck)) pairs[l].push({ part, target: x, vs: y, tau: Number(tau.toFixed(2)) });
}
for (const l of L1) {
  const rows = conf[l].map((c) => out.confusions[keyOf(c)]).filter((c) => c.enough);
  const mean = (f) => rows.reduce((a, c) => a + f(c), 0) / (rows.length || 1);
  out.l1[l] = {
    confusions: conf[l].length, measured: rows.length,
    caught: mean((c) => c.test.caught), caughtAny: mean((c) => c.test.caughtAny), named: mean((c) => c.test.named),
    caughtWithRules: mean((c) => (c.keep ? c.test.withRule.caught : c.test.caught)),
    nativeFlagged: mean((c) => c.test.nativeFlagged), nativeFlaggedWithRules: mean((c) => (c.keep ? c.test.withRule.nativeFlagged : c.test.nativeFlagged)),
  };
}
writeFileSync(`${outDir}/l1sim.json`, JSON.stringify(out, null, 1));
writeFileSync(`${outDir}/l1-pairs.json`, JSON.stringify(pairs, null, 1));

const pct = (v) => (v === null || v === undefined ? 'n/a' : `${(100 * v).toFixed(1)}%`);
const md = ['# Simulated learner errors by first language (FLEURS test natives, app scorer)', '',
  `A confusion "X>Y" is a learner asked for X who says Y. Up to ${CAP} simulated syllables per confusion and split. Extra check kept when it gains at least ${100 * GAIN} points on dev with at most ${100 * MAX_FLAG} point more native flags.`, '',
  '## Per first language (mean over measured confusions, test)', '',
  '| L1 | measured | caught (wrong) | wrong or unclear | named right | caught with kept checks | natives flagged | with kept checks |', '|---|---|---|---|---|---|---|---|',
  ...L1.map((l) => { const s = out.l1[l]; return `| ${l} | ${s.measured}/${s.confusions} | ${pct(s.caught)} | ${pct(s.caughtAny)} | ${pct(s.named)} | ${pct(s.caughtWithRules)} | ${pct(s.nativeFlagged)} | ${pct(s.nativeFlaggedWithRules)} |`; }), '',
  '## Per confusion (test; tau set on dev)', '',
  '| confusion | L1 | simulated | caught | wrong or unclear | named right | natives saying X flagged | tau | with check: caught | natives flagged | kept |', '|---|---|---|---|---|---|---|---|---|---|---|',
  ...Object.entries(out.confusions).map(([ck, c]) => `| ${ck} | ${L1.filter((l) => conf[l].some((x) => keyOf(x) === ck)).join(' ')} | ${c.test.sim} | ${pct(c.test.caught)} | ${pct(c.test.caughtAny)} | ${pct(c.test.named)} | ${pct(c.test.nativeFlagged)} (${c.test.natives}) | ${c.tau ?? 'n/a'} | ${pct(c.test.withRule?.caught)} | ${pct(c.test.withRule?.nativeFlagged)} | ${c.keep ? 'yes' : ''} |`)];
writeFileSync(`${outDir}/l1sim.md`, md.join('\n') + '\n');
console.log(md.join('\n'));
