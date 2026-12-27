#!/usr/bin/env node
// Checks the sentence levels on real voices: natives reading the same sentence, each judged against
// the other as if they were a learner, then the same with their pitch flattened to 35%.
//   node tools/intonation-bench.mjs DIR     (DIR: FLEURS <config>.tsv and <config>/dev/*.wav)
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { adviseSentence, compareSentence } from '../src/scoring/intonation.js';
import { intonationLevel, rhythmLevel } from '../src/scoring/profile.js';

const LANG = { en_us: 'en', ja_jp: 'ja', cmn_hans_cn: 'zh' }, PARTS = 2, MAX_SEC = { en_us: 9, ja_jp: 13, cmn_hans_cn: 9 };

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

const q = (v) => { v.sort((a, b) => a - b); return [0.02, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95].map((f) => v[Math.round(f * (v.length - 1))].toFixed(2)).join(' '); };
if (isMainThread) {
  const all = {};
  await Promise.all(Object.keys(LANG).flatMap((c) => Array.from({ length: PARTS }, (_, k) => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { c, k, dir: process.argv[2] } });
    w.on('message', (m) => (all[c] ||= []).push(...m)); w.on('exit', ok); w.on('error', fail);
  }))));
  for (const [c, rows] of Object.entries(all)) {
    const lang = LANG[c], count = (f) => { const n = [0, 0, 0, 0]; let t = 0; for (let i = 0; i + 1 < rows.length; i++) for (let j = i + 1; j < rows.length; j++) { n[f([rows[i], rows[j]])]++; t++; } return n.slice(1).map((v) => `${Math.round((100 * v) / t)}%`).join(' '); };
    const keys = {};
    for (const r of rows) { const k = adviseSentence(r, lang).key; keys[k] = (keys[k] || 0) + 1; }
    console.log(`${lang}: ${rows.length} takes, judged two at a time as in the voice check (levels 1 2 3)`);
    console.log(`  intonation, native    ${count((p) => intonationLevel(p, lang))}`);
    console.log(`  intonation, flattened ${count((p) => intonationLevel(p.map((r) => ({ ...r, range: 0.35 * r.range })), lang))}`);
    console.log(`  rhythm, native        ${count((p) => rhythmLevel(p, lang))}`);
    for (const k of ['range', 'follow', 'tempo', 'extraPauses']) console.log(`  ${k}, 2 5 10 25 50 75 90 95 percent of natives: ${q(rows.map((r) => r[k]))}`);
    console.log(`  advice, native        ${JSON.stringify(keys)}`);
  }
} else {
  const { c, k, dir } = workerData, by = {};
  for (const row of readFileSync(`${dir}/${c}.tsv`, 'utf8').split('\n')) { const f = row.split('\t'); if (f.length > 5 && +f[5] < 16000 * MAX_SEC[c]) (by[f[0]] ||= []).push(f[1]); }
  const out = [];
  for (const id of Object.keys(by).filter((i) => by[i].length > 1).filter((_, i) => i % PARTS === k).slice(0, 30)) {
    const [a, b] = by[id].slice(0, 2).map((f) => wav(`${dir}/${c}/dev/${f}`));
    // No word times here: ten equal slices stand in for words.
    const sec = a.length / 16000, units = Array.from({ length: 10 }, (_, i) => ['', (sec * i) / 10, (sec * (i + 1)) / 10, 0]);
    const r = compareSentence(a, units, b);
    if (r) out.push({ ...r, user: null, at: null });
  }
  parentPort.postMessage(out);
}
