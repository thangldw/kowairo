// Practice history, kept on the device only.

import { addStat } from './lab.js';
import { boardRow, nextSchedule, nextStreak } from './session.js';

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

// The current profile's first language (vi, ja or en): the language of the Mandarin feedback.
export function getL1() {
  const p = readProfiles();
  return p.list.find((x) => x.id === p.current)?.l1 || 'vi';
}
export function saveL1(l1) {
  const p = readProfiles(), x = p.list.find((y) => y.id === p.current);
  if (x && ['vi', 'ja', 'en'].includes(l1)) { x.l1 = l1; writeProfiles(p); }
}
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

// Used only when the browser refuses to store: progress then lasts until the page is closed.
const memory = {};

function read() {
  const key = keyOf(readProfiles().current);
  if (memory[key]) return JSON.parse(memory[key]);
  try {
    return JSON.parse(localStorage.getItem(key) ?? (key === KEY ? localStorage.getItem(OLD_KEY) : null)) || { items: {} };
  } catch {
    return { items: {} };
  }
}

function write(data) {
  const key = keyOf(readProfiles().current), text = JSON.stringify(data);
  try { localStorage.setItem(key, text); delete memory[key]; } catch { memory[key] = text; }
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

// Recorded takes today (all practice kinds that log), for the daily goal ring.
export function getTodayTakes() {
  return read().log?.[today()] || 0;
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

// Reading voice, device-wide because voices differ per machine: { rate, voice: { 'ja-JP': name } }.
const VOICE_KEY = 'kowairo.voice';
export function getVoicePref() {
  try { const p = JSON.parse(localStorage.getItem(VOICE_KEY)); if (p && typeof p === 'object') return { rate: 0.85, voice: {}, ...p }; } catch { /* default */ }
  return { rate: 0.85, voice: {} };
}
export function saveVoicePref(pref) {
  try { localStorage.setItem(VOICE_KEY, JSON.stringify(pref)); } catch { /* storage unavailable */ }
}

// Look of the app, device-wide: { theme: 'system' | 'light' | 'dark', text: 'normal' | 'large' | 'xlarge' }.
const UI_KEY = 'kowairo.ui';
export function getUiPref() {
  try { const p = JSON.parse(localStorage.getItem(UI_KEY)); if (p && typeof p === 'object') return { theme: 'system', text: 'normal', ...p }; } catch { /* default */ }
  return { theme: 'system', text: 'normal' };
}
export function saveUiPref(pref) {
  try { localStorage.setItem(UI_KEY, JSON.stringify(pref)); } catch { /* storage unavailable */ }
  applyUiPref(pref);
}
export function applyUiPref(pref = getUiPref()) {
  const root = document.documentElement;
  if (pref.theme === 'light' || pref.theme === 'dark') root.dataset.theme = pref.theme; else delete root.dataset.theme;
  if (pref.text === 'large' || pref.text === 'xlarge') root.dataset.text = pref.text; else delete root.dataset.text;
}

// One row per profile for the household board, most takes this week first.
export function profileBoard() {
  const p = readProfiles();
  return p.list.map((x) => {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(keyOf(x.id))); } catch { /* unreadable: counts as empty */ }
    return { id: x.id, name: x.name, current: x.id === p.current, ...boardRow(data, today()) };
  }).sort((a, b) => b.takes - a.takes || b.streak - a.streak);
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

// A new reading for sentences already kept: { id: { reading, custom } }.
export function rereadMine(lang, changes) {
  const data = read();
  for (const e of data.mine?.[lang] || []) if (changes[e.id]) Object.assign(e, changes[e.id]);
  write(data);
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

// Shadowing on library clips: { 'file#phrase': { best: 0..100, n: takes, day } }. Each take also
// counts as practice for the day (log and streak). Returns the new best and whether it beat the old.
export function getShadow(lang) {
  return read().shadow?.[lang] || {};
}

export function saveShadow(lang, key, score) {
  const data = read();
  const log = (data.log ||= {});
  log[today()] = (log[today()] || 0) + 1;
  let record = false, best = score;
  if (key) {
    const e = (((data.shadow ||= {})[lang] ||= {})[key] ||= { best: 0, n: 0, v: 2 });
    // Scores from before version 2 favoured flat voices and cannot be compared: start again, but
    // the stars they earned still count towards badges.
    if (e.v !== 2) Object.assign(e, { old: e.best, best: 0, v: 2 });
    record = e.best > 0 && score > e.best;
    e.best = Math.max(e.best, score); e.n++; e.day = today();
    best = e.best;
  }
  write(data);
  markDayDone();
  return { best, record };
}

// Badges already shown as new, so each one is announced once: [id].
export function getSeenBadges() {
  return read().badgesSeen || [];
}

export function saveSeenBadges(ids) {
  const data = read();
  data.badgesSeen = [...new Set([...(data.badgesSeen || []), ...ids])];
  write(data);
}

// Everything the badges are computed from, across languages.
export function badgeFacts() {
  const data = read(), log = data.log || {};
  const shadow = Object.values(data.shadow || {}).flatMap((byKey) => Object.values(byKey));
  return {
    bestStreak: Math.max(data.days?.best || 0, getStreak().streak),
    takes: Object.values(log).reduce((a, b) => a + b, 0),
    activeDays: Object.keys(log).length,
    shadowTakes: shadow.reduce((a, e) => a + e.n, 0),
    shadowStars: shadow.reduce((a, e) => a + shadowStars(Math.max(e.best, e.old || 0)), 0),
    dictation: Object.values(data.dictation || {}).reduce((a, d) => a + Object.values(d).filter((v) => v >= 0.8).length, 0),
    stories: Object.values(data.storyDone || {}).reduce((a, d) => a + Object.keys(d).length, 0),
    languages: Object.keys(data.daily || {}).filter((l) => Object.keys(data.daily[l]).length).length,
  };
}

// Stars for a shadowing score (moveScore in scoring/intonation.js, 0..100).
export function shadowStars(score) {
  return score >= 88 ? 3 : score >= 75 ? 2 : score >= 60 ? 1 : 0;
}

// Dictation: best share heard per clip, { file: 0..1 }.
export function getDictation(lang) {
  return read().dictation?.[lang] || {};
}

export function saveDictation(lang, file, score) {
  const data = read(), d = ((data.dictation ||= {})[lang] ||= {});
  if (!(d[file] >= score)) { d[file] = Math.round(score * 100) / 100; write(data); }
}

// Practice labs: { stats: { 'sound/<group>': [right, total] }, say: [word keys to speak], rounds, best }.
const MAX_LAB_WORDS = 20;
export function getLab(lang) {
  return { stats: {}, say: [], rounds: 0, best: {}, ...read().lab?.[lang] };
}
const editLab = (lang, fn) => {
  const data = read(), lab = { stats: {}, say: [], rounds: 0, best: {}, ...data.lab?.[lang] };
  fn(lab);
  (data.lab ||= {})[lang] = lab;
  write(data);
};
export const saveLabAnswer = (lang, group, ok) => editLab(lang, (lab) => { lab.stats[group] = addStat(lab.stats[group], ok); });
// New words go to the end; past the limit the oldest leave.
export const addLabWords = (lang, keys) => editLab(lang, (lab) => { lab.say = [...lab.say, ...keys.filter((k) => !lab.say.includes(k))].slice(-MAX_LAB_WORDS); });
export const saveLabRound = (lang, which, right, total) => editLab(lang, (lab) => {
  lab.rounds++;
  lab.best[which] = Math.max(lab.best[which] || 0, Math.round((100 * right) / total));
});

// The 30-second reading: [{ day, score }] per language, newest last. A second check on the
// same day replaces the first, so the list shows change over time.
const MAX_READINGS = 12;
export const getReadings = (lang) => (read().voice?.[lang] || []).filter((e) => e.score !== undefined);
export function saveReading(lang, entry) {
  const data = read(), list = (data.voice?.[lang] || []).filter((e) => e.levels || e.day !== entry.day);
  (data.voice ||= {})[lang] = [...list, entry].slice(-MAX_READINGS);
  write(data);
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

// Voice checks per language, oldest first; the first one is the mark later checks are heard against.
// { probe: version, day, ears, clips, words, sounds, free, levels } (see src/ui/measure-screen.js).
// Kept under `checks`: `voice` belongs to the 30-second reading, whose entries hold only a score.
// Checks made before the two were separated are still in `voice`.
const checksIn = (data, lang) => data.checks?.[lang] || (data.voice?.[lang] || []).filter((e) => e.levels);
export function getVoiceChecks(lang) {
  return checksIn(read(), lang);
}

export function saveVoiceCheck(lang, check) {
  const data = read();
  (data.checks ||= {})[lang] = [...checksIn(data, lang), check];
  if (data.voiceDraft) delete data.voiceDraft[lang];
  write(data);
}

// Adds to the latest check (the words are read later, once the phoneme model is on the device).
export function patchVoiceCheck(lang, patch) {
  const data = read(), list = checksIn(data, lang);
  if (list.length) { Object.assign(list.at(-1), patch); (data.checks ||= {})[lang] = list; write(data); }
}

// A check left half-way can be picked up on the same day only, so one result never mixes two days.
export function getVoiceDraft(lang, probe) {
  const d = read().voiceDraft?.[lang];
  return d && d.day === today() && d.probe === probe ? d : null;
}

export function saveVoiceDraft(lang, draft) {
  const data = read();
  if (draft) (data.voiceDraft ||= {})[lang] = { ...draft, day: today() }; else if (data.voiceDraft) delete data.voiceDraft[lang];
  write(data);
}

// The learner chose to start from zero, or closed the invitation: do not lead with the check again.
export function getVoiceSkipped(lang) {
  return !!read().voiceSkipped?.[lang];
}

export function saveVoiceSkipped(lang) {
  const data = read();
  (data.voiceSkipped ||= {})[lang] = today();
  write(data);
}

// Practice sentences: { file: { n: takes, day, good: day of the first good take or null,
// range: semitones in the first take, last: day the loop was last finished, interval, due } }.
export function getSentences(lang) {
  return read().sentences?.[lang] || {};
}

const logTake = (data) => { const log = (data.log ||= {}); log[today()] = (log[today()] || 0) + 1; };

// One take of a sentence, or of a phrase in it (good stays false then).
export function saveSentence(lang, file, good, range = null) {
  const data = read();
  logTake(data);
  const e = (((data.sentences ||= {})[lang] ||= {})[file] ||= { n: 0, good: null });
  e.n++; e.day = today();
  if (range !== null) e.range ??= Math.round(range * 10) / 10;
  if (good) e.good ||= today();
  write(data);
  markDayDone();
}

// The loop on a sentence is finished: when it comes back. Only the first time in a day counts.
export function finishSentence(lang, file, good) {
  const data = read(), e = data.sentences?.[lang]?.[file];
  if (!e || e.last === today()) return e;
  Object.assign(e, nextSchedule(e, good ? 'match' : 'mismatch', today()), { last: today() });
  write(data);
  return e;
}

// Backup: every key this app owns, as one JSON file. Importing replaces what is on the device.
const BACKUP_PREFIX = 'kowairo.';
function backupKeys(storage) {
  const keys = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k.startsWith(BACKUP_PREFIX)) keys[k] = storage.getItem(k);
  }
  return keys;
}

// Folder sync (desktop app): the backup is one file in a shared folder. `meta` is what this device
// last wrote or took in: { hash, exported }. It lives outside the backup itself.
const SYNC_META = 'kowairo-device.sync';
export function backupHash(storage = localStorage) {
  const keys = backupKeys(storage);
  let h = 5381;
  for (const k of Object.keys(keys).sort()) for (const ch of `${k}\u0000${keys[k]}\u0000`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
export function getSyncMeta() { try { return JSON.parse(localStorage.getItem(SYNC_META)) || {}; } catch { return {}; } }
export function saveSyncMeta(meta) { try { localStorage.setItem(SYNC_META, JSON.stringify(meta)); } catch { /* storage unavailable */ } }
// `remote` is the exported stamp of the file in the folder, or null. When another device wrote it:
// 'pull' if this device has nothing new since its last sync, otherwise 'offer' (the learner chooses,
// since the file is taken whole). 'push': this device has changes to write. 'idle': nothing to do.
export function syncAction({ hash, meta, remote }) {
  if (remote && remote !== meta.exported) return meta.exported && hash === meta.hash ? 'pull' : 'offer';
  return !remote || hash !== meta.hash ? 'push' : 'idle';
}

// Which language a pasted text is in: kana means Japanese; Han alone follows the current language
// when that is Japanese, otherwise Mandarin; Latin letters mean English.
export function guessLang(text, current) {
  if (/[ぁ-ゖァ-ヺ]/.test(text)) return 'ja';
  if (/[一-鿿]/.test(text)) return current === 'ja' ? 'ja' : 'zh';
  return /[A-Za-z]/.test(text) ? 'en' : current;
}

export function exportBackup(storage = localStorage) {
  const keys = backupKeys(storage);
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

// The learning path: { at: unit id or null at the end, units: { id: { read, ear, test, done } },
// today: { day, review, step, weak } }. `today` ticks off the parts of the day.
export function getPath(lang) {
  const path = read().path?.[lang];
  if (!path) return null;
  return path.today?.day === today() ? path : { ...path, today: { day: today() } };
}

export function startPath(lang, at, done = []) {
  const data = read(), units = data.path?.[lang]?.units || {};
  for (const id of done) units[id] = { ...units[id], done: units[id]?.done || today() };
  (data.path ||= {})[lang] = { ...data.path?.[lang], at, units };
  write(data);
}

export function patchPathUnit(lang, unitId, patch) {
  const data = read(), path = data.path?.[lang] || ((data.path ||= {})[lang] = { at: unitId, units: {} });
  path.units[unitId] = { ...path.units[unitId], ...patch };
  write(data);
}

export function tickPath(lang, part, value = true) {
  const data = read(), path = data.path?.[lang];
  if (!path) return;
  if (path.today?.day !== today()) path.today = { day: today() };
  path.today[part] = value;
  write(data);
}
