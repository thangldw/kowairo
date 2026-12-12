// Offline support. Everything the app needs is precached; there is no backend.
// Requests are answered from cache and refreshed in the background, so a new deploy shows up
// on the second load. ASSETS and VERSION are written by `npm run sw` (tools/sync-sw.mjs):
// VERSION is a hash of the precached files, so do not edit either by hand.

const VERSION = 'kowairo-fe4b41c265';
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
  'src/asr/whisper.js',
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
  'src/data/make.js',
  'src/data/mouth-map.js',
  'src/data/numbers.js',
  'src/data/packs.js',
  'src/data/scripts.js',
  'src/data/sentences.js',
  'src/data/stories.js',
  'src/data/vi-errors.js',
  'src/data/zh.js',
  'src/dsp/contour.js',
  'src/dsp/dtw.js',
  'src/dsp/pitch.js',
  'src/dsp/quality.js',
  'src/dsp/resample.js',
  'src/dsp/util.js',
  'src/dsp/wav.js',
  'src/g2p/index.js',
  'src/lang/kana.js',
  'src/phoneme/align.js',
  'src/phoneme/calib.js',
  'src/phoneme/en-phones.js',
  'src/phoneme/engine.js',
  'src/phoneme/english.js',
  'src/phoneme/japanese.js',
  'src/phoneme/kana.js',
  'src/phoneme/mandarin.js',
  'src/phoneme/pinyin.js',
  'src/phoneme/prosody.js',
  'src/scoring/analyze.js',
  'src/scoring/ja-accent.js',
  'src/scoring/langs.js',
  'src/scoring/listen-pitch.js',
  'src/scoring/phrasing.js',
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
  'src/ui/badges-ui.js',
  'src/ui/celebrate.js',
  'src/ui/chart.js',
  'src/ui/common.js',
  'src/ui/dictation-screen.js',
  'src/ui/free-screen.js',
  'src/ui/handsfree-screen.js',
  'src/ui/interpret-screen.js',
  'src/ui/mascot.js',
  'src/ui/mouth.js',
  'src/ui/notation.js',
  'src/ui/shadow-screen.js',
  'src/ui/story-screen.js',
  'src/ui/talk-screen.js',
  'src/vendor/opencc-t2cn.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

// Caches that outlive app updates: the sound-scoring runtime and the downloaded model.
const KEEP = ['kowairo-runtime', 'kowairo-phoneme-model'];

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // The optional sound-scoring runtime comes from a CDN at a pinned version: keep it once fetched,
  // so the feature also works offline. The model itself is cached by the page (src/phoneme/engine.js).
  if (req.url.includes('/npm/onnxruntime-web@')) {
    e.respondWith(caches.open('kowairo-runtime').then(async (cache) => (await cache.match(req)) || fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })));
    return;
  }
  if (new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.includes('/models/')) return; // large model files are cached by the page, not here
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
