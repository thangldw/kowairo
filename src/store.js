// Practice history, kept on the device only.

import { nextSchedule, nextStreak } from './session.js';

const KEY = 'kowairo.progress.v1';
const OLD_KEY = 'intona.progress.v1'; // the app's working name before release; read once so early progress carries over
export const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in local time

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)) || { items: {} };
  } catch {
    return { items: {} };
  }
}

function write(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable: progress is not kept */ }
}

export function getProgress(lang) {
  return read().items[lang] || {};
}

export function saveAttempt(lang, itemId, verdict, score) {
  const data = read();
  const byLang = (data.items[lang] ||= {});
  const p = (byLang[itemId] ||= { attempts: 0, passed: false, best: 0 });
  p.attempts++;
  if (verdict === 'match') { p.passed = true; p.best = Math.max(p.best, score); }
  // Only the first attempt of the day schedules the item; same-day retries do not push it out.
  if (p.last !== today()) Object.assign(p, nextSchedule(p, verdict, today()), { last: today() });
  const log = (data.log ||= {});
  log[today()] = (log[today()] || 0) + 1;
  write(data);
}

export function getStreak() {
  const d = read().days;
  if (!d) return { streak: 0, doneToday: false };
  const alive = d.last === today() || nextStreak(d, today()).streak > 1;
  return { streak: alive ? d.streak : 0, doneToday: d.last === today() };
}

export function markDayDone() {
  const data = read();
  data.days = nextStreak(data.days, today());
  write(data);
}

export function getVoiceHz() {
  return read().voiceHz || null;
}

export function saveVoiceHz(hz) {
  const data = read();
  // Slow running average so one odd take does not move the hum far from the learner's voice.
  data.voiceHz = data.voiceHz ? data.voiceHz * 0.8 + hz * 0.2 : hz;
  write(data);
}

// The language the learner chose to practise; null until they pick one on first launch.
export function getLang() {
  return read().lang || null;
}

export function saveLang(lang) {
  const data = read();
  if (data.lang === lang) return;
  data.lang = lang;
  write(data);
}

// Attempts per day, keyed by YYYY-MM-DD, across all languages.
export function getLog() {
  return read().log || {};
}

// Running tally per skill (accent type, tone, stress position): { key: { label, right, total } }.
export function getSkills(lang) {
  return read().skills?.[lang] || {};
}

export function saveSkills(lang, results) {
  const data = read();
  const byLang = ((data.skills ||= {})[lang] ||= {});
  for (const r of results) {
    const s = (byLang[r.key] ||= { label: r.label, right: 0, total: 0 });
    s.total++;
    if (r.ok) s.right++;
  }
  write(data);
}

// Level-up tests passed: { levelId: { day, right, total } }. A later fail does not remove a pass.
export function getLevelPasses(lang) {
  return read().levels?.[lang] || {};
}

export function saveLevelPass(lang, levelId, right, total) {
  const data = read();
  (((data.levels ||= {})[lang] ||= {})[levelId]) = { day: today(), right, total };
  write(data);
}

// Per-sound scoring is opt-in per language (it needs a model download).
export function getSoundScoring(lang) {
  return !!read().sounds?.[lang];
}

export function saveSoundScoring(lang, on) {
  const data = read();
  (data.sounds ||= {})[lang] = on;
  write(data);
}
