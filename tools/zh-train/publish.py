# Publishes the trained Mandarin model to Hugging Face, after it has been compared with the current
# model (compare.py) and found better. Runs where the files are: in the Kaggle notebook
# kowairo-zh-publish (attach the secret HF_TOKEN in Add-ons → Secrets) or on any machine with the
# token in the environment.
#
# usage: python3 publish.py <dir with model_q4.onnx and vocab.json> <metrics.json> [repo]
#   metrics.json: training data and the numbers for the card, from compare.py output (metrics-v2.json).
#   An optional "card" object describes another model (the small one from distill.py): "tags",
#   "base_model", "relation" (to the base model), "datasets", "base" (the Base line) and "licence"; left out,
#   the card describes v2. "learner" is the text on learner speech.
#   If the dir also holds config.json and model.safetensors (train.py's hf/ output), they are uploaded
#   with a feature extractor and tokenizer, so the model loads with transformers as well as ONNX.
# Prints the commit hash to pin in src/phoneme/engine.js (MODELS.zh.rev).
import json, os, sys
from huggingface_hub import HfApi

# Feature extractor and tokenizer for transformers, matching how train.py feeds the model: 16 kHz,
# zero mean / unit variance per utterance, attention mask, <pad> (id 0) as the CTC blank. vocab.json
# is already the token -> id map Wav2Vec2CTCTokenizer reads; decoding joins tokens, so `zh ang1`
# reads as `zhang1`.
HF_FILES = {
    'preprocessor_config.json': {'feature_extractor_type': 'Wav2Vec2FeatureExtractor', 'feature_size': 1,
        'sampling_rate': 16000, 'padding_side': 'right', 'padding_value': 0.0, 'do_normalize': True,
        'return_attention_mask': True, 'processor_class': 'Wav2Vec2Processor'},
    'tokenizer_config.json': {'tokenizer_class': 'Wav2Vec2CTCTokenizer', 'processor_class': 'Wav2Vec2Processor',
        'pad_token': '<pad>', 'bos_token': '<s>', 'eos_token': '</s>', 'unk_token': '<unk>',
        'word_delimiter_token': '|', 'do_lower_case': False, 'replace_word_delimiter_char': ' '},
    'special_tokens_map.json': {'pad_token': '<pad>', 'bos_token': '<s>', 'eos_token': '</s>', 'unk_token': '<unk>'},
}

src, metrics_path = sys.argv[1], sys.argv[2]
repo = sys.argv[3] if len(sys.argv) > 3 else 'thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc'
token = os.environ.get('HF_TOKEN')
if not token:
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret('HF_TOKEN')
    except Exception:
        sys.exit('No HF_TOKEN: add it as a Kaggle secret or an environment variable.')
m = json.load(open(metrics_path))
C = {'tags': ['pronunciation', 'phoneme-recognition', 'mispronunciation-detection', 'mandarin', 'pinyin', 'tones', 'ctc', 'onnx', 'wav2vec2'],
     'base_model': 'TencentGameMate/chinese-wav2vec2-large', 'relation': 'finetune',  # with ONNX files the Hub guesses "quantized"
     'datasets': ['AISHELL/AISHELL-1', 'AISHELL/AISHELL-3'],  # THCHS-30 has no official copy on the Hub
     'base': '`TencentGameMate/chinese-wav2vec2-large` (MIT), fine-tuned with CTC.',
     'licence': """Apache-2.0. The base model was pretrained by Tencent on WenetSpeech; WenetSpeech's own terms are,
as far as this project knows, for non-commercial use, while the released base weights carry MIT.""", **m.get('card', {})}
has_hf = all(os.path.exists(os.path.join(src, f)) for f in ('config.json', 'model.safetensors'))
head = '| Measure | ' + ' | '.join(f'{s} this model | {s} previous model' for s in m['splits']) + ' |'
def model_index():
    # FLEURS columns: split s has this model at 1 + 2 * i, the previous model next to it
    res = []
    for i, split in enumerate(m['splits']):
        metrics = [{'type': 'accuracy' if r[0].startswith(('Tone', 'Wrong')) else 'error_rate', 'name': r[0],
                    'value': float(r[1 + 2 * i].rstrip('%'))} for r in m['rows']]
        res.append({'task': {'type': 'automatic-speech-recognition', 'name': 'Pinyin and tone recognition'},
                    'dataset': {'type': 'google/fleurs', 'name': 'FLEURS (Mandarin)', 'config': 'cmn_hans_cn', 'split': split},
                    'metrics': metrics})
    return json.dumps([{'name': repo.split('/')[-1], 'results': res}])
rows = '\n'.join([head, '|---' * (1 + 2 * len(m['splits'])) + '|', *('| ' + ' | '.join(r) + ' |' for r in m['rows'])])
card = f"""---
license: apache-2.0
language: zh
pipeline_tag: automatic-speech-recognition
tags: [{', '.join(C['tags'])}]
base_model: {C['base_model']}
base_model_relation: {C['relation']}
datasets: [{', '.join(C['datasets'])}]{"""
library_name: transformers""" if has_hf else ''}
model-index: {model_index()}
---

# Kowairo Mandarin phoneme model

Recognises Mandarin as pinyin initials and tone-carrying finals (CTC, 20 ms frames), for
pronunciation feedback: which initial, final or tone was heard. Used by
[Kowairo](https://github.com/thangldw/kowairo), a free pronunciation trainer for Vietnamese speakers.

- Base: {C['base']}
- Data: {m['data']}.
  Labels: the corpora's pinyin with spoken tones (tone sandhi applied by pypinyin).
- Files: `model_q4.onnx` (4-bit MatMul weights, onnxruntime / onnxruntime-web), `vocab.json`{
  '''; `model.safetensors` with `config.json`, `preprocessor_config.json` and the tokenizer files
  (full-precision PyTorch weights, for transformers and further fine-tuning)''' if has_hf else ''}.
- Input: 16 kHz mono, normalised to zero mean and unit variance, 0.2 s of silence on both sides.
- Training code: `tools/zh-train/` in the Kowairo repository.
- Output: one token per pinyin initial or tone-carrying final (`zh`, `ang1`, ...), tones 1-5 (5 = neutral).

## Usage
{'''
With transformers:

```python
import torch, librosa
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor

repo = "''' + repo + '''"
processor = Wav2Vec2Processor.from_pretrained(repo)
model = Wav2Vec2ForCTC.from_pretrained(repo).eval()

audio, _ = librosa.load("speech.wav", sr=16000)
inputs = processor(audio, sampling_rate=16000, return_tensors="pt")
with torch.no_grad():
    ids = model(**inputs).logits.argmax(-1)
print(processor.batch_decode(ids))  # e.g. ['ni2hao3'] (tone sandhi as spoken)
```
''' if has_hf else ''}
With onnxruntime (what the app runs):

```python
import json, numpy as np, librosa, onnxruntime as ort
from huggingface_hub import hf_hub_download

repo = "{repo}"
session = ort.InferenceSession(hf_hub_download(repo, "model_q4.onnx"))
vocab = {{i: t for t, i in json.load(open(hf_hub_download(repo, "vocab.json"))).items()}}

x, _ = librosa.load("speech.wav", sr=16000)
x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)])  # 0.2 s padding
x = ((x - x.mean()) / (x.std() + 1e-7))[None].astype(np.float32)
ids = session.run(None, {{session.get_inputs()[0].name: x}})[0][0].argmax(-1)
tokens = [vocab[int(i)] for j, i in enumerate(ids) if i != 0 and (j == 0 or i != ids[j - 1])]
print(" ".join(tokens))  # e.g. n i2 h ao3
```

## Evaluation

FLEURS Mandarin (not used in training), thresholds fitted on one half of a split and measured on the
other, exactly as the app runs the model (`tools/phoneme-calibrate-zh.py`):

{rows}

FLEURS is native read speech only.{m.get('learner', ' Accuracy on learner speech has not been measured.')}

## Licence

{C['licence']}
"""
api = HfApi(token=token)
api.create_repo(repo, repo_type='model', exist_ok=True)
open(os.path.join(src, 'README.md'), 'w').write(card)
if has_hf:
    for f, v in HF_FILES.items(): json.dump(v, open(os.path.join(src, f), 'w'), indent=1)
info = api.upload_folder(folder_path=src, repo_id=repo, allow_patterns=['model_q4.onnx', 'vocab.json', 'README.md', 'config.json',
                         'model.safetensors', *HF_FILES],
                         commit_message='Kowairo Mandarin phoneme model')
print('published', repo, 'commit', info.oid)
