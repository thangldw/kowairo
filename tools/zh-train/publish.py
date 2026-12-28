# Publishes the trained Mandarin model to Hugging Face, after it has been compared with the current
# model (compare.py) and found better. Runs where the files are: in the Kaggle notebook
# kowairo-zh-publish (attach the secret HF_TOKEN in Add-ons → Secrets) or on any machine with the
# token in the environment.
#
# usage: python3 publish.py <dir with model_q4.onnx and vocab.json> <metrics.json> [repo]
#   metrics.json: training data and the numbers for the card, from compare.py output (metrics-v2.json)
# Prints the commit hash to pin in src/phoneme/engine.js (MODELS.zh.rev).
import json, os, sys
from huggingface_hub import HfApi

src, metrics_path = sys.argv[1], sys.argv[2]
repo = sys.argv[3] if len(sys.argv) > 3 else 'thangldw/wav2vec2-large-zh-pinyin-tone-ctc'
token = os.environ.get('HF_TOKEN')
if not token:
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret('HF_TOKEN')
    except Exception:
        sys.exit('No HF_TOKEN: add it as a Kaggle secret or an environment variable.')
m = json.load(open(metrics_path))
head = '| Measure | ' + ' | '.join(f'{s} this model | {s} previous model' for s in m['splits']) + ' |'
rows = '\n'.join([head, '|---' * (1 + 2 * len(m['splits'])) + '|', *('| ' + ' | '.join(r) + ' |' for r in m['rows'])])
card = f"""---
license: apache-2.0
language: zh
pipeline_tag: automatic-speech-recognition
tags: [pronunciation, pinyin, tones, ctc, onnx, wav2vec2]
base_model: TencentGameMate/chinese-wav2vec2-large
---

# Kowairo Mandarin phoneme model

Recognises Mandarin as pinyin initials and tone-carrying finals (CTC, 20 ms frames), for
pronunciation feedback: which initial, final or tone was heard. Used by
[Kowairo](https://github.com/thangldw/kowairo), a free pronunciation trainer for Vietnamese speakers.

- Base: `TencentGameMate/chinese-wav2vec2-large` (MIT), fine-tuned with CTC.
- Data: {m['data']}.
  Labels: the corpora's pinyin with spoken tones (tone sandhi applied by pypinyin).
- Files: `model_q4.onnx` (4-bit MatMul weights, onnxruntime / onnxruntime-web), `vocab.json`.
- Input: 16 kHz mono, normalised to zero mean and unit variance, 0.2 s of silence on both sides.
- Training code: `tools/zh-train/` in the Kowairo repository.

## Evaluation

FLEURS Mandarin (not used in training), thresholds fitted on one half of a split and measured on the
other, exactly as the app runs the model (`tools/phoneme-calibrate-zh.py`):

{rows}

Native read speech only. Accuracy on learner speech has not been measured.

## Licence

Apache-2.0. The base model was pretrained by Tencent on WenetSpeech; WenetSpeech's own terms are,
as far as this project knows, for non-commercial use, while the released base weights carry MIT.
"""
api = HfApi(token=token)
api.create_repo(repo, repo_type='model', exist_ok=True)
open(os.path.join(src, 'README.md'), 'w').write(card)
info = api.upload_folder(folder_path=src, repo_id=repo, allow_patterns=['model_q4.onnx', 'vocab.json', 'README.md'],
                         commit_message='Kowairo Mandarin phoneme model')
print('published', repo, 'commit', info.oid)
