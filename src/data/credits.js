// What the app is built on, with the licence each part is used under. Shown on the About screen and
// mirrored in THIRD_PARTY_NOTICES.md. `status` flags parts that cannot ship in a public release yet.
export const MODELS = [
  { name: 'Japanese phoneme model', what: 'air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX (from prj-beatrice/japanese-hubert-base-phoneme-ctc-v4, based on rinna/japanese-hubert-base)', licence: 'Apache-2.0', url: 'https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX' },
  { name: 'English phoneme model', what: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX (from facebook/wav2vec2-lv-60-espeak-cv-ft)', licence: 'Apache-2.0', url: 'https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft' },
  { name: 'Mandarin phoneme model', what: 'snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese, not distributed: each user builds it from the original with Tao-model-tieng-Trung.command', licence: 'none stated', url: 'https://huggingface.co/snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese', status: 'blocked' },
  { name: 'Speech recognition', what: 'Whisper small (openai/whisper-small, ONNX by onnx-community)', licence: 'Apache-2.0', url: 'https://huggingface.co/openai/whisper-small' },
];

export const LIBRARIES = [
  { name: 'ONNX Runtime Web', licence: 'MIT', url: 'https://github.com/microsoft/onnxruntime' },
  { name: 'Transformers.js 4.3.2', licence: 'Apache-2.0', url: 'https://github.com/huggingface/transformers.js' },
  { name: 'kuromoji.js 0.1.2 with IPADIC', licence: 'Apache-2.0 (code), IPADIC licence (dictionary)', url: 'https://github.com/takuyaa/kuromoji.js' },
  { name: 'Be Vietnam Pro (font)', licence: 'SIL Open Font License 1.1', url: 'https://github.com/bettergui/BeVietnamPro' },
  { name: 'pinyin-pro 3.29.5', licence: 'MIT', url: 'https://github.com/zh-lx/pinyin-pro' },
  { name: 'opencc-js 1.4.2 (t2cn)', licence: 'MIT', url: 'https://github.com/nk2028/opencc-js' },
  { name: 'English lexicon: CMUdict word list transcribed with eSpeak NG', licence: 'BSD-2-Clause (CMUdict); transcriptions are program output of eSpeak NG (GPL-3.0)', url: 'https://github.com/cmusphinx/cmudict' },
  { name: 'Electron (desktop app)', licence: 'MIT', url: 'https://github.com/electron/electron' },
];

export const DATA = [
  { name: 'Shadowing, dictation and interpreting clips: FLEURS (Google)', licence: 'CC BY 4.0', url: 'https://huggingface.co/datasets/google/fleurs' },
  { name: 'Japanese accent scorer fitted on JSUT phrases with labels from DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase', licence: 'JSUT: free for research and personal use; commercial use needs the author\'s consent', url: 'https://sites.google.com/site/shinnosuketakamichi/publication/jsut', status: 'ask' },
  { name: 'Native word recordings: Wikimedia Commons (Lingua Libre, Wiktionary); per-file credits below', licence: 'CC BY 4.0, CC BY-SA 3.0/4.0, public domain', url: 'https://commons.wikimedia.org/' },
];
