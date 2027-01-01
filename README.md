# Kowairo

A free pronunciation trainer for Vietnamese speakers learning Japanese, Mandarin and English: pitch accent,
tones, word stress, per-sound scoring, phrasing, shadowing and dictation. It runs as an offline-capable web
app (PWA) and as a desktop app for macOS, Windows and Linux. The UI and explanations are in Vietnamese.

Recordings are analysed on the device and never uploaded. There is no server, account or analytics
(see [PRIVACY.md](PRIVACY.md)).

**Download:** [Releases](https://github.com/thangldw/kowairo/releases), for macOS (Apple Silicon and Intel),
Windows and Linux. [RELEASE_NOTES.md](RELEASE_NOTES.md) describes 1.0.0-rc.7.

## Features

- A three-minute voice check on first use (four melodies to tell apart, two native sentences to repeat, free
  speech, and eight words when per-sound scoring is on). It gives a profile of five sides, sentence
  intonation, rhythm, word prosody, sounds and listening, and picks the first thing to fix.
- Japanese opens on a learning path instead of "Hôm nay": 16 units over four levels, each with five steps (how it
  is said, telling it apart by ear, words, sentences, a short test). The voice check proposes where to start, each
  day is one button, and nothing is locked. The path's sentences are app-written and not yet checked by a native speaker.
- "Hôm nay" offers one exercise chosen from that profile. In sentence practice the words stand on the
  native speaker's melody (higher = higher pitch, larger = louder), your own line is drawn while you speak,
  and one thing to change is named after each take.
- A four-level course (foundation, beginner, intermediate, advanced) per language, with a level-up test
  at the end of each scored level (10 items, 80% to pass, a different draw each day).
- Word prosody scored by contour classification: Japanese pitch accent, Mandarin tones, English word
  stress, and statement vs question endings.
- Opt-in per-sound scoring with in-browser phoneme models: English phonemes, Japanese morae (wrong, unclear,
  too short, too long) and Mandarin initial, final and tone per syllable.
- Practice labs ("Phòng luyện"), two per language: how letters, kana, pinyin and characters are read, and the rules
  of stress, pitch accent and tone. Ten-question rounds answered by tapping; missed words go to speaking practice. Content and sources are in
  [docs/practice-labs.md](docs/practice-labs.md).
- **30-second reading**: read one short passage and see what share of the sounds was heard as
  intended, which sounds give the accent away and a drill for each. Method and limits:
  [docs/voice-check.md](docs/voice-check.md).
- Sentence drills (focus and pausing), phrasing checks for Japanese, free speaking (pace, pauses, pitch
  range, loudness), ear training on sound contrasts and animated mouth diagrams.
- A shadowing and dictation library of native clips per language (FLEURS, CC BY 4.0), plus any audio the
  learner records or imports. Imported audio is never stored.
- Your own sentences ("Câu của tôi") with on-device grapheme-to-phoneme (`src/g2p/`) and on-device speech
  recognition with TinyASR (`src/asr/tinyasr.js`); how it compares with Whisper small:
  [docs/speech-recognition.md](docs/speech-recognition.md).
- Optional conversation partner, explanations and stories through the Claude API, called from the device
  with the learner's own API key (`src/ai/claude.js`). Only text is sent; scripted conversations work
  without a key.
- Quick-fix drills on the items missed most, badges, a daily streak and Kowa, the songbird mascot.

Model files are fetched from Hugging Face on first use in the web app; the full desktop build carries them
inside. onnxruntime-web, the TinyASR engine, kuromoji with its dictionary and pinyin-pro are served from
`vendor/`. See [vendor/README.md](vendor/README.md).

## Run the web app

Needs Node 20 or later for the tests; there is no build step and no npm dependency.

```sh
npm start          # python3 -m http.server 8080, then open http://localhost:8080
npm test           # node --test test/*.test.js
```

The microphone needs a secure context (`localhost` or HTTPS). All paths are relative, so the folder can be
served from a sub-path as is. `vendor/` is committed as fetched by `tools/vendor-fetch.sh`.

After adding, removing or editing a file under `src/` or `icons/` (or the shell files), run `npm run sw`.
It rewrites `ASSETS` and `VERSION` in `sw.js`; `test/data.test.js` fails if `sw.js` is stale.

End-to-end check with recordings played in as the microphone (needs Python Playwright, Google Chrome and ffmpeg):

```sh
node tools/make-test-wavs.mjs /tmp/kowairo-wavs
mkdir -p /tmp/kowairo-shots && python3 tools/e2e.py /tmp/kowairo-wavs /tmp/kowairo-shots [models_root]
# E2E_PART=0/6 … 5/6 runs one sixth each, so the parts can run side by side
```

## Desktop app

`desktop/` wraps the web app in Electron. `desktop/build.sh` builds macOS (arm64, x64), Windows (x64) and
Linux (x64) packages:

- no flag or `--public`: `-full` builds with every model inside;
- `--no-models`: `-light` builds whose models download on first use.

Releases are built and published by hand; [RELEASE.md](RELEASE.md) has the checklist and the
licensing decisions. The version must match in `package.json`, `desktop/package.json` and `VERSION` in
`src/app.js` (a unit test checks this).

## How a take is scored

1. `src/audio/recorder.js` captures raw PCM through an AudioWorklet with echo cancellation, noise
   suppression and auto gain off, and releases the microphone after each take.
2. `src/dsp/quality.js` rejects takes that are clipped, too quiet, unvoiced or too noisy. Rejected takes
   get no verdict.
3. `src/dsp/pitch.js` runs YIN at 16 kHz; `src/dsp/contour.js` converts to semitones, repairs octave
   slips, bridges consonant gaps and normalises to 64 points with the speaker's mean removed.
4. `src/scoring/langs.js` builds a target contour for every pattern the word could be confused with;
   `src/scoring/score.js` fits each one with banded DTW (pitch height and slope, plus loudness for English).
   For Japanese with the phoneme model loaded, `src/scoring/ja-accent.js` reads the pitch at each mora.
5. Verdict: `match` if the expected pattern fits best, `mismatch` only if another pattern fits clearly
   better, otherwise `uncertain`. A monotone take is always `uncertain`.

Tunable constants live in `PARAMS` (`src/scoring/score.js`) and `QUALITY` (`src/dsp/quality.js`).

Per-sound scoring (`src/phoneme/`) force-aligns the expected phonemes and gives each a verdict: ok, wrong
(another sound clearly took its place) or unclear. Per-phoneme thresholds in `proto/calib-<lang>.json` are
set so that about 5% of native tokens fall below them, measured on FLEURS dev speech with
`tools/phoneme-infer.py` and `tools/phoneme-calibrate.py`. The result is shown next to the pitch verdict and
does not change scores or scheduling.

## Data and measurements

- Japanese pitch accent (`src/scoring/ja-accent.js`) is validated on hand-labelled JSUT phrases
  (`tools/ja-accent-bench2.mjs`).
- Japanese phrasing (`src/scoring/phrasing.js`) flags a pause inside a word or inside a word with its
  particle. Its threshold was measured on JSUT read speech with accent-phrase boundaries
  (`tools/ja-phrasing-bench.mjs`). Emphasis is not scored.
- Free-speaking norms come from native read speech (`tools/voice-norms.mjs`); the pace figure counts
  loudness peaks and is only comparable to norms produced the same way.
- JSUT is by Ryosuke Sonobe, Shinnosuke Takamichi and Hiroshi Saruwatari (arXiv:1711.00354). No JSUT audio is
  included. It is free for research and personal use, not for commercial use; see
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [RELEASE.md](RELEASE.md).

The Mandarin phoneme model is Kowairo's own ([on Hugging Face](https://huggingface.co/thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc);
training: `tools/zh-train/`). Versions up to 1.0.0-rc.5 used another model that each user built into
`models/zh/`; that folder is no longer read and can be deleted.

`proto/phoneme.html` is a standalone page, not linked from the app, for trying the phoneme recognisers in
the browser. Serve the project root and open `/proto/phoneme.html`; `?hf=<base>&ort=<base>` point it at
local copies of the models and the runtime.

## Known limits

- Voice-check levels are estimates. The cut-offs come from native speakers judged against each other
  (`tools/intonation-bench.mjs`, FLEURS); no recordings of Vietnamese learners were available. Of native
  pairs, 13% are still marked down for rhythm in Japanese, 2% in Mandarin and 2% in English.
- The voice check cannot tell for certain that the right sentence was said. When unsure it asks once more,
  then takes the second reading.
- Sentence practice judges one phrase at a time (`tools/phrase-bench.mjs`). A wrong phrase is noticed in
  93/81/67% of cases (en/zh/ja) and a native's right one refused in 30/16/13%, so the learner can always move
  on. How long small words are held is not judged: natives differ from each other as much as even timing does.
- Sentences are tracked with `trackSentencePitch`; the word scorers and the free-speech report still use the
  older frame-by-frame tracker, which reads some frames an octave low.
- The before-and-after view compares levels and shows the measured numbers. How much one person's numbers move
  between two days without any change in their speech has not been measured.
- 7 of the 72 library clips have no word timing and are left out of sentence practice, as are
  clips whose reader hardly moves their voice and one whose text does not match a sentence.
- Word-prosody templates are textbook citation forms, and the word-level thresholds were chosen on
  synthetic voices (`test/helpers/produce.js`), not on ratings by native listeners.
- Sentence-drill thresholds are unit-tested on synthetic contours only.
- "Đọc mẫu" uses the device's TTS voice, which can get pitch accent or stress wrong. "Giai điệu" plays the
  target contour as a tone and is correct by construction.
- Accent labels in `src/data/` follow standard dictionaries; a native speaker review is still open.

Planned work is tracked in [ROADMAP.md](ROADMAP.md).

## Layout

```
index.html  styles.css  manifest.webmanifest  sw.js  icons/  audio/
src/app.js            UI and routing
src/audio/            recorder, worklet, endpointing, playback
src/dsp/              pitch, contour, DTW, quality gate, resampler
src/scoring/          language drivers, templates, verdict, accent, phrasing, shadowing
src/phoneme/          per-sound models, alignment, calibration
src/g2p/  src/asr/    on-device text-to-sounds and speech recognition
src/ai/               optional Claude API client
src/data/             course content per language
src/ui/               screens, chart, notation, mouth diagrams, mascot
audio/                native word recordings and the shadowing library (with sources and licences)
data/                 English lexicon for g2p
desktop/              Electron wrapper and build scripts
proto/                standalone per-phoneme page and calibration files
test/  tools/         unit tests, e2e, benchmarks, calibration and asset scripts
```

## License

Apache-2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). Kowairo includes or downloads third-party
models, libraries and recordings under their own licences; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Kowairo is a free, personal, non-commercial project. Parts of the Japanese scoring were fitted on the JSUT corpus:
commercial use needs its authors' consent.
