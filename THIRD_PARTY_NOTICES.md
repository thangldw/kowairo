# Third-party notices

Kowairo uses the models, libraries and data below. The same list is shown in the app under
"Giới thiệu, quyền riêng tư và giấy phép" (`src/data/credits.js`).

## Models (downloaded on first use, or bundled in the desktop app)

| Part | Source | Licence |
|---|---|---|
| Japanese phoneme recogniser | [air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX](https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX), from prj-beatrice/japanese-hubert-base-phoneme-ctc-v4, based on rinna/japanese-hubert-base | Apache-2.0 |
| English phoneme recogniser | [onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX](https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX), from facebook/wav2vec2-lv-60-espeak-cv-ft | Apache-2.0 |
| Speech recognition | Whisper small ([openai/whisper-small](https://huggingface.co/openai/whisper-small)), ONNX conversion by onnx-community | Apache-2.0 |
| Mandarin phoneme recogniser | converted from [snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese](https://huggingface.co/snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese) | **No licence stated. Not distributed.** Each user can build it from the original with `tools/zh-model/make_zh_model.py` (Mac: `Tao-model-tieng-Trung.command`). |

## Libraries

The web app serves these from `vendor/`, except Transformers.js, (fetched from npm by `tools/vendor-fetch.sh`; each folder keeps
the package's licence file where the package ships one). The desktop app carries its own copies.

| Library | Licence |
|---|---|
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 | MIT, Copyright (c) Microsoft Corporation |
| [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 | Apache-2.0 |
| [kuromoji.js](https://github.com/takuyaa/kuromoji.js) 0.1.2 | Apache-2.0; its dictionary is IPADIC under the IPADIC licence (notice reproduced in the kuromoji package) |
| [pinyin-pro](https://github.com/zh-lx/pinyin-pro) 3.29.5 | MIT |
| [opencc-js](https://github.com/nk2028/opencc-js) 1.4.2, t2cn only (`src/vendor/opencc-t2cn.js`) | MIT, Copyright (c) 2020-2021 The nk2028 Project |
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
- The Japanese pitch-accent scorer's parameters (`src/scoring/ja-accent.js`) were fitted on JSUT
  recordings (Sonobe, Takamichi, Saruwatari, 2017) with the per-mora labels of
  DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase. No JSUT audio is included. JSUT
  allows research and personal use; commercial use needs the author's consent.
