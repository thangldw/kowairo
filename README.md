# Kowairo

Installable, offline-capable web app: a four-level pronunciation course (foundation, beginner, intermediate,
advanced) for Japanese, Mandarin and English, plus a shadowing tool. UI and explanations are in Vietnamese
and target Vietnamese speakers.

| Drill kind | Scored by | Used for |
| --- | --- | --- |
| `prosody` (default) | closed-set contour classification | JP pitch accent, Mandarin tones, English word stress |
| `terminal` | direction of the final pitch movement | statement vs question endings (EN, JA) |
| `listen` | the learner (record, replay, self-rate) | consonants, vowels, mora length, linking, work phrases |
| shadowing | pace, pitch range, pauses, intonation shape vs a reference recording | any audio the learner loads or records |

No backend, no build step, no dependencies. Audio is analysed in the browser and never leaves the device;
shadowing references are held in memory only.

## Run

```sh
npm start          # python3 -m http.server 8080, then open http://localhost:8080
npm test           # 79 unit tests, Node >= 20
```

The microphone needs a secure context: `localhost` or HTTPS. All paths are relative, so the folder can be
served from a sub-path (GitHub Pages, Cloudflare Pages) as is.

End-to-end check with Chrome's fake microphone (needs Python Playwright and Google Chrome):

```sh
node tools/make-test-wavs.mjs /tmp/kowairo-wavs
mkdir -p /tmp/kowairo-shots && python3 tools/e2e.py /tmp/kowairo-wavs /tmp/kowairo-shots
```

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

## Known limits

- **Not validated on human speech.** Tests use synthetic voices (`test/helpers/produce.js`) whose shapes
  are defined independently of the scorer's templates. They prove the pipeline is consistent, not that
  it agrees with native raters. `PARAMS.band` and `PARAMS.slopeWeight` were chosen on that synthetic set.
- **Segmental drills are self-rated.** Consonants, vowels and mora length (long vowels, っ) are taught and
  practised but not machine-scored; that needs a phoneme-level acoustic model and forced alignment.
- **No bundled reference audio.** Shadowing needs a file the learner supplies or records. Respect the
  rights of whoever is on the recording; the app never stores or redistributes it.
- **Templates are textbook citation forms.** Isolated words only; no sentence intonation, no English
  secondary stress, no speaker register (a low-falling third tone and a weak fourth tone can be confused
  on a single syllable).
- **"Đọc mẫu" uses the device's TTS voice**, which can get pitch accent or heteronym stress wrong.
  "Giai điệu" plays the target contour as a tone and is correct by construction.
- Accent labels follow standard dictionaries from memory; have a native speaker review `src/data/` before
  shipping.

## Layout

```
index.html  styles.css  manifest.webmanifest  sw.js  icons/
src/app.js            UI and routing
src/audio/            recorder, worklet, endpointing, playback
src/dsp/              pitch, contour, DTW, quality gate, resampler
src/scoring/          language drivers, templates, verdict logic
src/data/             course content: levels -> units (concept + drills) per language
src/ui/               chart, prosody notation
test/  tools/         unit tests, e2e and asset scripts
```

Adding or removing a file under `src/` or `icons/` requires updating `ASSETS` in `sw.js` and bumping
`VERSION`; `test/data.test.js` fails if the list is stale.

## Levels

Each level has a stated goal (`goal` in `src/data`). `foundation` (in `src/data/foundation.js`) covers the
sound inventory itself: kana rows, pinyin initials and finals, the English alphabet, clusters and
basic linking. Its drills are self-rated. Levels with machine-scored items end in a level-up test
(`#/<lang>/test-<level>/0`): 10 scored items spread over the level's units, 80% to pass, a
different draw each day.

## Per-phoneme scoring prototype

`proto/phoneme.html` is a standalone page, not linked from the app. It downloads a CTC phoneme
recogniser from Hugging Face and runs it in the browser with onnxruntime-web:

- Japanese: air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX (63 MB, OpenJTalk phonemes); the
  target is typed in kana (`proto/kana.js`).
- English: onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX (197 MB, espeak symbols).
- Mandarin: a pinyin-with-tone recogniser (initials, and finals that carry the tone), converted
  from snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese with `tools/zh-model/`
  (fairseq checkpoint -> transformers -> ONNX -> 4-bit, 241 MB). It is not hosted anywhere: put
  `model_q4.onnx` and `vocab.json` in `proto/models/zh/`. The source repository states no licence,
  so do not publish the converted file without clearing that. The target is typed as pinyin with
  tone numbers (`proto/pinyin.js`); each syllable gets a verdict for initial, final and tone.
  Calibration and measurements: `tools/phoneme-calibrate-zh.py`.

`proto/align.js` force-aligns the expected phonemes and gives each one of three verdicts: ok,
wrong (another sound clearly took its place) or unclear. `proto/calib-<lang>.json` holds, per
phoneme, the accepted variants and a threshold set so that about 5% of native tokens fall below
it. They are produced from FLEURS dev speech by `tools/phoneme-infer.py` and
`tools/phoneme-calibrate.py` (needs onnxruntime, phonemizer + espeakng-loader, pyopenjtalk-plus,
ffmpeg), which also print the false-alarm rate on held-out native speech and the detection rate
for substituted phonemes.

Serve the project root and open `/proto/phoneme.html`. `?hf=<base>&ort=<base>` point it at local
copies of the models and the runtime.

## Added on top of word-level prosody

- Per-sound scoring in the app (opt-in per language on the home screen): `src/phoneme/` loads the
  model on request. English (197 MB, from Hugging Face) marks each phoneme; expected phonemes are
  in `src/phoneme/en-phones.js`. Mandarin (241 MB) marks initial, final and tone per syllable; its
  model is read from `models/zh/` next to `index.html` (unzip `kowairo-zh-model.zip` in the project
  root). Japanese (63 MB) marks each mora ok / wrong (heard as another sound) /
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

## What real recordings say about the scorers

`tools/prosody-bench.mjs` (contour-only scorer) and `tools/prosody-bench2.mjs` (with the phoneme
model's alignment) run the app's code on recorded words; `tools/prosody-bench-manifest.py` and
`tools/prosody-bench-logp.py` prepare them. Findings so far:

- The contour-only scorer, which passes every synthetic test, is weak on real speech: about 50%
  of English stresses on 517 isolated native words (25% of them called wrong), 13% of Mandarin
  two-syllable tone patterns and 36% of Japanese accent phrases cut from read sentences.
- English stress with the model (`src/phoneme/prosody.js`, weights from `tools/stress-features.mjs`
  + a logistic fit): 74% in cross-validation on those 517 words, 87% on the app's own words said
  by two synthetic voices; 7% of native words called wrong at the chosen margin.
- Mandarin tones with the pinyin model: 86% of native syllables in read sentences.
- With per-sound scoring on, the app therefore takes the tone verdict (Mandarin) and the stress
  verdict (English) from the model. Japanese pitch accent has no validated scorer yet: isolated
  native recordings with known accent are still missing.
- Pitch tracker against Praat (`tools/pitch-dump.mjs`, `tools/pitch-vs-praat.py`): the voicing
  threshold was raised from 0.3 to 0.45, which finds 87-97% of voiced frames instead of 65-91%.
- English and Mandarin length/rhythm: not scoreable with what the app has. Per-phoneme durations
  from the CTC alignment do not separate long from short English vowels (AUC 0.51 on 1,016 native
  vowels, `tools/en-vowel-duration.py`), and an energy-based nPVI does not separate the languages
  (native FLEURS medians: English 46, Japanese 50, Mandarin 50, where English should be clearly
  higher). Neither is in the app. Timing against a reference is still covered by shadowing (DTW).
- English rhythm that does work (`tools/rhythm-bench.py`): the nPVI of gaps between vowel onsets
  where the phoneme model hears them (greedy decoding, no transcript) is 28.5-46.9 for native English
  (10th-90th percentile) against medians of 27-28 for native Japanese and Mandarin; AUC 0.84. Below 28
  catches 51% of the syllable-timed speech at 9% English false alarms. It is a row in English free
  speaking when per-sound scoring is on (`src/scoring/rhythm.js`). Not yet measured on Vietnamese
  learners, which is the case it is meant for.
- Japanese pitch accent on real speech (`tools/ja-accent-bench.mjs`, `tools/ja-accent-bench2.mjs`, 188
  JSUT phrases with hand H/L labels per mora, DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase,
  one female speaker). The contour scorer: 46% match, 42% of native phrases called a mismatch. The
  model path (`src/scoring/ja-accent.js`): the phoneme model places each mora, the pitch tracker gives
  its height, and a step model fitted on the labels ranks the candidate accents. Real speech drops
  late (after an accented first mora the pitch holds and falls into the third), which the textbook
  templates miss. Cross-validated: labelled pattern ranked first 70% (heiban 87%, atamadaka 79%,
  nakadaka 47%); with the margin used, 8% of natives come out as a mismatch and 10% of wrong patterns
  pass. Used when per-sound scoring is on, like Mandarin tones and English stress. Checked again on
  939 accent phrases cut from 200 JSUT sentences it never saw (`tools/ja-accent-bench3.mjs`, connected
  speech): 67% ranked first, 13% of native phrases called a mismatch. Words said on their own, as in
  the course, sit closer to the phrase-set numbers. Only one speaker so far (female); a low male
  voice can make the tracker jump octaves, and such takes are left undecided.
- Mandarin minimal pairs on native speech (`tools/zh-pairs.py`): j/q/x against zh/ch/sh and z/c/s
  and an/ang are already caught at 93-99% by the per-sound thresholds; in/ing is the weak pair
  (69% and 40%) and the model does not separate it better with a pair rule. For en/eng comparing the
  two finals lifts detection from 74% to 85% at 1% native false alarms, so `en` uses it.
- On-device transcription (`src/asr/whisper.js`, Whisper small int8 through transformers.js 4.3.2,
  about 240 MB, loaded on first use). On 12 native FLEURS clips per language: English 6.3% word
  errors, Japanese 13.4% and Mandarin 14.0% character errors (Mandarin after traditional-to-simplified
  conversion with the vendored opencc-js table); about 1.3x real time on a 2-core machine. Very short
  takes (under a second) can come back as unrelated words. Used in free speaking (on request) and in
  conversation practice.
- Conversation practice (`src/ui/talk-screen.js`, `src/ai/claude.js`): a role-play with Claude through
  the learner's own API key, kept on the device and out of the progress backup. Only the transcript
  is sent. Claude returns its reply, one correction of the learner's sentence, and for Japanese and
  Mandarin the reading of that sentence, which the phoneme model then scores sound by sound.
- Personal path: every per-sound result is kept per sound (last 30 outcomes; `src/scoring/sound-profile.js`).
  Sounds wrong in at least a quarter of recent tries (with at least six tries) are listed on the home
  screen with a drill on the items that contain them, and the daily session pulls those items forward
  along with the weakest pitch skill. Weekly totals (takes, share judged right) show from the second
  week on.
- Native recordings (`audio/`, `src/audio/native.js`): Lingua Libre and Wiktionary recordings from
  Wikimedia Commons, found by exact file name for each course word (`tools/native/found.json`: 313 of
  470 words have one), checked with the app's scorers before use (`tools/native-audio.mjs`: every sound
  heard as intended, and the item's pitch accent, tones or stress), trimmed and normalised to 48 kbps
  mp3. The play button uses the recording when there is one and credits the speaker and licence.
  Commons rate-limits shared servers, so `tools/fetch-native-audio.py` is meant to run on your own
  computer; then `tools/native-infer.py` and `tools/native-audio.mjs` process what it fetched. In ear
  training, recordings are used only when every choice has one.
- Own sentences and free speech (`src/g2p/index.js`): free text becomes a scoring target on the device.
  Japanese through kuromoji 0.1.2 (IPA dictionary; particles は/へ read as ワ/エ), Mandarin through
  pinyin-pro 3.29.5, English through `data/en-lexicon.txt` (124,082 CMUdict words transcribed with
  espeak-ng into the phoneme model's symbols, so calibration still applies). "Câu của tôi" stores such
  sentences as items of a virtual group `mine`, so practice, per-sound chips and spaced review apply.
  Free speaking and conversation score the transcript the same way. Pitch accent of free Japanese
  text is not scored (no accent dictionary on the device).
- Shadowing library (`audio/shadow/`): 24 native clips per language from FLEURS (CC BY 4.0), 4 to 11
  seconds, short to long, each with its text and the Vietnamese sentence FLEURS pairs with it. They
  load into the same shadowing flow as an imported file.
- Dictation (`src/ui/dictation-screen.js`): library clips at natural speed; what is typed is compared
  with the clip by sound (kana reading, pinyin syllables with tone, English words) with an LCS diff.
- Scripted conversation (`src/data/scripts.js`): without an API key the partner's lines come from a
  script (meeting, stand-up, restaurant; five lines each per language) with a model answer to reveal;
  the learner's answers are transcribed and scored on the device and nothing is sent.
- Profiles, goal, placement: several people per device (`kowairo.profiles`; the first keeps the original
  storage key), a goal date that sizes the daily session, and a check that also samples the sound inventory.
- Later additions, each in its own module: daily number/price/time/date drills read by rule
  (`src/data/numbers.js`); the native recording's contour on the chart and alternating playback;
  reverse interpreting and hands-free listen-and-repeat (`src/ui/interpret-screen.js`,
  `handsfree-screen.js`); flagged sounds explained by Claude (`explainPrompt`); a pronunciation index
  with monthly snapshots (`pronunciationIndex`); first and latest takes of own sentences in IndexedDB
  (`src/audio/takes.js`); hands-free conversation; a daily reminder in the desktop shell
  (`desktop/preload.js`, `reminder:*` IPC in `desktop/main.js`).
- Japanese accent from open data (tested, not shipped): the step model refitted on FLEURS Japanese
  (2,730 clips, many speakers) with Open JTalk's predicted H/L labels (`tools/ja-accent-fleurs.py`,
  `tools/ja-accent-bench4.mjs`) loses to the shipped JSUT fit on hand-labelled JSUT: phrase set 63%
  vs 74% first rank, 14% vs 5% natives flagged; sentence phrases 59% vs 67%, 21% vs 13%. Keeping only
  phrases where the label agrees with plain pitch correlation does not change that. JSUT is a single
  speaker, so this favours the shipped fit; a multi-speaker hand-checked set is needed to decide.
- Phrasing, Japanese lesson sentences (`src/scoring/phrasing.js`): silences of 0.2 s or more are found by
  energy and placed at mora junctions from the phoneme alignment; one inside a word-with-particle is
  reported. On 200 JSUT sentences (one native speaker, read speech) no such pause occurred in 3421
  within-phrase junctions, so no sentence was flagged; pauses of 0.25 s and 0.35 s inserted inside a
  phrase were found at the right junction in 98% of sentences (`tools/ja-phrasing-bench.mjs`,
  `tools/ja-phrasing-insert.py`). Inserted pauses are not learner speech: the detection rate on real
  learners is unmeasured. Emphasis is not scored.
- Mouth diagrams animate between a rest pose and the target pose. This is an interpolation of two
  drawings and shows the direction of movement only.
- Desktop shell extras (`desktop/main.js`): look-up shortcut (reads the clipboard only when pressed),
  folder sync (`kowairo-sync.json`, whole-file; `syncAction` in `src/store.js` decides push, pull or ask),
  and a source folder served before the bundled web files. Checked with Electron on Linux only; the
  shortcut, the folder dialogs and iCloud Drive behaviour are unverified on macOS.
- Mini-stories (`src/ui/story-screen.js`, `src/data/stories.js`): listen-and-answer practice in the
  TPRS / Effortless English manner. A spoken answer passes when 80% of the key phrase's tokens are
  heard (`answerOk`); this checks content, not pronunciation, and the 80% is a design choice, not measured.
- Browser memory per model (Chrome, private memory): Japanese about 0.45 GB, English 1.1 GB,
  Mandarin 1.2 GB once loaded, with peaks about 0.1-0.25 GB higher while loading.

## Desktop app (Electron: macOS, Windows, Linux)

`desktop/` wraps the web app in a desktop app (macOS arm64 and x64; Windows and Linux x64, built from the same `main.js`). `main.js` serves the files over a secure `kowairo://` scheme (cross-origin isolated, so onnxruntime runs multi-threaded) and allows only the microphone. The three models are read from `~/Library/Application Support/Kowairo/{hf,models/zh}`, or from the app bundle's `web/` if built with models. `engine.js` detects the non-http scheme (`LOCAL`) and skips Cache Storage. Build: copy `main.js` + `package.json` into an `app/` folder, then run `build.sh` (needs `@electron/packager`, `electron`, and `../phon/root/{ort,hf,zhm}`); output is unsigned, so `Cai-dat.command` clears quarantine and ad-hoc signs it on the Mac. `tools/desktop-build.sh` does the whole public build (all three systems, light and full) from npm and Hugging Face; set `MAC_ONLY=1` to skip Windows and Linux.

Once a day, 15 s after start, the app asks the GitHub API for the latest release and, if it is newer than the running version (semver, `rc` before final), offers to open the release page ("Bỏ qua bản này" silences that release). Nothing is downloaded or installed by the app; the same check runs from the button "Kiểm tra bản mới" in the menu. The appearance setting (theme: system, light or dark; text size: normal, large, extra large) is kept per device in `localStorage` (`kowairo.ui`).

## Release

See `RELEASE.md` (blockers, decisions, signed Mac build), `THIRD_PARTY_NOTICES.md` and `PRIVACY.md`.
The About screen (`#/about`) shows the same credits in the app.

## Install

### Mac

Download `Kowairo-<version>-mac-arm64-light.zip` (Apple Silicon) or `-x64-light.zip` (Intel) from the
[Releases](https://github.com/thangldw/kowairo/releases) page, unzip, and double-click
`Cai-dat.command`. The build is not signed with an Apple Developer ID yet, so macOS (15 Sequoia and
later) first refuses to open the script: click Done, open System Settings → Privacy & Security, scroll
to the message about `Cai-dat.command`, click Open Anyway and confirm with your password. The script
then installs the app and it opens normally from then on. The light build downloads each model
(pinned to a fixed revision) the first time it is needed and keeps it; the `-full` build has them inside. Japanese, English and speech recognition models are
inside the app. For Mandarin per-sound scoring, run `Tao-model-tieng-Trung.command` once (it builds the
model from its authors' original on your Mac; see THIRD_PARTY_NOTICES.md for why it is not bundled).

### Windows and Linux

Download `Kowairo-<version>-windows-x64-light.zip` or `-linux-x64-light.zip` (`-full` has the models
inside), unzip anywhere and run `Kowairo.exe` (Windows) or `./Kowairo` (Linux). The Windows build is not
signed, so SmartScreen may warn: click More info, then Run anyway. On Linux, if the app does not start
because of the sandbox, run it once with `--no-sandbox` or give `chrome-sandbox` root ownership and mode
4755. For Mandarin per-sound scoring, install Python 3 with `torch transformers onnx onnxruntime
onnxconverter-common` and run `python3 make_zh_model.py <profile>/models/zh` from the unzipped folder, where
`<profile>` is `%APPDATA%\Kowairo` (Windows) or `~/.config/Kowairo` (Linux). These builds are checked less than the Mac one.

## Licence

Apache-2.0 (LICENSE, NOTICE). Third-party parts keep their own licences (THIRD_PARTY_NOTICES.md).
