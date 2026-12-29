import assert from 'node:assert/strict';
import test from 'node:test';

import { EN_PRON } from '../src/data/lab/en-pron.js';
import { LABS } from '../src/data/lab/index.js';
import { MOUTH } from '../src/ui/mouth.js';
import { addStat, buildRound, groupWeight, isSteady, lengthOf, practiceItem, ROUND, wordKey, wordOf, wordsOf } from '../src/lab.js';
import { spokenKana } from '../src/phoneme/japanese.js';
import { kanaToPhonemes } from '../src/phoneme/kana.js';
import { spokenPinyin } from '../src/phoneme/mandarin.js';
import { DRIVERS } from '../src/scoring/langs.js';
import { REDUCED_SYMBOLS } from '../src/phoneme/prosody.js';

const LANGS = Object.keys(LABS);
// A small repeatable generator (mulberry32), so a failure can be replayed.
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('lab data: groups are complete, the marked part is inside the word, ids are unique', () => {
  for (const lang of LANGS) {
    const beatIds = new Set();
    for (const which of ['sound', 'beat']) {
      const { title, lead, groups } = LABS[lang][which];
      assert.ok(title && lead);
      assert.equal(new Set(groups.map((g) => g.id)).size, groups.length, `${lang}/${which}: duplicate group id`);
      for (const g of groups) {
        const at = `${lang}/${which}/${g.id}`;
        assert.ok(/^[\w-]+$/.test(g.id) && g.sec && g.title && g.rules.length, at);
        if (which === 'sound') {
          assert.ok(g.readings.length >= 2, `${at}: needs two readings`);
          assert.equal(new Set(g.readings.map((r) => r.label)).size, g.readings.length, `${at}: duplicate reading`);
          const shows = wordsOf(g).map((w) => w.show);
          assert.equal(new Set(shows).size, shows.length, `${at}: a word is listed twice`);
          for (const r of g.readings) {
            assert.ok(r.how && r.words.length, `${at} ${r.label}`);
            if (r.mouth) assert.ok(MOUTH[r.mouth], `${at}: no diagram ${r.mouth}`);
            for (const w of r.words) assert.ok(w.from >= 0 && w.to > w.from && w.to <= w.show.length && w.vi, `${at} ${w.show}`);
          }
        } else {
          for (const it of g.items) {
            assert.ok(!beatIds.has(it.id), `${at}: duplicate ${it.id}`);
            beatIds.add(it.id);
            const d = DRIVERS[lang];
            assert.ok(it.vi && d.candidateIds(it).includes(d.expectedId(it)), `${at} ${it.id}`);
          }
        }
      }
    }
  }
});

test('lab rounds: every group makes a full set of answerable questions with one right answer', () => {
  for (const lang of LANGS) for (const which of ['sound', 'beat']) {
    const lab = LABS[lang][which], d = DRIVERS[lang];
    for (const [i, groups] of [lab.groups, ...lab.groups.map((g) => [g])].entries()) for (let seed = 1; seed <= 12; seed++) {
      const at = `${lang}/${which}/${i ? groups[0].id : 'all'} seed ${seed}`;
      const round = buildRound(lang, which, lab, groups, {}, ROUND, seeded(seed * 97 + i));
      assert.equal(round.length, ROUND, `${at}: ${round.length} questions`);
      for (const q of round) {
        assert.ok(q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length, `${at} ${q.kind}`);
        assert.ok(groups.includes(q.group), at);
        if (q.kind === 'oddSound') {
          assert.equal(q.options.filter((o) => o.label === q.options[q.answer].label).length, 1, `${at}: two odd words`);
          assert.equal(new Set(q.options.map((o) => o.label)).size, 2, at);
        } else if (q.kind === 'oddBeat') {
          const pats = q.options.map((o) => d.expectedId(o));
          assert.equal(pats.filter((p) => p === pats[q.answer]).length, 1, at);
          assert.equal(new Set(pats).size, 2, at);
          assert.equal(new Set(q.options.map((o) => lengthOf(lang, o))).size, 1, `${at}: words of different length`);
        } else assert.equal(new Set(q.options).size, q.options.length, `${at} ${q.kind}: same choice twice`);
      }
    }
  }
});

test('lab words become practice items that can be spoken and scored', () => {
  const VOWEL = /[aeiouæɑɒɔəɚɛɜɪʊʌᵻɐ]/;
  assert.ok(REDUCED_SYMBOLS.length);
  for (const lang of LANGS) for (const which of ['sound', 'beat']) for (const g of LABS[lang][which].groups) for (const w of wordsOf(g)) {
    const key = wordKey(which, g, w), it = practiceItem(lang, LABS[lang], key);
    assert.ok(it?.id && it.vi && it.lab, key);
    assert.equal(it.kind, which === 'sound' ? 'listen' : undefined, key);
    if (lang === 'en') {
      assert.ok(it.custom.phones.length, `${key}: no phonemes`);
      // Model-based stress scoring needs one vowel per syllable.
      if (which === 'beat') assert.equal(it.custom.phones.filter((p) => VOWEL.test(p)).length, it.syllables.length, key);
      assert.ok(EN_PRON[which === 'sound' ? w.show : w.id.slice(2)][0].startsWith('/'), key);
    }
  }
  // Japanese and Mandarin words carry what the sound models need: kana, or pinyin with tones.
  const target = { ja: (it) => kanaToPhonemes(spokenKana(it) || '').length > 0, zh: (it) => spokenPinyin(it)?.length > 0 };
  for (const lang of ['ja', 'zh']) for (const which of ['sound', 'beat']) for (const g of LABS[lang][which].groups) for (const w of wordsOf(g))
    assert.ok(target[lang](practiceItem(lang, LABS[lang], wordKey(which, g, w))), `${lang}/${which}/${g.id}`);
  assert.equal(spokenKana(practiceItem('ja', LABS.ja, 'sound/wa/わたしは')), 'わたしわ');
  const zi = practiceItem('zh', LABS.zh, 'sound/de/觉得');
  assert.deepEqual([zi.text, zi.py, zi.tones], ['觉得', ['jué', 'de'], [2, 0]]);
  assert.equal(practiceItem('en', LABS.en, 'sound/a/nothing-here'), null);
  assert.equal(practiceItem('en', LABS.en, 'beat/W:gone9'), null);
});

test('Mandarin lab: spoken tones only, and every wrong tone has advice', () => {
  for (const g of LABS.zh.beat.groups) for (const it of g.items) {
    const id = it.tones.join('');
    assert.ok(!id.includes('33'), it.hanzi);
    assert.equal([...it.hanzi].length, it.py.length, it.hanzi);
    for (let i = 0; i < id.length; i++) assert.ok(DRIVERS.zh.fix(it, id, `${id.slice(0, i)}x${id.slice(i + 1)}`)[0].includes(it.hanzi[i]), it.hanzi);
  }
  for (let s = 0; s < 40; s++) for (const q of buildRound('zh', 'beat', LABS.zh.beat, LABS.zh.beat.groups, {}, ROUND, seeded(s)))
    if (q.kind === 'pattern') assert.ok(q.options.every((o) => !o.includes('33')), q.item.hanzi);
});

test('English lab: the stress mark in the transcription agrees with the stressed syllable', () => {
  const nucleus = /aɪ|aʊ|ɔɪ|eɪ|oʊ|[ɑɔiuɝ]ː|[æəɪeʊʌi]/g;
  for (const g of LABS.en.beat.groups) for (const it of g.items) {
    const ipa = EN_PRON[it.id.slice(2)][0], before = ipa.slice(0, ipa.indexOf('ˈ'));
    assert.ok(ipa.includes('ˈ'), `${it.word}: no stress mark in ${ipa}`);
    assert.equal((before.match(nucleus) || []).length, it.stress, `${it.word} ${ipa}`);
  }
});

test('lab rounds favour groups that are new or often missed; old mistakes fade', () => {
  assert.ok(groupWeight([2, 10]) > groupWeight([10, 10]));
  assert.ok(groupWeight(undefined) > groupWeight([9, 10]));
  let st;
  for (let i = 0; i < 10; i++) st = addStat(st, false);
  assert.equal(isSteady(st), false);
  for (let i = 0; i < 40; i++) st = addStat(st, true);
  assert.ok(isSteady(st) && st[1] <= 21);
  const lab = LABS.en.sound, weak = lab.groups[3], stats = Object.fromEntries(lab.groups.map((g) => [g.id, g === weak ? [0, 10] : [10, 10]]));
  let hits = 0;
  for (let s = 0; s < 200; s++) hits += buildRound('en', 'sound', lab, lab.groups, stats, ROUND, seeded(s)).filter((q) => q.group === weak).length;
  assert.ok(hits / 200 > 1.2, `weak group came up ${hits / 200} times a round`); // 10/26 = 0.38 without weighting
  assert.ok(wordOf(buildRound('en', 'sound', lab, [weak], {}, 1, seeded(1))[0]));
});

test('lab progress is stored per language and the speaking list stays bounded', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const { getLab, saveLabAnswer, addLabWords, saveLabRound } = await import('../src/store.js');
  assert.deepEqual(getLab('en'), { stats: {}, say: [], rounds: 0, best: {} });
  saveLabAnswer('en', 'sound/a', true); saveLabAnswer('en', 'sound/a', false);
  assert.deepEqual(getLab('en').stats['sound/a'], [1, 2]);
  addLabWords('en', ['sound/a/cat', 'sound/a/cake']); addLabWords('en', ['sound/a/cat']);
  assert.deepEqual(getLab('en').say, ['sound/a/cat', 'sound/a/cake']);
  addLabWords('en', Array.from({ length: 30 }, (_, i) => `k${i}`));
  assert.equal(getLab('en').say.length, 20);
  saveLabRound('en', 'beat', 7, 10); saveLabRound('en', 'beat', 5, 10);
  assert.deepEqual([getLab('en').rounds, getLab('en').best.beat], [2, 70]);
  assert.deepEqual(getLab('ja').say, []);
});
