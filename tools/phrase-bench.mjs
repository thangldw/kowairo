#!/usr/bin/env node
// Checks sentence practice on real voices: other natives reading the very sentences the app offers,
// judged phrase by phrase, then the same with their range cut to 35%, and against the wrong phrase.
// Also the shadowing score on whole sentences.
//   node tools/phrase-bench.mjs DIR     (DIR: FLEURS <config>.tsv and <config>/dev/*.wav)
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { MELODY } from '../src/data/melody.js';
import { phrasesOf } from '../src/data/phrases.js';
import { alignAudio } from '../src/dsp/align-audio.js';
import { advisePhrase, comparePhrase, compareSentence, moveScore, PHRASE } from '../src/scoring/intonation.js';

const CONFIG = { en: 'en_us', zh: 'cmn_hans_cn', ja: 'ja_jp' }, SR = 16000, MAX_SEC = 14;
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function wav(path) {
  const b = readFileSync(path);
  let o = 12, format = 1, bits = 16;
  while (b.toString('ascii', o, o + 4) !== 'data') {
    if (b.toString('ascii', o, o + 4) === 'fmt ') { format = b.readUInt16LE(o + 8); bits = b.readUInt16LE(o + 22); }
    o += 8 + b.readUInt32LE(o + 4);
  }
  const n = Math.floor(Math.min(b.readUInt32LE(o + 4), b.length - o - 8) / (bits / 8));
  return Float32Array.from({ length: n }, (_, i) => (format === 3 ? (bits === 64 ? b.readDoubleLE(o + 8 + 8 * i) : b.readFloatLE(o + 8 + 4 * i)) : b.readInt16LE(o + 8 + 2 * i) / 32768));
}

if (isMainThread) {
  const dir = process.argv[2], lib = JSON.parse(readFileSync(new URL('../audio/shadow/library.json', import.meta.url), 'utf8')).clips, jobs = [];
  for (const [lang, c] of Object.entries(CONFIG)) {
    const by = {};
    for (const row of readFileSync(`${dir}/${c}.tsv`, 'utf8').split('\n')) { const f = row.split('\t'); if (f.length > 5) (by[norm(f[2])] ||= []).push([`${dir}/${c}/dev/${f[1]}`, +f[5] / SR]); }
    for (const { file, text, sec } of lib[lang]) {
      const takes = MELODY[file] && by[norm(text)];
      if (!takes) continue;
      const own = takes.reduce((a, b) => (Math.abs(b[1] - sec) < Math.abs(a[1] - sec) ? b : a)); // the take the clip was made from
      for (const o of takes) if (o !== own && o[1] < MAX_SEC) jobs.push({ lang, file, ref: own[0], other: o[0] });
    }
  }
  const n = Math.max(1, Math.min(8, availableParallelism() - 2)), rows = [];
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % n === k) });
    w.on('message', (m) => rows.push(...m)); w.on('exit', ok); w.on('error', fail);
  })));
  const pct = (v, f) => `${Math.round((100 * v.filter(f).length) / (v.length || 1))}%`, mid = (v) => v.sort((a, b) => a - b)[v.length >> 1];
  for (const lang of Object.keys(CONFIG)) {
    const own = rows.filter((r) => r.lang === lang), p = own.flatMap((r) => r.phrases), sure = p.filter((c) => c.sure), low = (c, k) => ({ ...c, range: k * c.range });
    const keys = {};
    for (const c of p) { const k = advisePhrase(c, lang).key; keys[k] = (keys[k] || 0) + 1; }
    console.log(`${lang}: ${own.length} takes by other natives, ${p.length} phrases. Advice: ${JSON.stringify(keys)}`);
    console.log(`  called flat: natives ${pct(sure, (c) => advisePhrase(c, lang).key === 'flat')}, range cut to 35% ${pct(sure, (c) => advisePhrase(low(c, 0.35), lang).key === 'flat')}`);
    console.log(`  not recognised: right phrase ${pct(p, (c) => !c.sure)}, wrong phrase ${pct(own.flatMap((r) => r.wrong), (cost) => cost > PHRASE.cost)}`);
    const w = own.map((r) => r.whole);
    console.log(`  shadowing score, middle: natives ${mid(w.map(moveScore))}, half range ${mid(w.map((c) => moveScore(low(c, 0.5))))}, 35% ${mid(w.map((c) => moveScore(low(c, 0.35))))}`);
  }
} else {
  const out = [];
  for (const j of workerData) {
    const ref = wav(j.ref), x = wav(j.other), { units } = MELODY[j.file], al = alignAudio(ref, x), whole = compareSentence(ref, [['', 0, ref.length / SR, 0]], x);
    if (!al || !whole) continue;
    const own = phrasesOf(j.file).map(([a, b]) => units.slice(a, b)), take = own.map((u) => x.slice(Math.max(0, Math.round((al.at(u[0][1]) - 0.08) * SR)), Math.round((al.at(u.at(-1)[2]) + 0.08) * SR)));
    const strip = (c) => ({ ...c, at: null, user: null });
    out.push({ lang: j.lang, whole: strip(whole), phrases: own.map((u, i) => comparePhrase(ref, u, take[i])).filter(Boolean).map(strip),
      wrong: own.length > 1 ? own.map((u, i) => comparePhrase(ref, u, take[(i + 1) % own.length])?.cost).filter(Boolean) : [] });
  }
  parentPort.postMessage(out);
}
