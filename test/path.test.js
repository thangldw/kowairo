import assert from 'node:assert/strict';
import test from 'node:test';
import { LESSONS } from '../src/data/index.js';
import { EAR_PAIRS, SENTENCES } from '../src/data/path-ja.js';
import { chipsVerdict, earQuestions, nextStep, place, reviewQueue, sayQueue, stepsOf, testPassed, testQueue, unitAfter, weakQueue } from '../src/path.js';
import { kanaToPhonemes } from '../src/phoneme/kana.js';
import { spokenKana } from '../src/phoneme/japanese.js';
import { DRIVERS } from '../src/scoring/langs.js';

const { groups, levels } = LESSONS.ja, units = levels.flatMap((l) => l.units), unit = (id) => units.find((u) => u.id === id), sents = (id) => groups.find((g) => g.id === `${id}-s`);
const passed = (items) => Object.fromEntries(items.map((it) => [it.id, { passed: true, attempts: 1, best: 90 }]));

test('every unit of the path has sentences that can be scored sound by sound', () => {
  assert.equal(units.length, 16);
  for (const u of units) {
    assert.ok(SENTENCES[u.id].length >= 4, u.id);
    for (const it of SENTENCES[u.id]) { const kana = spokenKana(it); assert.ok(kana && kanaToPhonemes(kana).length, it.text); assert.ok(it.vi); }
  }
  const ids = groups.flatMap((g) => g.items.map((it) => it.id));
  assert.equal(new Set(ids).size, ids.length, 'item ids are unique');
  assert.equal(spokenKana(sents('f1').items[3]), 'うえわあおい');
  assert.equal(spokenKana(sents('b1').items[0]), 'はしをつかいます');
});

test('steps follow each other, and a missed item does not hold the learner back', () => {
  const u = unit('b2'), s = sents('b2').items;
  assert.equal(nextStep(stepsOf(u, s, null, {})), 'read');
  const saved = { units: { b2: { read: 'x', ear: 'x' } } };
  assert.equal(nextStep(stepsOf(u, s, saved, {})), 'say');
  const progress = passed(u.items);
  progress[u.items[0].id] = { passed: false, attempts: 1 };
  assert.equal(nextStep(stepsOf(u, s, saved, progress)), 'say');
  assert.deepEqual(sayQueue(u, progress), [{ unitId: 'b2', idx: 0, review: false }]);
  progress[u.items[0].id].attempts = 2;
  assert.equal(nextStep(stepsOf(u, s, saved, progress)), 'sent');
  assert.equal(nextStep(stepsOf(u, s, saved, { ...progress, ...passed(s) })), 'test');
  assert.equal(nextStep(stepsOf(u, s, { units: { b2: { read: 1, ear: 1, done: 1 } } }, { ...progress, ...passed(s) })), null);
});

test('after the last unit come those left behind, then the end', () => {
  const done = (ids) => ({ units: Object.fromEntries(ids.map((id) => [id, { done: 'x' }])) });
  assert.equal(unitAfter(units, done(['b1']), 'b1'), 'b2');
  assert.equal(unitAfter(units, done(units.slice(4).map((u) => u.id)), 'a5'), 'f1');
  assert.equal(unitAfter(units, done(units.map((u) => u.id)), 'a5'), null);
});

test('the starting unit follows the voice check, earlier progress and the beginner choice', () => {
  const at = (o) => place({ units, progress: {}, check: null, skipped: false, ...o }).at, w = (m, n = 8) => Array.from({ length: n }, (_, i) => (i < m ? 'match' : 'mismatch'));
  assert.equal(at({ skipped: true }), 'f1');
  assert.equal(at({ check: { ears: [true], words: [], sounds: null, levels: {} } }), 'b1');
  assert.equal(at({ check: { words: w(8), sounds: { ok: 8, n: 20 } } }), 'f1');
  assert.equal(at({ check: { words: w(3), sounds: { ok: 18, n: 20 } } }), 'b1');
  assert.equal(at({ check: { words: w(5), sounds: { ok: 18, n: 20 } } }), 'b2');
  assert.equal(at({ check: { words: w(8), sounds: { ok: 19, n: 20 } } }), 'i1');
  const old = place({ units, progress: passed([...unit('f1').items, ...unit('b1').items]), check: null, skipped: false });
  assert.equal(old.at, 'b2'); assert.deepEqual(old.done, ['f1', 'b1']);
  assert.equal(at({ progress: passed(unit('b3').items.slice(0, 2)) }), 'b3');
  assert.equal(place({ units, progress: passed(units.flatMap((u) => u.items)), check: null, skipped: false }).at, null);
});

test('the day: due items oldest first, weak items only from what was already practised', () => {
  const [a, b, c] = unit('b1').items, day = '2027-01-10', p = { [a.id]: { due: '2027-01-09', best: 0 }, [b.id]: { due: '2027-01-02', best: 0 }, [c.id]: { due: '2027-01-20', last: '2027-01-08', best: 40 } };
  assert.deepEqual(reviewQueue(groups, p, day).map((e) => e.idx), [1, 0]);
  assert.deepEqual(weakQueue(groups, p, day, () => true).map((e) => e.idx), [2]);
});

test('the unit test mixes items and sentences and is redrawn by its seed', () => {
  for (const u of units) {
    const q = testQueue(u, sents(u.id), 's');
    assert.ok(q.length >= 9 && q.length <= 10, `${u.id} ${q.length}`);
    assert.equal(new Set(q.map((e) => e.unitId + e.idx)).size, q.length);
    assert.ok(q.filter((e) => e.unitId.endsWith('-s')).length >= 3);
  }
  assert.notDeepEqual(testQueue(unit('b1'), sents('b1'), '1'), testQueue(unit('b1'), sents('b1'), '2'));
  assert.ok(testPassed(8, 10) && !testPassed(7, 10) && !testPassed(0, 0));
  const chips = (n, bad) => Array.from({ length: n }, (_, i) => ({ verdict: i < bad ? 'wrong' : i === bad ? 'unclear' : 'ok' }));
  assert.deepEqual([chipsVerdict(chips(5, 0)), chipsVerdict(chips(5, 1)), chipsVerdict(chips(12, 1)), chipsVerdict(chips(12, 2))], ['match', 'mismatch', 'match', 'mismatch']);
});

test('every unit has eight listening questions whose answer is among different options', () => {
  for (const u of units) for (let k = 0; k < 20; k++) {
    const qs = earQuestions(u, EAR_PAIRS[u.id], DRIVERS.ja);
    assert.equal(qs.length, 8);
    for (const q of qs) {
      assert.ok(q.options.length >= 2 && q.options.some((o) => o.id === q.answer), u.id);
      assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
      assert.ok(q.play.say || q.play.raw?.every(Number.isFinite) || q.play.item, u.id);
      const pat = q.options.filter((o) => o.item).map((o) => o.pattern);
      assert.equal(new Set(pat).size, pat.length, `${u.id}: two options sound the same`);
    }
  }
});
