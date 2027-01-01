// What the app is built on, with the licence each part is used under. Shown on the About screen and
// mirrored in THIRD_PARTY_NOTICES.md.
export const MODELS = [
  { name: 'Japanese phoneme model', what: 'air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX (from prj-beatrice/japanese-hubert-base-phoneme-ctc-v4, based on rinna/japanese-hubert-base)', licence: 'Apache-2.0', url: 'https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX' },
  { name: 'English phoneme model', what: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX (from facebook/wav2vec2-lv-60-espeak-cv-ft)', licence: 'Apache-2.0', url: 'https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft' },
  { name: 'Mandarin phoneme model', what: 'thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc, trained for Kowairo (from TencentGameMate/chinese-wav2vec2-large, MIT)', licence: 'Apache-2.0', url: 'https://huggingface.co/thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc' },
  { name: 'Speech recognition', what: 'TinyASR by Telegram (TelegramMessenger/TinyASR), with Silero VAD (MIT)', licence: 'Apache-2.0', url: 'https://huggingface.co/TelegramMessenger/TinyASR' },
];

export const LIBRARIES = [
  { name: 'ONNX Runtime Web', licence: 'MIT', url: 'https://github.com/microsoft/onnxruntime' },
  { name: 'tinyasr (WebAssembly build)', licence: 'Apache-2.0', url: 'https://github.com/dkaraush/tinyasr' },
  { name: 'kuromoji.js 0.1.2 with IPADIC', licence: 'Apache-2.0 (code), IPADIC licence (dictionary)', url: 'https://github.com/takuyaa/kuromoji.js' },
  { name: 'Be Vietnam Pro (font)', licence: 'SIL Open Font License 1.1', url: 'https://github.com/bettergui/BeVietnamPro' },
  { name: 'pinyin-pro 3.29.5', licence: 'MIT', url: 'https://github.com/zh-lx/pinyin-pro' },
  { name: 'English lexicon: CMUdict word list transcribed with eSpeak NG', licence: 'BSD-2-Clause (CMUdict); transcriptions are program output of eSpeak NG (GPL-3.0)', url: 'https://github.com/cmusphinx/cmudict' },
  { name: 'Electron (desktop app)', licence: 'MIT', url: 'https://github.com/electron/electron' },
];

export const DATA = [
  { name: 'Shadowing, dictation and interpreting clips: FLEURS (Google)', licence: 'CC BY 4.0', url: 'https://huggingface.co/datasets/google/fleurs' },
  { name: 'JSUT corpus: Ryosuke Sonobe, Shinnosuke Takamichi, Hiroshi Saruwatari (University of Tokyo), arXiv:1711.00354, 2017', what: 'Dùng để tính các thông số chấm cao độ tiếng Nhật (188 cụm từ, nhãn từ DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase) và ngưỡng ngắt câu. App không chứa bản ghi âm nào của JSUT', licence: 'cho phép nghiên cứu phi thương mại và dùng cá nhân; dùng thương mại phải xin phép tác giả', url: 'https://sites.google.com/site/shinnosuketakamichi/publication/jsut' },
  { name: 'Native word recordings: Wikimedia Commons (Lingua Libre, Wiktionary); per-file credits below', licence: 'CC BY 4.0, CC BY-SA 3.0/4.0, public domain', url: 'https://commons.wikimedia.org/' },
];
