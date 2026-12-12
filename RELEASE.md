# Release checklist

Version: `package.json`, `desktop/package.json` and `VERSION` in `src/app.js` must match (unit test).

## Blockers before any public release

1. **Mandarin phoneme model: no licence.** snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese
   states no licence, so it may not be redistributed. Public builds leave it out (`build.sh --public`)
   and Mandarin per-sound scoring then reports that the model is missing; tones are still scored from
   pitch. Users can build the model themselves from the original (`desktop/Tao-model-tieng-Trung.command`,
   which runs `tools/zh-model/make_zh_model.py`), so the project never distributes it. To ship it: get written permission from the authors, or replace it with a model under an
   open licence and recalibrate (`tools/phoneme-calibrate-zh.py`, `tools/zh-pairs.py`).
2. **JSUT for the Japanese accent scorer.** JSUT allows research and personal use; commercial use needs
   the author's consent. A free release is not clearly "personal use" either. Ask the author
   (Shinnosuke Takamichi) before release, or refit `src/scoring/ja-accent.js` on data with an open
   licence (none with per-mora H/L labels is known to this project).

## Decided (2026-12-05)

Free. Mac outside the App Store, plus unsigned Windows and Linux builds. Public repository under
Apache-2.0. Mandarin model: user-built (above). No CI: builds and releases are made by hand (below).

## Decisions for the owner (original list)

- Price: free, or paid. Paid adds: 特定商取引法 page, tax handling, refunds, the store's commission.
- Channels: web (PWA, free hosting), Mac outside the App Store (Developer ID, notarised), Mac App Store,
  iPhone (needs a native wrapper). Every Apple channel needs the Apple Developer Program (USD 99 a year).
- Licence for Kowairo's own code, if the repository becomes public.
- Name: check "Kowairo" for trademarks in the target markets.

## Mac build (outside the App Store)

On a Mac with a "Developer ID Application" certificate in the keychain and an app-specific password:

```
cd desktop-build   # a folder with desktop/* copied in, `npm i -D @electron/packager electron`
APPLE_SIGN_IDENTITY="Developer ID Application: NAME (TEAMID)" \
APPLE_ID=you@example.com APPLE_TEAM_ID=TEAMID APPLE_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx \
./build.sh --public
```

`pack.js` signs with hardened runtime (`entitlements.plist`: JIT for Electron, microphone) and
notarises; without the variables it builds unsigned. Then zip each `out/Kowairo-darwin-*` folder.
Check on a clean Mac: the app opens without the Gatekeeper warning, asks for the microphone once,
the shortcut and the sync folder work.

## Publishing a release (no CI)

1. Bump the version in the three places above then `npm run sw` (rewrites `ASSETS`/`VERSION` in `sw.js`); `npm test`.
2. `tools/desktop-build.sh` (Linux or Mac with Node 20+, about 3 GB free): fetches the dependencies and
   writes `../kowairo-mac/dist/Kowairo-<version>-{mac-arm64,mac-x64,windows-x64,linux-x64}-{light,full}.zip`.
3. Tag `v<version>`, push the tag, and on GitHub → Releases → Draft a new release pick the tag, paste
   `RELEASE_NOTES.md`, attach the zips and publish. Leave "Set as a pre-release" off: installed apps
   read `releases/latest`, which ignores pre-releases, so they would not be told about it.
4. Installed apps see it within a day.

## Web build

Any static host. Serve with COOP `same-origin` and COEP `require-corp` (multi-threaded onnxruntime) and
`Permissions-Policy: microphone=(self)`. Do not put `models/zh/` on a public host.

## Before tagging

- `npm test`, `python3 tools/e2e.py ...` (see README), Electron checks.
- Update `ROADMAP.md`, the About screen credits (`src/data/credits.js`) and `THIRD_PARTY_NOTICES.md`
  for any new model, library or recording.
