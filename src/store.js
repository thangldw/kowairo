// Practice history, kept on the device only.

import { nextSchedule, nextStreak } from './session.js';

const KEY = 'kowairo.progress.v1';
const OLD_KEY = 'intona.progress.v1'; // the app's working name before release; read once so early progress carries over
import { addResults, pronunciationIndex } from './scoring/sound-profile.js';

export const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in local time

// Profiles: several people on one device, each with their own progress. The first profile keeps
// the original storage key, so existing progress stays where it is; others get KEY.<id>.
const PROFILES_KEY = 'kowairo.profiles';
const DEFAULT_PROFILE = { id: 'default', name: 'Tôi' };
function readProfiles() {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILES_KEY));
    if (p?.list?.length && p.list.some((x) => x.id === p.current)) return p;
  } catch { /* fall through */ }
  return { current: 'default', list: [DEFAULT_PROFILE] };
}
const writeProfiles = (p) => { try { localStorage.setItem(PROFILES_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } };
const keyOf = (id) => (id === 'default' ? KEY : `${KEY}.${id}`);

export const getProfiles = () => readProfiles();
export function addProfile(name) {
  const p = readProfiles(), id = `p${Date.now().toString(36)}`;
  p.list.push({ id, name: name.trim().slice(0, 24) || 'Người dùng' });
  p.current = id;
  writeProfiles(p);
  return id;
}
export function switchProfile(id) {
  const p = readProfiles();
  if (p.list.some((x) => x.id === id)) { p.current = id; writeProfiles(p); }
}
export function renameProfile(id, name) {
  const p = readProfiles(), x = p.list.find((y) => y.id === id);
  if (x && name.trim()) { x.name = name.trim().slice(0, 24); writeProfiles(p); }
}
// Removes a profile and its progress. The last remaining profile cannot be removed.
export function removeProfile(id) {
  const p = readProfiles();
  if (p.list.length < 2 || !p.list.some((x) => x.id === id)) return false;
  p.list = p.list.filter((x) => x.id !== id);
  if (p.current === id) p.current = p.list[0].id;
  writeProfiles(p);
  try { localStorage.removeItem(keyOf(id)); } catch { /* storage unavailable */ }
  return true;
}

function read() {
  const key = keyOf(readProfiles().current);
  try {
    return JSON.parse(localStorage.getItem(key) ?? (key === KEY ? localStorage.getItem(OLD_KEY) : null)) || { items: {} };
  } catch {
    return { items: {} };
  }
}

function write(data) {
  try { localStorage.setItem(keyOf(readProfiles().current), JSON.stringify(data)); } catch { /* storage unavailable: progress is not kept */ }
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
  // Per language and day: [takes, takes judged right], for the weekly progress view.
  const daily = ((data.daily ||= {})[lang] ||= {});
  const d = (daily[today()] ||= [0, 0]);
  d[0]++; if (verdict === 'match') d[1]++;
  write(data);
}

export function getStreak() {
  const d = read().days;
  if (!d) return { streak: 0, doneToday: false };
  const alive = d.last === today() || nextStreak(d, today()).streak > 1;
  return { streak: alive ? d.streak : 0, doneToday: d.last === today() };
}

export function markDayDone() {
  globalThis.kowairoDesktop?.markDone(today()); // desktop app: no reminder today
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
export function getDaily(lang) {
  return read().daily?.[lang] || {};
}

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

// Per-sound outcomes over time: { key: { h: '1011…' } } (see scoring/sound-profile.js).
export function getSoundTally(lang) {
  return read().sounds?.[lang] || {};
}

export function saveSoundResults(lang, results) {
  if (!results?.length) return;
  const data = read();
  (data.sounds ||= {})[lang] = addResults(data.sounds[lang] || {}, results);
  // The index at the last practice of each month, for the month-to-month trend.
  const idx = pronunciationIndex(data.sounds[lang]);
  if (idx !== null) ((data.index ||= {})[lang] ||= {})[today().slice(0, 7)] = idx;
  write(data);
}

// The learner's own sentences: [{ id, text, reading, custom, skipped }] per language.
export function getMine(lang) {
  return read().mine?.[lang] || [];
}

export function addMine(lang, entry) {
  const data = read();
  const list = ((data.mine ||= {})[lang] ||= []);
  const id = `M:${Date.now().toString(36)}${list.length}`;
  list.push({ id, ...entry });
  write(data);
  return id;
}

export function removeMine(lang, id) {
  const data = read();
  if (!data.mine?.[lang]) return;
  data.mine[lang] = data.mine[lang].filter((e) => e.id !== id);
  if (data.items?.[lang]) delete data.items[lang][id];
  write(data);
}

// A goal per language: { level, date } (finish the course up to that level by that day).
export function getGoal(lang) {
  return read().goals?.[lang] || null;
}

export function saveGoal(lang, goal) {
  const data = read();
  if (goal) (data.goals ||= {})[lang] = goal; else if (data.goals) delete data.goals[lang];
  write(data);
}

// Dictation: best share heard per clip, { file: 0..1 }.
export function getDictation(lang) {
  return read().dictation?.[lang] || {};
}

export function saveDictation(lang, file, score) {
  const data = read(), d = ((data.dictation ||= {})[lang] ||= {});
  if (!(d[file] >= score)) { d[file] = Math.round(score * 100) / 100; write(data); }
}

// Mini-stories: stories written by Claude (newest first, at most 20) and results per story id.
export function getStories(lang) {
  return read().stories?.[lang] || [];
}

export function saveStory(lang, story) {
  const data = read();
  ((data.stories ||= {})[lang] ||= []).unshift(story);
  data.stories[lang].length = Math.min(data.stories[lang].length, 20);
  write(data);
}

export function getStoryDone(lang) {
  return read().storyDone?.[lang] || {};
}

export function saveStoryDone(lang, id, right, total) {
  const data = read();
  ((data.storyDone ||= {})[lang] ||= {})[id] = { right, total, day: today() };
  write(data);
}

// { 'YYYY-MM': index } per language (see pronunciationIndex).
export function getIndexHistory(lang) {
  return read().index?.[lang] || {};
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

// Backup: every key this app owns, as one JSON file. Importing replaces what is on the device.
const BACKUP_PREFIX = 'kowairo.';
export function exportBackup(storage = localStorage) {
  const keys = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k.startsWith(BACKUP_PREFIX)) keys[k] = storage.getItem(k);
  }
  return JSON.stringify({ app: 'kowairo', format: 1, exported: new Date().toISOString(), keys }, null, 1);
}

export function importBackup(text, storage = localStorage) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Không đọc được file: không phải JSON.'); }
  if (data?.app !== 'kowairo' || data.format !== 1 || typeof data.keys !== 'object' || data.keys === null) throw new Error('Đây không phải file sao lưu của Kowairo.');
  const entries = Object.entries(data.keys);
  if (!entries.every(([k, v]) => k.startsWith(BACKUP_PREFIX) && typeof v === 'string')) throw new Error('File sao lưu có khoá không hợp lệ.');
  for (const [, v] of entries) { try { JSON.parse(v); } catch { throw new Error('File sao lưu bị hỏng.'); } }
  for (let i = storage.length - 1; i >= 0; i--) { const k = storage.key(i); if (k.startsWith(BACKUP_PREFIX)) storage.removeItem(k); }
  for (const [k, v] of entries) storage.setItem(k, v);
  return entries.length;
}
