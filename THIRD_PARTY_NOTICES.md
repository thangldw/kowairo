# Third-party notices

Kowairo uses the models, libraries and data below. The same list is shown in the app under
"Giới thiệu, quyền riêng tư và giấy phép" (`src/data/credits.js`).

## Models (downloaded on first use, or bundled in the desktop app)

| Part | Source | Licence |
|---|---|---|
| Japanese phoneme recogniser | [air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX](https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX), from prj-beatrice/japanese-hubert-base-phoneme-ctc-v4, based on rinna/japanese-hubert-base | Apache-2.0 |
| English phoneme recogniser | [onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX](https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX), from facebook/wav2vec2-lv-60-espeak-cv-ft | Apache-2.0 |
| Speech recognition | TinyASR by Telegram ([TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)), one pack per language, trained mainly on [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) (CC BY 3.0); voice detection by [Silero VAD](https://github.com/snakers4/silero-vad) (MIT) | Apache-2.0 |
| Mandarin phoneme recogniser | [thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc](https://huggingface.co/thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc), trained for Kowairo (`tools/zh-train/`) from [TencentGameMate/chinese-wav2vec2-large](https://huggingface.co/TencentGameMate/chinese-wav2vec2-large) (MIT) | Apache-2.0 |

## Libraries

The web app serves these from `vendor/` (fetched by `tools/vendor-fetch.sh`; each folder keeps
the package's licence file where the package ships one). The desktop app carries its own copies.

| Library | Licence |
|---|---|
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 | MIT, Copyright (c) Microsoft Corporation |
| [tinyasr](https://github.com/dkaraush/tinyasr) WebAssembly build, commit 388ffb2 | Apache-2.0 |
| [kuromoji.js](https://github.com/takuyaa/kuromoji.js) 0.1.2 | Apache-2.0; its dictionary is IPADIC under the IPADIC licence (notice reproduced in the kuromoji package) |
| [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5 | MIT |
| [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro) font (`src/fonts/`) | SIL Open Font License 1.1 (`src/fonts/OFL.txt`) |
| [Electron](https://github.com/electron/electron) (desktop app) | MIT |

`data/en-lexicon.txt`: the word list is from [CMUdict](https://github.com/cmusphinx/cmudict)
(BSD-2-Clause); the pronunciations were produced by running [eSpeak NG](https://github.com/espeak-ng/espeak-ng)
(GPL-3.0) on each word. No eSpeak NG code or data files are included.

## Data

- `audio/shadow/`: clips from [FLEURS](https://huggingface.co/datasets/google/fleurs) (Google), CC BY 4.0, converted to mp3.
- `audio/{ja,en,zh}/`: recordings from Wikimedia Commons (Lingua Libre, Wiktionary). The author, licence
  (CC BY 4.0, CC BY-SA 3.0, CC BY-SA 4.0 or public domain) and source page of each file are in
  `audio/native.json` and on the About screen. The files were converted to mp3; files under CC BY-SA
  stay under that licence.
- [JSUT corpus](https://sites.google.com/site/shinnosuketakamichi/publication/jsut) by Ryosuke Sonobe, Shinnosuke
  Takamichi and Hiroshi Saruwatari (University of Tokyo).
  - Paper: R. Sonobe, S. Takamichi and H. Saruwatari, "JSUT corpus: free large-scale Japanese speech corpus
    for end-to-end speech synthesis," arXiv preprint, [1711.00354](https://arxiv.org/abs/1711.00354), 2017.
  - How Kowairo uses it: the pitch-step parameters of the Japanese accent scorer (`STEP_MODEL` in
    `src/scoring/ja-accent.js`) were fitted on 188 phrases, with the per-mora labels of
    DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase, and the pause threshold in
    `src/scoring/phrasing.js` was measured on JSUT sentences. No JSUT audio or text is included.
  - Terms: the audio may be used for academic and non-commercial research and for personal use. Kowairo is a free,
    personal, non-commercial project. **Commercial use needs the authors' consent**: anyone who wants to
    use Kowairo commercially should ask them, or replace these values.
