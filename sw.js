// Offline support. Everything the app needs is precached; there is no backend.
// Requests are answered from cache and refreshed in the background, so a new deploy shows up
// on the second load. ASSETS and VERSION are written by `npm run sw` (tools/sync-sw.mjs):
// VERSION is a hash of the precached files, so do not edit either by hand.

const VERSION = 'kowairo-6ea4f0403b';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'src/ai/claude.js',
  'src/app.js',
  'src/asr/tinyasr.js',
  'src/audio/endpointer.js',
  'src/audio/native.js',
  'src/audio/player.js',
  'src/audio/recorder-worklet.js',
  'src/audio/recorder.js',
  'src/audio/takes.js',
  'src/badges.js',
  'src/data/credits.js',
  'src/data/en.js',
  'src/data/foundation.js',
  'src/data/index.js',
  'src/data/ja.js',
  'src/data/l1.js',
  'src/data/lab/en-pron.js',
  'src/data/lab/en.js',
  'src/data/lab/index.js',
  'src/data/lab/ja.js',
  'src/data/lab/make.js',
  'src/data/lab/zh.js',
  'src/data/make.js',
  'src/data/melody.js',
  'src/data/mouth-map.js',
  'src/data/numbers.js',
  'src/data/packs.js',
  'src/data/passages.js',
  'src/data/path-ja.js',
  'src/data/phrases.js',
  'src/data/probe.js',
  'src/data/scripts.js',
  'src/data/sentences.js',
  'src/data/sound-how.js',
  'src/data/stories.js',
  'src/data/vi-errors.js',
  'src/data/zh.js',
  'src/dsp/align-audio.js',
  'src/dsp/contour.js',
  'src/dsp/dtw.js',
  'src/dsp/live-pitch.js',
  'src/dsp/pitch.js',
  'src/dsp/quality.js',
  'src/dsp/resample.js',
  'src/dsp/util.js',
  'src/dsp/wav.js',
  'src/fonts/OFL.txt',
  'src/fonts/bvp-latin-400.woff2',
  'src/fonts/bvp-latin-600.woff2',
  'src/fonts/bvp-latin-700.woff2',
  'src/fonts/bvp-vietnamese-400.woff2',
  'src/fonts/bvp-vietnamese-600.woff2',
  'src/fonts/bvp-vietnamese-700.woff2',
  'src/g2p/index.js',
  'src/lab.js',
  'src/lang/kana.js',
  'src/path.js',
  'src/phoneme/align.js',
  'src/phoneme/calib.js',
  'src/phoneme/en-phones.js',
  'src/phoneme/engine-worker.js',
  'src/phoneme/engine.js',
  'src/phoneme/english.js',
  'src/phoneme/japanese.js',
  'src/phoneme/kana.js',
  'src/phoneme/mandarin.js',
  'src/phoneme/pinyin.js',
  'src/phoneme/prosody.js',
  'src/phoneme/run.js',
  'src/scoring/analyze.js',
  'src/scoring/intonation.js',
  'src/scoring/ja-accent.js',
  'src/scoring/langs.js',
  'src/scoring/listen-pitch.js',
  'src/scoring/phrasing.js',
  'src/scoring/profile.js',
  'src/scoring/recheck.js',
  'src/scoring/rhythm.js',
  'src/scoring/score.js',
  'src/scoring/sentence.js',
  'src/scoring/shadow.js',
  'src/scoring/sound-profile.js',
  'src/scoring/template.js',
  'src/scoring/terminal.js',
  'src/scoring/voice.js',
  'src/session.js',
  'src/store.js',
  'src/ui/advice.js',
  'src/ui/badges-ui.js',
  'src/ui/celebrate.js',
  'src/ui/chart.js',
  'src/ui/clip-audio.js',
  'src/ui/common.js',
  'src/ui/dictation-screen.js',
  'src/ui/free-screen.js',
  'src/ui/handsfree-screen.js',
  'src/ui/interpret-screen.js',
  'src/ui/lab-screen.js',
  'src/ui/mascot.js',
  'src/ui/measure-screen.js',
  'src/ui/melody.js',
  'src/ui/mouth.js',
  'src/ui/nav.js',
  'src/ui/notation.js',
  'src/ui/path-screen.js',
  'src/ui/reading-screen.js',
  'src/ui/sentence-screen.js',
  'src/ui/sentence-take.js',
  'src/ui/shadow-screen.js',
  'src/ui/spark.js',
  'src/ui/story-screen.js',
  'src/ui/talk-screen.js',
  'src/ui/today-screen.js',
  'src/ui/voice-screen.js',
  'src/voice-check.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

// Caches that outlive app updates: the libraries in vendor/ and the downloaded model.
const KEEP = ['kowairo-runtime', 'kowairo-phoneme-model'];

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && !KEEP.includes(k)).map((k) => caches.delete(k))))
      // up to v28 onnxruntime-web came from jsDelivr; those copies are no longer used
      .then(() => caches.open('kowairo-runtime'))
      .then(async (c) => Promise.all((await c.keys()).filter((r) => r.url.includes('/npm/onnxruntime-web@')).map((r) => c.delete(r))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // vendor/ (onnxruntime-web, kuromoji, pinyin-pro; about 33 MB) is not precached:
  // each library is kept the first time a feature loads it, so it then works offline. Folder names
  // carry the version, so a kept file never goes stale. Models are cached by the page (src/phoneme/engine.js).
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.includes('/vendor/') && !url.pathname.includes('/src/vendor/')) {
    e.respondWith(caches.open('kowairo-runtime').then(async (cache) => (await cache.match(req)) || fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/models/')) return; // large model files are cached by the page, not here
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    }),
  );
});
