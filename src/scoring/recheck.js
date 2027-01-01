// Measuring again: which check is the mark, when the next one is due, and what changed.
// Checks of another probe version used other items or other limits and are never compared.
import { addDays } from '../session.js';
import { mean } from '../dsp/util.js';
import { AXES } from './profile.js';

const MARKS = [30, 90], EVERY = 90, EARLY = 5; // days; a check up to EARLY days ahead counts for the mark
const spoken = (c) => c.clips?.length > 0;

// The first check with recordings; when that day has several, its last one (its recordings are the ones kept).
export function markOf(checks, version) {
  const own = checks.filter((c) => c.probe === version && spoken(c));
  return own.filter((c) => c.day === own[0]?.day).at(-1) || null;
}

// { days: 30 | 90 | 180..., day, due } or null when there is nothing to compare a new check with.
export function nextRecheck(checks, version, today) {
  const mark = markOf(checks, version);
  if (!mark) return null;
  const last = checks.filter((c) => c.probe === version && spoken(c)).at(-1).day;
  for (let i = 0; ; i++) {
    const days = MARKS[i] ?? MARKS.at(-1) + EVERY * (i - MARKS.length + 1);
    const after = MARKS[i + 1] ?? MARKS.at(-1) + EVERY * (i - MARKS.length + 2);
    // Passed without a check but the next mark has come: only the later one is asked for.
    if (last < addDays(mark.day, days - EARLY) && today < addDays(mark.day, after)) return { days, day: addDays(mark.day, days), due: today >= addDays(mark.day, days) };
  }
}

// The latest check against the mark, or null. axes: { axis: [before, after] } where both were
// measured; clips: per sentence said both times; up/down: axes whose level changed.
export function compareChecks(checks, version) {
  const from = markOf(checks, version), to = checks.filter((c) => c.probe === version && spoken(c)).at(-1);
  if (!from || to.day <= from.day) return null;
  const axes = {};
  for (const a of AXES) if (from.levels[a] && to.levels[a]) axes[a] = [from.levels[a], to.levels[a]];
  const clips = to.clips.flatMap((c) => { const b = from.clips.find((x) => x.file === c.file); return b ? [{ file: c.file, before: b, after: c }] : []; });
  const avg = (k, side) => mean(clips.map((c) => c[side][k]));
  return {
    from, to, axes, clips, days: Math.round((new Date(to.day) - new Date(from.day)) / 864e5),
    up: AXES.filter((a) => axes[a] && axes[a][1] > axes[a][0]), down: AXES.filter((a) => axes[a] && axes[a][1] < axes[a][0]),
    range: clips.length ? [avg('range', 'before'), avg('range', 'after')] : null, tempo: clips.length ? [avg('tempo', 'before'), avg('tempo', 'after')] : null,
  };
}
