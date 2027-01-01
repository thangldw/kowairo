// The learning path: the course units in order, each with five steps, and where the learner stands.
// Nothing is locked; the path only says what comes next. Pure functions; store and UI call them.

import { N_POINTS } from './dsp/contour.js';

export const STEPS = ['read', 'ear', 'say', 'sent', 'test'];
export const SAY_SIZE = 8, TEST_SIZE = 10, TEST_PASS = 0.8, EAR_SIZE = 8, REVIEW_SIZE = 8, WEAK_SIZE = 3;

// An item is through once it was said right, or tried on two occasions: the scorer can be wrong, and
// a missed item returns in the daily review anyway.
export const through = (p) => !!p && (p.passed || p.attempts >= 2);

// saved: { at, units: { id: { read, ear, test: { right, total }, done } } }; sents: the unit's sentence items.
export function stepsOf(unit, sents, saved, progress) {
  const u = saved?.units?.[unit.id] || {}, n = (items) => items.filter((it) => through(progress[it.id])).length;
  const say = n(unit.items), sent = n(sents);
  return [
    { key: 'read', done: !!u.read }, { key: 'ear', done: !!u.ear },
    { key: 'say', done: say === unit.items.length, n: say, of: unit.items.length },
    { key: 'sent', done: sent === sents.length, n: sent, of: sents.length },
    { key: 'test', done: !!u.done, last: u.test || null },
  ];
}
export const nextStep = (steps) => steps.find((s) => !s.done)?.key || null;

// The unit after `id` that is not done yet; past the end, the first one left behind; null when all are done.
export function unitAfter(units, saved, id) {
  const at = units.findIndex((u) => u.id === id), open = (u) => !saved.units?.[u.id]?.done;
  return (units.slice(at + 1).find(open) || units.find(open))?.id || null;
}

// Where to start, from what is known: { at, done: unit ids already learned, why: [sentences] }.
// A first guess from a few takes; the learner can pick another unit.
export function place({ units, progress, check, skipped }) {
  const done = units.filter((u) => u.items.filter((it) => progress[it.id]?.passed).length >= 0.8 * u.items.length).map((u) => u.id);
  const at = (id) => units.findIndex((u) => u.id === id), why = [];
  let start = 0;
  if (check) {
    const words = (check.words || []).filter((v) => v !== 'uncertain'), right = words.filter((v) => v === 'match').length;
    const { ears = [], sounds, levels = {} } = check, clear = sounds?.n ? sounds.ok / sounds.n : null;
    if (words.length >= 4 && clear !== null) {
      why.push(`App nghe rõ ${sounds.ok} trên ${sounds.n} âm bạn đọc${clear < 0.6 ? ', nên đi lại từ từng âm một' : ', nên bỏ qua phần Nhập môn'}.`);
      if (clear >= 0.6) why.push(`Bạn nói đúng cao độ ${right} trên ${words.length} từ ngắn.`);
      const share = right / words.length;
      start = clear < 0.6 ? 0 : share < 0.5 ? at('b1') : share < 0.8 || clear < 0.8 ? at('b2') : levels.intonation === 3 && levels.rhythm === 3 ? at('a1') : at('i1');
    } else {
      start = at('b1');
      if (ears.length) why.push(`Bạn nghe đúng ${ears.filter(Boolean).length} trên ${ears.length} giai điệu.`);
      why.push('Lần đo này chưa xét được từng âm, nên app chọn bài đầu của cấp Cơ bản.', 'Nếu chưa đọc được chữ kana, bạn nên bắt đầu từ Nhập môn.');
    }
  } else if (skipped && !done.length) why.push('Bạn mới bắt đầu, nên đi từ năm nguyên âm.');
  if (done.length) {
    why.unshift(`Bạn đã nói đúng phần lớn các mục của ${done.length} bài, những bài đó được tính là đã xong.`);
    start = Math.max(start, at(done.at(-1)) + 1);
  } else if (!check && !skipped) {
    const begun = units.findIndex((u) => u.items.some((it) => progress[it.id]));
    if (begun >= 0) { start = begun; why.push('Đây là bài bạn đang luyện dở.'); }
  }
  const open = units.slice(start).find((u) => !done.includes(u.id)) || units.find((u) => !done.includes(u.id));
  return { at: open?.id || null, done, why };
}

const entry = (groups, e) => groups.find((g) => g.id === e.unitId).items[e.idx];

// Items due for review, longest overdue first.
export function reviewQueue(groups, progress, today, size = REVIEW_SIZE) {
  return groups.flatMap((g) => g.items.map((it, idx) => ({ unitId: g.id, idx, review: true, due: progress[it.id]?.due })))
    .filter((e) => e.due && e.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)).slice(0, size)
    .map(({ due, ...e }) => e);
}

// The next items of a unit to say: those not through yet, or all of them again once the step is done.
export function sayQueue(group, progress, size = SAY_SIZE) {
  const all = group.items.map((it, idx) => ({ unitId: group.id, idx, review: false })), left = all.filter((e) => !through(progress[group.items[e.idx].id]));
  return (left.length ? left : all).slice(0, size);
}

function shuffler(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  return (list) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

// The unit's short test: up to three of its sentences, the rest single items. `seed` changes the draw.
export function testQueue(unit, sentGroup, seed, size = TEST_SIZE) {
  const mix = shuffler(seed), all = (g) => mix(g.items.map((_, idx) => ({ unitId: g.id, idx, review: false })));
  const sents = all(sentGroup).slice(0, Math.max(3, size - unit.items.length));
  return [...all(unit).slice(0, size - sents.length), ...sents];
}
export const testPassed = (right, total) => total > 0 && right / total >= TEST_PASS;

// A few items for a weak spot, from the part of the path already reached, leaving out what is due today.
export function weakQueue(groups, progress, today, has, size = WEAK_SIZE) {
  const all = groups.flatMap((g) => g.items.map((it, idx) => ({ unitId: g.id, idx, review: false })));
  const fits = all.filter((e) => { const it = entry(groups, e), p = progress[it.id]; return p && !(p.due && p.due <= today) && p.last !== today && has(it, p); });
  return fits.sort((a, b) => progress[entry(groups, a).id].best - progress[entry(groups, b).id].best).slice(0, size);
}

// A verdict on a whole item from its per-sound chips. One sound in ten may be off: the model mishears too.
export function chipsVerdict(chips) {
  const off = chips.filter((c) => c.verdict !== 'ok' && c.verdict !== 'unclear').length;
  return off <= Math.floor(chips.length / 10) ? 'match' : 'mismatch';
}

// ---------- listening questions ----------

// A hummed line that stays level and then rises or falls at the end.
const tail = (up) => Array.from({ length: N_POINTS }, (_, i) => { const t = i / (N_POINTS - 1); return 1 - 2 * t + (t > 0.78 ? ((t - 0.78) / 0.22) * (up ? 7 : -5) : 0); });
// A hummed sentence, falling gently, with one part lifted.
function lifted(weights, at) {
  const sum = weights.reduce((a, b) => a + b, 0), from = weights.slice(0, at).reduce((a, b) => a + b, 0) / sum, to = from + weights[at] / sum;
  return Array.from({ length: N_POINTS }, (_, i) => { const t = i / (N_POINTS - 1), x = (t - from) / (to - from); return 1 - 4 * t + (x > 0 && x < 1 ? 7 * Math.sin(Math.PI * x) : 0); });
}

// Eight questions for a unit: { play: { say } | { raw, sec } | { item, id }, prompt, options: [{ id, label, sub, item }], answer }.
// `item`+`id` is a pitch pattern for the driver to draw and hum; `say` is read by the device's voice.
export function earQuestions(unit, pairs, driver, size = EAR_SIZE, rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length)], mix = (list) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const sets = Object.values(unit.items.reduce((m, it) => { if (it.set) (m[it.set] ||= []).push(it); return m; }, {})).filter((g) => g.length > 1);
  const kind = unit.items[0].kind || 'prosody';
  let pool;
  if (pairs) pool = pairs.map((p) => () => ({ options: mix(p).map((t) => ({ id: t, label: t })), answer: pick(p), voice: true }));
  else if (kind === 'terminal') pool = unit.items.map((it) => () => {
    const up = rand() < 0.5;
    return { prompt: it.text.replace(/[。？]$/, ''), play: { raw: tail(up), sec: 1.4 }, options: [{ id: 'fall', label: 'Câu kể', sub: 'cuối câu đi xuống' }, { id: 'rise', label: 'Câu hỏi', sub: 'cuối câu đi lên' }], answer: up ? 'rise' : 'fall' };
  });
  else if (kind === 'focus') pool = unit.items.map((it) => () => {
    const at = Math.floor(rand() * (it.parts.length));
    return { prompt: it.text, play: { raw: lifted(it.weights, at), sec: 2.4 }, options: it.parts.map((p, i) => ({ id: String(i), label: p })), answer: String(at) };
  });
  else if (sets.length && kind === 'listen') pool = sets.map((g) => () => ({ options: mix(g).map((it) => ({ id: it.text, label: it.text, sub: it.reading === it.text ? it.vi : `${it.reading}, ${it.vi}` })), answer: pick(g).text, voice: true }));
  else if (sets.length) pool = sets.map((g) => () => {
    const it = pick(g);
    return { play: { item: it, id: driver.expectedId(it) }, options: mix(g).map((o) => ({ id: o.id, label: o.k, sub: o.vi, item: o, pattern: driver.expectedId(o) })), answer: it.id };
  });
  else pool = unit.items.map((it) => () => {
    const exp = driver.expectedId(it), far = (id) => [...id].filter((c, i) => c !== exp[i]).length;
    const others = mix(driver.candidateIds(it).filter((id) => id !== exp)).sort((a, b) => far(a) - far(b)).slice(0, 2), ids = mix([exp, ...others]), id = pick(ids);
    return { prompt: it.k, play: { item: it, id }, options: ids.map((o) => ({ id: o, label: driver.patternName(it, o), item: it, pattern: o })), answer: id };
  });
  const out = [];
  while (out.length < size) out.push(...mix(pool));
  return out.slice(0, size).map((make) => { const q = make(); return q.voice ? { ...q, play: { say: q.answer.split(' / ') } } : q; });
}
