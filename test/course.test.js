import assert from 'node:assert/strict';
import test from 'node:test';

import { Endpointer } from '../src/audio/endpointer.js';
import { encodeWav } from '../src/dsp/wav.js';
import { LESSONS } from '../src/data/index.js';
import { analyze } from '../src/scoring/analyze.js';
import { DRIVERS } from '../src/scoring/langs.js';
import { canClassify, pitchItem } from '../src/scoring/listen-pitch.js';
import { addDays, buildCheck, buildLevelTest, buildQueue, levelResult, nextSchedule, nextStreak, weakestSkill } from '../src/session.js';
import { compareShadow, referenceContour, segmentPhrases, slice } from '../src/scoring/shadow.js';
import { passage, produceJa, produceZh, sentence } from './helpers/produce.js';
import { stToHz, synth } from './helpers/synth.js';

const SR = 16000;

test('sentence ending: rise, fall and level are told apart', () => {
  const rise = { kind: 'terminal', expect: 'rise' }, fall = { kind: 'terminal', expect: 'fall' };
  for (const baseHz of [110, 220]) {
    assert.equal(analyze(sentence(6, { baseHz }), SR, rise, 'en').result.verdict, 'match');
    assert.equal(analyze(sentence(6, { baseHz }), SR, fall, 'en').result.verdict, 'mismatch');
    assert.equal(analyze(sentence(-5, { baseHz }), SR, fall, 'en').result.verdict, 'match');
    assert.equal(analyze(sentence(-5, { baseHz }), SR, rise, 'en').result.verdict, 'mismatch');
  }
  const level = (t) => stToHz(150, 1.5 * Math.sin(t * 9));
  assert.equal(analyze(synth(level, () => 1, 1.4), SR, rise, 'en').result.verdict, 'uncertain');
});

test('listen drills pass the quality gate but get no automatic verdict', () => {
  const out = analyze(sentence(-4), SR, { kind: 'listen' }, 'en');
  assert.equal(out.result, null);
  assert.ok(out.contour);
});

test('reference audio is split into phrases at pauses', () => {
  const phrases = segmentPhrases(passage(), SR);
  assert.equal(phrases.length, 3);
  assert.ok(Math.abs(phrases[0].start - 0.35) < 0.2 && Math.abs(phrases[0].end - 1.55) < 0.25, JSON.stringify(phrases[0]));
  // The 0.3 s gap inside phrase 2 is at the split threshold; it must not create a fourth phrase's worth of drift.
  assert.ok(phrases[2].end - phrases[2].start > 1);
});

test('shadowing reports pace, range and shape separately', () => {
  const ref = passage();
  const p = segmentPhrases(ref, SR)[0];
  const model = referenceContour(slice(ref, SR, p), SR);

  const same = compareShadow(model, slice(passage({ baseHz: 220, seed: 5 }), SR, p), SR);
  assert.ok(same.shape > 90, `same shape, other voice: ${same.shape}`);
  assert.ok(Math.abs(same.tempo - 1) < 0.08 && Math.abs(same.range - 1) < 0.15);

  const slowRef = passage({ stretch: 1.3 });
  const slow = compareShadow(model, slice(slowRef, SR, segmentPhrases(slowRef, SR)[0]), SR);
  assert.ok(slow.tempo > 1.2 && slow.tempo < 1.4, `tempo ${slow.tempo}`);
  assert.ok(slow.shape > 85, `slower but same melody: ${slow.shape}`);

  const flat = compareShadow(model, slice(passage({ range: 0.3 }), SR, p), SR);
  assert.ok(flat.range < 0.45, `range ${flat.range}`);

  const otherTune = synth((t) => stToHz(140, 4 * Math.cos(t * 9)), () => 1, 1.2);
  const other = compareShadow(model, otherTune, SR);
  assert.ok(other.shape < same.shape - 25, `different melody ${other.shape} vs ${same.shape}`);
});

test('pauses inside a phrase are counted', () => {
  const ref = passage();
  const whole = referenceContour(ref, SR);
  assert.equal(whole.pauses, 3);
});

test('endpointer stops after speech then silence, not before speech', () => {
  const ep = new Endpointer();
  let stopped = -1;
  const feed = (rms, blocks) => { for (let i = 0; i < blocks && stopped < 0; i++) if (ep.feed(rms, 40)) stopped = ep.t; };
  feed(0.001, 50);  // 2 s of silence before speaking
  assert.equal(stopped, -1);
  feed(0.1, 15);    // 0.6 s of speech
  feed(0.001, 5);   // short internal pause
  feed(0.1, 10);
  assert.equal(stopped, -1);
  feed(0.001, 30);
  assert.ok(stopped > 0, 'never stopped');
});

test('WAV encoder writes a valid 16-bit mono header and clamps samples', () => {
  const v = new DataView(encodeWav(Float32Array.from([0, 0.5, -2, 2]), 16000));
  assert.equal(v.byteLength, 44 + 8);
  assert.equal(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)), 'RIFF');
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(40, true), 8);
  assert.deepEqual([v.getInt16(44, true), v.getInt16(48, true), v.getInt16(50, true)], [0, -32767, 32767]);
});

test('daily session: new items in course order, capped, with few self-rated drills', () => {
  const q = buildQueue(LESSONS.en, {}, '2026-12-01');
  assert.equal(q.length, 10);
  // The entry level comes first but is self-rated, so only 3 of its drills fit; scored words fill the rest.
  assert.deepEqual(q[0], { unitId: 'f1', idx: 0, review: false });
  assert.deepEqual(q[3], { unitId: 'b1', idx: 0, review: false });
  const items = (queue) => queue.map((e) => LESSONS.en.groups.find((g) => g.id === e.unitId).items[e.idx]);
  // Everything in the first unit is done: the next session reaches the self-rated units but takes at most 3 from them.
  const done = Object.fromEntries(LESSONS.en.groups.find((g) => g.id === 'b1').items.map((it) => [it.id, { due: '2027-01-01' }]));
  const q2 = items(buildQueue(LESSONS.en, done, '2026-12-01'));
  assert.equal(q2.filter((it) => it.kind === 'listen').length, 3);
  assert.equal(q2.length, 10);
});

test('daily session: missed items come back first, successes are spaced out', () => {
  const day = '2026-12-01';
  const miss = nextSchedule(undefined, 'mismatch', day);
  assert.deepEqual(miss, { interval: 0, due: '2026-12-02' });
  const hit1 = nextSchedule(undefined, 'match', day);
  const hit2 = nextSchedule(hit1, 'match', hit1.due);
  assert.deepEqual([hit1.due, hit2.due, hit2.interval], ['2026-12-03', '2026-12-09', 6]);
  assert.equal(nextSchedule({ interval: 20 }, 'match', day).interval, 30);
  assert.equal(nextSchedule(hit2, 'uncertain', day).interval, 0);

  const first = LESSONS.ja.groups.find((g) => g.id === 'b1').items;
  const progress = { [first[3].id]: { due: '2026-12-02' }, [first[0].id]: { due: '2026-12-09' } };
  const q = buildQueue(LESSONS.ja, progress, '2026-12-02');
  assert.deepEqual(q[0], { unitId: 'b1', idx: 3, review: true });
  assert.ok(!q.some((e) => e.idx === 0 && e.unitId === 'b1'), 'item not yet due was scheduled');
});

test('streak counts consecutive days and resets after a gap', () => {
  let d = nextStreak(undefined, '2026-12-01');
  d = nextStreak(d, '2026-12-01');
  d = nextStreak(d, '2026-12-02');
  assert.equal(d.streak, 2);
  assert.equal(nextStreak(d, '2026-12-04').streak, 1);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('Mandarin question register: judged against the same sentence said as a statement', () => {
  const stmt = { kind: 'terminal', mode: 'register', expect: 'base' }, ask = { kind: 'terminal', mode: 'register', expect: 'raised' };
  // 他是老师 = tones 1-4-3-1; 今天开会 = 1-1-1-4 (ends in a falling tone, which must still fall in a question).
  for (const tones of [[1, 4, 3, 1], [1, 1, 1, 4]]) {
    for (const baseHz of [120, 210]) {
      const ref = analyze(produceZh(tones, { baseHz }), SR, stmt, 'zh').result;
      assert.equal(ref.verdict, 'match');
      const q = (raise) => analyze(produceZh(tones, { baseHz, finalRaise: raise, seed: 7 }), SR, ask, 'zh', ref.level).result;
      assert.equal(q(4).verdict, 'match', `${tones} raised`);
      assert.ok(Math.abs(q(4).raise - 4) < 1.5, `measured raise ${q(4).raise}`);
      assert.equal(q(0).verdict, 'mismatch', `${tones} not raised`);
      assert.equal(q(1.2).verdict, 'uncertain', `${tones} barely raised`);
    }
  }
  assert.equal(analyze(produceZh([1, 4, 3, 1]), SR, ask, 'zh').result.needsBase, true);
});

const keysOf = (lang) => (item) => DRIVERS[lang].skillResults(item, DRIVERS[lang].expectedId(item), DRIVERS[lang].expectedId(item)).map((r) => r.key);
const itemAt = (lang, e) => LESSONS[lang].groups.find((g) => g.id === e.unitId).items[e.idx];

test('quick check samples every skill evenly with machine-scored items only', () => {
  for (const [lang, skills] of [['ja', 4], ['zh', 4], ['en', 3]]) {
    const q = buildCheck(LESSONS[lang], keysOf(lang));
    assert.ok(q.length >= 9 && q.length <= 12, `${lang}: ${q.length} items`);
    assert.equal(new Set(q.map((e) => itemAt(lang, e).id)).size, q.length, `${lang}: repeated item`);
    const count = {};
    for (const e of q) { const it = itemAt(lang, e); assert.ok(!it.kind); for (const k of new Set(keysOf(lang)(it))) count[k] = (count[k] || 0) + 1; }
    assert.equal(Object.keys(count).length, skills, `${lang}: skills ${Object.keys(count)}`);
    assert.ok(Object.values(count).every((c) => c >= 2), `${lang}: ${JSON.stringify(count)}`);
  }
});

test('weakest skill needs enough attempts and a clearly low accuracy', () => {
  assert.equal(weakestSkill({}), null);
  assert.equal(weakestSkill({ a: { right: 0, total: 2 } }), null);
  assert.equal(weakestSkill({ a: { right: 3, total: 3 }, b: { right: 4, total: 5 } }), null);
  assert.equal(weakestSkill({ a: { right: 2, total: 4 }, b: { right: 1, total: 4 }, c: { right: 0, total: 1 } }), 'b');
});

test('daily session pulls forward a few items that train the weakest skill', () => {
  const lang = 'ja', prefer = (item) => !item.kind && keysOf(lang)(item).includes('odaka');
  const q = buildQueue(LESSONS[lang], {}, '2026-12-01', 10, prefer).map((e) => itemAt(lang, e));
  assert.deepEqual(q.slice(0, 4).map(prefer), [true, true, true, true]);
  assert.equal(q.filter(prefer).length, 4 + q.slice(4).filter(prefer).length);
  assert.equal(q[4].id, LESSONS[lang].groups[0].items.find((it) => !prefer(it)).id, 'rest follows course order');
  assert.equal(new Set(q.map((it) => it.id)).size, 10);
});

test('skill results name the skill and mark only the wrong parts', () => {
  const find = (lang, id) => LESSONS[lang].groups.flatMap((g) => g.items).find((i) => i.id === id);
  assert.deepEqual(DRIVERS.ja.skillResults(find('ja', '橋2'), '2', '0').map((r) => [r.key, r.ok]), [['odaka', false]]);
  assert.deepEqual(DRIVERS.zh.skillResults(find('zh', '谢谢40'), '40', '40').map((r) => r.key), ['t4']);
  assert.deepEqual(DRIVERS.zh.skillResults(find('zh', '图书馆213'), '213', '243').map((r) => [r.key, r.ok]), [['t2', true], ['t1', false], ['t3', true]]);
  assert.deepEqual(DRIVERS.en.skillResults(find('en', 'university2'), '2', '2').map((r) => [r.key, r.ok]), [['s3', true]]);
});

test('sound drills carry a pitch model that the scorer can draw and compare', () => {
  const all = (lang) => LESSONS[lang].groups.flatMap((g) => g.items).filter((it) => it.kind === 'listen');
  const counts = {};
  for (const lang of ['ja', 'zh', 'en']) {
    counts[lang] = 0;
    for (const it of all(lang)) {
      const model = pitchItem(lang, it);
      if (!model) continue;
      counts[lang]++;
      const d = DRIVERS[lang], units = d.units(model, d.expectedId(model));
      assert.ok(units.length >= 1 && units.every((u) => u.label), `${it.id}: bad units`);
      if (lang === 'zh') assert.equal(model.hanzi.length, model.tones.length, it.id);
      if (canClassify(lang, model) && lang !== 'en') assert.ok(d.candidateIds(model).includes(d.expectedId(model)), it.id);
    }
  }
  assert.ok(counts.ja >= 20 && counts.zh >= 50 && counts.en >= 50, JSON.stringify(counts));
});

test('a sound drill reports pitch without replacing the self-rating', () => {
  const tsuki = LESSONS.ja.groups.flatMap((g) => g.items).find((it) => it.id === 'L:月');
  assert.equal(pitchItem('ja', tsuki).accent, 0, 'final-mora drop is inaudible without a particle');
  const flat = analyze(produceJa(2, 0, { baseHz: 110 }), SR, tsuki, 'ja');
  assert.equal(flat.result, null);
  assert.equal(flat.pitch.verdict, 'match');
  assert.equal(analyze(produceJa(2, 1, { baseHz: 110 }), SR, tsuki, 'ja').pitch.verdict, 'mismatch');
  const long = LESSONS.zh.groups.flatMap((g) => g.items).find((it) => it.id === 'L:请再说一遍。');
  const out = analyze(produceZh(long.tones), SR, long, 'zh');
  assert.equal(out.pitch.verdict, null);
  assert.ok(out.pitch.score > 60, `long sentence fit ${out.pitch.score}`);
});

test('level-up test: scored items only, spread over units, stable within a day, 80% to pass', () => {
  for (const lang of ['ja', 'zh', 'en']) {
    for (const level of LESSONS[lang].levels) {
      const q = buildLevelTest(level, '2026-12-01');
      const picked = q.map((e) => level.units.find((u) => u.id === e.unitId).items[e.idx]);
      assert.ok(picked.every((it) => it && it.kind !== 'listen' && it.mode !== 'register'), `${lang}/${level.id}`);
      assert.equal(new Set(picked.map((it) => it.id)).size, q.length);
      assert.deepEqual(q, buildLevelTest(level, '2026-12-01'));
      if (level.id === 'foundation') assert.equal(q.length, 0);
      if (level.id === 'beginner' || level.id === 'intermediate') assert.equal(q.length, 10);
      const scoredUnits = level.units.filter((u) => u.items.some((it) => it.kind !== 'listen' && it.mode !== 'register'));
      if (q.length === 10) assert.equal(new Set(q.map((e) => e.unitId)).size, scoredUnits.length);
    }
  }
  const b = LESSONS.ja.levels[1];
  assert.notDeepEqual(buildLevelTest(b, '2026-12-01'), buildLevelTest(b, '2026-12-02'));
  const res = (n) => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, i < n ? 'match' : 'mismatch']));
  assert.equal(levelResult(res(8), 10).passed, true);
  assert.equal(levelResult(res(7), 10).passed, false);
  assert.equal(levelResult({ a: 'match', b: 'match' }, 10).passed, false);
  assert.equal(levelResult({}, 0).passed, false);
});

test('sentence drills: the emphasised part is found, and pauses are counted', async () => {
  const { partEdges, scoreFocus, scoreChunk } = await import('../src/scoring/sentence.js');
  const item = { parts: ['I', 'sent', 'the report', 'on Monday.'], weights: [1, 1, 3, 3], focus: 2 };
  assert.deepEqual(partEdges(item).map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]), [[0, 0.125], [0.125, 0.25], [0.25, 0.625], [0.625, 1]]);
  // A contour that drifts down 2 st with a bump of `height` st centred at `at` (0..1).
  const make = (at, height) => {
    const n = 64, st = new Float32Array(n), en = new Float32Array(n), voiced = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) { const x = i / (n - 1); st[i] = 1 - 2 * x + height * Math.exp(-(((x - at) / 0.07) ** 2)); }
    return { st, en, voiced };
  };
  assert.equal(scoreFocus(make(0.45, 4), item).verdict, 'match');
  const late = scoreFocus(make(0.85, 4), item);
  assert.deepEqual([late.verdict, late.detectedId], ['mismatch', '3']);
  assert.equal(scoreFocus(make(0.45, 0), item).verdict, 'uncertain');   // plain declination: nothing stands out
  assert.equal(scoreChunk({ pauses: 1 }, { pauses: 1 }).verdict, 'match');
  assert.deepEqual([scoreChunk({ pauses: 0 }, { pauses: 2 }).verdict, scoreChunk({ pauses: 0 }, { pauses: 2 }).detectedId], ['mismatch', '0']);
  for (const lang of ['ja', 'zh', 'en']) {
    for (const g of LESSONS[lang].groups) for (const it of g.items) {
      if (it.kind === 'focus') assert.ok(it.parts.length === it.weights.length && it.focus < it.parts.length && it.parts.join(lang === 'en' ? ' ' : '') === it.text, it.id);
      if (it.kind === 'chunk') assert.equal(it.pauses, (it.reading.match(/ \/ /g) || []).length, it.id);
    }
  }
});

test('free speaking: delivery measures and the advice they lead to', async () => {
  const { voiceReport } = await import('../src/scoring/voice.js');
  const { judge, NORMS, PROMPTS } = await import('../src/ui/free-screen.js');
  // Synthetic speech: voiced bursts (one per syllable) with a pitch that wanders, in phrases split by pauses.
  const sr = 16000, syl = 0.2;
  const speak = (phrases, { pause = 0.5, rangeSt = 10, fadeDb = 0 } = {}) => {
    const total = phrases.reduce((a, b) => a + b, 0) * syl + (phrases.length - 1) * pause + 0.4;
    const x = new Float32Array(Math.round(total * sr));
    let t = 0.2, phase = 0, k = 0;
    const all = phrases.reduce((a, b) => a + b, 0);
    for (const count of phrases) {
      for (let i = 0; i < count; i++, k++) {
        const hz = 140 * 2 ** ((rangeSt * Math.sin(k * 1.3)) / 24), amp = 0.3 * 10 ** ((fadeDb * k) / all / 20);
        for (let j = 0; j < syl * sr; j++) {
          const env = Math.sin((Math.PI * j) / (syl * sr)) ** 0.5;
          phase += (2 * Math.PI * hz) / sr;
          x[Math.round(t * sr) + j] = amp * env * (Math.sin(phase) + 0.4 * Math.sin(2 * phase));
        }
        t += syl;
      }
      t += pause;
    }
    return x;
  };
  const lively = voiceReport(speak([12, 14, 12]), sr);
  assert.ok(Math.abs(lively.rate - 5) < 0.6, `rate ${lively.rate}`);
  assert.equal(Math.round(lively.pausesPerMin * lively.spanSec / 60), 2);
  assert.ok(lively.rangeSt > 8 && Math.abs(lively.fade) < 1.5);
  const flat = voiceReport(speak([12, 14, 12], { rangeSt: 1 }), sr);
  assert.ok(flat.rangeSt < 2);
  assert.equal(judge(flat, 'en').find((r) => r.key === 'range').state, 'fix');
  const fading = voiceReport(speak([12, 14, 12], { fadeDb: -14 }), sr);
  assert.ok(fading.fade < -7);
  assert.equal(judge(fading, 'en').find((r) => r.key === 'loud').state, 'fix');
  const stuck = voiceReport(speak([12, 14], { pause: 2.2 }), sr);
  assert.ok(stuck.longestPause > 2);
  assert.equal(judge(stuck, 'ja').find((r) => r.key === 'pauses').state, 'fix');
  assert.equal(voiceReport(new Float32Array(sr), sr), null);
  for (const lang of ['ja', 'zh', 'en']) assert.ok(PROMPTS[lang].length >= 5 && NORMS[lang].rate[0] < NORMS[lang].rate[1]);
});

test('sound profile: keys from scoring match keys of items, weak sounds rank by recent errors', async () => {
  const sp = await import('../src/scoring/sound-profile.js');
  const { LESSONS } = await import('../src/data/index.js');
  const { buildSoundDrill } = await import('../src/session.js');
  assert.deepEqual(sp.soundResults('ja', { morae: [{ kana: 'ト', kind: 'normal', verdict: 'ok' }, { kana: 'ー', kind: 'long', verdict: 'short' }] }), [{ key: 'と', ok: true }, { key: 'ー', ok: false }]);
  assert.deepEqual(sp.soundResults('zh', { syllables: [{ parts: { initial: 'zh', final: 'ong', tone: 1 }, initial: 'wrong', final: 'ok', tone: 'ok' }, { parts: { initial: 'd', final: 'e', tone: 5 }, initial: 'ok', final: 'ok', tone: 'ok' }] }).map((r) => `${r.key}${r.ok ? '+' : '-'}`), ['i:zh-', 'f:ong+', 't:1+', 'i:d+', 'f:e+']);
  assert.deepEqual(sp.soundResults('en', { sounds: [{ shown: 'θ', verdict: 'wrong' }] }), [{ key: 'θ', ok: false }]);
  // Every language: some items contain each kind of key.
  const all = (lang) => LESSONS[lang].groups.flatMap((g) => g.items).flatMap((it) => sp.soundKeysOf(lang, it));
  const ja = all('ja'), zh = all('zh'), en = all('en');
  assert.ok(ja.includes('っ') && ja.includes('ー') && ja.includes('ん') && ja.includes('つ'));
  assert.ok(zh.includes('i:zh') && zh.includes('f:eng') && zh.includes('t:3'));
  assert.ok(en.includes('θ') && en.includes('ɹ'));
  let t = {};
  t = sp.addResults(t, Array.from({ length: 8 }, (_, i) => ({ key: 'θ', ok: i % 2 === 0 })));
  t = sp.addResults(t, Array.from({ length: 8 }, () => ({ key: 's', ok: true })));
  t = sp.addResults(t, [{ key: 'ɹ', ok: false }]);
  assert.deepEqual(sp.weakSounds(t).map((w) => w.key), ['θ']);              // ɹ: too few; s: never wrong
  t = sp.addResults(t, Array.from({ length: 40 }, () => ({ key: 'θ', ok: true })));
  assert.equal(t['θ'].h.length, sp.HISTORY);
  assert.deepEqual(sp.weakSounds(t), []);                                  // recovered: old misses roll out
  const drill = buildSoundDrill(LESSONS.zh, (it) => sp.soundKeysOf('zh', it).includes('t:3'), '2026-12-04');
  assert.equal(drill.length, 10);
  assert.equal(new Set(drill.map((d) => `${d.unitId}/${d.idx}`)).size, 10);
});

test('weekly totals run Monday to Sunday, oldest first', async () => {
  const { weeklyTotals } = await import('../src/session.js');
  const w = weeklyTotals({ '2026-12-01': [5, 3], '2026-11-30': [2, 2], '2026-11-29': [4, 1] }, '2026-12-04', 3);
  assert.deepEqual(w.map((x) => x.start), ['2026-11-16', '2026-11-23', '2026-11-30']);
  assert.deepEqual(w.map((x) => [x.takes, x.right]), [[0, 0], [4, 1], [7, 5]]);
});

test('placement sound cover and goal pace', async () => {
  const { buildSoundCover, planPace, goalSession, buildQueue } = await import('../src/session.js');
  const { soundKeysOf } = await import('../src/scoring/sound-profile.js');
  const { LESSONS } = await import('../src/data/index.js');
  for (const lang of ['ja', 'zh', 'en']) {
    const cover = buildSoundCover(LESSONS[lang], (it) => soundKeysOf(lang, it));
    const keys = new Set(cover.flatMap((e) => soundKeysOf(lang, LESSONS[lang].groups.find((g) => g.id === e.unitId).items[e.idx])));
    assert.equal(cover.length, 12);
    assert.ok(keys.size >= 35, `${lang}: 12 words should cover many sounds, got ${keys.size}`);
  }
  const lesson = LESSONS.ja, first = lesson.levels[0].units[0].items[0];
  const p = planPace(lesson, { [first.id]: { attempts: 1 } }, { level: 'beginner', date: '2026-12-13' }, '2026-12-04');
  const total = lesson.levels.slice(0, 2).flatMap((l) => l.units).flatMap((u) => u.items).length;
  assert.deepEqual([p.total, p.remaining, p.days, p.perDay, p.late], [total, total - 1, 10, Math.ceil((total - 1) / 10), false]);
  assert.equal(planPace(lesson, {}, { level: 'beginner', date: '2026-12-01' }, '2026-12-04').late, true);
  assert.deepEqual(goalSession(3), { size: 10, maxSelfRated: 4 });
  assert.deepEqual(goalSession(40), { size: 30, maxSelfRated: 12 });
  const g = goalSession(p.perDay);
  assert.equal(buildQueue(lesson, {}, '2026-12-04', g.size, null, g.maxSelfRated).length > 10, true);
});

test('dictation compares by sound: kana, pinyin syllables, words', async () => {
  const { tokensOf, compare } = await import('../src/ui/dictation-screen.js');
  assert.deepEqual(tokensOf('en', "He built a WiFi door-bell, he said."), ['he', 'built', 'a', 'wifi', 'door', 'bell', 'he', 'said']);
  assert.deepEqual(tokensOf('ja', '東京', { target: 'トーキョー' }), ['と', 'ー', 'き', 'ょ', 'ー']);
  assert.deepEqual(tokensOf('zh', '你好', { target: ['ni3', 'hao3'] }), ['ni3', 'hao3']);
  const c = compare(['he', 'built', 'a', 'wifi', 'door', 'bell'], ['he', 'build', 'a', 'door', 'bell', 'today']);
  assert.deepEqual(c.marks, [true, false, true, false, true, true]);
  assert.deepEqual([c.right, c.extra], [4, 2]);
  assert.deepEqual(compare(['a'], []).marks, [false]);
});

test('numbers: readings follow the rules and their exceptions, items are scoreable', async () => {
  const n = await import('../src/data/numbers.js');
  const { spokenKana } = await import('../src/phoneme/japanese.js');
  const { spokenPinyin } = await import('../src/phoneme/mandarin.js');
  const { parsePinyin } = await import('../src/phoneme/pinyin.js');
  const { kanaToPhonemes } = await import('../src/phoneme/kana.js');
  assert.equal(n.jaNumber(3680), 'さんぜんろっぴゃくはちじゅう');
  assert.equal(n.jaNumber(18800), 'いちまんはっせんはっぴゃく');
  assert.equal(n.jaNumber(10), 'じゅう');
  assert.equal(n.jaNumber(314), 'さんびゃくじゅうよん');
  assert.equal(n.jaTime(9, 10, false), 'ごぜんくじじゅっぷん');
  assert.equal(n.jaTime(7, 0, true), 'ごごしちじ');
  assert.equal(n.jaDate(4, 1) + n.jaDate(9, 20) + n.jaDate(7, 14), 'しがつついたちくがつはつかしちがつじゅうよっか');
  assert.deepEqual([3008, 3080, 110, 12, 2222, 205, 20].map(n.zhNumber), ['三千零八', '三千零八十', '一百一十', '十二', '两千二百二十二', '两百零五', '二十']);
  assert.equal(n.zhTime(2, 30, false) + n.zhTime(3, 5, true) + n.zhDate(12, 4), '上午两点半下午三点零五分十二月四号');
  assert.deepEqual(n.zhPinyin('两点半'), ['liang3', 'dian3', 'ban4']);
  assert.equal(n.enNumber(3480).join(' '), 'three thousand four hundred eighty');
  assert.equal(n.enPrice(1, 5).join(' '), 'one dollar and five cents');
  assert.equal(n.enTime(2, 5, true).join(' ') + ' / ' + n.enTime(11, 0, false).join(' '), "two oh five in the afternoon / eleven o'clock in the morning");
  assert.equal(n.enDate(12, 23).join(' ') + ' ' + n.enDate(3, 30).join(' '), 'december twenty third march thirtieth');
  for (const lang of ['ja', 'zh', 'en']) {
    for (const day of ['2026-12-04', '2026-12-05', '2027-01-01']) {
      const items = n.numberItems(lang, day);
      assert.equal(items.length, 12, `${lang} ${day}`);
      assert.equal(new Set(items.map((i) => i.id)).size, 12);
      for (const it of items) {
        if (lang === 'ja') assert.ok(kanaToPhonemes(spokenKana(it)).length > 2, it.text);
        if (lang === 'zh') { assert.ok(!/一[百千万块点]/.test(it.reading), it.reading); assert.ok(parsePinyin(spokenPinyin(it).map((x) => x.numbered).join(' ')).every((s) => !s.error), it.reading); }
        if (lang === 'en') assert.ok(it.custom.phones.length > 2 && it.custom.phones.every(Boolean), it.text);
      }
    }
    assert.deepEqual(n.numberItems(lang, '2026-12-04').map((i) => i.id), n.numberItems(lang, '2026-12-04').map((i) => i.id)); // same day, same set
  }
});

test('hands-free: the gap for the learner scales with the model, never under two seconds', async () => {
  const { gapMs } = await import('../src/ui/handsfree-screen.js');
  assert.equal(gapMs(600), 2000);
  assert.equal(gapMs(4000), 5200);
});

test('pronunciation index: share of sounds heard as intended, only with enough data', async () => {
  const { pronunciationIndex, addResults, MIN_INDEX } = await import('../src/scoring/sound-profile.js');
  let t = addResults({}, Array.from({ length: 10 }, () => ({ key: 'a', ok: true })));
  assert.equal(pronunciationIndex(t), null);
  t = addResults(t, Array.from({ length: 30 }, (_, i) => ({ key: `k${i % 3}`, ok: i % 5 !== 0 })));
  assert.equal(Object.values(t).reduce((n, v) => n + v.h.length, 0), MIN_INDEX);
  assert.equal(pronunciationIndex(t), 85); // 34 right of 40
});

test('household board row: seven days across languages, streak only while alive', async () => {
  const { boardRow } = await import('../src/session.js');
  const data = { daily: { ja: { '2026-12-04': [5, 3], '2026-11-27': [9, 9] }, en: { '2026-12-04': [2, 2], '2026-11-30': [1, 0] } }, days: { last: '2026-12-03', streak: 4 } };
  assert.deepEqual(boardRow(data, '2026-12-04'), { takes: 8, right: 5, days: 2, streak: 4 });
  assert.equal(boardRow({ ...data, days: { last: '2026-12-01', streak: 4 } }, '2026-12-04').streak, 0);
  assert.deepEqual(boardRow(null, '2026-12-04'), { takes: 0, right: 0, days: 0, streak: 0 });
});

test('imported recording: channels are averaged, cut to the limit and resampled to 16 kHz', async () => {
  const { monoFrom, MAX_IMPORT_SEC } = await import('../src/ui/free-screen.js');
  const a = new Float32Array(32000).fill(0.4), b = new Float32Array(32000).fill(0.2);
  const x = monoFrom([a, b], 32000);
  assert.equal(x.length, 16000);
  assert.ok(Math.abs(x[8000] - 0.3) < 0.01);
  assert.equal(monoFrom([new Float32Array(8000 * (MAX_IMPORT_SEC + 30))], 8000).length, 16000 * MAX_IMPORT_SEC);
});
