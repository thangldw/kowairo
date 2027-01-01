import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { LANGS, LESSONS } from '../src/data/index.js';
import { MELODY } from '../src/data/melody.js';
import { BROKEN, cutMelody, phrasesOf } from '../src/data/phrases.js';
import { practiceClips, PROBE } from '../src/data/probe.js';
import { alignAudio } from '../src/dsp/align-audio.js';
import { LivePitch } from '../src/dsp/live-pitch.js';
import { advisePhrase, adviseSentence, comparePhrase, compareSentence, moveScore, RANGE, weakPhrases } from '../src/scoring/intonation.js';
import { compareChecks, nextRecheck } from '../src/scoring/recheck.js';
import { buildLevels, firstFix, ratioLevel } from '../src/scoring/profile.js';
import { melodyRows } from '../src/ui/melody.js';
import { orderSentences } from '../src/ui/sentence-screen.js';
import { synth } from './helpers/synth.js';

const library = JSON.parse(readFileSync(new URL('../audio/shadow/library.json', import.meta.url), 'utf8')).clips;

test('melody data: spells the clip, times go forward, pitch is present', () => {
  for (const [file, m] of Object.entries(MELODY)) {
    const clip = library[file.slice(0, 2)].find((c) => c.file === file.replace(/-[a-z]\.mp3$/, '.mp3')), bare = (s) => s.replace(/[\s\p{P}]/gu, '');
    assert.equal(bare(m.units.map((u) => u[0]).join('')), bare(clip.text), file);
    m.units.forEach(([, a, b], i) => { assert.ok(a < b, `${file} ${i}`); if (i) assert.ok(a >= m.units[i - 1][1], `${file} ${i}`); });
    assert.ok(m.pitch.length > 20, file);
  }
});

test('voice check: every item and clip exists, and practice never uses a check sentence', () => {
  for (const lang of LANGS) {
    const p = PROBE[lang], ids = new Map(LESSONS[lang].groups.flatMap((g) => g.items).map((i) => [i.id, i]));
    assert.equal(p.ears.length, 4); assert.equal(p.words.length, 8); assert.equal(p.clips.length, 2);
    for (const id of [...p.ears, ...p.words]) assert.ok(ids.has(id) && !ids.get(id).kind, `${lang} ${id}`);
    for (const f of p.clips) { assert.ok(MELODY[f], f); assert.ok(existsSync(new URL(`../audio/shadow/${f}`, import.meta.url)), f); }
    const daily = practiceClips(lang, library[lang], MELODY);
    assert.ok(daily.length >= 11, `${lang}: ${daily.length}`);
    assert.ok(!daily.some((c) => p.clips.includes(c.file)));
  }
});

test('levels: cut-offs, undecided words, and nothing said about what was not measured', () => {
  assert.deepEqual([ratioLevel(0, 1), ratioLevel(1, 4), ratioLevel(2, 4), ratioLevel(3, 4), ratioLevel(4, 5)], [0, 1, 2, 2, 3]);
  const clip = (o) => ({ range: 12, follow: 0.7, tempo: 1.1, extraPauses: 0, ...o });
  const flat = buildLevels({ clips: [clip({ range: 3 }), clip({ range: 4 })], ears: [true, true, true, true] }, 'en');
  assert.deepEqual(flat, { intonation: 1, rhythm: 3, word: 0, sounds: 0, ear: 3 });
  assert.equal(firstFix(flat), 'intonation');
  // Not following the model is never enough for the lowest level.
  assert.equal(buildLevels({ clips: [clip({ follow: -0.2 }), clip({ follow: 0 })] }, 'en').intonation, 2);
  assert.equal(buildLevels({ clips: [clip({ tempo: 1.8 }), clip({ tempo: 1.7 })] }, 'en').rhythm, 1);
  assert.equal(buildLevels({ words: ['match', 'uncertain', 'uncertain'] }, 'en').word, 0);
  // Both sentences skipped: intonation is not measured and cannot be the thing to fix.
  const skipped = buildLevels({ clips: [], ears: [false, false, false, true] }, 'ja');
  assert.equal(skipped.intonation, 0);
  assert.equal(firstFix(skipped), 'ear');
  assert.equal(firstFix(buildLevels({}, 'zh')), null);
});

test('ties go to the sentence before the word', () => {
  assert.equal(firstFix({ intonation: 2, rhythm: 2, word: 2, sounds: 2, ear: 2 }), 'intonation');
  assert.equal(firstFix({ intonation: 3, rhythm: 3, word: 0, sounds: 0, ear: 3 }), null);
});

// Two "voices" saying the same thing: bursts with gaps, pitch from `st`.
const units = Array.from({ length: 5 }, (_, i) => [`w${i}`, 0.35 + i * 0.4, 0.35 + (i + 1) * 0.4, 0]);
// Each unit gets its own vowel (formant), so there is something to line up besides pitch.
const FORMANT = [500, 1800, 900, 2600, 1300];
const say = (st, base, rate = 1) => {
  const sr = 16000, lead = 0.35, dur = 2 / rate, x = new Float32Array(Math.round((lead + dur + 0.4) * sr));
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = (i / sr - lead) * rate;
    if (t < 0 || t >= 2) { x[i] = 1e-4 * Math.sin(i * 1.7); continue; }
    const k = Math.floor(t / 0.4), u = (t % 0.4) / 0.4, hz = base * 2 ** (st(t / 2) / 12);
    ph += (2 * Math.PI * hz) / sr;
    for (let h = 1; h * hz < 4000; h++) x[i] += Math.sin(h * ph) * (0.1 + Math.exp(-(((h * hz - FORMANT[k]) / 250) ** 2)));
    x[i] *= 0.12 * (0.15 + Math.sin(Math.PI * u));
  }
  return x;
};
const tune = (p) => 5 * Math.sin(2 * Math.PI * p) - 3 * p;

test('sentence comparison: another voice on the same tune is good, a level voice is flat', () => {
  const ref = say(tune, 200);
  const same = compareSentence(ref, units, say(tune, 120));
  assert.ok(same.follow > 0.8, `follow ${same.follow}`);
  assert.ok(Math.abs(same.tempo - 1) < 0.1);
  assert.equal(adviseSentence(same, 'en').key, 'good');
  const flat = compareSentence(ref, units, say((p) => 0.2 * tune(p), 120));
  assert.ok(flat.range < RANGE.en.flat);
  assert.equal(adviseSentence(flat, 'en').key, 'flat');
  assert.equal(compareSentence(ref, units, new Float32Array(16000)), null);
});

test('audio alignment follows a slower take', () => {
  const al = alignAudio(say(tune, 200), say(tune, 200, 0.8));
  assert.ok(Math.abs(al.at(1.35) - (0.35 + 1 / 0.8)) < 0.15, `${al.at(1.35)}`);
});

test('live pitch follows the voice and stays quiet in silence', () => {
  const x = synth(() => 180, () => 1, 0.6, { noiseDb: -70 }), live = new LivePitch(), pts = [];
  for (let i = 0; i < x.length; i += 2048) pts.push(...live.push(x.slice(i, i + 2048), 16000));
  assert.ok(pts.length > 30);
  assert.ok(pts.every(([t, hz]) => t > 0.25 && t < 1.05 && Math.abs(hz - 180) < 6), JSON.stringify(pts.find(([t, hz]) => t < 0.25 || t > 1.05 || Math.abs(hz - 180) > 6)));
});

test('melody rows never overflow and keep every unit once', () => {
  for (const [widths, max] of [[[50, 60, 40, 80, 30, 90], 160], [[400], 300], [[10, 10], 300], [Array(24).fill(28), 350]]) {
    const rows = melodyRows(widths, max);
    assert.equal(rows[0][0], 0); assert.equal(rows.at(-1)[1], widths.length);
    rows.forEach(([a, b], i) => { if (i) assert.equal(a, rows[i - 1][1]); const w = widths.slice(a, b).reduce((s, v) => s + v, 0); assert.ok(w <= max || b - a === 1); });
  }
  assert.deepEqual(melodyRows([], 100), []);
});

test('phrases: every sentence is covered once, English cuts match the words', () => {
  const src = readFileSync(new URL('../src/data/phrases.js', import.meta.url), 'utf8');
  for (const lang of LANGS) for (const { file: base, voices } of practiceClips(lang, library[lang], MELODY)) for (const file of voices) {
    const parts = phrasesOf(file), { units } = MELODY[file];
    assert.equal(parts[0][0], 0, file); assert.equal(parts.at(-1)[1], units.length, file);
    parts.forEach(([a, b], i) => { assert.ok(a < b, file); if (i) assert.equal(a, parts[i - 1][1], file); assert.ok(cutMelody(MELODY[file], [a, b]).pitch.length > 3, `${file} ${a}`); });
    if (lang !== 'en') continue;
    const line = src.split('\n').find((l) => l.includes(`'${base}'`)).replace(/^[^:]*: '|',$/g, '').replace(/\\'/g, "'");
    assert.equal(line.split(' | ').join(' '), units.map((u) => u[0]).join(' '), file);
    assert.equal(line.split(' | ').length, parts.length, file);
  }
  assert.ok(BROKEN.has('en/06.mp3') && !practiceClips('en', library.en, MELODY).some((c) => c.file === 'en/06.mp3'));
});

test('one phrase: the same tune is good, a level voice is flat, times stay on the clip', () => {
  const ref = say(tune, 200), part = (x, a, b) => x.slice(Math.round(a * 16000), Math.round(b * 16000)), own = units.slice(1, 4);
  const good = comparePhrase(ref, own, part(say(tune, 120), 0.7, 2));
  assert.equal(advisePhrase(good, 'en').key, 'good');
  assert.ok(good.user[0][0] >= own[0][1] - 0.01 && good.user.at(-1)[0] <= own.at(-1)[2] + 0.01);
  assert.equal(advisePhrase(comparePhrase(ref, own, part(say((p) => 0.15 * tune(p), 120), 0.7, 2)), 'en').key, 'flat');
  assert.equal(comparePhrase(ref, own, new Float32Array(16000)), null);
});

test('the drill takes the phrase that went flat, or the first ones when the take is unclear', () => {
  const ref = say(tune, 200), parts = [[0, 2], [2, 5]];
  const x = say((p) => (p < 0.4 ? tune(p) : tune(0.4) + 0.1 * (tune(p) - tune(0.4))), 120), c = compareSentence(ref, units, x);
  assert.ok(c.sure);
  assert.ok(weakPhrases(ref, units, x, c, parts, 'en').some(([a]) => a === 2));
  assert.deepEqual(weakPhrases(ref, units, x, null, [[0, 1], [1, 2], [2, 3], [3, 5]], 'en'), [[0, 1], [1, 2], [2, 3]]);
  assert.deepEqual(weakPhrases(ref, units, x, c, [[0, 5]], 'en'), [[0, 5]]);
});

test('shadowing score: a flat voice never beats a moving one', () => {
  assert.equal(moveScore({ range: 12, refRange: 12, follow: 0.8 }), 100);
  assert.ok(moveScore({ range: 4, refRange: 12, follow: 1 }) < 60);
  assert.ok(moveScore({ range: 12, refRange: 12, follow: -0.5 }) === 70);
});

test('sentences due come first, then new ones, then the one that returns soonest', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((file) => ({ file }));
  const done = { a: { last: '2027-01-01', due: '2027-01-20' }, b: { last: '2027-01-01', due: '2027-01-09' }, c: { last: '2027-01-01', due: '2027-01-05' }, e: { n: 1, good: '2026-12-27', day: '2026-12-27' } };
  assert.deepEqual(orderSentences(list, done, '2027-01-10').map((c) => c.file), ['c', 'b', 'd', 'e', 'a']);
});

test('melodies carry no octave slips: English and Chinese clips rarely jump ten semitones at once', () => {
  for (const lang of ['en', 'zh']) {
    let jumps = 0, n = 0;
    for (const [file, { pitch }] of Object.entries(MELODY)) if (file.startsWith(lang)) pitch.forEach(([t, st], i) => { if (i && t - pitch[i - 1][0] < 0.05) { n++; jumps += Math.abs(st - pitch[i - 1][1]) > 9; } });
    assert.ok(jumps / n < 0.004, `${lang}: ${jumps} of ${n}`);
  }
});

test('measuring again: asked for at 30 and 90 days, a late one is not asked for twice', () => {
  const c = (day, o = {}) => ({ probe: 2, day, clips: [{ file: 'en/01.mp3', range: 4, tempo: 1.4 }], levels: { intonation: 1, rhythm: 2, word: 0, sounds: 0, ear: 3 }, ...o });
  const at = (checks, day) => { const r = nextRecheck(checks, 2, day); return r && [r.days, r.day, r.due]; };
  assert.equal(at([], '2027-01-01'), null);
  assert.equal(at([c('2027-01-01', { clips: [] })], '2027-03-01'), null);
  assert.equal(at([c('2027-01-01', { probe: 1 })], '2027-03-01'), null);
  assert.deepEqual(at([c('2027-01-01')], '2027-01-10'), [30, '2027-01-31', false]);
  assert.deepEqual(at([c('2027-01-01')], '2027-02-10'), [30, '2027-01-31', true]);
  assert.deepEqual(at([c('2027-01-01'), c('2027-01-28')], '2027-02-10'), [90, '2027-04-01', false]);
  assert.deepEqual(at([c('2027-01-01')], '2027-05-01'), [90, '2027-04-01', true]);
  assert.deepEqual(at([c('2027-01-01'), c('2027-04-02')], '2027-04-03'), [180, '2027-06-30', false]);
});

test('before and after: only the same probe, only what was measured both times', () => {
  const c = (day, range, levels, probe = 2) => ({ probe, day, clips: [{ file: 'en/01.mp3', range, tempo: 1.4 }], levels });
  const a = c('2027-01-01', 4, { intonation: 1, rhythm: 3, word: 0, ear: 2 }), b = c('2027-01-31', 8, { intonation: 2, rhythm: 2, word: 3, ear: 2 });
  assert.equal(compareChecks([a], 2), null);
  assert.equal(compareChecks([a, c('2027-01-01', 5, a.levels)], 2), null);
  const g = compareChecks([c('2026-12-01', 20, a.levels, 1), a, b], 2);
  assert.deepEqual([g.days, g.up, g.down, g.range], [30, ['intonation'], ['rhythm'], [4, 8]]);
  assert.ok(!('word' in g.axes));
});

test('other readers: files exist, words are those of the sentence, the check sentences have none', () => {
  let n = 0;
  for (const lang of LANGS) for (const clip of library[lang]) for (const v of clip.more || []) {
    n++;
    assert.ok(existsSync(new URL(`../audio/shadow/${v.file}`, import.meta.url)) && MELODY[v.file], v.file);
    assert.ok(!PROBE[lang].clips.includes(clip.file));
    assert.equal(phrasesOf(v.file).at(-1)[1], MELODY[v.file].units.length);
  }
  assert.ok(n >= 25, `${n}`);
});
