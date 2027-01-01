import { Player } from './audio/player.js';
import { announceBadges, badgesHtml } from './ui/badges-ui.js';
import { kowaSays, kowaSvg } from './ui/mascot.js';
import { firstFix } from './scoring/profile.js';
import { leaveMeasure, renderMeasure, repaintMeasure } from './ui/measure-screen.js';
import { navHtml, topHtml } from './ui/nav.js';
import { leaveSentence, renderSentence, repaintSentence, sentenceKey } from './ui/sentence-screen.js';
import { planToday, renderToday } from './ui/today-screen.js';
import { leavePathEar, renderPath, renderPathEar, renderPick, renderPlace, stepsHtml, stepTitle } from './ui/path-screen.js';
import { chipsVerdict, earQuestions, nextStep, place, reviewQueue, sayQueue, STEPS, stepsOf, testPassed, testQueue, unitAfter, weakQueue, SAY_SIZE } from './path.js';
import { EAR_PAIRS } from './data/path-ja.js';
import { renderVoice } from './ui/voice-screen.js';
import { celebrate } from './ui/celebrate.js';
import { Recorder, looksLikeBluetooth } from './audio/recorder.js';
import { kindOf, LANGS, LESSONS, LEVELS } from './data/index.js';
import { N_POINTS } from './dsp/contour.js';
import { resample } from './dsp/resample.js';
import { BUNDLED, isDownloaded, loadEngine, MODELS, PAD_SEC, removeModel, supports } from './phoneme/engine.js';
import { trackPitch } from './dsp/pitch.js';
import { scoreEnglish, scoreStress, spokenPhones } from './phoneme/english.js';
import { scoreJapanese, spokenKana, spokenWords } from './phoneme/japanese.js';
import { silences, locatePauses, unitStartsOf } from './scoring/phrasing.js';
import { fromReading, scoreMandarin, spokenPinyin } from './phoneme/mandarin.js';
import { partEdges } from './scoring/sentence.js';
import { leaveFree, renderFree } from './ui/free-screen.js';
import { leaveTalk, renderTalk } from './ui/talk-screen.js';
import { leaveDictation, renderDictation } from './ui/dictation-screen.js';
import { leaveInterpret, renderInterpret } from './ui/interpret-screen.js';
import { PACKS } from './data/packs.js';
import { MODELS as CREDIT_MODELS, LIBRARIES, DATA } from './data/credits.js';
import { nativeCredits } from './audio/native.js';
import { L1_ERRORS, L1_PANEL, L1S, zhSoundLabel } from './data/l1.js';
import { leaveStory, renderStory } from './ui/story-screen.js';
import { leaveHandsfree, renderHandsfree } from './ui/handsfree-screen.js';
import { mouthSvg, playMouth } from './ui/mouth.js';
import { analyze } from './scoring/analyze.js';
import { DRIVERS } from './scoring/langs.js';
import { splitMorae } from './lang/kana.js';
import { pitchItem } from './scoring/listen-pitch.js';
import { alignForDisplay, unitDeviations } from './scoring/score.js';
import { buildTemplate } from './scoring/template.js';
import { assessAccent } from './scoring/ja-accent.js';
import { loadNative, nativeContour, nativeFor, nativeUrl } from './audio/native.js';
import { extractContour } from './dsp/contour.js';
import { readingOf } from './g2p/index.js';
import { loadTakes, removeTakes, saveTake } from './audio/takes.js';
import { LivePitch } from './dsp/live-pitch.js';
import { median } from './dsp/util.js';
import { ask, explainPrompt, explainRequest, getApiKey } from './ai/claude.js';
import { numberItems } from './data/numbers.js';
import { addResults, MIN_INDEX, pronunciationIndex, soundKeysOf, soundLabel, soundResults, weakSounds } from './scoring/sound-profile.js';
import { nPVI, vowelOnsets } from './scoring/rhythm.js';
import { addDays, SESSION_SIZE, buildCheck, buildLevelTest, buildFixQueue, buildQueue, buildSoundDrill, buildSoundCover, planPace, goalSession, weeklyTotals, LEVEL_PASS, levelResult, weakestSkill } from './session.js';
import { PROBE } from './data/probe.js';
import { compareChecks, nextRecheck } from './scoring/recheck.js';
import { applyUiPref, getUiPref, saveUiPref, getLang, getLevelPasses, getLog, getSoundScoring, saveSoundScoring, getProgress, getSkills, getStreak, getTodayTakes, getVoiceHz, markDayDone, saveAttempt, saveLang, saveLevelPass, saveSkills, saveVoiceHz, today, exportBackup, importBackup, getSoundTally, saveSoundResults, getDaily, getMine, addMine, rereadMine, removeMine, getGoal, saveGoal, getProfiles, addProfile, switchProfile, renameProfile, removeProfile, getDictation, saveDictation, getIndexHistory, getVoicePref, saveVoicePref, backupHash, getSyncMeta, saveSyncMeta, syncAction, guessLang, profileBoard, getStories, saveStory, getStoryDone, saveStoryDone, getVoiceChecks, getVoiceSkipped, getL1, saveL1, getLab, saveLabAnswer, addLabWords, saveLabRound, getReadings, saveReading, getPath, startPath, patchPathUnit, tickPath } from './store.js';
import { drawChart } from './ui/chart.js';
import { sparkline } from './ui/spark.js';
import { leaveLab, renderLab } from './ui/lab-screen.js';
import { leaveReading, renderReading } from './ui/reading-screen.js';
import { judgeVoice, passageTarget, runLong } from './voice-check.js';
import { PASSAGES } from './data/passages.js';
import { LABS } from './data/lab/index.js';
import { isSteady, practiceItem } from './lab.js';
import { dayLabel, ICON, QUALITY_TEXT, micErrorText } from './ui/common.js';
import { compactHtml, esc, headText, shortLabel, ttsText, wordHtml } from './ui/notation.js';
import { leaveShadow, renderShadow, repaintShadow } from './ui/shadow-screen.js';

const $app = document.getElementById('app');
const recorder = new Recorder();
const player = new Player();
player.pref = getVoicePref();

let plan = null;     // today's queue: { lang, day, queue, results: {itemId: first verdict}, retried: Set }
let autoTimer = 0;
const registerRef = {}; // ending level of each statement said this session, keyed by lang:set

const state = { screen: 'home', lang: 'ja', session: null, group: null, idx: 0, phase: 'idle', outcome: null, take: null, error: null, rated: null, ear: null, sounds: null };

// iPhone/iPad in a browser tab (not yet installed). iPadOS reports itself as a Mac with touch.
const IOS_BROWSER = (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  && !navigator.standalone;

const KIND_NOTE = {
  prosody: 'App chấm tự động: so đường cao độ của bạn với mọi mẫu có thể có của từ.',
  terminal: 'App chấm tự động hướng lên hoặc xuống của giọng ở cuối câu.',
  focus: 'App chấm tự động: tìm phần câu mà giọng bạn lên cao và mạnh nhất. Giọng đọc mẫu của máy không nhấn được, nên hãy tự nhấn theo phần được tô.',
  chunk: 'App chấm tự động số chỗ bạn ngắt trong câu. Mỗi chỗ ngắt cần lặng khoảng một phần tư giây.',
  listen: 'App chưa chấm được các âm này. Bạn thu âm, nghe lại, so với giọng mẫu rồi tự đánh giá.',
};
const htmlLang = (l) => (l === 'zh' ? 'zh-CN' : l);

// ---------- routing ----------

// The learner's own sentences live in the progress store and appear as one more group, "mine",
// so practice, per-sound scoring, the daily session and spaced review treat them like course items.
function syncMine(lang) {
  const lesson = LESSONS[lang];
  let g = lesson.groups.find((x) => x.id === 'mine');
  if (!g) { g = { id: 'mine', title: 'Câu của tôi', concept: [''], items: [] }; lesson.groups.push(g); }
  g.items = getMine(lang).map((e) => ({ id: e.id, kind: 'listen', text: e.text, reading: e.reading || '', vi: e.vi || '', custom: e.custom, mine: true }));
  if (lang === 'zh') rereadOld();
  return g;
}

// Sentences kept by earlier versions have 一, 不 and 地 with their dictionary tones, so saying them right was
// marked wrong. They are read once more, in the background; a failure (offline) waits for the next visit.
let rereading = false;
async function rereadOld() {
  const old = rereading ? [] : getMine('zh').filter((e) => !e.custom?.spoken && /[一不地]/.test(e.text));
  if (!old.length) return;
  rereading = true;
  try {
    const changes = {};
    for (const e of old) { const r = await readingOf('zh', e.text); if (r) changes[e.id] = { reading: r.shown, custom: { pinyin: r.target, yi: r.yi, spoken: true } }; }
    rereadMine('zh', changes);
    for (const it of LESSONS.zh.groups.find((x) => x.id === 'mine')?.items || []) Object.assign(it, changes[it.id]);
    if (state.lang === 'zh' && document.querySelector('#mine .mine-list') && !document.getElementById('mine-text').value) renderMine();
  } catch { /* tried again next time */ } finally { rereading = false; }
}

// Today's numbers, prices, times and dates: one more virtual group, regenerated each day.
function syncNumbers(lang) {
  const lesson = LESSONS[lang];
  let g = lesson.groups.find((x) => x.id === 'numbers');
  if (!g) { g = { id: 'numbers', title: 'Số, giá tiền, giờ, ngày tháng', concept: [''], items: [], day: null }; lesson.groups.push(g); }
  if (g.day !== today()) { g.items = numberItems(lang, today()); g.day = today(); }
  return g;
}

// Words missed in the practice labs: one more virtual group, so they are spoken, scored and reviewed.
function syncLab(lang) {
  const lesson = LESSONS[lang];
  let g = lesson.groups.find((x) => x.id === 'lab');
  if (!g) { g = { id: 'lab', title: 'Từ cần nói lại', concept: [''], items: [] }; lesson.groups.push(g); }
  g.items = getLab(lang).say.map((key) => practiceItem(lang, LABS[lang], key)).filter(Boolean);
  return g;
}

function parseHash() {
  // The 30-second reading was published at #/voice.
  const [lang, groupId, idx] = location.hash.replace(/^#\/?/, '').replace(/^voice$/, 'reading').split('/');
  if (lang === 'lab') {
    Object.assign(state, { screen: 'lab', group: null, session: null, lang: getLang() || state.lang, lab: { which: groupId, sub: idx } });
    if (!getLang()) state.screen = 'welcome';
    else if (!LABS[state.lang]?.[groupId]) state.screen = 'home';
    return;
  }
  if (lang === 'welcome') { state.screen = 'welcome'; state.group = null; state.session = null; return; }
  if (lang === 'shadow' || lang === 'free' || lang === 'talk' || lang === 'dictation' || lang === 'interpret' || lang === 'handsfree' || lang === 'story' || lang === 'reading' || lang === 'about' || lang === 'settings') { state.screen = lang; state.group = null; state.lang = getLang() || state.lang; return; }
  // A language in the URL is an explicit choice and is remembered; otherwise use the stored one.
  if (LANGS.includes(lang)) saveLang(lang);
  const chosen = getLang();
  state.session = null;
  if (!chosen) { state.screen = 'welcome'; state.group = null; return; }
  state.lang = chosen;
  if (LESSONS[state.lang]) { syncMine(state.lang); syncNumbers(state.lang); syncLab(state.lang); }
  const testLevel = groupId?.startsWith('test-') ? LESSONS[state.lang].levels.find((l) => `test-${l.id}` === groupId) : null;
  const soundKey = groupId?.startsWith('snd~') ? decodeURIComponent(groupId.slice(4)) : null;
  const path = hasPath(state.lang) ? pathRoute(groupId) : null;
  if (path?.step === 'ear') { Object.assign(state, { screen: 'path-ear', group: path.unit }); return; }
  if (hasPath(state.lang) && (groupId === 'place' || groupId === 'pick')) { Object.assign(state, { screen: groupId, group: null, sub: idx || '' }); return; }
  if (path || groupId === 'today' || groupId === 'check' || groupId === 'fix' || testLevel || soundKey) {
    if (!plan || plan.mode !== groupId || plan.lang !== state.lang || plan.day !== today()) {
      const d = DRIVERS[state.lang], lesson = LESSONS[state.lang];
      const keysOf = (item) => d.skillResults(item, d.expectedId(item), d.expectedId(item)).map((r) => r.key);
      const weak = weakestSkill(getSkills(state.lang));
      // Items that train a weak sound are pulled forward too, when per-sound scoring has found some.
      const lang = state.lang, weakKeys = getSoundScoring(lang) ? weakSounds(getSoundTally(lang)).map((w) => w.key) : [];
      // So are the words missed in the practice labs.
      const prefer = weak || weakKeys.length || getLab(lang).say.length
        ? (item) => item.lab || (weak && !item.kind && keysOf(item).includes(weak)) || (weakKeys.length > 0 && soundKeysOf(lang, item).some((k) => weakKeys.includes(k)))
        : null;
      const queue = path ? pathQueue(path) : testLevel ? buildLevelTest(testLevel, today())
        // With per-sound scoring on, the check also samples the sound inventory (words that between them cover the most sounds).
        : groupId === 'check' ? [...buildCheck(lesson, keysOf), ...(getSoundScoring(lang) ? buildSoundCover(lesson, (item) => soundKeysOf(lang, item)) : [])]
        : groupId === 'fix' ? buildFixQueue(lesson, getProgress(lang))
        : soundKey ? buildSoundDrill(lesson, (item) => soundKeysOf(lang, item).includes(soundKey), today() + soundKey)
        : (() => {
          const goal = getGoal(lang), g = goal ? goalSession(planPace(lesson, getProgress(lang), goal, today()).perDay) : null;
          return buildQueue(lesson, getProgress(lang), today(), g?.size, prefer, g?.maxSelfRated);
        })();
      plan = { mode: groupId, lang, day: today(), queue, results: {}, retried: new Set(), skills: {}, weak, level: testLevel, sound: soundKey, path };
    }
    if (idx === 'done' || !plan.queue.length) { state.screen = 'done'; state.group = null; return; }
    const pos = Math.min(plan.queue.length - 1, Math.max(0, Number(idx) || 0));
    state.session = { pos };
    state.group = LESSONS[state.lang].groups.find((g) => g.id === plan.queue[pos].unitId);
    state.idx = plan.queue[pos].idx;
    state.screen = 'practice';
    return;
  }
  if (['voice', 'library', 'measure', 'sentence', 'ear'].includes(groupId)) { state.screen = groupId; state.group = null; state.sub = idx || ''; return; }
  state.group = LESSONS[state.lang].groups.find((g) => g.id === groupId) || null;
  if (state.group?.unit && !idx) state.group = LESSONS[state.lang].groups.find((g) => g.id === state.group.unit); // the path's sentences live on their unit's page
  state.screen = !state.group ? 'home' : idx === undefined || idx === '' || !state.group.items.length ? 'lesson' : 'practice';
  state.idx = state.group ? Math.min(state.group.items.length - 1, Math.max(0, Number(idx) || 0)) : 0;
}

function route() {
  clearTimeout(autoTimer);
  recorder.release();
  player.stop();
  leaveShadow();
  leaveFree();
  leaveTalk();
  leaveDictation();
  leaveInterpret();
  leaveStory();
  leaveHandsfree();
  leaveMeasure();
  leaveSentence();
  leaveLab();
  leaveReading();
  leavePathEar();
  parseHash();
  Object.assign(state, { phase: 'idle', outcome: null, take: null, error: null, rated: null, auto: false, ear: null, sounds: null });
  if (state.screen === 'shadow') renderShadow($app, { recorder, player, lang: state.lang, backHref: `#/${state.lang}/library` });
  else if (state.screen === 'handsfree') {
    // Today's items (reviews due, then new ones), twice the usual session, plus the learner's own sentences.
    const lang = state.lang, lesson = LESSONS[lang], d = DRIVERS[lang];
    syncMine(lang);
    const queue = buildQueue(lesson, getProgress(lang), today(), 20, null, 20).map((e) => lesson.groups.find((g) => g.id === e.unitId).items[e.idx]);
    const items = [...new Set([...lesson.groups.find((g) => g.id === 'mine').items, ...queue])];
    renderHandsfree($app, { player, lang, backHref: `#/${lang}/library`, items, textOf: (it) => ttsText(lang, it),
      say: (it) => { const n = nativeFor(lang, it.id); return n ? player.playUrl(nativeUrl(n)) : player.speakAsync(ttsText(lang, it), d.ttsLang); } });
  }
  else if (state.screen === 'lab') {
    const lang = state.lang, d = DRIVERS[lang];
    renderLab($app, { player, lang, htmlLang: htmlLang(lang), ttsLang: d.ttsLang, backHref: `#/${lang}/library`, lab: LABS[lang], ...state.lab,
      hz: () => Math.min(300, Math.max(90, getVoiceHz() || 150)), stats: () => getLab(lang).stats,
      saveAnswer: (key, ok) => saveLabAnswer(lang, key, ok),
      // Returns the address where the first of these words is spoken. A planned session that already
      // points into the list is dropped, since the list has just changed under it.
      toSpeak: (keys) => {
        addLabWords(lang, keys);
        const at = syncLab(lang).items.findIndex((it) => it.id === practiceItem(lang, LABS[lang], keys[0])?.id);
        if (plan?.queue.some((e) => e.unitId === 'lab')) plan = null;
        return at < 0 ? null : practiceHref(lang, 'lab', at);
      },
      finish: (which, right, total) => { saveLabRound(lang, which, right, total); markDayDone(); } });
  }
  else if (state.screen === 'reading') {
    const lang = state.lang;
    renderReading($app, { recorder, player, lang, htmlLang: htmlLang(lang), ttsLang: DRIVERS[lang].ttsLang, backHref: `#/${lang}/library`, passage: PASSAGES[lang], l1: getL1(),
      supported: supports(lang), ready: () => soundsOn(lang), megabytes: MODELS[lang].megabytes, bundled: BUNDLED,
      enable: (onProgress) => enableSounds(lang, onProgress), history: () => getReadings(lang), score: (x, onPiece) => scoreReading(lang, x, onPiece),
      // Weak sounds that some course items contain have a drill; the address names the sound.
      drillHref: (key) => (LESSONS[lang].groups.some((g) => g.items.some((it) => soundKeysOf(lang, it).includes(key))) ? `#/${lang}/snd~${encodeURIComponent(key)}/0` : null) });
  }
  else if (state.screen === 'about') renderAbout();
  else if (state.screen === 'settings') renderSettings();
  else if (state.screen === 'story') {
    const lang = state.lang, passes = getLevelPasses(lang);
    const next = LESSONS[lang].levels.find((l) => !passes[l.id]) || LESSONS[lang].levels.at(-1);
    renderStory($app, { recorder, player, lang, htmlLang: htmlLang(lang), ttsLang: DRIVERS[lang].ttsLang, backHref: `#/${lang}/library`, readingOf,
      level: LEVELS.find((l) => l.id === next.id).title, getStories: () => getStories(lang), saveStory: (st) => saveStory(lang, st),
      getDone: () => getStoryDone(lang), markDone: (id, right, total) => { saveStoryDone(lang, id, right, total); markDayDone(); },
      keep: (text, vi) => keepSentence(lang, text, vi) });
  }
  else if (state.screen === 'interpret') renderInterpret($app, { recorder, player, lang: state.lang, backHref: `#/${state.lang}/library`, readingOf });
  else if (state.screen === 'dictation') renderDictation($app, { player, lang: state.lang, backHref: `#/${state.lang}/library`, readingOf,
    getBest: () => getDictation(state.lang), saveBest: (file, score) => saveDictation(state.lang, file, score) });
  else if (state.screen === 'talk') renderTalk($app, { recorder, player, lang: state.lang, ttsLang: DRIVERS[state.lang].ttsLang, backHref: `#/${state.lang}/library`,
    scoreSounds: soundsOn(state.lang) ? (x, text, reading) => scoreSaid(state.lang, x, text, reading) : null,
    keep: (text, vi) => keepSentence(state.lang, text, vi) });
  else if (state.screen === 'free') renderFree($app, { recorder, player, lang: state.lang, ttsLang: DRIVERS[state.lang].ttsLang, backHref: `#/${state.lang}/library`,
    scoreSounds: soundsOn(state.lang) ? (x, text) => scoreSaid(state.lang, x, text) : null,
    rhythm: state.lang === 'en' && soundsOn('en') ? async (x) => {
      const engine = await loadEngine('en'), o = await engine.run(x);
      return nPVI(vowelOnsets(o.logp, o.frames, o.vocabSize, engine.vocab));
    } : null });
  else if (state.screen === 'practice') renderPractice();
  else if (state.screen === 'done') renderDone();
  else if (state.screen === 'path-ear') startPathEar();
  else if (state.screen === 'place') showPlace();
  else if (state.screen === 'pick') renderPick($app, pathFacts());
  else if (state.screen === 'welcome') renderWelcome();
  else if (state.screen === 'lesson') renderLesson();
  else if (state.screen === 'voice') renderVoiceTab();
  else if (state.screen === 'library') renderLibrary();
  else if (state.screen === 'measure') startMeasure(state.sub === 'words' ? 'words' : 'full');
  else if (state.screen === 'ear') startMeasure('ear');
  else if (state.screen === 'sentence') renderSentence($app, { recorder, player, lang: state.lang, id: state.sub, owner: takeOwner() });
  else renderHome();
  window.scrollTo(0, 0);
}

const practiceHref = (lang, groupId, idx) => `#/${lang}/${groupId}/${idx}`;

// ---------- memory state ----------

// Where an item stands in memory: 'new', 'learning' (tried, not right yet), 'known' (got it
// right, still reviewed often) or 'solid' (review interval of six days or more).
function memoryState(p) {
  if (!p) return 'new';
  if (!p.passed) return 'learning';
  return p.interval >= 6 ? 'solid' : 'known';
}
const MEMORY_LABEL = { new: 'chưa học', learning: 'đang luyện', known: 'đã đúng', solid: 'đã vững' };

function memoryStats(lang) {
  const progress = getProgress(lang), day = today();
  const stats = { new: 0, learning: 0, known: 0, solid: 0, due: 0, total: 0 };
  for (const g of LESSONS[lang].groups) {
    for (const it of g.items) {
      const p = progress[it.id];
      stats[memoryState(p)]++;
      stats.total++;
      if (p?.due && p.due <= day) stats.due++;
    }
  }
  return stats;
}

// Last 8 weeks: how many takes, and the share app judged right. Shown once there are two weeks.
function weeksHtml(lang) {
  const weeks = weeklyTotals(getDaily(lang), today());
  if (weeks.filter((w) => w.takes).length < 2) return '';
  const top = Math.max(...weeks.map((w) => w.takes));
  return `<div class="weeks" role="img" aria-label="Tỉ lệ đúng theo tuần, 8 tuần gần đây">${weeks.map((w) => `
    <span class="week" title="Tuần từ ${w.start}: ${w.takes} lượt, đúng ${w.takes ? Math.round((100 * w.right) / w.takes) : 0}%">
      <span class="week-bar" style="height:${w.takes ? Math.max(8, (100 * w.takes) / top) : 0}%"><span class="week-ok" style="height:${w.takes ? (100 * w.right) / w.takes : 0}%"></span></span>
      <small>${w.takes ? `${Math.round((100 * w.right) / w.takes)}%` : ''}</small></span>`).join('')}</div>
    <p class="days-note">Theo tuần: cột cao là số lượt luyện, phần tô đậm là phần app chấm đúng.</p>`;
}

function statsHtml(lang) {
  const st = memoryStats(lang), log = getLog(), day = today();
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13));
  const active = days.filter((d) => log[d]).length;
  const pct = (n) => (100 * n) / st.total;
  return `
    <section class="stats" aria-label="Tiến độ ghi nhớ">
      <div class="memory-bar" role="img" aria-label="${st.solid} mục đã vững, ${st.known} đã đúng, ${st.learning} đang luyện, trên ${st.total} mục">
        <span class="m-solid" style="width:${pct(st.solid)}%"></span><span class="m-known" style="width:${pct(st.known)}%"></span><span class="m-learning" style="width:${pct(st.learning)}%"></span>
      </div>
      <p class="memory-key">
        <span><b>${st.solid}</b> đã vững</span><span><b>${st.known}</b> đã đúng</span><span><b>${st.learning}</b> đang luyện</span><span><b>${st.new}</b> chưa học</span>
      </p>
      <div class="days" role="img" aria-label="Luyện ${active} trong 14 ngày gần đây">
        ${days.map((d) => `<span class="day${log[d] ? ' on' : ''}${d === day ? ' now' : ''}"></span>`).join('')}
      </div>
      <p class="days-note">${active ? `Luyện ${active} trong 14 ngày gần đây.` : 'Mỗi ngày luyện sẽ tô một ô ở đây.'}</p>
      ${weeksHtml(lang)}
    </section>`;
}

// Which prosody patterns go wrong most, from every take so far.
function profileHtml(lang) {
  const skills = getSkills(lang);
  return Object.keys(skills).length ? `<section class="profile"><h2>Đúng sai theo từng kiểu</h2>${skillBars(skills, weakestSkill(skills))}</section>` : '';
}

// Languages whose phoneme model is on this device. Scoring can be switched on without it (the app
// moved to another model, the browser cleared its cache, a backup came from another device): then
// the learner is asked before anything is downloaded.
const onDevice = new Set(), downloading = new Set();
const checkModels = () => Promise.all(Object.keys(MODELS).map(async (lang) => { if (await isDownloaded(lang)) onDevice.add(lang); }));
const soundsOn = (lang) => supports(lang) && getSoundScoring(lang) && onDevice.has(lang);
const modelMissing = (lang) => supports(lang) && getSoundScoring(lang) && !onDevice.has(lang);

// Opt-in per-sound scoring: one model download per language, then it runs on the device.
function soundsCardHtml(lang) {
  if (!supports(lang)) return '';
  const on = soundsOn(lang), mb = MODELS[lang].megabytes;
  return `
    <section class="profile sounds-card" id="sounds-card" data-on="${on}">
      <div class="profile-head"><h2>Chấm từng âm</h2>
        <button type="button" class="start alt small" id="sounds-toggle">${on ? 'Tắt' : (BUNDLED ? 'Bật' : `Bật (tải ${mb} MB)`)}</button></div>
      <p id="sounds-status">${on
        ? `Đang bật. Sau mỗi lần thu, app chỉ ra ${lang === 'ja' ? 'âm nào nghe thành âm khác và nhịp nào bị thiếu hoặc kéo dài' : lang === 'zh' ? 'âm đầu, vần và thanh nào nghe thành cái khác' : 'âm nào nghe thành âm khác'}. Các âm bạn hay sai được ghi lại và ưu tiên trong buổi luyện hằng ngày.`
        : BUNDLED
          ? `Model nhận dạng âm đã có sẵn trong app (${mb} MB), chạy ngay trên máy; bản thu không rời khỏi máy. Lần bật đầu mất vài giây để nạp.`
          : `${modelMissing(lang) ? 'Đang tạm dừng vì máy này chưa có model. ' : ''}App tải một model nhận dạng âm (${mb} MB, một lần, nên dùng Wi-Fi) rồi chạy ngay trên máy; bản thu không rời khỏi máy.`}</p>
      <progress id="sounds-bar" value="0" max="1" hidden></progress>
    </section>`;
}

// Downloads the phoneme model of a language and turns per-sound scoring on.
async function enableSounds(lang, onProgress) {
  downloading.add(lang);
  try { await loadEngine(lang, onProgress); } finally { downloading.delete(lang); }
  onDevice.add(lang);
  saveSoundScoring(lang, true);
}

function wireSoundsCard() {
  const btn = document.getElementById('sounds-toggle'), lang = state.lang;
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const status = document.getElementById('sounds-status'), bar = document.getElementById('sounds-bar');
    if (soundsOn(lang)) {
      saveSoundScoring(lang, false);
      await removeModel(lang);
      onDevice.delete(lang);
      return renderVoiceTab();
    }
    btn.disabled = true; bar.hidden = false;
    status.textContent = 'Đang tải model…';
    try {
      await enableSounds(lang, (got, total) => { bar.value = total ? got / total : 0; status.textContent = `Đang tải model: ${Math.round(got / 1e6)}${total ? ` / ${Math.round(total / 1e6)}` : ''} MB`; });
      if (state.screen === 'voice' && state.lang === lang) renderVoiceTab();
    } catch (e) {
      btn.disabled = false; bar.hidden = true;
      status.textContent = `Không tải được model (${e.message}). Kiểm tra mạng rồi thử lại.`;
    }
  });
}

// ---------- home ----------

function unitRow(lang, unit, progress) {
  const done = unit.items.filter((it) => progress[it.id]?.passed).length;
  return `
    <a class="group" href="#/${lang}/${unit.id}">
      <span class="group-text">
        <span class="group-title">${esc(unit.title)}</span>
        <span class="group-desc">${esc(unit.desc)}</span>
      </span>
      <span class="group-count" aria-label="Đã đạt ${done} trên ${unit.items.length} mục">
        <span class="group-bar"><span style="width:${(100 * done) / unit.items.length}%"></span></span>
        ${done}/${unit.items.length}
      </span>
    </a>`;
}

function wireBackup() {
  const status = document.getElementById('backup-status');
  document.getElementById('backup-export').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
    a.download = `kowairo-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    status.textContent = 'Đã xuất file.';
  });
  document.getElementById('backup-import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const n = importBackup(await file.text());
      renderSettings();
      document.querySelector('.backup').open = true;
      document.getElementById('backup-status').textContent = `Đã nhập tiến độ (${n} mục).`;
    } catch (err) { status.textContent = err.message; }
    e.target.value = '';
  });
}

// People sharing this device: each has their own progress, goal, own sentences and weak sounds.
function profilesHtml() {
  const p = getProfiles();
  return `<details class="note profiles" ${p.list.length > 1 ? 'open' : ''}>
    <summary>Người dùng${p.list.length > 1 ? `: ${esc(p.list.find((x) => x.id === p.current).name)}` : ''}</summary>
    <p>Mỗi người trong nhà có tiến độ, mục tiêu, câu riêng và danh sách âm yếu riêng trên máy này.</p>
    <ul class="profile-list">${p.list.map((x) => `<li>
      <button type="button" class="start ${x.id === p.current ? '' : 'alt'} small" data-profile="${x.id}" ${x.id === p.current ? 'aria-current="true"' : ''}>${esc(x.name)}</button>
      ${x.id === p.current ? '<button type="button" class="linkish" data-profile-rename>Đổi tên</button>' : ''}
      ${p.list.length > 1 ? `<button type="button" class="linkish" data-profile-del="${x.id}">Xoá</button>` : ''}</li>`).join('')}</ul>
    ${p.list.length > 1 ? `<table class="board"><caption>Bảy ngày qua</caption><thead><tr><th>Người dùng</th><th>Lượt đọc</th><th>Đạt</th><th>Số ngày luyện</th><th>Chuỗi ngày</th></tr></thead>
      <tbody>${profileBoard().map((r) => `<tr ${r.current ? 'aria-current="true"' : ''}><td>${esc(r.name)}</td><td>${r.takes}</td><td>${r.takes ? `${Math.round((100 * r.right) / r.takes)}%` : ''}</td><td>${r.days}/7</td><td>${r.streak}</td></tr>`).join('')}</tbody></table>` : ''}
    <form id="profile-form" class="key-form"><input type="text" id="profile-name" maxlength="24" placeholder="Tên người dùng mới" required><button type="submit" class="start alt small">Thêm người dùng</button></form>
    <p class="hint" id="profile-note" role="status"></p>
  </details>`;
}

// Desktop app only: the reminder lives in the shell, which outlives the window.
function wireReminder() {
  const desk = globalThis.kowairoDesktop, input = document.getElementById('reminder-time'), status = document.getElementById('reminder-status');
  if (!desk || !input) return;
  desk.getReminder().then((t) => { if (t) { input.value = t; status.textContent = `Đang nhắc lúc ${t}.`; } });
  document.getElementById('reminder-save').addEventListener('click', async () => {
    if (!input.value) { status.textContent = 'Chọn giờ trước.'; return; }
    const t = await desk.setReminder(input.value);
    status.textContent = t ? `Đang nhắc lúc ${t}.` : 'Chưa lưu được.';
  });
  document.getElementById('reminder-off').addEventListener('click', async () => { await desk.setReminder(null); input.value = ''; status.textContent = 'Đã tắt nhắc.'; });
}

const VERSION = '1.0.0-rc.7';

// About: version, privacy in short, and what the app is built on with each licence.
function renderAbout() {
  const row = (x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>${x.what ? `<br><span class="hint">${esc(x.what)}</span>` : ''}<br><span class="hint">Giấy phép: ${esc(x.licence)}</span></li>`;
  const files = nativeCredits();
  $app.innerHTML = `<div class="practice" id="about">
    <header class="bar"><a class="bar-back" href="${getLang() ? '#/settings' : '#/welcome'}" aria-label="Về Cài đặt">${ICON.prev}</a><span class="bar-title">Giới thiệu và giấy phép</span><span></span></header>
    <main class="lesson about">
      <p>Kowairo ${VERSION}. Luyện phát âm tiếng Nhật, tiếng Trung và tiếng Anh cho người Việt.</p>
      <h2>Quyền riêng tư</h2>
      <p>Giọng nói được phân tích ngay trên máy và không gửi đi đâu. Tiến độ lưu trong trình duyệt hoặc trong app trên máy này. Chỉ khi bạn tự nhập API key của Claude và dùng các mục Hội thoại, Giải thích hay Tạo truyện, phần chữ (không phải giọng nói) mới được gửi thẳng tới Anthropic bằng key của bạn. App không có máy chủ riêng, không có tài khoản, không có quảng cáo hay theo dõi.</p>
      <p class="hint">Điểm số do app tự đo bằng các model nhận dạng âm vị, không phải đánh giá của giáo viên hay chuẩn thi nào.</p>
      <h2>Model</h2><ul class="credits">${CREDIT_MODELS.map(row).join('')}</ul>
      <h2>Thư viện</h2><ul class="credits">${LIBRARIES.map(row).join('')}</ul>
      <h2>Dữ liệu</h2><ul class="credits">${DATA.map(row).join('')}</ul>
      ${files.length ? `<h2>Bản ghi âm người bản ngữ</h2><ul class="credits small">${files.map((f) => `<li><a href="${esc(f.source)}" target="_blank" rel="noopener">${esc(decodeURIComponent(f.source.split('File:').pop()))}</a>, ${esc(f.author || 'không rõ tác giả')}, ${esc(f.license)}. Đã chuyển sang mp3.</li>`).join('')}</ul>` : ''}
    </main></div>`;
}

// Desktop app: writes the backup to the sync folder when this device has changes, and reports
// what it found: null (sync off) or { dir, exported, action }.
async function syncTick(force = false) {
  const sync = globalThis.kowairoDesktop?.sync, info = sync && await sync.get();
  if (!info) return null;
  const hash = backupHash(), action = force ? 'push' : syncAction({ hash, meta: getSyncMeta(), remote: info.exported });
  if (action === 'push') {
    const text = exportBackup(), exported = JSON.parse(text).exported;
    if (await sync.write(text)) { saveSyncMeta({ hash, exported }); return { ...info, exported, action: 'pushed' }; }
    return { ...info, action: 'failed' };
  }
  return { ...info, action };
}

// Desktop app: takes the sync folder's data whole. The screen is redrawn from it; what the redraw
// itself stores (derived data) must not count as a change made here, so the hash is taken afterwards.
async function syncPull(status) {
  const desk = globalThis.kowairoDesktop, info = await desk.sync.get(), text = await desk.sync.read();
  try { importBackup(text); } catch (err) { if (status) status.textContent = err.message; return; }
  saveSyncMeta({ hash: backupHash(), exported: info.exported });
  player.pref = getVoicePref(); plan = null;
  setTimeout(() => saveSyncMeta({ hash: backupHash(), exported: info.exported }), 800);
  const next = getLang() ? `#/${getLang()}` : '#/welcome';
  if (location.hash === next) route(); else location.hash = next;
}

// Home: newer data in the sync folder is taken on open; data from another device that conflicts
// with changes here is left to the choice in Cài đặt, with a note pointing there.
function homeSync() {
  if (!globalThis.kowairoDesktop?.sync) return;
  syncTick().then((r) => {
    if (r?.action === 'pull') return syncPull();
    const note = document.getElementById('sync-note');
    if (note && r?.action === 'offer') note.hidden = false;
  }).catch(() => {});
}

function wireDesk() {
  const desk = globalThis.kowairoDesktop;
  if (!desk?.sync || !document.getElementById('sync-choose')) return;
  const status = document.getElementById('sync-status'), offer = document.getElementById('sync-offer'), off = document.getElementById('sync-off');
  const when = (iso) => new Date(iso).toLocaleString('vi-VN');
  const show = (r) => {
    if (!status.isConnected) return;
    off.hidden = !r; offer.hidden = r?.action !== 'offer';
    status.textContent = !r ? 'Chưa bật.' : r.action === 'pull' ? 'Đang lấy dữ liệu mới từ thư mục…' : r.action === 'offer' ? `Thư mục có dữ liệu từ máy khác, ghi lúc ${when(r.exported)}. Chọn dữ liệu muốn giữ.`
      : r.action === 'failed' ? `Không ghi được vào ${r.dir}.` : `Đang đồng bộ với ${r.dir}${r.exported ? `, lần ghi gần nhất ${when(r.exported)}` : ''}.`;
    if (r?.action === 'offer') document.querySelector('.sync').open = true;
  };
  const pull = () => syncPull(status);
  syncTick().then((r) => (r?.action === 'pull' ? pull() : show(r)));
  document.getElementById('sync-choose').addEventListener('click', async () => { if (await desk.sync.choose()) show(await syncTick()); });
  off.addEventListener('click', async () => { await desk.sync.off(); show(null); });
  document.getElementById('sync-keep').addEventListener('click', async () => show(await syncTick(true)));
  document.getElementById('sync-pull').addEventListener('click', pull);

  desk.lookupKey().then((key) => {
    const el = document.getElementById('lookup-note');
    if (el) el.textContent = key ? `Sao chép một từ hoặc một câu ở bất kỳ app nào rồi bấm ${key.replace('CommandOrControl', /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl').replaceAll('+', ' ')}: Kowairo mở ra với câu đó trong Câu của tôi, có phiên âm và chấm từng âm. App chỉ đọc clipboard đúng lúc bạn bấm phím tắt.` : 'Phím tắt tra câu chưa đăng ký được (có thể app khác đang dùng tổ hợp phím này).';
  });
  const srcStatus = document.getElementById('source-status'), srcOff = document.getElementById('source-off');
  const showSrc = (dir) => { srcOff.hidden = !dir; srcStatus.textContent = dir ? `Đang chạy từ ${dir}.` : 'Đang chạy bản đi kèm app.'; };
  desk.source.get().then(showSrc);
  document.getElementById('source-choose').addEventListener('click', async () => {
    const dir = await desk.source.choose();
    if (dir) location.reload(); else srcStatus.textContent = 'Thư mục đó không có mã nguồn Kowairo (cần index.html, sw.js, src/app.js).';
  });
  srcOff.addEventListener('click', async () => { await desk.source.off(); location.reload(); });
  const upd = document.getElementById('update-check'), updStatus = document.getElementById('update-status');
  if (!desk.checkUpdate) { upd.hidden = true; return; }
  upd.addEventListener('click', async () => {
    updStatus.textContent = 'Đang kiểm tra…';
    const r = await desk.checkUpdate();
    updStatus.textContent = !r ? 'Không kiểm tra được (máy đang offline?).' : r.newer ? `Có bản ${r.latest}; trang tải đã mở.` : `Bạn đang dùng bản mới nhất (${r.current}).`;
  });
}

// Voice and rate of the device's speech synthesis, per target language.
function wireLook() {
  const theme = document.getElementById('ui-theme'), text = document.getElementById('ui-text');
  if (!theme) return;
  const save = () => { saveUiPref({ theme: theme.value, text: text.value }); paintChart(); };
  theme.addEventListener('change', save); text.addEventListener('change', save);
  // Mandarin feedback (notes, tips, hard sounds) is given in this language; the rest stays Vietnamese.
  document.getElementById('ui-l1')?.addEventListener('change', (e) => saveL1(e.target.value));
}

function wireVoice() {
  const pick = document.getElementById('voice-pick'), rate = document.getElementById('voice-rate');
  if (!pick) return;
  const lang = state.lang, tts = DRIVERS[lang].ttsLang;
  const fill = () => {
    const voices = player.voicesFor(tts), chosen = player.voiceFor(tts)?.name;
    pick.innerHTML = voices.length ? voices.map((v) => `<option value="${esc(v.name)}" ${v.name === chosen ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') : '<option value="">Máy chưa có giọng cho tiếng này</option>';
  };
  fill();
  speechSynthesis.addEventListener('voiceschanged', () => { if (pick.isConnected) fill(); }, { once: true });
  const save = () => {
    player.pref = { ...player.pref, rate: +rate.value, voice: { ...player.pref.voice, ...(pick.value ? { [tts]: pick.value } : {}) } };
    saveVoicePref(player.pref);
  };
  pick.addEventListener('change', save); rate.addEventListener('change', save);
  const SAMPLE = { ja: 'こんにちは。今日もよろしくお願いします。', zh: '你好，很高兴认识你。', en: 'Hello, it is nice to meet you.' };
  document.getElementById('voice-test').addEventListener('click', () => player.speak(SAMPLE[lang], tts));
}

function wireProfiles() {
  // Everything on screen belongs to the current profile: switching re-reads the route.
  // The new person's own language, not the one in the address bar (which would be saved as theirs).
  const reload = () => {
    plan = null;
    const next = getLang() ? `#/${getLang()}` : '#/welcome';
    if (location.hash === next) route(); else location.hash = next;
  };
  document.querySelectorAll('[data-profile]').forEach((b) => b.addEventListener('click', () => { switchProfile(b.dataset.profile); reload(); }));
  document.getElementById('profile-form')?.addEventListener('submit', (e) => { e.preventDefault(); addProfile(document.getElementById('profile-name').value); reload(); });
  document.querySelector('[data-profile-rename]')?.addEventListener('click', () => {
    const input = document.getElementById('profile-name'), note = document.getElementById('profile-note');
    if (!input.value.trim()) { note.textContent = 'Gõ tên mới vào ô bên trên rồi bấm Đổi tên lần nữa.'; input.focus(); return; }
    renameProfile(getProfiles().current, input.value); reload();
  });
  document.querySelectorAll('[data-profile-del]').forEach((b) => b.addEventListener('click', () => {
    // Deleting removes that person's progress for good, so it takes a second press.
    if (b.dataset.armed) { removeProfile(b.dataset.profileDel); removeTakes(b.dataset.profileDel); reload(); return; }
    b.dataset.armed = '1'; b.textContent = 'Bấm lần nữa để xoá hẳn tiến độ của người này';
  }));
}

// A goal (finish up to a level by a date) and the pace it needs; the daily session grows to match.
function goalHtml(lang) {
  const goal = getGoal(lang), lesson = LESSONS[lang];
  if (!goal) {
    return `<details class="goal"><summary>Đặt mục tiêu có thời hạn</summary>
      <form id="goal-form" class="goal-form">
        <label>Học xong đến hết cấp <select id="goal-level">${lesson.levels.map((l) => `<option value="${l.id}">${esc(levelTitle(l.id))}</option>`).join('')}</select></label>
        <label>trước ngày <input type="date" id="goal-date" min="${today()}" value="${addDays(today(), 28)}" required></label>
        <button type="submit" class="start alt small">Đặt mục tiêu</button>
      </form></details>`;
  }
  const p = planPace(lesson, getProgress(lang), goal, today()), g = goalSession(p.perDay);
  const when = new Date(`${goal.date}T12:00:00`).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' });
  const body = !p.remaining ? `Bạn đã học hết các mục đến cấp ${esc(levelTitle(goal.level))}. Giữ nhịp ôn hằng ngày và làm bài kiểm tra lên cấp.`
    : p.late ? `Đã quá hạn ${when}, còn ${p.remaining} mục chưa học. Đặt lại ngày mới để app chia lại.`
    : `Còn ${p.remaining} mục mới và ${p.days} ngày: mỗi ngày ${p.perDay} mục mới. Buổi hôm nay có tới ${g.size} mục.${p.perDay + 4 > g.size ? ' Nhịp này quá gấp cho một buổi: luyện hai buổi mỗi ngày hoặc lùi hạn.' : ''}`;
  return `<section class="goal"><h2>Mục tiêu: hết cấp ${esc(levelTitle(goal.level))} trước ${when}</h2>
    <div class="goal-bar"><span style="width:${Math.round((100 * (p.total - p.remaining)) / Math.max(1, p.total))}%"></span></div>
    <p>${body}</p><p class="hint"><button type="button" class="linkish" id="goal-clear">Bỏ mục tiêu</button></p></section>`;
}

function wireGoal() {
  const lang = state.lang;
  document.getElementById('goal-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    saveGoal(lang, { level: document.getElementById('goal-level').value, date: document.getElementById('goal-date').value });
    renderVoiceTab();
  });
  document.getElementById('goal-clear')?.addEventListener('click', () => { saveGoal(lang, null); renderVoiceTab(); });
}

// The sounds per-sound scoring most often finds wrong, each with a drill on the items that contain it.
function weakSoundsHtml(lang) {
  if (!supports(lang) || !getSoundScoring(lang)) return '';
  const weak = weakSounds(getSoundTally(lang));
  const idx = pronunciationIndex(getSoundTally(lang)), hist = getIndexHistory(lang);
  const prevMonth = Object.keys(hist).sort().filter((m) => m < today().slice(0, 7)).pop();
  const indexHtml = `<section class="pron-index"><h2>Chỉ số phát âm</h2>${idx === null
    ? `<p class="hint">Hiện sau khoảng ${MIN_INDEX} âm được chấm: tỉ lệ âm model nghe đúng ý trong các lần đọc gần đây.</p>`
    : `<p><b class="pron-num">${idx}</b><span>/100</span>${prevMonth ? ` <span class="pron-prev">${idx >= hist[prevMonth] ? '+' : ''}${idx - hist[prevMonth]} so với tháng ${Number(prevMonth.slice(5))}</span>` : ''}</p>
       <p class="hint">Tỉ lệ âm model nghe đúng ý trong các lần đọc gần đây. Đây là thước đo riêng của app để theo dõi tiến bộ, không phải thang điểm chuẩn.</p>`}</section>`;
  if (!weak.length) return indexHtml + '<section class="weak-sounds"><h2>Âm bạn hay sai</h2><p class="hint">Sau vài buổi có chấm từng âm, app sẽ liệt kê ở đây những âm bạn hay đọc sai và lồng chúng vào buổi luyện hằng ngày.</p></section>';
  return `${indexHtml}<section class="weak-sounds"><h2>Âm bạn hay sai</h2>
    <ul>${weak.map((w) => `<li><span class="ws-label" lang="${htmlLang(lang)}">${esc(soundLabel(lang, w.key))}</span>
      <span class="ws-rate">sai ${w.wrong}/${w.n} lần gần đây</span>
      <a class="start alt small" href="#/${lang}/snd~${encodeURIComponent(w.key)}/0">Luyện</a></li>`).join('')}</ul>
    <p class="hint">Buổi luyện hằng ngày cũng ưu tiên các từ chứa những âm này.</p></section>`;
}

// Sounds that speakers of the learner's first language are known to find hard, each opening a drill
// on words that contain it. Written in that first language.
function viErrorsHtml(lang) {
  const l1 = getL1(), list = L1_ERRORS[l1]?.[lang], ui = L1_PANEL[l1];
  if (!list || !supports(lang) || !getSoundScoring(lang)) return '';
  const label = (key) => (lang === 'zh' ? zhSoundLabel(l1, key) : soundLabel(lang, key));
  return `<details class="weak-sounds vi-errors" lang="${l1}"><summary>${esc(ui.title)}</summary>
    <ul>${list.map((e) => `<li><span class="ws-label" lang="${htmlLang(lang)}">${esc(label(e.key))}</span>
      <span class="ws-rate">${esc(e.why)}</span>
      <a class="start alt small" href="#/${lang}/snd~${encodeURIComponent(e.key)}/0">${esc(ui.drill)}</a></li>`).join('')}</ul>
    <p class="hint">${esc(ui.note)}</p></details>`;
}

// Takes a day that fill the ring on the daily card: about two short sessions.
const DAILY_TAKES = 20;

const languageLinks = () => LANGS.filter((l) => l !== state.lang).map((l) => `
    <a href="#/${l}"><span lang="${htmlLang(l)}">${esc(LESSONS[l].name)}</span><small>${esc(LESSONS[l].focus)}</small></a>`).join('');
const top = () => topHtml(`<span lang="${htmlLang(state.lang)}">${esc(LESSONS[state.lang].name)}</span>`, languageLinks());

function recheckFacts(lang) {
  const r = nextRecheck(getVoiceChecks(lang), PROBE.version, today());
  return r && { ...r, late: Math.round((new Date(today()) - new Date(r.day)) / 864e5) };
}

// What the "Hôm nay" and "Giọng của bạn" screens need to choose the next exercise.
function todayFacts() {
  const lang = state.lang, d = DRIVERS[lang], log = getLog(), weak = weakSounds(getSoundTally(lang), { min: 1, max: 1 })[0];
  const sample = LESSONS[lang].groups.find((g) => kindOf(g.items[0]) === 'prosody').items[0];
  const goal = getGoal(lang), size = goal ? goalSession(planPace(LESSONS[lang], getProgress(lang), goal, today()).perDay).size : SESSION_SIZE;
  return { lang, player, top: top(), streak: getStreak(), takes: getTodayTakes(), goal: DAILY_TAKES, due: memoryStats(lang).due, size,
    fixes: buildFixQueue(LESSONS[lang], getProgress(lang)).length, check: getVoiceChecks(lang).at(-1) || null, recheck: recheckFacts(lang), skipped: getVoiceSkipped(lang),
    practised: Object.keys(getProgress(lang)).length > 0, week: Array.from({ length: 7 }, (_, i) => !!log[addDays(today(), i - 6)] || (i === 6 && getStreak().doneToday)),
    weakSound: weak ? { label: soundLabel(lang, weak.key), href: `#/${lang}/snd~${encodeURIComponent(weak.key)}/0` } : null,
    wordTemplate: buildTemplate(d.units(sample, d.expectedId(sample)), N_POINTS, d.smoothing) };
}

// The practice labs (tapping only, no microphone) and the 30-second reading, as rows of the library.
function labsHtml(lang) {
  const labs = LABS[lang], { stats, say } = getLab(lang), last = getReadings(lang).at(-1);
  const row = (href, title, desc, count = '') => `
          <a class="group" href="${href}"><span class="group-text"><span class="group-title">${esc(title)}</span><span class="group-desc">${esc(desc)}</span></span>${count ? `<span class="group-count">${count}</span>` : ''}</a>`;
  const lab = (which) => {
    const { title, lead, groups } = labs[which], steady = groups.filter((g) => isSteady(stats[`${which}/${g.id}`])).length;
    return row(`#/lab/${which}`, title, lead, `${steady}/${groups.length} nhóm vững`);
  };
  return `<section class="level" id="labs"><h2>Phòng luyện</h2>
        <p class="level-goal">${esc(labs.sound.title)} và ${esc(labs.beat.title.toLowerCase())}: mỗi lượt 10 câu, chỉ nghe và chạm, không cần micro.</p>
        <div class="groups">${lab('sound')}${lab('beat')}
          ${say.length ? row(`#/${lang}/lab`, 'Từ cần nói lại', 'Những từ bạn chọn sai trong phòng luyện, giờ đọc thành tiếng.', `${say.length} từ`) : ''}
          ${row('#/reading', 'Đọc một đoạn 30 giây', last ? `Lần gần nhất (${dayLabel(last.day)}): app nghe đúng ${last.score}% số âm.` : 'Đọc to một đoạn ngắn, app chỉ ra những âm làm lộ giọng của bạn. Cần micro.')}</div></section>`;
}

// ---------- the learning path (Japanese) ----------

const hasPath = (lang) => lang === 'ja';
const pathLevels = (lang) => LESSONS[lang].levels.map((l) => ({ ...l, title: levelTitle(l.id) }));
const pathUnits = (lang) => LESSONS[lang].levels.flatMap((l) => l.units);
const sentsOf = (lang, unitId) => LESSONS[lang].groups.find((g) => g.id === `${unitId}-s`);
const unitSteps = (lang, unit) => stepsOf(unit, sentsOf(lang, unit.id).items, getPath(lang), getProgress(lang));

// b2~say, b2~sent, b2~test, b2~ear: a unit's step. p~review, p~weak: the rest of the day.
function pathRoute(id) {
  const [unitId, step] = (id || '').split('~');
  if (unitId === 'p' && (step === 'review' || step === 'weak')) return { step };
  const unit = step && step !== 'read' && STEPS.includes(step) && pathUnits(state.lang).find((u) => u.id === unitId);
  return unit ? { step, unit } : null;
}

function pathQueue({ step, unit }) {
  const lang = state.lang, { groups } = LESSONS[lang], progress = getProgress(lang);
  if (step === 'review') return reviewQueue(groups, progress, today());
  if (step === 'weak') return weakPart(lang).queue;
  if (step === 'test') return testQueue(unit, sentsOf(lang, unit.id), `${today()}${unit.id}${getPath(lang)?.units[unit.id]?.test?.tries || 0}`);
  return sayQueue(step === 'sent' ? sentsOf(lang, unit.id) : unit, progress);
}

// The weak spot of the day: the sound most often heard wrong, else the items missed most.
function weakPart(lang) {
  const { groups } = LESSONS[lang], progress = getProgress(lang), day = today();
  const sound = getSoundScoring(lang) ? weakSounds(getSoundTally(lang), { min: 2, max: 1 })[0] : null;
  const bySound = sound ? weakQueue(groups, progress, day, (it) => soundKeysOf(lang, it).includes(sound.key)) : [];
  if (bySound.length) return { label: `Sửa điểm yếu: âm ${soundLabel(lang, sound.key)}`, queue: bySound };
  return { label: 'Sửa điểm yếu: mục hay sai', queue: weakQueue(groups, progress, day, (it, p) => it.kind !== 'listen' && (!p.passed || p.best < 70)) };
}

const stepHref = (lang, unit, key) => (key === 'read' ? `#/${lang}/${unit.id}` : `#/${lang}/${unit.id}~${key}/0`);

// Today's parts: reviews due, the next step of the current unit, one weak spot. A part done today stays, ticked.
function pathParts(lang) {
  const path = getPath(lang), t = path.today || {}, unit = pathUnits(lang).find((u) => u.id === path.at), parts = [];
  const due = reviewQueue(LESSONS[lang].groups, getProgress(lang), today()).length, weak = weakPart(lang);
  if (due || t.review) parts.push({ id: 'review', label: 'Ôn mục đến hạn', n: due, count: `${due} mục`, done: !due || !!t.review, href: `#/${lang}/p~review/0` });
  if (t.step) parts.push({ id: 'step', label: t.step, done: true, href: unit ? `#/${lang}/${unit.id}` : `#/${lang}` });
  else if (unit) {
    const steps = unitSteps(lang, unit), key = nextStep(steps) || 'test', s = steps.find((x) => x.key === key), n = { read: 0, ear: 8, test: 10 }[key] ?? Math.min(SAY_SIZE, s.of - s.n);
    parts.push({ id: 'step', label: `Học bài này: ${stepTitle(unit, key).toLowerCase()}`, n: key === 'read' ? 5 : n, count: key === 'read' ? '2 phút' : key === 'ear' ? '8 câu hỏi' : `${n} mục`, done: false, href: stepHref(lang, unit, key) });
  }
  if (weak.queue.length || t.weak) parts.push({ id: 'weak', label: t.weak || weak.label, n: weak.queue.length, count: `${weak.queue.length} mục`, done: !!t.weak, href: `#/${lang}/p~weak/0` });
  return parts;
}

function pathFacts() {
  const lang = state.lang, path = getPath(lang), units = pathUnits(lang), passes = getLevelPasses(lang);
  const unit = units.find((u) => u.id === path?.at), steps = unit ? unitSteps(lang, unit) : [], did = steps.filter((s) => s.done).length;
  return { lang, units, levels: pathLevels(lang), at: path?.at || null, isDone: (id) => !!path?.units[id]?.done, passed: (id) => !!passes[id],
    begun: (id) => { const s = unitSteps(lang, units.find((u) => u.id === id)); return s.some((x) => x.done || x.n); },
    nowNote: did ? `Đang học, xong ${did} trên 5 bước` : 'Bài đang học', stepHref: unit ? stepHref(lang, unit, nextStep(steps) || 'test') : null };
}

function renderPathHome() {
  const facts = todayFacts(), { lang } = facts, parts = pathParts(lang), left = parts.filter((p) => !p.done).reduce((n, p) => n + p.n, 0);
  renderPath($app, { ...facts, ...pathFacts(), parts, minutes: Math.max(2, Math.round(left * 0.4)), more: [
    ...(facts.recheck?.due ? [[`#/${lang}/measure`, 'Đo lại giọng', `Đã ${facts.recheck.days} ngày từ lần đo đầu, nghe xem đã khác chưa`]] : !facts.check ? [[`#/${lang}/measure`, 'Đo giọng của bạn', 'Khoảng ba phút, để biết nên sửa gì trước']] : []),
    [`#/${lang}/sentence/`, 'Tập một câu của người bản xứ', 'Câu tin tức, khó hơn câu trong bài'],
    ...(facts.fixes >= 2 ? [[`#/${lang}/fix/0`, 'Sửa lỗi nhanh', `${facts.fixes} mục bạn hay sai nhất`]] : []),
    [`#/${lang}/today/0`, 'Luyện trộn cả giáo trình', 'Mười mục lấy từ nhiều bài'],
    [`#/${lang}/pick`, 'Đổi bài đang học', 'Nhảy tới bài khác hoặc quay lại bài cũ'],
  ] });
}

// Right after the voice check, or on the first visit of someone who already has progress.
function showPlace() {
  const lang = state.lang, units = pathUnits(lang), picked = units.find((u) => u.id === state.sub), checks = getVoiceChecks(lang);
  const guess = place({ units, progress: getProgress(lang), check: checks.at(-1) || null, skipped: getVoiceSkipped(lang) });
  const at = picked?.id || guess.at;
  if (!at) { startPath(lang, null, guess.done); location.replace(`#/${lang}`); return; }
  renderPlace($app, { ...pathFacts(), at, why: picked ? [] : guess.why, measured: !picked && checks.length > 0,
    start: () => { startPath(lang, at, getPath(lang) ? [] : guess.done); if (location.hash === `#/${lang}`) route(); else location.hash = `#/${lang}`; } // someone with earlier progress is already at this address
  });
}

function startPathEar() {
  const lang = state.lang, unit = state.group, d = DRIVERS[lang], pairs = EAR_PAIRS[unit.id], after = unitSteps(lang, unit).find((s) => !s.done && s.key !== 'ear' && s.key !== 'read')?.key || 'say';
  renderPathEar($app, { lang, unit, player, driver: d, questions: earQuestions(unit, pairs, d), canSpeak: !!player.voiceFor(d.ttsLang),
    hz: () => Math.min(300, Math.max(90, getVoiceHz() || 150)), nextHref: stepHref(lang, unit, after), nextLabel: `Tiếp: ${stepTitle(unit, after).toLowerCase()}`, again: startPathEar,
    finish: (right, total) => { patchPathUnit(lang, unit.id, { read: today(), ear: today() }); if (total) { markDayDone(); tickStep(lang, unit, 'ear'); } } });
}

const tickStep = (lang, unit, key) => { if (getPath(lang)?.at === unit.id && !getPath(lang).today?.step) tickPath(lang, 'step', `Học bài này: ${stepTitle(unit, key).toLowerCase()}`); };

// The end of a step, a review or the weak-spot drill: how it went and the one thing that comes next.
function renderPathDone() {
  const lang = state.lang, { step, unit } = plan.path, results = Object.values(plan.results), right = results.filter((v) => v === 'match').length;
  const back = unit ? `#/${lang}/${unit.id}` : `#/${lang}`;
  if (!results.length) { plan = null; location.replace(back); return; }
  const total = step === 'test' ? plan.queue.length : results.length, { groups } = LESSONS[lang], missed = [];
  for (const e of plan.queue) { const it = groups.find((g) => g.id === e.unitId).items[e.idx]; if (plan.results[it.id] && plan.results[it.id] !== 'match' && !missed.includes(it)) missed.push(it); }
  markDayDone();
  let head, body, acts;
  if (step === 'test') {
    const passed = testPassed(right, total), was = getPath(lang)?.units[unit.id], wasAt = getPath(lang)?.at === unit.id;
    patchPathUnit(lang, unit.id, { test: { right, total, day: today(), tries: (was?.test?.tries || 0) + 1 }, ...(passed ? { done: today() } : {}) });
    tickStep(lang, unit, 'test');
    const units = pathUnits(lang), nextId = unitAfter(units, { units: { ...getPath(lang).units, [unit.id]: { done: true } } }, unit.id), next = units.find((u) => u.id === nextId), level = LESSONS[lang].levels.find((l) => l.units.includes(unit));
    if (passed && wasAt) startPath(lang, nextId);
    head = passed ? 'Xong bài này' : 'Chưa qua bài kiểm tra';
    body = `<p>Đúng ${right} trên ${total} mục. ${passed ? (next ? `Bài tiếp theo: ${esc(next.title)}.` : 'Bạn đã đi hết lộ trình.') : `Cần đúng ${Math.ceil(total * 0.8)} mục. Tập lại các mục chưa đúng rồi thử lần nữa, hoặc cứ đi tiếp và quay lại sau.`}</p>`;
    acts = passed ? [next ? [`#/${lang}/${next.id}`, 'Sang bài sau'] : [`#/${lang}/measure`, 'Đo lại giọng'], ...(level.units.at(-1) === unit ? [[`#/${lang}/test-${level.id}/0`, `Kiểm tra lên cấp ${levelTitle(level.id)}`]] : []), [`#/${lang}`, 'Về lộ trình']]
      : [[`#/${lang}/${unit.id}~say/0`, `Tập lại: ${stepTitle(unit, 'say').toLowerCase()}`], [`#/${lang}/${unit.id}~test/0`, 'Kiểm tra lại'], ...(next && next !== unit ? [[`#/${lang}/place/${next.id}`, 'Cứ sang bài sau']] : [])];
    if (passed) celebrate();
  } else {
    if (step === 'review' || step === 'weak') tickPath(lang, step, step === 'weak' ? weakPart(lang).label : true); else tickStep(lang, unit, step);
    const s = unit && unitSteps(lang, unit).find((x) => x.key === step), follow = unit && (s.done ? nextStep(unitSteps(lang, unit)) || 'test' : step), part = getPath(lang) && pathParts(lang).find((p) => !p.done && p.id !== 'step');
    head = step === 'review' ? 'Ôn xong' : step === 'weak' ? 'Xong phần sửa điểm yếu' : s.done ? `Xong phần ${stepTitle(unit, step).toLowerCase()}` : `Đã qua ${s.n} trên ${s.of} mục`;
    body = `<p>Đúng ngay lần đầu ${right} trên ${total} mục.</p>`;
    const step1 = getPath(lang) && pathParts(lang).find((p) => !p.done), on = unit && [stepHref(lang, unit, follow), `Học tiếp: ${stepTitle(unit, follow).toLowerCase()}`];
    acts = [...(on ? [on, ...(part ? [[part.href, part.label]] : [])] : step1 ? [[step1.href, step1.label]] : []), [`#/${lang}`, 'Về lộ trình']];
  }
  const list = missed.length ? `<p>Chưa đúng: <span lang="${htmlLang(lang)}">${missed.map((it) => esc(shortLabel(lang, it))).join(', ')}</span>.${step === 'test' ? '' : ' App sẽ đưa lại vào phần ôn.'}</p>` : '';
  const title = modeTitle();
  plan = null;
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="${back}" aria-label="Quay lại">${ICON.prev}</a><span class="bar-title">${esc(title)}</span><span></span></header>
      <main class="lesson" id="done" data-step="${step}">${kowaSvg(right / total >= 0.8 ? 'happy' : 'calm')}<h1>${head}</h1>
        <div class="memory-bar big" role="img" aria-label="${right} đúng trên ${total}"><span class="m-solid" style="width:${(100 * right) / total}%"></span></div>
        ${body}${list}
        ${acts.map(([href, label], i) => `<a class="start${i ? ' alt' : ''}" href="${href}">${esc(label)}</a>`).join('')}
      </main>
    </div>`;
  announceBadges();
}

// A unit's page: its steps, then every item for free practice.
function renderUnit() {
  const { lang, group } = state, progress = getProgress(lang), level = pathLevels(lang).find((l) => l.units.includes(group)), steps = unitSteps(lang, group), path = getPath(lang);
  const pairs = EAR_PAIRS[group.id], sets = Object.values(group.items.reduce((m, it) => { if (it.set && it.kind === 'listen') (m[it.set] ||= []).push(it.text); return m; }, {}));
  $app.innerHTML = `
    <main class="shell" id="unit"><div class="wrap"><a class="path-back" href="#/${lang}">Về lộ trình</a>
      <h1>${esc(group.title)}</h1><p class="hint">${esc(level.title)}, bài ${level.units.indexOf(group) + 1}. ${esc(group.desc)}</p>
      ${path && path.at !== group.id ? `<p class="unit-at"><button type="button" class="btn alt" id="learn-here">${path.units[group.id]?.done ? 'Học lại bài này' : 'Chuyển sang học bài này'}</button></p>` : ''}
      ${supports(lang) && !soundsOn(lang) ? `<p class="unit-sounds"><a href="#/${lang}/voice">Bật chấm từng âm</a> để app tự chấm phần nói. Chưa bật thì có mục bạn phải tự nghe và tự đánh giá.</p>` : ''}
      ${stepsHtml({ lang, unit: group, steps, next: nextStep(steps), sents: sentsOf(lang, group.id).items, earExamples: (pairs || sets).slice(0, 3).map((p) => p.slice(0, 2).join('、')) })}
      <details class="unit-items" ${path ? '' : 'open'}><summary>Xem cả ${group.items.length} mục trong bài</summary><div class="cards lesson-items">${group.items.map((it, i) => itemCard(lang, group, it, i, progress)).join('')}</div></details>
    </div></main>${navHtml('today', lang)}`;
  const read = document.getElementById('read-done'), here = document.getElementById('learn-here');
  if (read) read.onclick = () => { patchPathUnit(lang, group.id, { read: today() }); location.hash = `#/${lang}/${group.id}~ear/0`; };
  if (here) here.onclick = () => { startPath(lang, group.id); location.hash = `#/${lang}`; };
}

function renderHome() {
  const lang = state.lang;
  if (hasPath(lang)) {
    // Someone new measures their voice first; anyone else gets a place on the path, then the path.
    if (getPath(lang)) { renderPathHome(); announceBadges(); homeSync(); return; }
    if (getVoiceChecks(lang).length || getVoiceSkipped(lang) || Object.keys(getProgress(lang)).length) { state.sub = ''; showPlace(); homeSync(); return; }
  }
  renderToday($app, todayFacts());
  announceBadges();
  homeSync();
}

function renderVoiceTab() {
  const lang = state.lang, facts = todayFacts(), plan = planToday(facts), fix = facts.check && firstFix(facts.check.levels);
  renderVoice($app, { lang, player, owner: takeOwner(), check: facts.check, change: compareChecks(getVoiceChecks(lang), PROBE.version), recheck: facts.recheck, top: facts.top, canWords: soundsOn(lang),
    go: { href: plan.href || `#/${lang}/sentence`, label: fix ? { intonation: 'Tập ngữ điệu câu', rhythm: 'Tập nói liền hơi', word: 'Tập từ', sounds: 'Tập âm này', ear: 'Luyện tai' }[fix] : 'Tập bài hôm nay' },
    cards: `${soundsCardHtml(lang)}${goalHtml(lang)}${statsHtml(lang)}${profileHtml(lang)}${weakSoundsHtml(lang)}${viErrorsHtml(lang)}${badgesHtml()}` });
  wireSoundsCard();
  wireGoal();
}

// The voice check, its words-only part, or the listening drill.
function startMeasure(mode) {
  const lang = state.lang, items = LESSONS[lang].groups.flatMap((g) => g.items), byId = new Map(items.map((i) => [i.id, i]));
  const model = soundsOn(lang);
  if (mode === 'words' && !model) { location.replace(`#/${lang}/voice`); return; }
  // Listening drill: words the course has reached, a different draw each time.
  const pool = items.filter((i) => !i.kind && DRIVERS[lang].candidateIds(i).length >= 3 && DRIVERS[lang].candidateIds(i).length <= 30).slice(0, 60);
  renderMeasure($app, { lang, recorder, player, mode, driver: DRIVERS[lang], item: (id) => byId.get(id), owner: takeOwner(), beginnerHref: hasPath(lang) ? `#/${lang}/place` : `#/${lang}/${LESSONS[lang].groups[0].id}`, doneHref: hasPath(lang) && !getPath(lang) ? `#/${lang}/place` : `#/${lang}/voice`,
    earItems: pool.map((i) => [Math.random(), i.id]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, id]) => id), judgeWord: model ? (item, x) => judgeWord(lang, item, x) : null });
}

// One word of the voice check, judged by the phoneme model: { verdict, sounds: [{ ok }] } or { blocked }.
async function judgeWord(lang, item, x) {
  const out = analyze(x, 16000, item, lang);
  if (out.quality.blocking.length) return { blocked: out.quality.blocking[0] };
  const engine = await loadEngine(lang), ctx = { item, samples: x, prosody: true, assist: null };
  SOUNDS[lang].score(await engine.run(x), engine.vocab, SOUNDS[lang].target(item), ctx);
  saveSoundResults(lang, ctx.results);
  if (ctx.assist && out.result) applyAssist(out.result, ctx.assist);
  return { verdict: ctx.assist && out.result ? out.result.verdict : 'uncertain', sounds: ctx.results || [] };
}

function renderLibrary() {
  const lesson = LESSONS[state.lang], progress = getProgress(state.lang);
  const passes = getLevelPasses(state.lang);
  const testRow = (level) => {
    if (!buildLevelTest(level, today(), 1).length) return '';
    const p = passes[level.id];
    return `
      <a class="group level-test${p ? ' passed' : ''}" href="#/${state.lang}/test-${level.id}/0">
        <span class="group-text">
          <span class="group-title">Kiểm tra lên cấp</span>
          <span class="group-desc">${p ? `Đã đạt ngày ${esc(p.day)}, đúng ${p.right}/${p.total}. Có thể thi lại.` : `10 mục app tự chấm, lấy đều từ các bài của cấp này. Đạt khi đúng từ ${Math.round(LEVEL_PASS * 100)}%.`}</span>
        </span>
        <span class="group-count">${p ? 'Đã đạt' : 'Chưa thi'}</span>
      </a>`;
  };
  const levels = lesson.levels.map((level) => `
    <section class="level">
      <h2>${esc(levelTitle(level.id))}</h2>
      <p class="level-goal">${esc(level.goal)}</p>
      <div class="groups">${level.units.map((u) => unitRow(state.lang, u, progress)).join('')}${testRow(level)}</div>
    </section>`).join('');
  $app.innerHTML = `
    <main class="shell" id="library"><div class="wrap">${top()}
      <h1>Thư viện</h1>
      ${labsHtml(state.lang)}
      <section class="level">
        <h2>Nghe nói tự do</h2>
        <div class="groups">
          <a class="group" href="#/shadow">
            <span class="group-text">
              <span class="group-title">Nói theo một người bạn muốn học</span>
              <span class="group-desc">Nạp audio của người mẫu, nói theo từng câu và so nhịp, ngữ điệu, độ lên xuống.</span>
            </span>
          </a>
          <a class="group" href="#/${state.lang}/mine">
            <span class="group-text">
              <span class="group-title">Câu của tôi</span>
              <span class="group-desc">Dán câu bạn sắp phải nói; app tự phiên âm và tạo bài luyện có chấm từng âm.${getMine(state.lang).length ? ` Đang có ${getMine(state.lang).length} câu.` : ''}</span>
            </span>
          </a>
          <a class="group" href="#/${state.lang}/numbers">
            <span class="group-text">
              <span class="group-title">Số, giá tiền, giờ, ngày tháng</span>
              <span class="group-desc">Mười hai mục mới mỗi ngày, đọc theo đúng quy tắc và ngoại lệ, có chấm từng âm.</span>
            </span>
          </a>
          <a class="group" href="#/dictation">
            <span class="group-text">
              <span class="group-title">Nghe chép</span>
              <span class="group-desc">Nghe người bản ngữ nói ở tốc độ thật rồi gõ lại. App so theo âm và chỉ ra chỗ bạn chưa nghe ra.</span>
            </span>
          </a>
          <a class="group" href="#/handsfree">
            <span class="group-text">
              <span class="group-title">Nghe và nhắc lại rảnh tay</span>
              <span class="group-desc">App đọc, chừa khoảng lặng cho bạn nói theo, rồi sang mục kế. Không cần nhìn màn hình.</span>
            </span>
          </a>
          <a class="group" href="#/story">
            <span class="group-text">
              <span class="group-title">Truyện ngắn: nghe và trả lời</span>
              <span class="group-desc">Nghe một truyện ngắn, trả lời thành tiếng nhiều câu hỏi dễ, rồi nghe lại ở thì hoặc ngôi khác. Luyện phản xạ nói mà không dịch trong đầu.</span>
            </span>
          </a>
          <a class="group" href="#/interpret">
            <span class="group-text">
              <span class="group-title">Nói lại bằng tiếng đích</span>
              <span class="group-desc">Đọc câu tiếng Việt, nói ý đó bằng tiếng đang học. App chép lời bạn và so với câu của người bản ngữ.</span>
            </span>
          </a>
          <a class="group" href="#/talk">
            <span class="group-text">
              <span class="group-title">Hội thoại với AI</span>
              <span class="group-desc">Nhập vai một tình huống (họp, phỏng vấn, báo cáo…) với Claude. App chép lời bạn nói, Claude trả lời và sửa câu chưa tự nhiên.</span>
            </span>
          </a>
          <a class="group" href="#/free">
            <span class="group-text">
              <span class="group-title">Nói tự do</span>
              <span class="group-desc">Trả lời một câu hỏi bằng lời của bạn. App đo tốc độ, ngắt nghỉ, độ lên xuống và âm lượng.</span>
            </span>
          </a>
        </div>
      </section>
      ${levels}
      <details class="note">
        <summary>App này chấm gì và chưa chấm gì</summary>
        <p>App tự chấm cao độ: chỗ hạ giọng trong tiếng Nhật, thanh điệu trong tiếng Trung, trọng âm từ và hướng giọng cuối câu trong tiếng Anh. Khi hai mẫu quá gần nhau, app không kết luận thay vì báo sai.</p>
        <p>App chưa tự chấm phụ âm, nguyên âm và độ dài âm; các bài đó bạn tự đánh giá bằng cách nghe lại. Giọng đọc mẫu là giọng máy của thiết bị, có thể sai cao độ ở một số từ; nút Giai điệu luôn phát đúng đường cao độ cần đạt.</p>
      </details>
      <details class="note">
        <summary>Thu âm sao cho chuẩn</summary>
        <p>Dùng micro của máy, giữ cách miệng một gang tay, ở chỗ yên tĩnh. Tai nghe Bluetooth nén âm thanh rất mạnh khi bật micro, nên tháo ra khi luyện.</p>
        <p>Âm thanh được phân tích ngay trên máy và không gửi đi đâu. App chạy được khi không có mạng.</p>
      </details>
    </div></main>${navHtml('library', state.lang)}`;
}

function renderSettings() {
  $app.innerHTML = `<div class="practice" id="settings">
    <header class="bar"><a class="bar-back" href="${getLang() ? `#/${getLang()}` : '#/welcome'}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Cài đặt</span><span></span></header>
    <main class="lesson settings">
      <details class="note look">
        <summary>Giao diện</summary>
        <p class="backup-row"><label>Màu nền <select id="ui-theme">${[['system', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, l]) => `<option value="${v}" ${getUiPref().theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Tiếng mẹ đẻ / 母語 / First language <select id="ui-l1">${Object.entries(L1S).map(([v, l]) => `<option value="${v}" lang="${v}" ${getL1() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Cỡ chữ <select id="ui-text">${[['normal', 'Vừa'], ['large', 'Lớn'], ['xlarge', 'Rất lớn']].map(([v, l]) => `<option value="${v}" ${getUiPref().text === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></p>
      </details>
      ${'speechSynthesis' in window ? `<details class="note voice-pref">
        <summary>Giọng đọc mẫu</summary>
        <p>Giọng đọc là giọng tổng hợp của máy. Chọn giọng nam, nữ hoặc vùng miền khác nếu máy có, và tốc độ đọc. Trên Mac, tải thêm giọng ở Cài đặt hệ thống, mục Trợ năng, Nội dung được đọc.</p>
        <p class="backup-row"><select id="voice-pick" aria-label="Giọng đọc"></select>
          <select id="voice-rate" aria-label="Tốc độ đọc">${[[0.6, 'Rất chậm'], [0.75, 'Chậm'], [0.85, 'Hơi chậm (mặc định)'], [1, 'Bình thường']].map(([v, l]) => `<option value="${v}" ${player.pref.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button type="button" class="start alt small" id="voice-test">Nghe thử</button></p>
      </details>` : ''}
      ${profilesHtml()}
      ${globalThis.kowairoDesktop ? `<details class="note reminder">
        <summary>Nhắc luyện hằng ngày</summary>
        <p>Tới giờ đã chọn mà hôm đó bạn chưa luyện, app gửi một thông báo. App cần đang chạy (đóng cửa sổ vẫn được, miễn là chưa thoát hẳn).</p>
        <p class="backup-row"><input type="time" id="reminder-time" aria-label="Giờ nhắc"><button type="button" class="start alt small" id="reminder-save">Lưu giờ nhắc</button>
          <button type="button" class="linkish" id="reminder-off">Tắt nhắc</button><span id="reminder-status" role="status"></span></p>
      </details>` : ''}
      ${globalThis.kowairoDesktop?.sync ? `<details class="note sync">
        <summary>Đồng bộ qua thư mục</summary>
        <p>Chọn một thư mục dùng chung giữa các máy (iCloud Drive, Dropbox, ổ mạng). App ghi toàn bộ tiến độ vào file kowairo-sync.json ở đó mỗi khi có thay đổi, và hỏi bạn khi thấy dữ liệu từ máy khác. Trên iPhone, dùng Sao lưu tiến độ, Nhập file để lấy file này. API key của Claude không nằm trong file.</p>
        <p class="backup-row"><button type="button" class="start alt small" id="sync-choose">Chọn thư mục</button>
          <button type="button" class="linkish" id="sync-off" hidden>Tắt đồng bộ</button><span id="sync-status" role="status"></span></p>
        <p class="backup-row" id="sync-offer" hidden><button type="button" class="start small" id="sync-pull">Dùng dữ liệu trong thư mục</button>
          <button type="button" class="start alt small" id="sync-keep">Giữ dữ liệu máy này và ghi đè</button></p>
      </details>
      <details class="note desk">
        <summary>Tra câu từ bất kỳ đâu, cập nhật app</summary>
        <p id="lookup-note"></p>
        <p>Cập nhật không cần cài lại: chọn thư mục mã nguồn Kowairo trên máy (bản git clone). App chạy phần web từ thư mục đó, nên mỗi lần <code>git pull</code> là có bản mới sau khi mở lại app.</p>
        <p class="backup-row"><button type="button" class="start alt small" id="source-choose">Chọn thư mục mã nguồn</button>
          <button type="button" class="linkish" id="source-off" hidden>Dùng lại bản đi kèm app</button><span id="source-status" role="status"></span></p>
        <p class="backup-row"><button type="button" class="start alt small" id="update-check">Kiểm tra bản mới</button><span id="update-status" role="status"></span></p>
      </details>` : ''}
      <details class="note backup">
        <summary>Sao lưu tiến độ</summary>
        <p>Tiến độ chỉ nằm trên máy này và mất nếu bạn gỡ app. Xuất ra file để giữ, nhập lại khi cài mới hoặc chuyển máy. Nhập file sẽ thay toàn bộ tiến độ hiện có.</p>
        <p class="backup-row"><button type="button" class="start alt small" id="backup-export">Xuất file</button>
          <label class="start alt small backup-import">Nhập file<input type="file" id="backup-import" accept="application/json,.json" hidden></label>
          <span id="backup-status" role="status"></span></p>
      </details>
      <p class="install"><button type="button" id="install-btn" hidden>Cài Kowairo vào máy</button>${IOS_BROWSER ? '<span class="menu-note">Để cài vào iPhone hoặc iPad: mở trang này bằng Safari, bấm nút Chia sẻ, rồi chọn "Thêm vào Màn hình chính".</span>' : ''}</p>
      <p class="hint about-link"><a href="#/about">Giới thiệu, quyền riêng tư và giấy phép</a></p>
    </main></div>`;
  wireInstall();
  wireBackup();
  wireProfiles();
  wireReminder();
  wireVoice();
  wireLook();
  wireDesk();
}

// First launch (or "Chọn lại ngôn ngữ"): pick the one language to practise.
function renderWelcome() {
  $app.innerHTML = `
    <main class="welcome">
      <div class="welcome-head">${kowaSvg('happy', 88)}<h1>Nói sao cho người bản xứ nghe là hiểu</h1>
        <p>Kowairo nghe bạn nói, chỉ ra đúng một chỗ đáng sửa nhất, rồi cho bạn nói lại ngay.</p></div>
      <nav class="lang-pick" aria-label="Chọn ngôn ngữ luyện tập"><h2>Bạn đang học tiếng nào?</h2>
        ${LANGS.map((l) => `
          <a class="lang-tab" href="#/${l}${getVoiceChecks(l).length || Object.keys(getProgress(l)).length ? '' : '/measure'}">
            <span class="lang-name" lang="${htmlLang(l)}">${esc(LESSONS[l].name)}</span>
            <span class="lang-focus">${{ ja: 'Tiếng Nhật', zh: 'Tiếng Trung', en: 'Tiếng Anh' }[l]}</span>
          </a>`).join('')}
      </nav>
      <p class="hint">Giọng nói được phân tích ngay trên máy và không gửi đi đâu. Không cần tài khoản.</p>
      <p class="backup-row"><label>Tiếng mẹ đẻ / 母語 / First language <select id="ui-l1">${Object.entries(L1S).map(([v, l]) => `<option value="${v}" lang="${v}" ${getL1() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></p>
      <p class="hint">Nhận xét phát âm tiếng Trung theo tiếng mẹ đẻ. 中国語の発音コメントは母語で表示。Mandarin feedback is shown in your first language.</p>
    </main>`;
  document.getElementById('ui-l1').addEventListener('change', (e) => saveL1(e.target.value));
}

// ---------- lesson intro ----------

function itemCard(lang, group, item, idx, progress) {
  const mem = memoryState(progress[item.id]);
  const long = item.kind && [...item.text].length > (lang === 'en' ? 12 : 5);
  return `
    <a class="card${long ? ' wide' : ''}" href="${practiceHref(lang, group.id, idx)}">
      <span class="card-top"><span class="mem mem-${mem}" title="${MEMORY_LABEL[mem]}"></span><span class="card-vi">${esc(item.vi)}</span></span>
      <span class="card-head${long ? ' long' : ''}" lang="${htmlLang(lang)}">${esc(headText(lang, item))}</span>
      <span class="card-read" lang="${htmlLang(lang)}">${compactHtml(lang, item)}</span>
      ${sparkline(lang, item)}
    </a>`;
}

function renderNumbers() {
  renderWordList(syncNumbers(state.lang), 'Mười hai mục mới mỗi ngày: nhìn con số, đọc thành tiếng, rồi nghe mẫu và xem app chấm từng âm. Đây là phần dễ vấp nhất khi làm việc, vì cách đọc có nhiều ngoại lệ.');
}

// A virtual group as a plain list of cards, one per item.
function renderWordList(group, about) {
  const lang = state.lang, progress = getProgress(lang);
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="#/${lang}/library" aria-label="Về Thư viện">${ICON.prev}</a><span class="bar-title">${esc(group.title)}</span><span></span></header>
      <main class="lesson">
        <h1>${esc(group.title)}</h1>
        <p class="lesson-kind">${about}</p>
        ${group.items.length ? '' : '<p class="hint">Chưa có mục nào.</p>'}
        <ul class="mine-list">${group.items.map((it, i) => `
          <li><a class="card wide" href="${practiceHref(lang, group.id, i)}">
            <span class="card-top"><span class="mem mem-${memoryState(progress[it.id])}"></span><span class="card-vi">${esc(it.vi)}</span></span>
            <span class="card-head long" lang="${htmlLang(lang)}">${esc(headText(lang, it))}</span></a></li>`).join('')}</ul>
      </main>
    </div>`;
}

function renderMine(note = '') {
  const lang = state.lang, group = syncMine(lang), progress = getProgress(lang);
  state.group = group;
  const what = lang === 'ja' ? 'cách đọc kana' : lang === 'zh' ? 'pinyin và thanh điệu' : 'phiên âm';
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="#/${lang}/library" aria-label="Về Thư viện">${ICON.prev}</a><span class="bar-title">Câu của tôi</span><span></span></header>
      <main class="lesson" id="mine">
        <h1>Câu của tôi</h1>
        <p class="lesson-kind">Dán câu bạn sắp phải nói (tự giới thiệu, câu trả lời phỏng vấn, câu báo cáo). App tự tìm ${what} ngay trên máy và tạo bài luyện có chấm từng âm; câu cũng được đưa vào lịch ôn.</p>
        <form id="mine-form" class="mine-form">
          <textarea id="mine-text" rows="2" maxlength="160" lang="${htmlLang(lang)}" placeholder="${lang === 'ja' ? 'よろしくお願いいたします。' : lang === 'zh' ? '很高兴认识您。' : 'Nice to meet you all.'}" required></textarea>
          <input type="text" id="mine-vi" maxlength="120" placeholder="Nghĩa tiếng Việt (không bắt buộc)">
          <button type="submit" class="start">Thêm câu</button>
        </form>
        <p class="hint" id="mine-note" role="status">${esc(note)}</p>
        <p class="backup-row packs">Thêm gói câu theo mục tiêu: ${PACKS.map((pk) => `<button type="button" class="start alt small" data-pack="${pk.id}">${esc(pk.title)} (${pk.items[lang].length} câu)</button>`).join(' ')}</p>
        ${group.items.length ? `<ul class="mine-list">${group.items.map((it, i) => `
          <li><a class="card wide" href="${practiceHref(lang, 'mine', i)}">
            <span class="card-top"><span class="mem mem-${memoryState(progress[it.id])}"></span><span class="card-vi">${esc(it.vi)}</span></span>
            <span class="card-head long" lang="${htmlLang(lang)}">${esc(it.text)}</span>
            <span class="card-read" lang="${htmlLang(lang)}">${esc(it.reading)}</span></a>
            <button type="button" class="mine-del" data-del="${esc(it.id)}" aria-label="Xoá câu này">Xoá</button></li>`).join('')}</ul>`
          : '<p class="hint">Chưa có câu nào.</p>'}
      </main>
    </div>`;
  document.getElementById('mine-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = document.getElementById('mine-text').value.trim(), vi = document.getElementById('mine-vi').value.trim();
    const noteEl = document.getElementById('mine-note');
    if (!text) return;
    noteEl.textContent = 'Đang phân tích câu… (lần đầu cần tải từ điển)';
    let r;
    try { r = await readingOf(lang, text); } catch (err) { noteEl.textContent = err.message || 'Chưa phân tích được câu.'; return; }
    if (state.lang !== lang || !document.getElementById('mine')) return;
    if (!r) { noteEl.textContent = 'App không đọc được câu này. Kiểm tra lại ngôn ngữ của câu.'; return; }
    addMine(lang, { text, vi, reading: r.shown, custom: lang === 'ja' ? { kana: r.target } : lang === 'zh' ? { pinyin: r.target, yi: r.yi, spoken: true } : { phones: r.target } });
    renderMine(r.skipped.length ? `Đã thêm. Không có phiên âm cho: ${r.skipped.join(', ')} (phần này không được chấm).` : 'Đã thêm.');
  });
  $app.querySelectorAll('[data-pack]').forEach((b) => b.addEventListener('click', async () => {
    const pack = PACKS.find((pk) => pk.id === b.dataset.pack), noteEl = document.getElementById('mine-note');
    $app.querySelectorAll('[data-pack]').forEach((x) => { x.disabled = true; });
    noteEl.textContent = 'Đang phân tích các câu… (lần đầu cần tải từ điển)';
    let n = 0;
    for (const it of pack.items[lang]) { try { await keepSentence(lang, it.t, it.vi); n++; } catch { /* unreadable: skipped */ } }
    if (state.lang === lang && document.getElementById('mine')) renderMine(`Đã có ${n}/${pack.items[lang].length} câu của gói ${pack.title} trong danh sách.`);
  }));
  $app.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { removeMine(lang, b.dataset.del); renderMine('Đã xoá.'); }));
}

function renderLesson() {
  const { lang, group } = state;
  if (group.id === 'mine') return renderMine();
  if (group.id === 'numbers') return renderNumbers();
  if (group.id === 'lab') return renderWordList(syncLab(lang), 'Những từ bạn chọn sai trong các phòng luyện, hoặc đã bấm "Nói thử". Đọc thành tiếng để nhớ lâu; app cũng đưa chúng vào buổi hôm nay.');
  if (hasPath(lang)) return renderUnit();
  const level = LESSONS[lang].levels.find((l) => l.units.includes(group));
  const progress = getProgress(lang);
  const firstOpen = Math.max(0, group.items.findIndex((it) => !progress[it.id]?.passed));
  const done = group.items.filter((it) => progress[it.id]?.passed).length;
  const kind = kindOf(group.items[0]);
  // Items that are easy to confuse with each other are shown side by side as one block.
  const blocks = [];
  group.items.forEach((it, i) => {
    const last = blocks[blocks.length - 1];
    if (it.set && last?.set === it.set) last.items.push([it, i]);
    else blocks.push({ set: it.set, items: [[it, i]] });
  });
  const cards = blocks.map((bl) => (bl.set && bl.items.length > 1
    ? `<div class="card-set" style="--n:${bl.items.length}">${bl.items.map(([it, i]) => itemCard(lang, group, it, i, progress)).join('')}</div>`
    : bl.items.map(([it, i]) => itemCard(lang, group, it, i, progress)).join(''))).join('');
  const [lead, ...rest] = group.concept;
  $app.innerHTML = `
    <div class="practice">
      <header class="bar">
        <a class="bar-back" href="#/${lang}/library" aria-label="Về Thư viện">${ICON.prev}</a>
        <span class="bar-title">${esc(LESSONS[lang].name)}, ${esc(LEVELS.find((l) => l.id === level.id).title.toLowerCase())}</span>
        <span></span>
      </header>
      <main class="lesson">
        <div class="lesson-head">
          <div class="lesson-text">
            <h1>${esc(group.title)}</h1>
            <p class="lead">${esc(lead)}</p>
          </div>
          <div class="lesson-text lesson-more">${rest.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
          <aside class="lesson-go">
            <p class="go-count"><b>${done}</b> trên ${group.items.length} mục đã đúng</p>
            <div class="memory-bar"><span class="m-solid" style="width:${(100 * done) / group.items.length}%"></span></div>
            <a class="start" href="${practiceHref(lang, group.id, firstOpen)}">${done === group.items.length ? 'Luyện lại' : firstOpen > 0 ? 'Luyện tiếp' : 'Bắt đầu luyện'}</a>
            <p class="lesson-kind">${KIND_NOTE[kind]}</p>
          </aside>
        </div>
        <div class="lesson-list-head">
          <h2>${group.items.length} mục trong bài</h2>
          <p class="mem-key"><span><span class="mem mem-new"></span>chưa học</span><span><span class="mem mem-learning"></span>đang luyện</span><span><span class="mem mem-known"></span>đã đúng</span><span><span class="mem mem-solid"></span>đã vững</span></p>
        </div>
        <div class="cards lesson-items">${cards}</div>
      </main>
    </div>`;
}

// ---------- practice ----------

const currentItem = () => state.group.items[state.idx];

// The item whose melody is drawn and hummed: the item itself, or a sound drill's pitch pattern.
const modelItem = () => (kindOf(currentItem()) === 'prosody' ? currentItem() : pitchItem(state.lang, currentItem()));

function expectedTemplate() {
  const d = DRIVERS[state.lang], item = modelItem();
  return buildTemplate(d.units(item, d.expectedId(item)), N_POINTS, d.smoothing);
}

function renderPractice() {
  const { lang, group, idx } = state;
  const item = currentItem();
  const d = DRIVERS[lang];
  const kind = kindOf(item);
  const sess = state.session;
  const count = sess ? plan.queue.length : group.items.length;
  const pos = sess ? sess.pos : idx;
  const last = pos === count - 1;
  const at = (i) => (sess ? `#/${lang}/${plan.mode}/${i}` : practiceHref(lang, group.id, i));
  const nextHref = last ? (sess ? `#/${lang}/${plan.mode}/done` : `#/${lang}`) : at(pos + 1);
  const siblings = item.set && !sess
    ? group.items.map((it, i) => ({ it, i })).filter(({ it }) => it.set === item.set && it.id !== item.id)
    : [];
  const hasVoice = !!player.voiceFor(d.ttsLang), native = nativeFor(lang, item.id);
  const model = modelItem();
  $app.innerHTML = `
    <div class="practice" data-lang="${lang}">
      <header class="bar">
        <a class="bar-back" href="${sess ? `#/${lang}${plan.path?.unit ? `/${plan.path.unit.id}` : ''}` : `#/${lang}/${group.id}`}" aria-label="${sess ? 'Về trang chính' : 'Về bài học'}">${ICON.prev}</a>
        <span class="bar-title">${sess ? `${modeTitle()}: ${esc(group.title)}` : esc(group.title)}</span>
        <span class="bar-pos">
          <a class="bar-step" href="${at(pos - 1)}" aria-label="Mục trước" ${pos === 0 ? 'aria-disabled="true" tabindex="-1"' : ''}>${ICON.prev}</a>
          <span>${pos + 1}/${count}</span>
          <a class="bar-step" href="${at(pos + 1)}" aria-label="Mục sau" ${last ? 'aria-disabled="true" tabindex="-1"' : ''}>${ICON.next}</a>
        </span>
      </header>
      ${sess ? `<div class="session-bar" aria-hidden="true">${plan.queue.map((e, i) => {
        const id = LESSONS[lang].groups.find((g) => g.id === e.unitId).items[e.idx].id;
        const v = i < pos ? plan.results[id] : null;
        return `<span class="${i === pos ? 'cur' : v === 'match' ? 'ok' : v ? 'miss' : ''}"></span>`;
      }).join('')}</div>` : ''}
      <main>
        <section class="word">
          ${wordHtml(lang, item, kind === 'listen' ? model : null)}
          <p class="word-gloss">${esc(item.vi)}</p>
          ${item.note ? `<p class="word-note">${esc(item.note)}</p>` : ''}
          ${item.mouth ? mouthSvg(item.mouth) : ''}
          ${native ? `<p class="native-credit">Giọng thật: <a href="${esc(native.source)}" target="_blank" rel="noopener">${esc(native.author.replace(/^Speaker:\s*/, '').replace(/\s*Recorder:.*$/, '') || 'Wikimedia Commons')}</a>, ${esc(native.license || '')}</p>` : ''}
          ${kind === 'prosody' ? '<p class="word-ear"><button type="button" id="ear">Luyện tai: nghe và chọn mẫu</button></p>' : canEarSounds(item) ? '<p class="word-ear"><button type="button" id="ear">Luyện tai: nghe và chọn từ</button></p>' : ''}
          ${siblings.length ? `<p class="word-set">${kind === 'prosody' ? 'Dễ nhầm với' : 'So sánh với'} ${siblings.map(({ it, i }) => `<a href="${practiceHref(lang, group.id, i)}" lang="${htmlLang(lang)}">${esc(shortLabel(lang, it))}</a>`).join(' ')}</p>` : ''}
        </section>
        <section class="staff">
          <canvas id="chart" role="img" aria-label="Đường cao độ mẫu và đường cao độ của bạn"></canvas>
          <p class="legend">${kind === 'listen' && !model ? '' : '<span class="key key-model">Mẫu</span>'}${native ? '<span class="key key-native" hidden>Người bản ngữ</span>' : ''}<span class="key key-you">Giọng bạn</span></p>
        </section>
        <section class="result" id="result" aria-live="polite"></section>
        <section class="sounds" id="sounds" aria-live="polite"></section>
        <p class="first-take" id="first-take" hidden></p>
      </main>
      <footer class="actions">
        <button type="button" class="act" id="tts" ${native ? 'data-native="1"' : hasVoice ? '' : 'disabled'} title="${native || hasVoice ? '' : 'Thiết bị này không có giọng đọc cho ngôn ngữ này'}">${ICON.speaker}<span>${native ? 'Giọng thật' : 'Đọc mẫu'}</span></button>
        <button type="button" class="act" id="hum" ${model ? '' : 'disabled'}>${ICON.melody}<span>Giai điệu</span></button>
        <button type="button" class="rec" id="rec" aria-pressed="false"><span class="rec-core"></span><span class="rec-label">Thu âm</span></button>
        <button type="button" class="act" id="replay" disabled>${ICON.replay}<span>${native ? 'Mẫu rồi bạn' : 'Nghe lại'}</span></button>
        <a class="act" id="next" href="${nextHref}">${ICON.next}<span>${last ? 'Xong' : 'Mục sau'}</span></a>
      </footer>
    </div>`;
  paintFirstTake();
  document.getElementById('tts').onclick = () => (native ? player.playUrl(nativeUrl(native)) : player.speak(ttsText(lang, item), d.ttsLang));
  document.getElementById('hum').onclick = () => {
    const tpl = expectedTemplate();
    player.hum(tpl.raw, tpl.totalDur * d.unitSec, Math.min(300, Math.max(90, getVoiceHz() || 150)));
  };
  document.getElementById('rec').onclick = toggleRecord;
  if (document.getElementById('ear')) document.getElementById('ear').onclick = startEar;
  // With a native recording: it plays first, then the learner's take, for a direct comparison by ear.
  document.getElementById('replay').onclick = async () => {
    if (!state.take) return;
    const take = state.take;
    if (native) await player.playUrl(nativeUrl(native));
    if (state.take === take && state.screen === 'practice') player.playSamples(take.samples, take.sampleRate);
  };
  paintChart();
  paintResult();
  if (modelMissing(lang)) paintSounds();
}

// Decodes a native recording and returns its contour in the chart's own form.
async function decodeContour(url) {
  const audio = await player.context().decodeAudioData(await (await fetch(url)).arrayBuffer());
  return extractContour(trackPitch(resample(audio.getChannelData(0), audio.sampleRate, 16000), 16000), N_POINTS);
}

// The chart model plus, when this item has a native recording, that speaker's contour. The
// recording loads in the background; the chart is drawn again when it is ready.
function withNative(model) {
  const n = nativeFor(state.lang, currentItem().id);
  if (!n) return model;
  if (state.nativeContour?.file === n.file) {
    // Some recordings are too short or too creaky for the tracker: then there is no line, and no legend entry.
    document.querySelector('.key-native')?.toggleAttribute('hidden', !state.nativeContour.contour);
    return { ...model, native: state.nativeContour.contour || undefined };
  }
  const item = currentItem();
  nativeContour(n, decodeContour).then((contour) => {
    state.nativeContour = { file: n.file, contour };
    if (state.screen === 'practice' && currentItem() === item) paintChart();
  });
  return model;
}

function paintChart() {
  if (state.screen === 'shadow') return repaintShadow();
  const canvas = document.getElementById('chart');
  if (!canvas || state.screen !== 'practice') return;
  const item = currentItem(), kind = kindOf(item);
  const out = state.outcome, user = out?.contour || undefined;
  if (kind === 'listen') {
    if (!modelItem()) return drawChart(canvas, withNative({ edges: [], labels: [], user }));
    const tpl = expectedTemplate();
    if (!out?.pitch) return drawChart(canvas, withNative({ target: tpl.st, edges: tpl.edges, labels: tpl.labels, user }));
    const { target, edges } = alignForDisplay(out.pitch.expected, N_POINTS);
    return drawChart(canvas, withNative({ target, edges, labels: tpl.labels, user }));
  }
  if (kind === 'focus') return drawChart(canvas, withNative({ edges: partEdges(item), labels: item.parts, user }));
  if (kind === 'chunk') return drawChart(canvas, withNative({ edges: [], labels: [], user }));
  if (kind === 'terminal') {
    return drawChart(canvas, withNative({ edges: [], labels: [], user, tail: { from: out?.result?.tailFrom ?? 0.75, dir: item.mode === 'register' ? null : item.expect } }));
  }
  const tpl = expectedTemplate();
  if (out?.result) {
    const { target, edges } = alignForDisplay(out.result.expected, N_POINTS);
    drawChart(canvas, withNative({ target, edges, labels: tpl.labels, user }));
  } else {
    drawChart(canvas, withNative({ target: tpl.st, edges: tpl.edges, labels: tpl.labels }));
  }
}

const CHECK = '<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none"/></svg>';
const DIR = { rise: 'đi lên', fall: 'đi xuống' };

function verdictText(out, item) {
  const r = out.result, d = DRIVERS[state.lang];
  if (r.mode === 'register') {
    if (r.expectedId === 'base') return ['Đã ghi câu kể làm mốc', 'Giờ chuyển sang câu hỏi cùng chữ và nói cao hơn ở cuối câu.'];
    if (r.needsBase) return ['Cần đọc câu kể trước', 'App so câu hỏi với chính câu kể của bạn. Bấm vào câu kể ở mục "So sánh với", thu âm nó, rồi quay lại đây.'];
    if (r.verdict === 'match') return ['Nghe ra câu hỏi', `Cuối câu hỏi của bạn cao hơn câu kể ${r.raise.toFixed(1)} st.`];
    if (r.verdict === 'mismatch') return ['Chưa nghe ra câu hỏi', 'Cuối câu của bạn cao ngang câu kể, nên nghe vẫn như đang khẳng định.'];
    return ['Chưa đủ rõ', `Cuối câu mới cao hơn câu kể ${r.raise.toFixed(1)} st. Nâng giọng rõ hơn ở một hai chữ cuối.`];
  }
  if (r.mode === 'focus') {
    const part = (id) => `「${esc(item.parts[Number(id)])}」`;
    if (r.verdict === 'match') return ['Nhấn đúng chỗ', `Giọng bạn nổi rõ nhất ở ${part(r.expectedId)}, hơn phần kế tiếp ${r.lead.toFixed(1)} st.`];
    if (r.verdict === 'mismatch') return ['Nhấn lệch chỗ', `Giọng bạn nổi nhất ở ${part(r.detectedId)}, trong khi ý chính của câu này nằm ở ${part(r.expectedId)}.`];
    return ['Chưa nghe ra chỗ nhấn', `Không phần nào nổi hẳn lên. Phần cần nhấn là ${part(r.expectedId)}.`];
  }
  if (r.mode === 'chunk') {
    if (r.verdict === 'match') return ['Ngắt đúng', r.pauses ? `Bạn ngắt ${r.pauses} chỗ, đúng số chỗ cần ngắt.` : 'Bạn nói liền một hơi, đúng như câu yêu cầu.'];
    return ['Chưa đúng chỗ ngắt', `App nghe thấy ${r.pauses} chỗ ngắt, câu này cần ${item.pauses}.`];
  }
  if (r.kind === 'terminal') {
    if (r.verdict === 'match') {
      return ['Đúng hướng', `Cuối câu giọng bạn ${DIR[r.expectedId]} ${(r.expectedId === 'rise' ? r.up : r.down).toFixed(1)} st.`];
    }
    if (r.verdict === 'mismatch') {
      return ['Chưa đúng', r.expectedId === 'rise'
        ? 'Cuối câu giọng bạn đang đi xuống. Câu này là câu hỏi: nâng giọng lên ở từ cuối.'
        : 'Cuối câu giọng bạn đang đi lên, nghe như đang hỏi lại. Hạ giọng dứt khoát ở từ cuối.'];
    }
    return ['Chưa rõ lên hay xuống', 'Cuối câu giọng bạn gần như đi ngang. Làm rõ hướng lên hoặc xuống ở từ cuối rồi thu lại.'];
  }
  if (r.verdict === 'match') return ['Đúng mẫu', `Cao độ của bạn khớp với ${esc(d.patternName(item, r.expectedId))}.`];
  if (r.verdict === 'mismatch') return ['Chưa đúng', esc(d.feedback(item, r.expectedId, r.detectedId))];
  if (r.flat) return ['Giọng gần như không lên xuống', 'Nói lại và lên xuống giọng rõ hơn để app nghe ra mẫu.'];
  return ['Chưa đủ rõ để kết luận', 'Đường cao độ của bạn nằm giữa hai mẫu. Nói chậm và rõ hơn một chút rồi thu lại.'];
}

// For sound drills: how the take's pitch compared with the model, when that was measured.
function pitchNote(out) {
  const p = out.pitch, d = DRIVERS[state.lang], model = modelItem();
  if (!p || !model) return '';
  const by = p.source === 'model' ? ' (chấm bằng model)' : '';
  if (p.verdict === 'match') return `<p class="pitch-note ok">Cao độ: khớp với mẫu${by}.</p>`;
  if (p.verdict === 'mismatch') return `<p class="pitch-note bad">Cao độ chưa khớp${by}. ${esc(d.feedback(model, p.expectedId, p.detectedId))}</p>`;
  if (p.verdict === 'uncertain' && by) return `<p class="pitch-note">Cao độ: model chưa nghe rõ, so thêm bằng tai với giọng mẫu.</p>`;
  return p.verdict === null ? `<p class="pitch-note">Cao độ: độ khớp với đường mẫu ${p.score}/100.</p>` : '';
}

// Steps for getting it right next time, shown whenever a take was not a match.
function fixSteps(out, item) {
  const r = out.result, d = DRIVERS[state.lang];
  if (!r) return state.group.concept;
  if (r.mode === 'register') {
    if (r.needsBase) return ['Mở câu kể cùng chữ và thu âm nó trước.', 'Quay lại câu hỏi này và thu âm lại.'];
    return [
      'Giữ nguyên thanh điệu của từng chữ. Chỉ nâng cả giọng lên cao hơn ở một hai chữ cuối.',
      'Đừng biến chữ cuối thành thanh 2: thanh 4 vẫn rơi và thanh 1 vẫn bằng, nhưng bắt đầu từ cao hơn hẳn so với câu kể.',
      'Đọc câu kể rồi đọc ngay câu hỏi, liền nhau, để tai nghe ra chỗ khác.',
    ];
  }
  if (r.mode === 'focus') {
    return ['Đọc cả câu bằng giọng đều trước. Sau đó chỉ thay đổi một thứ: đẩy phần được tô lên cao hơn và chậm lại một chút.',
      'Hạ nhỏ các phần đứng sau chỗ nhấn. Người nghe nhận ra chỗ nhấn nhờ phần còn lại lùi xuống.',
      'Phóng đại gấp đôi mức bạn thấy tự nhiên. Khi app nhận ra thì thu nhỏ dần.'];
  }
  if (r.mode === 'chunk') {
    return Number(r.detectedId) < Number(r.expectedId)
      ? ['Tại mỗi dấu /, dừng hẳn và đếm thầm "một" rồi mới nói tiếp.', 'Hạ giọng nhẹ ngay trước chỗ ngắt để người nghe biết một cụm vừa xong.']
      : ['Lấy hơi trước khi nói, rồi nói trọn từng cụm trong một hơi.', 'Chỉ dừng ở dấu /. Nếu vấp giữa cụm, đọc chậm lại cả cụm thay vì dừng.'];
  }
  if (r.kind === 'terminal') {
    return r.expectedId === 'rise'
      ? ['Đọc cả câu bình thường, đến từ cuối thì nâng giọng lên như đang chờ câu trả lời.', 'Phóng đại: cho từ cuối cao hơn hẳn phần còn lại của câu. Khi đã đúng thì thu nhỏ lại.']
      : ['Đến từ cuối, thả giọng xuống mức thấp nhất rồi dừng hẳn, như khi nói xong một ý chắc chắn.', 'Đừng kéo dài hay nhấc giọng ở âm cuối. Thử gật đầu xuống đúng lúc nói từ cuối.'];
  }
  if (r.verdict === 'uncertain' && r.flat) {
    return ['Bấm Giai điệu, ngân nga theo bằng "la la la" trước khi nói thành từ.', 'Nói lại với giọng lên xuống gấp đôi bình thường. Nghe quá lố cũng được; khi app nhận ra mẫu thì thu nhỏ dần.'];
  }
  if (r.verdict === 'uncertain') {
    return ['Bấm Giai điệu để nghe lại đường cao độ cần đạt.', ...d.fix(item, r.expectedId, r.detectedId).slice(0, 2)];
  }
  return d.fix(item, r.expectedId, r.detectedId);
}

function fixHtml(out, item) {
  const r = out.result;
  const contrast = r && !r.kind && r.verdict === 'mismatch'
    ? '<p><button type="button" class="contrast" id="contrast">Nghe giai điệu: bạn vừa nói, rồi mẫu đúng</button></p>' : '';
  const [first, ...rest] = fixSteps(out, item);
  return `<div class="fix"><p class="fix-first">${esc(first)}</p>${contrast}${rest.length ? `<details class="fix-more"><summary>Thêm cách sửa</summary><ol>${rest.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></details>` : ''}</div>`;
}

function wireContrast(out, item) {
  const btn = document.getElementById('contrast');
  if (!btn) return;
  btn.onclick = () => {
    const d = DRIVERS[state.lang];
    const tpl = (id) => buildTemplate(d.units(item, id), N_POINTS, d.smoothing);
    const said = tpl(out.result.detectedId), want = tpl(out.result.expectedId);
    player.humSequence([said.raw, want.raw], want.totalDur * d.unitSec, Math.min(300, Math.max(90, getVoiceHz() || 150)));
  };
}

// Score dial plus one row per mora / syllable: what it should be, and what was heard there.
const OFF_ST = 2; // deviation from the fitted model beyond which a unit is flagged when the pattern itself is right

function gaugeHtml(score, verdict) {
  const len = 157; // length of the half-circle path below
  return `<svg class="gauge g-${verdict}" viewBox="0 0 120 70" role="img" aria-label="Độ khớp với mẫu ${score} trên 100">
    <path class="g-track" d="M10 62 A50 50 0 0 1 110 62" /><path class="g-fill" d="M10 62 A50 50 0 0 1 110 62" stroke-dasharray="${(len * score) / 100} ${len}" />
    <text x="60" y="58" text-anchor="middle">${score}</text></svg>`;
}

function unitRows(out, item) {
  const r = out.result, d = DRIVERS[state.lang];
  const { target, edges } = alignForDisplay(r.expected, N_POINTS);
  const dev = unitDeviations(out.contour, target, edges);
  // A firm mismatch is explained by the pattern that was heard; otherwise by measured distance.
  const states = d.unitStates(item, r.expectedId, r.verdict === 'mismatch' ? r.detectedId : r.expectedId);
  return states.map((u, i) => {
    let cls = 'ok', text = `Đúng: ${u.want}`;
    if (!u.ok) { cls = 'bad'; text = `Bạn đọc ${u.said}, cần ${u.want}`; }
    else if (r.verdict !== 'match' && Math.abs(dev[i]) >= OFF_ST) { cls = 'warn'; text = `${dev[i] > 0 ? 'Cao' : 'Thấp'} hơn mẫu ${Math.abs(dev[i]).toFixed(1)} st, cần ${u.want}`; }
    return { ...u, cls, text };
  });
}

function breakdownHtml(out, item) {
  const rows = unitRows(out, item);
  return `
    <div class="said" lang="${htmlLang(state.lang)}" aria-hidden="true">${rows.map((u) => `<span class="u-${u.cls}">${esc(u.label)}</span>`).join('')}</div>
    <ul class="units">${rows.map((u) => `
      <li class="u-${u.cls}"><span class="unit-chip" lang="${htmlLang(state.lang)}">${esc(u.label)}${u.sub ? `<small>${esc(u.sub)}</small>` : ''}</span><span class="unit-text">${esc(u.text)}</span></li>`).join('')}
    </ul>`;
}

function detailHtml(out, item) {
  const r = out.result, d = DRIVERS[state.lang];
  const q = out.quality.metrics, info = out.info || {};
  const flag = (v) => (v === undefined ? 'không rõ' : v ? 'bật' : 'tắt');
  const table = r && !r.kind
    ? `<table><thead><tr><th>Mẫu</th><th>Sai lệch (st)</th><th>Biên độ</th></tr></thead><tbody>${r.ranked.slice(0, 5).map((c) => `<tr><td>${esc(d.patternName(item, c.id))}</td><td>${c.rmse.toFixed(2)}</td><td>${c.scale.toFixed(2)}</td></tr>`).join('')}</tbody></table>` : '';
  return `
    <details class="detail">
      <summary>Chi tiết bản thu</summary>
      ${table}
      <p>Giọng bạn khoảng ${Math.round(out.contour.medianHz)} Hz, dao động ${out.contour.rangeSt.toFixed(1)} st. Tín hiệu trên nền ${q.snrDb.toFixed(0)} dB, đỉnh ${q.peak.toFixed(2)}.</p>
      <p>Micro: ${esc(info.label || 'không rõ tên')}, ${info.sampleRate || '?'} Hz. Khử vọng ${flag(info.echoCancellation)}, lọc ồn ${flag(info.noiseSuppression)}, tự chỉnh âm lượng ${flag(info.autoGainControl)}.</p>
    </details>`;
}

// ---------- ear training ----------
// Hearing the difference comes before producing it: the app hums one of the patterns this
// word could have and the learner says which one it was.

function earTemplate(id) {
  const d = DRIVERS[state.lang];
  return buildTemplate(d.units(currentItem(), id), N_POINTS, d.smoothing);
}

// Sound drills that belong to a contrast set (r/l, つ/す, zh/j ...) get a listening quiz too: the
// device's voice says one member of the set and the learner picks which one it was.
const soundSet = (item) => (item.kind === 'listen' && item.set ? state.group.items.filter((it) => it.set === item.set) : []);
const canEarSounds = (item) => soundSet(item).length >= 2 && !!player.voiceFor(DRIVERS[state.lang].ttsLang);
const earLabel = (item, id) => {
  if (item.kind !== 'listen') return DRIVERS[state.lang].patternName(item, id);
  const it = soundSet(item).find((o) => o.id === id);
  return it.reading && it.reading !== it.text ? `${it.text} ${it.reading}` : it.text;
};

function earOptions(item) {
  if (item.kind === 'listen') return soundSet(item).map((it) => it.id).sort(() => Math.random() - 0.5);
  const d = DRIVERS[state.lang], exp = d.expectedId(item);
  const distance = (id) => [...id].filter((c, i) => c !== exp[i]).length;
  const others = d.candidateIds(item).filter((id) => id !== exp)
    .map((id) => ({ id, key: distance(id) + Math.random() }))
    .sort((a, b) => a.key - b.key).slice(0, 2).map((o) => o.id);
  return [exp, ...others].sort(() => Math.random() - 0.5);
}

function playEar() {
  if (currentItem().kind === 'listen') {
    const set = soundSet(currentItem()), it = set.find((o) => o.id === state.ear.answer);
    // Native recordings only when every choice has one: a different voice would give the answer away.
    if (state.ear.options.every((id) => nativeFor(state.lang, id))) return player.playUrl(nativeUrl(nativeFor(state.lang, it.id)));
    return player.speak(ttsText(state.lang, it), DRIVERS[state.lang].ttsLang);
  }
  const d = DRIVERS[state.lang], tpl = earTemplate(state.ear.answer);
  player.hum(tpl.raw, tpl.totalDur * d.unitSec, Math.min(300, Math.max(90, getVoiceHz() || 150)));
}

function startEar() {
  if (state.phase !== 'idle') return;
  const prev = state.ear;
  const options = prev?.options || earOptions(currentItem());
  state.ear = { options, answer: options[Math.floor(Math.random() * options.length)], picked: null, right: prev?.right || 0, total: prev?.total || 0 };
  paintResult();
  playEar();
}

function paintEar(el) {
  const d = DRIVERS[state.lang], item = currentItem(), ear = state.ear;
  const done = ear.picked !== null;
  if (done) el.dataset.ear = ear.picked === ear.answer ? 'right' : 'wrong';
  el.innerHTML = `
    <h2>${!done ? (item.kind === 'listen' ? 'Bạn vừa nghe từ nào?' : 'Bạn vừa nghe mẫu nào?') : ear.picked === ear.answer ? `${CHECK}Nghe đúng` : 'Chưa đúng'}</h2>
    <p class="rate ear-options">${ear.options.map((id) => `
      <button type="button" data-ear-id="${id}" ${done ? 'disabled' : ''} class="${done && id === ear.answer ? 'is-answer' : done && id === ear.picked ? 'is-wrong' : ''}" lang="${htmlLang(state.lang)}">${esc(earLabel(item, id))}</button>`).join('')}</p>
    <p class="hint">${done
      ? `Đó là ${esc(earLabel(item, ear.answer))}${item.kind === 'listen' ? '' : ear.answer === d.expectedId(item) ? ', mẫu đúng của từ này' : ', không phải mẫu của từ này'}. Nghe đúng ${ear.right} trên ${ear.total} lượt.`
      : item.kind === 'listen' ? 'Máy đọc một trong các từ dưới đây bằng giọng đọc có sẵn của thiết bị. Chọn từ bạn nghe được.' : 'App ngân một giai điệu không lời. Chọn mẫu khớp với nó.'}</p>
    <p class="rate"><button type="button" id="ear-again">Nghe lại</button>${done ? '<button type="button" id="ear-next">Lượt khác</button>' : ''}<button type="button" id="ear-stop">Thôi, để tôi đọc</button></p>`;
  el.querySelectorAll('[data-ear-id]').forEach((b) => {
    b.onclick = () => {
      ear.picked = b.dataset.earId;
      ear.total++;
      if (ear.picked === ear.answer) { ear.right++; player.chime(); }
      paintResult();
    };
  });
  document.getElementById('ear-again').onclick = playEar;
  document.getElementById('ear-stop').onclick = () => { state.ear = null; player.stop(); paintResult(); };
  if (done) document.getElementById('ear-next').onclick = startEar;
}

// How far the verdict can be trusted, measured on real recordings (tools/prosody-bench*.mjs).
function reliabilityNote(r) {
  if (r.kind) return '';
  if (r.source === 'model') return '<p class="reliability">Chấm bằng model nhận dạng âm.</p>';
  const lang = state.lang;
  if (supports(lang)) return `<p class="reliability">Kết quả này chỉ dựa trên đường cao độ và hay sai với giọng thật. Bật "Chấm từng âm" ở mục Giọng của bạn để app chấm ${lang === 'zh' ? 'thanh điệu' : lang === 'ja' ? 'kiểu cao độ' : 'trọng âm'} bằng model, chính xác hơn nhiều.</p>`;
  return '';
}

function paintResult() {
  const el = document.getElementById('result');
  if (!el) return;
  const rec = document.getElementById('rec');
  rec.setAttribute('aria-pressed', String(state.phase === 'recording'));
  rec.dataset.phase = state.phase;
  rec.querySelector('.rec-label').textContent = state.phase === 'recording' ? 'Dừng' : state.phase === 'analyzing' ? 'Đang chấm' : 'Thu âm';
  rec.disabled = state.phase === 'analyzing';
  document.getElementById('replay').disabled = !state.take || state.phase !== 'idle';
  el.removeAttribute('data-verdict');
  el.removeAttribute('data-ear');

  // While an ear question is open, hide what gives the answer away: the word, its notation and
  // the model melody, and the buttons that would play the right answer.
  const quiz = !!(state.ear && state.ear.picked === null && state.phase === 'idle' && !state.error);
  el.closest('main')?.classList.toggle('ear-quiz', quiz);
  for (const id of ['tts', 'hum']) {
    const b = document.getElementById(id);
    if (!b) continue;
    if (quiz && !b.disabled) { b.disabled = true; b.dataset.quiz = '1'; } else if (!quiz && b.dataset.quiz) { b.disabled = false; delete b.dataset.quiz; }
  }
  const item = currentItem(), kind = kindOf(item);
  if (state.error) { el.innerHTML = `<h2>Không mở được micro</h2><p>${esc(state.error)}</p>`; return; }
  if (state.ear && state.phase === 'idle' && !state.error) return paintEar(el);
  if (state.phase === 'recording') { el.innerHTML = '<p class="hint">Đang nghe. Đọc một lần, app tự dừng khi bạn im lặng.</p>'; return; }
  if (state.phase === 'analyzing') { el.innerHTML = '<p class="hint">Đang chấm…</p>'; return; }
  const out = state.outcome;
  if (!out) {
    el.innerHTML = `<p class="hint">${kind === 'prosody' ? 'Nghe giai điệu, rồi bấm Thu âm và đọc từ này.' : 'Nghe đọc mẫu, rồi bấm Thu âm và đọc theo.'}</p>`;
    return;
  }
  const micNote = out.info && looksLikeBluetooth(out.info.label)
    ? '<p class="caution">Bạn đang thu bằng tai nghe Bluetooth. Âm thanh bị nén mạnh, kết quả kém tin cậy; hãy dùng micro của máy.</p>' : '';
  if (out.quality.blocking.length) {
    el.dataset.verdict = 'blocked';
    el.innerHTML = `<h2>Chưa dùng được bản thu này</h2>${out.quality.blocking.map((k) => `<p>${QUALITY_TEXT[k]}</p>`).join('')}${micNote}`;
    return;
  }
  const noisy = out.quality.warnings.includes('noisy') ? '<p class="caution">Xung quanh hơi ồn, kết quả có thể kém chính xác.</p>' : '';

  if (kind === 'listen') {
    el.dataset.verdict = state.rated || 'self';
    el.innerHTML = `
      <h2>${state.auto ? (state.rated === 'match' ? `${CHECK}Đúng rồi` : 'Chưa đúng') : state.rated === 'match' ? 'Đã ghi nhận: giống mẫu' : state.rated === 'mismatch' ? 'Đã ghi nhận: cần luyện thêm' : 'Nghe lại và tự đánh giá'}</h2>
      <p>${!state.auto ? 'App chưa chấm được âm này. Bấm Nghe lại, so với Đọc mẫu, rồi chọn.' : plan?.path?.step === 'test' ? 'App chấm theo từng âm, xem bên dưới.' : 'App chấm theo từng âm, xem bên dưới. Nếu bạn nghe thấy khác, hãy chọn lại.'}</p>
      ${pitchNote(out)}
      <p class="rate" ${state.auto && plan?.path?.step === 'test' ? 'hidden' : ''}>
        <button type="button" data-rate="match" ${state.rated === 'match' ? 'aria-pressed="true"' : ''}>Giống mẫu</button>
        <button type="button" data-rate="mismatch" ${state.rated === 'mismatch' ? 'aria-pressed="true"' : ''}>Chưa giống</button>
      </p>
      ${state.rated === 'mismatch' ? fixHtml(out, item) : ''}
      ${noisy}${micNote}${detailHtml(out, item)}`;
    el.querySelectorAll('[data-rate]').forEach((b) => {
      b.onclick = () => {
        clearTimeout(autoTimer);
        if (state.auto && plan) delete plan.results[item.id]; // the learner overrules the app
        state.rated = b.dataset.rate; state.auto = false;
        saveAttempt(state.lang, item.id, state.rated, 0);
        paintResult();
        sessionStep(item, state.rated);
      };
    });
    return;
  }

  const r = out.result;
  el.dataset.verdict = r.verdict;
  el.dataset.detected = r.detectedId;
  const [title, body] = verdictText(out, item);
  const scored = !r.kind;
  el.innerHTML = `${scored ? `<div class="verdict">${gaugeHtml(r.score, r.verdict)}<div><h2>${r.verdict === 'match' ? CHECK : ''}${title}</h2><p>${body}</p>${reliabilityNote(r)}</div></div>${r.verdict === 'match' ? '' : fixHtml(out, item)}<details class="breakdown"><summary>Xem từng phần của từ</summary>${breakdownHtml(out, item)}</details>` : `<h2>${r.verdict === 'match' ? CHECK : ''}${title}</h2><p>${body}</p>${r.verdict === 'match' ? '' : fixHtml(out, item)}`}${noisy}${micNote}${detailHtml(out, item)}`;
  wireContrast(out, item);
}

// The learner's line while they are still speaking. The word's real length is not known yet, so
// the line runs at the model's pace; the finished take is drawn again, fitted to the model.
function paintLive(chunk, rate) {
  const canvas = document.getElementById('chart'), { live } = state;
  if (!canvas || !live || state.phase !== 'recording') return;
  live.pts.push(...live.track.push(chunk, rate));
  if (live.pts.length < 3) return;
  const item = currentItem(), tpl = kindOf(item) === 'prosody' || modelItem() ? expectedTemplate() : null;
  const span = tpl ? tpl.totalDur * DRIVERS[state.lang].unitSec : 3, begin = live.pts[0][0], mid = median(live.pts.map((p) => p[1]));
  const st = new Float32Array(N_POINTS).fill(NaN), voiced = new Uint8Array(N_POINTS);
  for (const [t, hz] of live.pts) { const i = Math.floor(((t - begin) / span) * N_POINTS); if (i < N_POINTS) { st[i] = 12 * Math.log2(hz / mid); voiced[i] = 1; } }
  let last = -1;
  for (let i = 0; i < N_POINTS; i++) if (voiced[i]) { for (let k = last + 1; last >= 0 && k < i; k++) st[k] = st[last] + ((st[i] - st[last]) * (k - last)) / (i - last); last = i; }
  drawChart(canvas, { target: tpl?.st, edges: tpl?.edges || [], labels: tpl?.labels || [], user: { st, voiced } });
}

async function toggleRecord() {
  if (state.phase === 'recording') return finishRecording();
  if (state.phase !== 'idle') return;
  player.stop();
  state.error = null;
  const long = kindOf(currentItem()) !== 'prosody';
  state.live = { track: new LivePitch(), pts: [] };
  try {
    await recorder.start({
      onChunk: paintLive,
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finishRecording,
      // Sentences contain short pauses; wait a little longer before deciding the take is over.
      endpoint: long ? { silenceMs: 1100, maxMs: 12000 } : undefined,
    });
  } catch (err) {
    state.error = micErrorText(err);
    paintResult();
    return;
  }
  Object.assign(state, { phase: 'recording', outcome: null, rated: null, ear: null, sounds: null });
  paintChart();
  paintResult();
}

async function finishRecording() {
  if (state.phase !== 'recording') return;
  state.phase = 'analyzing';
  paintResult();
  const item = currentItem(), lang = state.lang;
  const take = await recorder.stop();
  if (!take || state.screen !== 'practice' || item !== currentItem()) return;
  // Let the "analyzing" state paint before the synchronous DSP work.
  await new Promise((r) => setTimeout(r, 30));
  const refKey = `${lang}:${item.set}`;
  const out = analyze(take.samples, take.sampleRate, item, lang, registerRef[refKey]);
  // With per-sound scoring on, the model also hears the take before the verdict is shown: for
  // Mandarin tones and English stress its reading replaces the contour-only one (see below).
  await scoreSounds(item, take, out);
  if (state.screen !== 'practice' || item !== currentItem()) return;
  if (out.result?.mode === 'register' && item.expect === 'base') registerRef[refKey] = out.result.level;
  state.take = take;
  state.outcome = { ...out, info: take.info };
  state.phase = 'idle';
  // Own sentences: the first take is kept and the latest replaces the one before, to hear the change.
  if (item.mine && !out.quality?.blocking?.length) saveTake(takeOwner(), item.id, resample(take.samples, take.sampleRate, 16000), today()).then(paintFirstTake);
  if (out.contour) saveVoiceHz(out.contour.medianHz);
  // On the path, per-sound scoring also decides the items that are otherwise self-rated.
  if (plan?.path && state.session && item.kind === 'listen' && !out.quality?.blocking?.length && state.sounds?.status === 'done') {
    state.rated = chipsVerdict(state.sounds.chips); state.auto = true;
    saveAttempt(lang, item.id, state.rated, 0);
  }
  if (out.result) saveAttempt(lang, item.id, out.result.verdict, out.result.score);
  if (out.result && !out.result.kind && out.result.verdict !== 'uncertain') {
    // An undecided take says nothing reliable about the skill, so only firm verdicts are tallied.
    const skills = DRIVERS[lang].skillResults(item, out.result.expectedId, out.result.detectedId);
    saveSkills(lang, skills);
    if (state.session) for (const r of skills) { const s = (plan.skills[r.key] ||= { label: r.label, right: 0, total: 0 }); s.total++; if (r.ok) s.right++; }
  }
  paintChart();
  paintResult();
  paintSounds();
  if (out.result?.verdict === 'match' || (state.auto && state.rated === 'match')) player.chime();
  if (state.auto) sessionStep(item, state.rated);
  if (out.result) sessionStep(item, out.result.verdict);
}

// Per-sound feedback, when the learner has turned it on. The sound chips are advisory. Two
// prosody verdicts, though, are taken from the model because it is measurably better there than
// the contour-only scorer (tools/prosody-bench*.mjs): Mandarin tones (86% of native syllables
// recognised in running speech; the contour scorer got 13% of two-syllable words) and English
// word stress (87% of the app's words said by synthetic voices, 75% of 517 native recordings;
// the contour scorer got about 55% and 50%). Japanese accent stays with the contour scorer:
// no method has been validated for it yet.
const MORA_NOTE = { short: 'thiếu nhịp', long: 'kéo dài quá', unclear: 'không rõ' };
// Per language: what the item asks for, and how the model's output becomes chips to show.
const SOUNDS = {
  ja: {
    target: spokenKana,
    score: (o, vocab, kana, ctx) => {
      const r = scoreJapanese(o.logp, o.frames, o.vocabSize, vocab, kana);
      if (r && ctx.prosody && r.morae.length === splitMorae(kana).length) {
        const a = assessAccent(ctx.samples, r.morae.map((m) => m.onset - PAD_SEC), DRIVERS.ja.candidateIds(ctx.item), DRIVERS.ja.expectedId(ctx.item));
        // No usable pitch on enough morae: undecided, rather than falling back to the contour templates.
        ctx.assist = a || { verdict: 'uncertain', detectedId: DRIVERS.ja.expectedId(ctx.item) };
      }
      // Sentences: a pause inside a word (with its particle) breaks the phrase.
      const words = ctx.samples && spokenWords(ctx.item);
      if (r && words?.length > 1 && words.join('') === kana && r.morae.length === splitMorae(kana).length) {
        const counts = words.map((w) => splitMorae(w).length), starts = unitStartsOf(words, (w) => splitMorae(w).length);
        const wordAt = (m) => { let at = 0; return words.find((w, i) => (at += counts[i]) > m); };
        ctx.breaks = locatePauses(silences(ctx.samples, 16000), r.morae.map((m) => m.onset - PAD_SEC), starts, r.morae.map((m) => m.kind))
          .filter((p) => !p.boundary).map((p) => ({ word: wordAt(p.after), sec: p.sec }));
      }
      if (ctx) ctx.results = soundResults('ja', r);
      return r && r.morae.map((m) => ({ shown: m.kana, verdict: m.verdict, note: m.verdict === 'ok' ? '' : m.verdict === 'wrong' ? `nghe giống ${m.heard}` : MORA_NOTE[m.verdict] }));
    },
    hint: 'Ô vàng ở trường âm, っ hay ん nghĩa là nhịp đó chưa đủ dài.',
  },
  zh: {
    target: spokenPinyin,
    score: (o, vocab, target, ctx) => {
      const r = scoreMandarin(o.logp, o.frames, o.vocabSize, vocab, target, { l1: getL1() });
      if (r && ctx.prosody) {
        const t = r.syllables.map((x) => x.tone);
        // A syllable whose final was heard as another sound has no tone to judge: leave the take undecided.
        const other = r.syllables.some((x) => x.final === 'wrong');
        ctx.assist = { verdict: t.includes('wrong') ? 'mismatch' : other || t.includes('unclear') ? 'uncertain' : 'match',
          detectedId: r.syllables.map((x, k) => (ctx.item.tones[k] === 0 ? 0 : x.tone === 'wrong' ? x.heardTone : ctx.item.tones[k])).join('') };
      }
      if (ctx) ctx.results = soundResults('zh', r);
      return r && r.syllables.map((x) => ({ shown: x.shown, verdict: x.verdict, note: [x.notes.join(', '), ...x.tips].filter(Boolean).join('. ') }));
    },
    hint: 'Mỗi ô là một âm tiết: app xét âm đầu, vần và thanh riêng.',
  },
  en: {
    target: spokenPhones,
    score: (o, vocab, phones, ctx) => {
      const st = ctx.prosody && scoreStress(o.logp, o.frames, o.vocabSize, vocab, phones, trackPitch(ctx.samples, 16000), ctx.item);
      if (st) ctx.assist = { verdict: st.verdict, detectedId: String(st.detected) };
      const r = scoreEnglish(o.logp, o.frames, o.vocabSize, vocab, phones);
      // If most sounds were heard as something else, a different word was said: stress is undecided.
      if (ctx.assist && r && r.sounds.filter((x) => x.verdict === 'wrong').length * 2 >= r.sounds.length) ctx.assist.verdict = 'uncertain';
      if (ctx) ctx.results = soundResults('en', r);
      return r && r.sounds.map((x) => ({ shown: x.shown, verdict: x.verdict, note: x.verdict === 'wrong' ? `nghe giống ${x.heard}` : x.verdict === 'unclear' ? 'không rõ' : '' }));
    },
    hint: 'Mỗi ô là một âm theo ký hiệu phiên âm.',
  },
};
const MAX_CHIPS = 16; // longer than this (a sentence): show only the sounds that need attention

// Per-sound chips for something the learner said freely, given its reading (kana, or numbered
// pinyin syllables) from the conversation partner.
async function scoreSpoken(lang, x, reading, yi) {
  const engine = await loadEngine(lang);
  const target = lang === 'zh' ? fromReading(reading, yi) : reading; // ja: kana, en: phonemes
  const ctx = { prosody: false };
  const chips = SOUNDS[lang].score(await engine.run(x), engine.vocab, target, ctx) || null;
  saveSoundResults(lang, ctx.results);
  return chips;
}

// The 30-second reading: the whole passage is aligned at once, after the model has heard it in pieces.
async function scoreReading(lang, x, onPiece) {
  const engine = await loadEngine(lang), passage = PASSAGES[lang], { target } = passageTarget(lang, passage);
  const o = await runLong(engine, x, PAD_SEC, onPiece), args = [o.logp, o.frames, o.vocabSize, engine.vocab, target];
  const scored = lang === 'ja' ? scoreJapanese(...args) : lang === 'en' ? scoreEnglish(...args) : scoreMandarin(...args, { l1: getL1() });
  const out = judgeVoice(lang, scored, passage, getL1());
  if (out.problem) return out;
  out.npvi = lang === 'en' ? nPVI(vowelOnsets(o.logp, o.frames, o.vocabSize, engine.vocab)) : null;
  out.previous = getReadings(lang).at(-1) || null;
  saveSoundResults(lang, out.results);
  saveReading(lang, { day: today(), score: out.score });
  markDayDone();
  return out;
}

// Adds a sentence to "Câu của tôi" (reading from on-device g2p); used by conversation corrections.
async function keepSentence(lang, text, vi = '') {
  if (getMine(lang).some((e) => e.text === text)) return;
  const r = await readingOf(lang, text);
  if (!r) throw new Error('unreadable');
  addMine(lang, { text, vi, reading: r.shown, custom: lang === 'ja' ? { kana: r.target } : lang === 'zh' ? { pinyin: r.target, yi: r.yi, spoken: true } : { phones: r.target } });
}

// Chips for free speech: the reading of what was heard comes from on-device g2p; a reading from
// the conversation partner is the fallback when g2p finds none.
async function scoreSaid(lang, x, text, fallback = null) {
  let target = null, yi;
  try { const r = await readingOf(lang, text); target = r?.target || null; yi = r?.yi; } catch { /* dictionaries unavailable */ }
  target ||= fallback;
  return target?.length ? scoreSpoken(lang, x, target, yi) : null;
}

async function scoreSounds(item, take, out) {
  const lang = state.lang, target = SOUNDS[lang]?.target(item);
  state.sounds = null;
  if (!target || !soundsOn(lang)) return;
  const mine = (state.sounds = { status: 'loading' });
  try {
    const engine = await loadEngine(lang);
    const samples = resample(take.samples, take.sampleRate, 16000);
    // A prosody item, or a sound drill whose word has a known pattern that was classified (out.pitch).
    const judged = out.result && !out.result.kind ? out.result : out.pitch?.ranked ? out.pitch : null;
    const ctx = { item: judged && judged === out.pitch ? pitchItem(lang, item) : item, samples, prosody: !!judged, assist: null };
    const chips = SOUNDS[lang].score(await engine.run(samples), engine.vocab, target, ctx);
    Object.assign(mine, chips ? { status: 'done', chips, lang, breaks: ctx.breaks || [] } : { status: 'short' });
    saveSoundResults(lang, ctx.results);
    if (plan && ctx.results) plan.sounds = addResults(plan.sounds || {}, ctx.results);
    if (ctx.assist && judged) applyAssist(judged, ctx.assist);
  } catch (e) {
    Object.assign(mine, { status: 'error', message: e.message });
  }
}

// Replaces the contour scorer's verdict with the model's. The similarity gauge still comes from
// the contour fit, so it is kept inside the band that goes with the new verdict.
function applyAssist(result, assist) {
  const band = { match: [80, 100], uncertain: [45, 65], mismatch: [0, 40] }[assist.verdict];
  if (!result.ranked.some((c) => c.id === assist.detectedId)) assist = { ...assist, detectedId: result.expectedId };
  Object.assign(result, { verdict: assist.verdict, detectedId: assist.verdict === 'match' ? result.expectedId : assist.detectedId,
    score: Math.min(band[1], Math.max(band[0], result.score)), source: 'model', flat: false });
  // A wrong tone the pattern list cannot name (a neutral tone heard) is reported as undecided.
  if (result.verdict === 'mismatch' && result.detectedId === result.expectedId) result.verdict = 'uncertain';
}

const takeOwner = () => `${getProfiles().current}|${state.lang}`;

// For the learner's own sentences: offer the very first recording next to today's.
async function paintFirstTake() {
  const item = currentItem(), el = document.getElementById('first-take');
  if (!el || !item?.mine) return;
  const { first, latest } = await loadTakes(takeOwner(), item.id);
  if (currentItem() !== item || !document.getElementById('first-take')) return;
  if (!first || !latest || first.day === latest.day) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `Bản thu đầu tiên của bạn (${esc(first.day)}): <button type="button" class="linkish" id="first-play">nghe lại</button>, rồi so với <button type="button" class="linkish" id="latest-play">bản hôm nay</button>.`;
  document.getElementById('first-play').onclick = () => player.playSamples(first.samples, 16000);
  document.getElementById('latest-play').onclick = () => player.playSamples(latest.samples, 16000);
}

// Scoring is switched on but its model is not on this device: ask, and download only on a yes.
function paintModelAsk(el) {
  const lang = state.lang, mb = MODELS[lang].megabytes;
  if (downloading.has(lang)) { el.innerHTML = '<p class="hint" id="ask-status">Đang tải model chấm từng âm. Bạn cứ luyện tiếp, app tự chấm khi tải xong.</p>'; return; }
  el.innerHTML = `
    <h3>Tải model chấm từng âm ${{ ja: 'tiếng Nhật', zh: 'tiếng Trung', en: 'tiếng Anh' }[lang]}?</h3>
    <p class="hint" id="ask-status">Máy này chưa có model nên app chưa chấm từng âm. Model nặng ${mb} MB, tải một lần (nên dùng Wi-Fi) rồi chạy ngay trên máy. Không tải thì bạn vẫn luyện như thường.</p>
    <progress id="ask-bar" value="0" max="1" hidden></progress>
    <p><button type="button" class="start small" id="ask-yes">Tải ${mb} MB</button> <button type="button" class="start alt small" id="ask-no">Để sau</button></p>`;
  const yes = document.getElementById('ask-yes'), no = document.getElementById('ask-no'), bar = document.getElementById('ask-bar'), status = document.getElementById('ask-status');
  const answered = (text) => { if (el.isConnected && el.contains(status)) { el.dataset.status = ''; el.innerHTML = `<p class="hint">${text}</p>`; } };
  no.addEventListener('click', () => {
    saveSoundScoring(lang, false);
    answered('Đã để sau, app không tải gì. Khi nào muốn, bạn bật lại ở thẻ Chấm từng âm trong Giọng của bạn.');
  });
  yes.addEventListener('click', async () => {
    yes.disabled = no.disabled = true; bar.hidden = false; status.textContent = 'Đang tải model…';
    try {
      await enableSounds(lang, (got, total) => { bar.value = total ? got / total : 0; status.textContent = `Đang tải model: ${Math.round(got / 1e6)}${total ? ` / ${Math.round(total / 1e6)}` : ''} MB`; });
      answered('Đã tải xong. App chấm từng âm từ lượt thu tiếp theo.');
    } catch (e) {
      yes.disabled = no.disabled = false; bar.hidden = true;
      status.textContent = `Không tải được model (${e.message}). Kiểm tra mạng rồi thử lại.`;
    }
  });
}

function paintSounds() {
  const el = document.getElementById('sounds'), s = state.sounds;
  if (!el) return;
  const missing = !s && modelMissing(state.lang) && !!SOUNDS[state.lang].target(currentItem());
  el.dataset.status = missing ? 'ask' : s?.status || '';
  if (missing) { if (!document.getElementById('ask-status')) paintModelAsk(el); return; }
  if (!s) { el.innerHTML = ''; return; }
  if (s.status === 'loading') { el.innerHTML = '<p class="hint">Đang chấm từng âm…</p>'; return; }
  if (s.status === 'error') { el.innerHTML = `<p class="hint">Chưa chấm được từng âm (${esc(s.message)}).</p>`; return; }
  if (s.status === 'short') { el.innerHTML = '<p class="hint">Chưa chấm được từng âm cho bản thu này: bản thu quá ngắn hoặc có âm model không biết.</p>'; return; }
  const bad = s.chips.filter((c) => c.verdict !== 'ok'), long = s.chips.length > MAX_CHIPS;
  const shown = long ? bad : s.chips;
  el.innerHTML = `
    <h3>Từng âm${long ? `: ${s.chips.length - bad.length}/${s.chips.length} đúng` : ''}</h3>
    <div class="snds" lang="${htmlLang(s.lang)}">${shown.map((c) => `
      <span class="snd snd-${c.verdict}" data-verdict="${c.verdict}"><b>${esc(c.shown)}</b><small lang="vi">${esc(c.note)}</small></span>`).join('')}</div>
    ${s.breaks?.length ? `<p class="caution" id="breaks">Bạn ngừng giữa cụm ${s.breaks.map((b) => `<b lang="ja">${esc(b.word)}</b> (${b.sec.toFixed(1)} giây)`).join(', ')}. Người bản ngữ chỉ ngừng ở ranh giới giữa các cụm: đọc liền mỗi cụm một hơi, muốn nghỉ thì nghỉ sau trợ từ.</p>` : ''}
    <p class="hint">${bad.length ? `Đọc lại và chú ý các ô được đánh dấu. ${SOUNDS[s.lang].hint}` : 'Model nghe đủ và đúng mọi âm.'}</p>
    ${bad.length && getApiKey() ? (s.explain === undefined ? '<p><button type="button" class="start alt small" id="explain">Giải thích lỗi bằng lời (Claude)</button></p>'
      : s.explain === null ? '<p class="hint">Claude đang giải thích…</p>'
      : `<div class="explain">${s.explain.split(/\n+/).filter(Boolean).map((line) => `<p>${esc(line)}</p>`).join('')}</div>`) : ''}`;
  document.getElementById('explain')?.addEventListener('click', async () => {
    // Only text goes to Claude: the word and what the model flagged, never the recording.
    const item = currentItem(), mine = s;
    mine.explain = null; paintSounds();
    try {
      mine.explain = await ask(explainPrompt({ ja: 'Japanese', zh: 'Mandarin Chinese', en: 'English' }[s.lang]), [{ role: 'user', content: explainRequest(ttsText(s.lang, item), item.reading || '', bad.slice(0, 6)) }], { maxTokens: 500 });
    } catch (e) { mine.explain = `Chưa lấy được giải thích (${e.message}).`; }
    if (state.sounds === mine) paintSounds();
  });
}

// In a daily session: a correct take moves on by itself; a miss is queued once more at the end.
function sessionStep(item, verdict) {
  if (!state.session) return;
  plan.results[item.id] ??= verdict;
  if (verdict === 'match') {
    const href = document.getElementById('next').getAttribute('href');
    autoTimer = setTimeout(() => { location.hash = href; }, 1500);
  } else if ((plan.mode === 'today' || plan.mode === 'fix' || (plan.path && plan.path.step !== 'test')) && !plan.retried.has(item.id)) {
    plan.retried.add(item.id);
    plan.queue.push({ ...plan.queue[state.session.pos], retry: true });
    const next = document.getElementById('next');
    next.setAttribute('href', `#/${state.lang}/${plan.mode}/${state.session.pos + 1}`);
    next.querySelector('span').textContent = 'Mục sau';
  }
}

const levelTitle = (id) => LEVELS.find((l) => l.id === id).title;
const modeTitle = () => (plan.path ? (plan.path.unit ? stepTitle(plan.path.unit, plan.path.step) : plan.path.step === 'review' ? 'Ôn mục đến hạn' : 'Sửa điểm yếu') : plan.level ? `Kiểm tra lên cấp ${levelTitle(plan.level.id)}` : plan.mode === 'check' ? 'Kiểm tra nhanh' : plan.mode === 'fix' ? 'Sửa lỗi nhanh' : 'Buổi hôm nay');

function renderTestDone() {
  const lang = state.lang, level = plan.level, title = levelTitle(level.id);
  const { right, total, passed } = levelResult(plan.results, plan.queue.length);
  const answered = Object.keys(plan.results).length;
  if (answered) markDayDone();
  if (passed) saveLevelPass(lang, level.id, right, total);
  const need = Math.ceil(total * LEVEL_PASS);
  const weak = weakestSkill(plan.skills, 2);
  const up = LESSONS[lang].levels[LESSONS[lang].levels.indexOf(level) + 1];
  const body = !answered
    ? '<h1>Chưa có kết quả</h1><p>Bạn chưa thu âm mục nào đủ rõ để chấm. Làm lại bài kiểm tra ở chỗ yên tĩnh hơn.</p>'
    : `<h1>${passed ? `Đạt cấp ${esc(title)}` : 'Chưa đạt'}</h1>
       <div class="memory-bar big" role="img" aria-label="${right} đúng trên ${total}"><span class="${passed ? 'm-solid' : 'm-learning'}" style="width:${(100 * right) / total}%"></span></div>
       <p>Đúng ngay lần đầu ${right} trên ${total} mục. Mức đạt là ${need} trên ${total}.</p>
       <p>${passed
          ? (up ? `Bạn có thể chuyển sang cấp ${esc(levelTitle(up.id))}. Các mục của cấp này vẫn được nhắc ôn theo lịch.` : 'Đây là cấp cao nhất. Bước tiếp theo là Shadowing với giọng người bạn muốn học.')
          : `${weak ? `Yếu nhất trong bài này: ${esc(plan.skills[weak].label)}. ` : ''}Luyện thêm các bài của cấp này rồi thi lại vào hôm khác; mỗi ngày đề sẽ chọn các mục khác nhau.`}</p>
       ${skillBars(plan.skills, passed ? null : weak)}`;
  plan = null;
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="#/${lang}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Kiểm tra lên cấp ${esc(title)}</span><span></span></header>
      <main class="lesson" id="done" data-passed="${passed}">${body}
        <a class="start" href="#/${lang}">Về trang chính</a>
      </main>
    </div>`;
}

function skillBars(skills, weak) {
  const rows = Object.entries(skills).sort(([, a], [, b]) => a.right / a.total - b.right / b.total);
  return `<ul class="skills">${rows.map(([key, s]) => `
    <li class="${key === weak ? 'weak' : ''}"><span class="skill-name">${esc(s.label)}</span>
      <span class="memory-bar"><span class="${s.right / s.total < 0.8 ? 'm-learning' : 'm-solid'}" style="width:${Math.max(4, (100 * s.right) / s.total)}%"></span></span>
      <span class="skill-num">${s.right}/${s.total}</span></li>`).join('')}</ul>`;
}

// Sounds heard wrong during this check, each with a drill. One or two tries per sound: a first map.
function placementSoundsHtml(lang, tally) {
  if (!tally) return '';
  const tested = Object.keys(tally).length, weak = weakSounds(tally, { min: 1, rate: 0.5, max: 8 });
  return `<h2>Từng âm</h2>
    <p>${weak.length ? `Trong ${tested} âm đã thử, model nghe chưa đúng ${weak.length} âm dưới đây.` : `Model nghe đúng cả ${tested} âm đã thử.`}</p>
    ${weak.length ? `<ul class="weak-sounds-list">${weak.map((w) => `<li><span class="ws-label" lang="${htmlLang(lang)}">${esc(soundLabel(lang, w.key))}</span> <a class="start alt small" href="#/${lang}/snd~${encodeURIComponent(w.key)}/0">Luyện</a></li>`).join('')}</ul>` : ''}`;
}

function renderCheckDone() {
  const lang = state.lang, tried = Object.keys(plan.skills).length;
  if (Object.keys(plan.results).length) markDayDone();
  const weak = weakestSkill(plan.skills, 2);
  const body = !tried
    ? '<h1>Chưa có kết quả</h1><p>Bạn chưa thu âm mục nào đủ rõ để chấm. Làm lại bài kiểm tra ở chỗ yên tĩnh hơn.</p>'
    : `<h1>Kết quả kiểm tra</h1>
       <p>${weak ? `Yếu nhất hiện giờ: ${esc(plan.skills[weak].label)}. Buổi hôm nay sẽ đưa các từ thuộc kiểu này lên trước.` : 'Chưa thấy kiểu nào yếu hẳn. Buổi hôm nay đi tiếp theo thứ tự giáo trình.'}</p>
       ${skillBars(plan.skills, weak)}
       ${placementSoundsHtml(lang, plan.sounds)}
       <p class="lesson-kind">Mỗi kiểu chỉ có vài lượt đọc nên đây là ước lượng ban đầu. Hồ sơ này tự cập nhật theo mọi lần bạn luyện.</p>`;
  plan = null;
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="#/${lang}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Kiểm tra nhanh</span><span></span></header>
      <main class="lesson" id="done">${body}
        <a class="start" href="#/${lang}/today/0">Luyện buổi hôm nay</a>
        <a class="start alt" href="#/${lang}">Về trang chính</a>
      </main>
    </div>`;
}

function renderDone() {
  if (plan.path) return renderPathDone();
  if (plan.level) return renderTestDone();
  if (plan.mode === 'check') return renderCheckDone();
  const lang = state.lang;
  const first = Object.values(plan.results);
  const right = first.filter((v) => v === 'match').length;
  if (first.length && !plan.sound) markDayDone();
  const streak = getStreak();
  const again = plan.queue.filter((e) => e.retry).map((e) => LESSONS[lang].groups.find((g) => g.id === e.unitId).items[e.idx]);
  if (plan.sound) {
    const label = soundLabel(lang, plan.sound), weakNow = weakSounds(getSoundTally(lang)).find((w) => w.key === plan.sound);
    plan = null;
    $app.innerHTML = `
      <div class="practice">
        <header class="bar"><a class="bar-back" href="#/${lang}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Luyện ${esc(label)}</span><span></span></header>
        <main class="lesson" id="done"><h1>Xong bài luyện ${esc(label)}</h1>
          <p>Đúng ngay lần đầu ${right} trên ${first.length} mục.${weakNow ? ` Trong ${weakNow.n} lần gần nhất, model nghe ra âm này chưa đúng ${weakNow.wrong} lần.` : ' Âm này không còn nằm trong nhóm bạn hay sai.'}</p>
          <a class="start" href="#/${lang}">Về trang chính</a>
        </main>
      </div>`;
    return;
  }
  const body = !first.length
    ? '<h1>Hôm nay chưa có gì để luyện</h1><p>Bạn đã đi hết các mục và chưa có mục nào đến hạn ôn. Quay lại vào ngày mai, hoặc luyện Shadowing.</p>'
    : `${((share) => kowaSays(share >= 0.8 ? 'Tuyệt quá! Gần như đúng hết ngay lần đầu.' : share >= 0.5 ? 'Tốt lắm! Mấy mục chưa đúng mai mình ôn lại nhé.' : 'Khó thì mới tiến bộ. Mai mình gặp lại các mục này.', share >= 0.8 ? 'happy' : 'cheer'))(right / first.length)}
       <h1>${plan.mode === 'fix' ? 'Xong phần sửa lỗi' : 'Xong buổi hôm nay'}</h1>
       <div class="memory-bar big" role="img" aria-label="${right} đúng trên ${first.length}"><span class="m-solid" style="width:${(100 * right) / first.length}%"></span></div>
       <p>Đúng ngay lần đầu ${right} trên ${first.length} mục. ${streak.streak > 1 ? `Bạn đã luyện ${streak.streak} ngày liên tiếp.` : 'Ngày mai quay lại là bắt đầu thành chuỗi.'}</p>
       ${again.length ? `<p>App sẽ nhắc lại các mục này vào ngày mai: <span lang="${htmlLang(lang)}">${again.map((it) => esc(shortLabel(lang, it))).join(', ')}</span>.</p>` : '<p>Không có mục nào phải làm lại.</p>'}`;
  const title = modeTitle();
  plan = null; // the next session is planned from the updated history
  $app.innerHTML = `
    <div class="practice">
      <header class="bar"><a class="bar-back" href="#/${lang}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">${title}</span><span></span></header>
      <main class="lesson" id="done">${body}
        <a class="start" href="#/${lang}">Về trang chính</a>
        <a class="start alt" href="#/${lang}/today/0">Luyện thêm một buổi</a>
      </main>
    </div>`;
  // A good session gets a small celebration; new badges are announced either way.
  if (first.length && right / first.length >= 0.8) celebrate();
  announceBadges();
}

// ---------- install, lifecycle ----------

let installEvent = null;
function wireInstall() {
  const btn = document.getElementById('install-btn');
  if (!btn || !installEvent) return;
  btn.hidden = false;
  btn.onclick = async () => {
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    btn.hidden = true;
  };
}

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; wireInstall(); });
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { const b = e.target.closest?.('.mouth-play'); if (b) playMouth(b); });
// Desktop app: changes reach the sync folder when the window loses focus, and a sentence copied
// elsewhere arrives through the look-up shortcut.
window.addEventListener('blur', () => { syncTick().catch(() => {}); });
globalThis.kowairoDesktop?.onLookup?.(async (text) => {
  const lang = guessLang(text, getLang() || 'ja');
  try { await keepSentence(lang, text); } catch { location.hash = `#/${lang}/mine`; return; }
  const i = getMine(lang).findIndex((e) => e.text === text);
  location.hash = i >= 0 ? practiceHref(lang, 'mine', i) : `#/${lang}/mine`;
});
window.addEventListener('resize', paintChart);
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return; // phone toolbars change the height only
  lastWidth = window.innerWidth;
  if (state.screen === 'home') renderHome();
  else if (state.screen === 'voice') renderVoiceTab();
  else if (state.screen === 'measure' || state.screen === 'ear') repaintMeasure();
  else if (state.screen === 'sentence') repaintSentence();
});
applyUiPref();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintChart);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (state.screen === 'shadow') { leaveShadow(); repaintShadow(); return; }
  if (['measure', 'ear', 'sentence'].includes(state.screen) && recorder.active) { recorder.release(); route(); return; }
  if (state.phase === 'recording') { recorder.release(); state.phase = 'idle'; paintResult(); }
});
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && state.screen === 'sentence' && !e.target.closest('button, a, summary')) { e.preventDefault(); sentenceKey(); }
  if (e.code === 'Space' && state.screen === 'practice' && !e.target.closest('button, a, summary')) { e.preventDefault(); toggleRecord(); }
});
if ('speechSynthesis' in window) {
  // Voices load late on some browsers; refresh the "Đọc mẫu" button once they arrive.
  speechSynthesis.addEventListener?.('voiceschanged', () => {
    const btn = document.getElementById('tts');
    if (btn && state.screen === 'practice' && !btn.dataset.native) {
      const ok = !!player.voiceFor(DRIVERS[state.lang].ttsLang);
      btn.disabled = !ok;
      btn.title = ok ? '' : 'Thiết bị này không có giọng đọc cho ngôn ngữ này';
    }
  });
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js');

Promise.allSettled([loadNative(), checkModels()]).then(route);
