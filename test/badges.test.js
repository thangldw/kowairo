import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, badgeStatus, newBadges } from '../src/badges.js';
import { nextStreak } from '../src/session.js';

test('badges: progress is capped at the goal and earned at it', () => {
  const st = badgeStatus({ bestStreak: 5, takes: 600 });
  const by = Object.fromEntries(st.map((b) => [b.id, b]));
  assert.equal(by['streak-3'].earned, true);
  assert.equal(by['streak-7'].earned, false);
  assert.equal(by['streak-7'].have, 5);
  assert.equal(by['takes-500'].have, 500);
  assert.equal(st.length, BADGES.length);
});

test('badges: only earned and unseen ones are new', () => {
  const fresh = newBadges({ bestStreak: 7 }, ['streak-3']).map((b) => b.id);
  assert.deepEqual(fresh, ['streak-7']);
});

test('streak keeps its best run after a break', () => {
  let d = nextStreak(undefined, '2026-12-01');
  d = nextStreak(d, '2026-12-02');
  d = nextStreak(d, '2026-12-03');
  d = nextStreak(d, '2026-12-10');
  assert.equal(d.streak, 1);
  assert.equal(d.best, 3);
});

test('quick fix: never-passed items first (most attempts), then low bests; listening left out', async () => {
  const { buildFixQueue } = await import('../src/session.js');
  const lesson = { groups: [{ id: 'u', items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd', kind: 'listen' }, { id: 'e' }, { id: 'f' }] }] };
  const progress = {
    a: { attempts: 2, passed: false }, b: { attempts: 5, passed: false }, c: { attempts: 3, passed: true, best: 50 },
    d: { attempts: 9, passed: false }, e: { attempts: 1, passed: true, best: 95 },
  };
  assert.deepEqual(buildFixQueue(lesson, progress).map((e) => e.idx), [1, 0, 2]);
});
