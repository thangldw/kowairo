# Kowairo

A free pronunciation trainer for Vietnamese speakers learning Japanese, Mandarin and English: pitch accent,
tones, word stress, per-sound scoring, shadowing and dictation. It runs as an offline-capable web app (PWA)
and as a desktop app for macOS, Windows and Linux. The UI and explanations are in Vietnamese.

Recordings are analysed on the device and never uploaded. There is no server, account or analytics
(see [PRIVACY.md](PRIVACY.md)).

**Download:** [latest release](https://github.com/thangldw/kowairo/releases/latest) (v1.0.0-rc.4).
Install notes for each platform are in the release notes ([RELEASE_NOTES.md](RELEASE_NOTES.md)).

## What it does

- A four-level course (foundation, beginner, intermediate, advanced) per language, with a level-up test
  at the end of each scored level (10 items, 80% to pass, a different draw each day).
- Word-level prosody, scored by contour classification:

  | Drill kind | Scored by | Used for |
  | --- | --- | --- |
  | `prosody` (default) | closed-set contour classification | JP pitch accent, Mandarin tones, English word stress |
  | `terminal` | direction of the final pitch movement | statement vs question endings (EN, JA) |
  | `listen` | the learner (record, replay, self-rate) | consonants, vowels, mora length, linking, work phrases |
  | shadowing | pace, pitch range, pauses, intonation shape vs a reference recording | any audio the learner loads or records |

- Opt-in per-sound scoring with in-browser phoneme models (English, Japanese, Mandarin), sentence drills
  (focus and pausing), free speaking, ear training, mouth diagrams, dictation, reverse interpreting
  (Vietnamese to the target language), hands-free listen and repeat, shadowing with stars, a "quick fix"
  drill on the items missed most, badges and a daily streak.
- Bundled native audio: a shadowing library of 72 FLEURS clips (24 per language,
  `audio/shadow/library.json`) and native recordings of some course words from Wikimedia Commons
  (`audio/native.json`); other items use the device's TTS voice.
- Your own sentences ("Câu của tôi"): on-device grapheme-to-phoneme for all three languages
  (`src/g2p/`), and on-device speech recognition with Whisper small (`src/asr/whisper.js`).
- Optional conversation partner, explanations and stories through the Claude API, called from the
  device with the learner's own API key (`src/ai/claude.js`). Only text is sent; without a key, scripted
  conversations still work.

Model files and libraries are fetched on first use (Hugging Face, jsDelivr) in the web app; the desktop
app can carry them inside.

## Run the web app

```sh
npm start          # python3 -m http.server 8080, then open http://localhost:8080
npm test           # node --test, 79 unit tests, Node >= 20
```

No build step and no npm dependencies. The microphone needs a secure context (`localhost` or HTTPS). All
paths are relative, so the folder can be served from a sub-path (GitHub Pages, Cloudflare Pages) as is.
For multi-threaded onnxruntime the host must send COOP `same-origin` and COEP `require-corp`
(`python3 -m http.server` does not, so models run single-threaded locally); see "Web build" in
[RELEASE.md](RELEASE.md).

End-to-end check with Chrome's fake microphone (needs Python Playwright and Google Chrome):

```sh
node tools/make-test-wavs.mjs /tmp/kowairo-wavs
mkdir -p /tmp/kowairo-shots && python3 tools/e2e.py /tmp/kowairo-wavs /tmp/kowairo-shots
```

## Desktop app

`desktop/` wraps the web app in Electron. `desktop/build.sh` builds macOS (arm64, x64), Windows (x64) and
Linux (x64) packages: `--no-models` makes `-light` builds whose models download on first use, `--public`
bundles the Japanese, English and ASR models but leaves out the Mandarin model. `tools/desktop-build.sh`
wraps the build. Releases are built and published by hand; see [RELEASE.md](RELEASE.md) for the
checklist, signing and the open licensing blockers.

The version must match in `package.json`, `desktop/package.json` and `VERSION` in `src/app.js` (a unit
test checks this).

## How a take is scored

1. `src/audio/recorder.js` captures raw PCM through an AudioWorklet with echo cancellation, noise
   suppression and auto gain requested off, and releases the microphone after each take.
2. `src/dsp/quality.js` rejects takes that are clipped, too quiet, unvoiced or too noisy. Rejected takes
   get no verdict.
3. `src/dsp/pitch.js` runs YIN at 16 kHz; `src/dsp/contour.js` converts to semitones, repairs octave
   slips, bridges consonant gaps and normalises to 64 points with the speaker's mean removed.
4. `src/scoring/langs.js` builds a target contour for every pattern the word could be confused with;
   `src/scoring/score.js` fits each one with banded DTW (pitch height + slope, plus loudness for English),
   allowing the speaker's own range and register.
5. Verdict: `match` if the expected pattern fits best, `mismatch` only if another pattern fits clearly
   better, otherwise `uncertain`. A monotone take is always `uncertain`.

Tunable constants live in `PARAMS` (`src/scoring/score.js`) and `QUALITY` (`src/dsp/quality.js`).

## Per-sound scoring and other features

- Per-sound scoring in the app (opt-in per language on the home screen): `src/phoneme/` loads the
  model on request. English (197 MB, from Hugging Face) marks each phoneme; expected phonemes are
  in `src/phoneme/en-phones.js`. Mandarin (241 MB) marks initial, final and tone per syllable; its
  model is read from `models/zh/` next to `index.html` and is not distributed; build it with
  `python3 tools/zh-model/make_zh_model.py models/zh` (needs torch, transformers, onnx, onnxruntime and
  about 6 GB of free memory), or on the Mac desktop app with `desktop/Tao-model-tieng-Trung.command`. Japanese (63 MB) marks each mora ok / wrong (heard as another sound) /
  unclear / short (a long vowel, っ or ん is missing or too brief) / long. Mora timing rules come
  from native speech (`tools/mora-timing.py`). The result is shown next to the pitch verdict and
  does not change scores or scheduling.
- Sentence drills (`src/scoring/sentence.js`, `src/data/sentences.js`): `focus` (which part of the
  sentence carries the emphasis; Japanese and English) and `chunk` (number of pauses; all three
  languages). Thresholds are reasoned and unit-tested on synthetic contours only.
- Free speaking (`#/free`, `src/ui/free-screen.js`, `src/scoring/voice.js`): pace, pausing, pitch
  range and loudness control against native read-speech ranges (`tools/voice-norms.mjs`). The pace
  figure is a loudness-peak count that undercounts syllables; it is only comparable to the norms
  produced by the same count. Content and grammar are not checked.
- Ear training on sound contrasts: for sound drills in a contrast set, the device voice says one
  member and the learner picks it. Needs a system voice for the language.
- Mouth diagrams (`src/ui/mouth.js`, `src/data/mouth-map.js`): schematic side views for the sounds
  that need them.
- Shadowing progress (`saveShadow` in `src/store.js`): each library phrase keeps its best intonation
  fit and number of takes, shown as up to three stars (60, 75, 88 out of 100; thresholds are a design
  choice, not calibrated). A take counts towards the day's streak. "Nghe mẫu rồi nghe bạn" plays the
  model phrase and the learner's take back to back. Imported audio is never stored, so its takes count
  for the day but keep no per-phrase record.
- Quick fix (`#/<lang>/fix/0`, `buildFixQueue` in `src/session.js`): up to five items the learner
  keeps missing (never passed, most attempts first; then passed with a best under 70), offered on the
  home screen when there are at least two. Missed items come back once at the end, as in a daily
  session.
- Kowa (`src/ui/mascot.js`): an original round songbird drawn as inline SVG, with a one-line greeting on
  the home screen (from today's takes and the streak) and a reaction at the end of a session. The daily
  card carries a ring that fills at 20 takes a day (`DAILY_TAKES`, a design choice).
- Badges (`src/badges.js`, `src/ui/badges-ui.js`): eleven milestones computed from stored data
  (best streak, takes, active days, shadowing takes and stars, dictation, stories, languages), so a
  restored backup shows the same badges. A new badge is announced once with confetti and a toast
  (`src/ui/celebrate.js`, skipped under reduced motion); a session with at least 80% right first time
  also gets confetti.

`python3 tools/e2e.py <wav_dir> <shots_dir> [models_root]`: the optional third argument is a folder
holding `ort/` (onnxruntime-web dist) and `hf/<repo>/resolve/main/...` copies of the models; with
it the per-sound scenario runs too.

### Prototype page

`proto/phoneme.html` is a standalone page, not linked from the app. It downloads a CTC phoneme
recogniser from Hugging Face and runs it in the browser with onnxruntime-web:

- Japanese: air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX (63 MB, OpenJTalk phonemes); the
  target is typed in kana (`src/phoneme/kana.js`).
- English: onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX (197 MB, espeak symbols).
- Mandarin: a pinyin-with-tone recogniser (initials, and finals that carry the tone), converted
  from snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese with `tools/zh-model/`
  (fairseq checkpoint -> transformers -> ONNX -> 4-bit, 241 MB). It is not hosted anywhere: the page
  reads `model_q4.onnx` and `vocab.json` from `models/zh/` in the project root (built as above;
  `?zh=<base>` points elsewhere). The source repository states no licence,
  so do not publish the converted file without clearing that. The target is typed as pinyin with
  tone numbers (`src/phoneme/pinyin.js`); each syllable gets a verdict for initial, final and tone.
  Calibration and measurements: `tools/phoneme-calibrate-zh.py`.

`src/phoneme/align.js` force-aligns the expected phonemes and gives each one of three verdicts: ok,
wrong (another sound clearly took its place) or unclear. `proto/calib-<lang>.json` holds, per
phoneme, the accepted variants and a threshold set so that about 5% of native tokens fall below
it. They are produced from FLEURS dev speech by `tools/phoneme-infer.py` and
`tools/phoneme-calibrate.py` (needs onnxruntime, phonemizer + espeakng-loader, pyopenjtalk-plus,
ffmpeg), which also print the false-alarm rate on held-out native speech and the detection rate
for substituted phonemes.

Serve the project root and open `/proto/phoneme.html`. `?hf=<base>&ort=<base>` point it at local
copies of the models and the runtime.

## Known limits

- **Not validated on human speech.** Tests use synthetic voices (`test/helpers/produce.js`) whose shapes
  are defined independently of the scorer's templates. They prove the pipeline is consistent, not that
  it agrees with native raters. `PARAMS.band` and `PARAMS.slopeWeight` were chosen on that synthetic set.
- **Segmental drills are self-rated.** Consonants, vowels and mora length (long vowels, っ) are scored by
  the learner. Opt-in per-sound scoring gives advice next to the verdict but does not change scores or
  scheduling.
- **Small bundled audio set.** Shadowing ships 72 library clips; for anything else the learner loads or
  records a file. Respect the rights of whoever is on the recording; the app never stores or
  redistributes it.
- **Templates are textbook citation forms.** Isolated words only (sentence drills score only focus and
  pauses); no full sentence intonation, no English
  secondary stress, no speaker register (a low-falling third tone and a weak fourth tone can be confused
  on a single syllable).
- **"Đọc mẫu" uses the device's TTS voice** for items without a native recording, which can get pitch
  accent or heteronym stress wrong.
  "Giai điệu" plays the target contour as a tone and is correct by construction.
- Accent labels follow standard dictionaries from memory; have a native speaker review `src/data/` before
  shipping.

## Layout

```
index.html  styles.css  manifest.webmanifest  sw.js  icons/  audio/
src/app.js            UI and routing
src/session.js  src/store.js  src/badges.js   daily queue, local storage, badges
src/audio/            recorder, worklet, endpointing, playback, native recordings
src/lang/             kana and mora helpers
src/dsp/              pitch, contour, DTW, quality gate, resampler
src/scoring/          language drivers, templates, verdict logic
src/phoneme/          per-sound models, alignment, calibration
src/g2p/  src/asr/    on-device text-to-sounds and speech recognition
src/ai/               optional Claude API client
src/vendor/           opencc-js (traditional -> simplified Chinese for ASR output)
src/data/             course content: levels -> units (concept + drills) per language
src/ui/               chart, prosody notation, screens, mascot
data/                 English lexicon for g2p
audio/                bundled native recordings and the shadowing library, with credits
desktop/              Electron wrapper and build scripts
proto/                standalone per-phoneme scoring page
test/  tools/         unit tests, e2e, calibration, benchmark and asset scripts
tools/zh-model/       builds the Mandarin phoneme model locally
tools/zh-train/       notebooks and scripts for training a replacement Mandarin model
```

Adding or removing a file under `src/` or `icons/` requires updating `ASSETS` in `sw.js` and bumping
`VERSION`; `test/data.test.js` fails if the list is stale.

Planned work is tracked in [ROADMAP.md](ROADMAP.md).

## License

Apache-2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). Kowairo includes or downloads third-party
models, libraries and recordings under their own licences; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
