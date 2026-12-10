// Daily session planning: which items to practise today, and when a practised item is due
// again. Pure functions; the store and the UI call them.

export const SESSION_SIZE = 10;
const MAX_REVIEWS = 6;
const MAX_SELF_RATED = 3; // self-rated drills need more effort from the learner; keep them few
const MAX_INTERVAL = 30;

export function addDays(day, n) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('sv');
}

// Spaced repetition: a miss comes back tomorrow; each success pushes the item further out.
export function nextSchedule(prev, verdict, today) {
  if (verdict !== 'match') return { interval: 0, due: addDays(today, 1) };
  const interval = prev?.interval ? Math.min(MAX_INTERVAL, prev.interval * 3) : 2;
  return { interval, due: addDays(today, interval) };
}

const MAX_TARGETED = 4; // new items pulled forward because they train the weakest skill

// Due reviews first, then new items: a few that train the weakest skill, the rest in course
// order. `prefer(item)` says whether an item trains that skill. Returns [{ unitId, idx, review }].
export function buildQueue(lesson, progress, today, size = SESSION_SIZE, prefer = null, maxSelfRated = MAX_SELF_RATED) {
  const due = [], fresh = [];
  for (const unit of lesson.groups) {
    unit.items.forEach((item, idx) => {
      const p = progress[item.id];
      if (!p) fresh.push({ unitId: unit.id, idx, kind: item.kind, targeted: !!prefer?.(item) });
      else if (p.due && p.due <= today) due.push({ unitId: unit.id, idx, kind: item.kind, review: true, due: p.due });
    });
  }
  due.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const queue = due.slice(0, MAX_REVIEWS);
  const targeted = fresh.filter((e) => e.targeted).slice(0, MAX_TARGETED);
  const ordered = [...targeted, ...fresh.filter((e) => !targeted.includes(e))];
  let selfRated = queue.filter((e) => e.kind === 'listen').length;
  for (const e of ordered) {
    if (queue.length >= size) break;
    if (e.kind === 'listen' && selfRated >= maxSelfRated) continue;
    if (e.kind === 'listen') selfRated++;
    queue.push(e);
  }
  return queue.map(({ unitId, idx, review }) => ({ unitId, idx, review: !!review }));
}

// Quick fix: the items the learner keeps missing, worst first. Never-passed items come first
// (most attempts first), then passed items with a low best score. Self-rated listening items have
// no score and are left out. Returns [{ unitId, idx, review: true }].
export function buildFixQueue(lesson, progress, size = 5, lowBest = 70) {
  const weak = [];
  for (const unit of lesson.groups) {
    unit.items.forEach((item, idx) => {
      const p = progress[item.id];
      if (!p?.attempts || item.kind === 'listen') return;
      if (!p.passed) weak.push({ unitId: unit.id, idx, rank: 1000 + p.attempts });
      else if (p.best < lowBest) weak.push({ unitId: unit.id, idx, rank: lowBest - p.best });
    });
  }
  weak.sort((a, b) => b.rank - a.rank);
  return weak.slice(0, size).map(({ unitId, idx }) => ({ unitId, idx, review: true }));
}

// A short diagnostic: the same number of machine-scored items for every skill, taken round-robin
// so that stopping early still leaves the skills evenly sampled. `skillsOf(item)` returns keys.
export function buildCheck(lesson, skillsOf, perSkill = 3, size = 12) {
  const bySkill = new Map();
  for (const unit of lesson.groups) {
    unit.items.forEach((item, idx) => {
      if (item.kind) return;
      for (const key of new Set(skillsOf(item))) {
        if (!bySkill.has(key)) bySkill.set(key, []);
        bySkill.get(key).push({ unitId: unit.id, idx, id: item.id });
      }
    });
  }
  const queue = [], seen = new Set();
  for (let round = 0; round < perSkill; round++) {
    for (const list of bySkill.values()) {
      const pick = list.find((e) => !seen.has(e.id));
      if (!pick || queue.length >= size) continue;
      seen.add(pick.id);
      queue.push({ unitId: pick.unitId, idx: pick.idx, review: false });
    }
  }
  return queue;
}

export const LEVEL_PASS = 0.8;

// Level-up test: machine-scored items only, spread evenly over the level's units. `seed` (the
// day) changes which items are drawn, so a retake on another day is not the same paper.
// Register drills are left out: they are judged against a paired sentence, not on their own.
export function buildLevelTest(level, seed, size = 10) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const lists = level.units.map((unit) => {
    const list = unit.items.map((item, idx) => ({ unitId: unit.id, idx, item })).filter(({ item }) => item.kind !== 'listen' && item.mode !== 'register');
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }).filter((l) => l.length);
  const queue = [];
  for (let round = 0; queue.length < size && lists.some((l) => l[round]); round++) {
    for (const l of lists) if (l[round] && queue.length < size) queue.push({ unitId: l[round].unitId, idx: l[round].idx, review: false });
  }
  return queue;
}

// Unanswered items count as wrong: the pass mark is over the whole paper.
export function levelResult(results, total) {
  const right = Object.values(results).filter((v) => v === 'match').length;
  return { right, total, passed: total > 0 && right / total >= LEVEL_PASS };
}

// The skill most worth targeting: lowest accuracy among those tried at least `minTotal` times
// and not yet reliable. Returns its key, or null when nothing stands out.
export function weakestSkill(skills, minTotal = 3, reliable = 0.8) {
  let worst = null, worstAcc = reliable;
  for (const [key, s] of Object.entries(skills || {})) {
    const acc = s.right / s.total;
    if (s.total >= minTotal && acc < worstAcc) { worst = key; worstAcc = acc; }
  }
  return worst;
}

export function nextStreak(days, today) {
  if (days?.last === today) return days;
  const streak = days?.last === addDays(today, -1) ? days.streak + 1 : 1;
  return { last: today, streak, best: Math.max(streak, days?.best || days?.streak || 0) };
}

// A drill on one sound: the items that contain it, spread over the course, starting at a different
// point each day so repeat drills do not replay the same words first.
export function buildSoundDrill(lesson, has, seed = '', size = SESSION_SIZE) {
  const all = [];
  for (const unit of lesson.groups) unit.items.forEach((item, idx) => { if (has(item)) all.push({ unitId: unit.id, idx, review: false }); });
  if (all.length <= size) return all;
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const step = all.length / size, start = h % all.length;
  return Array.from({ length: size }, (_, k) => all[(start + Math.floor(k * step)) % all.length]);
}

// Weekly totals for the last `n` weeks (Monday to Sunday), oldest first:
// [{ start: 'YYYY-MM-DD', takes, right }], from daily [takes, right] pairs.
export function weeklyTotals(daily, today, n = 8) {
  const d = new Date(`${today}T12:00:00`), back = (d.getDay() + 6) % 7; // days since Monday
  const monday = addDays(today, -back);
  return Array.from({ length: n }, (_, i) => {
    const start = addDays(monday, -7 * (n - 1 - i));
    let takes = 0, right = 0;
    for (let k = 0; k < 7; k++) { const v = daily[addDays(start, k)]; if (v) { takes += v[0]; right += v[1]; } }
    return { start, takes, right };
  });
}

// A profile's last seven days across all languages, from its stored data (null when it has none):
// { takes, right, days (days practised), streak }.
export function boardRow(data, today) {
  let takes = 0, right = 0;
  const days = new Set();
  for (const daily of Object.values(data?.daily || {})) {
    for (let k = 0; k < 7; k++) { const day = addDays(today, -k), v = daily[day]; if (v) { takes += v[0]; right += v[1]; days.add(day); } }
  }
  const d = data?.days, alive = d && (d.last === today || d.last === addDays(today, -1));
  return { takes, right, days: days.size, streak: alive ? d.streak : 0 };
}

// Items that together cover as many different sounds as possible, for the placement test:
// greedy set cover over items with at most `maxKeys` sounds (words, not sentences).
// `keysOf(item)` returns the item's sound keys. Returns [{ unitId, idx }].
export function buildSoundCover(lesson, keysOf, max = 12, maxKeys = 8) {
  const cand = [];
  for (const unit of lesson.groups) unit.items.forEach((item, idx) => {
    const keys = keysOf(item);
    if (keys.length && keys.length <= maxKeys) cand.push({ unitId: unit.id, idx, keys });
  });
  const covered = new Set(), out = [];
  while (out.length < max) {
    let best = null, gain = 0;
    for (const c of cand) {
      if (c.used) continue;
      const g = c.keys.reduce((n, k) => n + (covered.has(k) ? 0 : 1), 0);
      if (g > gain) { best = c; gain = g; }
    }
    if (!best) break;
    best.used = true; best.keys.forEach((k) => covered.add(k));
    out.push({ unitId: best.unitId, idx: best.idx, review: false });
  }
  return out;
}

// Pace towards a goal { level, date }: how many new items a day finish the course up to that level
// by that date. Counts items never practised in the levels up to and including the goal level.
export function planPace(lesson, progress, goal, today) {
  const upto = lesson.levels.findIndex((l) => l.id === goal.level);
  const items = lesson.levels.slice(0, upto + 1).flatMap((l) => l.units).flatMap((u) => u.items);
  const remaining = items.filter((it) => !progress[it.id]).length;
  const days = Math.max(1, Math.round((new Date(`${goal.date}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000) + 1);
  return { total: items.length, remaining, days, perDay: Math.ceil(remaining / days), late: goal.date < today };
}

// Session size and self-rated allowance for a pace: the day's share of new items plus room for reviews.
export const MAX_GOAL_SESSION = 30;
export function goalSession(perDay) {
  const size = Math.min(MAX_GOAL_SESSION, Math.max(SESSION_SIZE, perDay + 4));
  return { size, maxSelfRated: Math.max(3, Math.ceil(size * 0.4)) };
}
