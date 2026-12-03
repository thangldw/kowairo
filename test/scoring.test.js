import assert from 'node:assert/strict';
import test from 'node:test';

import { LESSONS } from '../src/data/index.js';
import { analyze } from '../src/scoring/analyze.js';
import { DRIVERS } from '../src/scoring/langs.js';
import { alignForDisplay, unitDeviations } from '../src/scoring/score.js';
import { produceEn, produceJa, produceZh } from './helpers/produce.js';

const find = (lang, id) => LESSONS[lang].groups.flatMap((g) => g.items).find((i) => i.id === id);

// Speaks every candidate pattern of `item` and checks the scorer names the pattern spoken.
function confusion(lang, item, speak, variants) {
  const d = DRIVERS[lang];
  const errors = [];
  let total = 0;
  for (const spoken of d.candidateIds(item)) {
    for (const v of variants) {
      total++;
      const { result, quality } = analyze(speak(spoken, v), 16000, item, lang);
      if (!result) { errors.push(`${item.id} spoken ${spoken}: blocked ${quality.blocking}`); continue; }
      if (result.detectedId !== spoken) errors.push(`${item.id} spoken ${spoken} heard ${result.detectedId}`);
      const want = spoken === d.expectedId(item) ? 'match' : 'mismatch';
      // "uncertain" is allowed (the scorer may decline to judge) but a wrong firm verdict is not.
      if (result.verdict !== want && result.verdict !== 'uncertain') errors.push(`${item.id} spoken ${spoken}: verdict ${result.verdict}`);
    }
  }
  return { errors, total };
}

const JA_VARIANTS = [
  { baseHz: 115, range: 6, seed: 1 },
  { baseHz: 220, range: 4, moraSec: 0.13, seed: 2 },
  { baseHz: 160, range: 8, moraSec: 0.2, noiseDb: -32, seed: 3 },
];

test('Japanese: every accent pattern is recovered', () => {
  for (const id of ['箸1', '日本2', '先生3', '妹4', '東京0', 'コーヒー3', '食べる2', 'ありがとう2']) {
    const item = find('ja', id);
    const n = DRIVERS.ja.allMorae(item).length;
    const gaps = Array.from({ length: n }, (_, i) => i % 2 === 1);
    const { errors } = confusion('ja', item, (spoken, v) => produceJa(n, Number(spoken), { ...v, gaps }), JA_VARIANTS);
    assert.deepEqual(errors, []);
  }
});

const ZH_VARIANTS = [
  { baseHz: 200, seed: 1 },
  { baseHz: 110, stPerLevel: 1.6, sylSec: 0.24, seed: 2 },
  { baseHz: 240, stPerLevel: 2.8, sylSec: 0.34, noiseDb: -32, seed: 3 },
];

test('Mandarin: single-syllable tones are recovered', () => {
  const { errors } = confusion('zh', find('zh', '妈1'), (s, v) => produceZh(s.split('').map(Number), v), ZH_VARIANTS);
  assert.deepEqual(errors, []);
});

test('Mandarin: two- and three-syllable tone combinations are recovered', () => {
  let total = 0;
  const all = [];
  for (const id of ['睡觉44', '谢谢40', '图书馆213']) {
    const r = confusion('zh', find('zh', id), (s, v) => produceZh(s.split('').map(Number), v), ZH_VARIANTS);
    total += r.total;
    all.push(...r.errors);
  }
  // 16 + 4 + 64 patterns x 3 speakers. Tone 2 vs sentence-final tone 3 is a known hard pair.
  assert.ok(all.length / total < 0.05, `${all.length}/${total} wrong:\n${all.join('\n')}`);
});

const EN_VARIANTS = [
  { baseHz: 120, seed: 1 },
  { baseHz: 210, peak: 2.5, seed: 2 },
  { baseHz: 150, peak: 5, noiseDb: -32, seed: 3 },
];

test('English: stressed syllable is recovered', () => {
  for (const id of ['record0', 'photography1', 'understand2', 'communication3', 'university2']) {
    const item = find('en', id);
    const { errors } = confusion('en', item, (s, v) => produceEn(item.syllables.length, Number(s), v), EN_VARIANTS);
    assert.deepEqual(errors, []);
  }
});

test('a monotone take is never reported as a confident match for an accented word', () => {
  const item = find('ja', '箸1');
  const { result } = analyze(produceJa(3, 0, { range: 0.2, decline: 0 }), 16000, item, 'ja');
  assert.notEqual(result.verdict, 'match');
});

test('per-unit breakdown flags exactly the units that differ between the said and the target pattern', () => {
  const hashi = find('ja', '箸1');
  // Said flat (heiban) instead of head-high: は should be high but was low; し and が were high but should be low.
  assert.deepEqual(DRIVERS.ja.unitStates(hashi, '1', '0').map((u) => u.ok), [false, false, false]);
  assert.deepEqual(DRIVERS.ja.unitStates(find('ja', '橋2'), '2', '0').map((u) => u.ok), [true, true, false]);
  assert.deepEqual(DRIVERS.zh.unitStates(find('zh', '睡觉44'), '44', '41').map((u) => [u.ok, u.said]), [[true, 'thanh 4'], [false, 'thanh 1']]);
  assert.deepEqual(DRIVERS.en.unitStates(find('en', 'photography1'), '1', '0').map((u) => u.ok), [false, false, true, true]);
  for (const [lang, id] of [['ja', '先生3'], ['zh', '图书馆213'], ['en', 'university2']]) {
    const it = find(lang, id), exp = DRIVERS[lang].expectedId(it);
    assert.ok(DRIVERS[lang].unitStates(it, exp, exp).every((u) => u.ok && u.want));
  }
});

test('per-unit deviation is small for a correct take and has one value per unit', () => {
  const item = find('ja', '先生3');
  const n = DRIVERS.ja.allMorae(item).length;
  const { result, contour } = analyze(produceJa(n, 3, { baseHz: 150 }), 16000, item, 'ja');
  const { target, edges } = alignForDisplay(result.expected, contour.st.length);
  const dev = unitDeviations(contour, target, edges);
  assert.equal(dev.length, n);
  assert.ok(dev.every((v) => Math.abs(v) < 2), `deviations ${dev.map((v) => v.toFixed(2))}`);
});

test('Japanese accent from mora pitches: late drop after an accented first mora still reads as atamadaka', async () => {
  const { boundaryTypes, rankAccentsByModel, STEP_MODEL } = await import('../src/scoring/ja-accent.js');
  assert.deepEqual(boundaryTypes(4, 1), ['HL0', 'LL1', 'LL']);
  assert.deepEqual(boundaryTypes(4, 0), ['LH0', 'HH', 'HH']);
  assert.deepEqual(boundaryTypes(5, 3), ['LH0', 'HH', 'HL', 'LL1']);
  const ids = ['0', '1', '2', '3'];
  assert.equal(rankAccentsByModel([5, 5, 1, -2], ids, STEP_MODEL)[0].id, '1');
  assert.equal(rankAccentsByModel([0, 3, 3.3, 3.5], ids, STEP_MODEL)[0].id, '0');
  assert.equal(rankAccentsByModel([0, 3, 0, -3], ids, STEP_MODEL)[0].id, '2');
  assert.equal(rankAccentsByModel([null, null, 2, null], ids, STEP_MODEL), null);
});

test('English rhythm: vowel onsets from greedy decoding and their pairwise variability', async () => {
  const { vowelOnsets, nPVI, EN_RHYTHM } = await import('../src/scoring/rhythm.js');
  const { judgeRhythm } = await import('../src/ui/free-screen.js');
  const vocab = ['<pad>', 't', 'ə', 'æ'];
  // frames: t ə _ _ t æ ... ; vowels start at frames 1 and 5.
  const seq = [1, 2, 0, 0, 1, 3, 3, 0];
  const logp = new Float32Array(seq.length * 4).fill(-9);
  seq.forEach((v, t) => { logp[t * 4 + v] = 0; });
  assert.deepEqual(vowelOnsets(logp, seq.length, 4, vocab).map((x) => +x.toFixed(2)), [0.02, 0.1]);
  const even = Array.from({ length: 12 }, (_, i) => i * 0.2);
  assert.ok(nPVI(even) < 1e-9);
  const uneven = [0]; for (let i = 0; i < 12; i++) uneven.push(uneven.at(-1) + (i % 2 ? 0.1 : 0.3));
  assert.ok(nPVI(uneven) > 90);
  assert.equal(nPVI([0, 0.2, 0.4]), null);
  assert.equal(judgeRhythm(EN_RHYTHM.even - 5).state, 'fix');
  assert.equal(judgeRhythm(40).state, 'ok');
  assert.equal(judgeRhythm(null), null);
});
