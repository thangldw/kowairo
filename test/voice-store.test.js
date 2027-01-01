import assert from 'node:assert/strict';
import test from 'node:test';

const kept = new Map([['kowairo.progress.v1', JSON.stringify({ items: { ja: { 箸1: { attempts: 3, passed: true, best: 90 } } }, days: { last: '2026-01-01', streak: 4 } })]]);
let full = false;
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem(k, v) { if (full) throw new Error('QuotaExceededError'); kept.set(k, v); }, removeItem: (k) => kept.delete(k), key: (i) => [...kept.keys()][i], get length() { return kept.size; } };
const s = await import('../src/store.js');

test('voice checks: old progress still reads, languages stay apart, the draft ends the check', () => {
  assert.equal(s.getProgress('ja').箸1.best, 90);
  assert.deepEqual(s.getVoiceChecks('ja'), []);
  s.saveVoiceDraft('ja', { probe: 1, ears: [true] });
  assert.deepEqual(s.getVoiceDraft('ja', 1).ears, [true]);
  assert.equal(s.getVoiceDraft('ja', 2), null);
  assert.equal(s.getVoiceDraft('en', 1), null);
  s.saveVoiceCheck('ja', { probe: 1, day: s.today(), levels: { ear: 3 } });
  assert.equal(s.getVoiceDraft('ja', 1), null);
  assert.equal(s.getVoiceChecks('ja').length, 1);
  assert.equal(s.getVoiceChecks('en').length, 0);
  s.patchVoiceCheck('ja', { words: ['match'] });
  assert.deepEqual(s.getVoiceChecks('ja')[0].words, ['match']);
  assert.equal(s.getProgress('ja').箸1.best, 90);
});

test('a draft from another day is not continued', () => {
  s.saveVoiceDraft('ja', { probe: 1, ears: [] });
  const d = JSON.parse(kept.get('kowairo.progress.v1'));
  d.voiceDraft.ja.day = '2026-01-01';
  kept.set('kowairo.progress.v1', JSON.stringify(d));
  assert.equal(s.getVoiceDraft('ja', 1), null);
});

test('when nothing can be stored, results last for the visit', () => {
  full = true;
  s.saveVoiceCheck('en', { probe: 1, day: s.today(), levels: {} });
  assert.equal(s.getVoiceChecks('en').length, 1);
  full = false;
  s.saveSentence('en', 'en/05.mp3', true);
  assert.equal(s.getVoiceChecks('en').length, 1);
  assert.equal(s.getSentences('en')['en/05.mp3'].n, 1);
});

test('a finished sentence comes back later, once per day; the first range is kept', () => {
  s.saveSentence('en', 'en/07.mp3', false, 4.26); s.saveSentence('en', 'en/07.mp3', true, 9);
  assert.equal(s.getSentences('en')['en/07.mp3'].range, 4.3);
  const a = s.finishSentence('en', 'en/07.mp3', true);
  assert.ok(a.due > s.today() && a.interval === 2);
  assert.equal(s.finishSentence('en', 'en/07.mp3', false).interval, 2);
  assert.equal(s.finishSentence('en', 'en/99.mp3', true), undefined);
});

test('shadowing scores from the old scale do not block new ones, and their stars still count', () => {
  const d = JSON.parse(kept.get('kowairo.progress.v1'));
  d.shadow = { ja: { 'ja/01.mp3#0': { best: 95, n: 4 } } };
  kept.set('kowairo.progress.v1', JSON.stringify(d));
  assert.deepEqual(s.saveShadow('ja', 'ja/01.mp3#0', 62), { best: 62, record: false });
  assert.equal(s.badgeFacts().shadowStars, 3);
  assert.deepEqual(s.saveShadow('ja', 'ja/01.mp3#0', 80), { best: 80, record: true });
});
