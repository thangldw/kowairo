# Builds the Mandarin phoneme model on your own machine: downloads the original checkpoint from its
# authors' Hugging Face repository, renames the weights for transformers (nothing is retrained),
# exports to ONNX and quantises to 4 bits. Kowairo does not distribute this model because its
# licence is not stated; this script lets each user fetch it from the source themselves.
#
# usage: python3 make_zh_model.py <output dir>
# needs about 6 GB of free memory, and: torch transformers onnx onnxruntime onnxconverter-common (see Tao-model-tieng-Trung.command)
import json, os, re, shutil, sys, tempfile, types, urllib.request

REPO = 'snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese'
FILES = ['config.json', 'preprocessor_config.json', 'vocab.json', 'pytorch_model.bin']
out = os.path.abspath(sys.argv[1])
work = tempfile.mkdtemp(prefix='kowairo-zh-')

import torch, onnx
from transformers import Wav2Vec2Config, Wav2Vec2ForCTC

# 1. download
src = os.path.join(work, 'src')
os.makedirs(src)
for f in FILES:
    print('downloading', f, flush=True)
    urllib.request.urlretrieve(f'https://huggingface.co/{REPO}/resolve/main/{f}', os.path.join(src, f))

# 2. load with PyTorch's restricted unpickler; the one non-tensor class (a fairseq vocabulary) gets an
# inert stand-in so no foreign code runs
class Dictionary:
    def __setstate__(self, state): self.__dict__.update(state if isinstance(state, dict) else {})
Dictionary.__module__ = 'fairseq.data.dictionary'
for name in ('fairseq', 'fairseq.data', 'fairseq.data.dictionary'): sys.modules.setdefault(name, types.ModuleType(name))
sys.modules['fairseq.data.dictionary'].Dictionary = Dictionary
with torch.serialization.safe_globals([Dictionary]):
    ck = torch.load(os.path.join(src, 'pytorch_model.bin'), map_location='cpu', weights_only=True)

# 3. rename fairseq weights to transformers names
RULES = [(r'^w2v_encoder\.w2v_model\.mask_emb$', 'wav2vec2.masked_spec_embed'),
         (r'^w2v_encoder\.w2v_model\.feature_extractor\.conv_layers\.(\d+)\.0\.(weight|bias)$', r'wav2vec2.feature_extractor.conv_layers.\1.conv.\2'),
         (r'^w2v_encoder\.w2v_model\.feature_extractor\.conv_layers\.(\d+)\.2\.1\.(weight|bias)$', r'wav2vec2.feature_extractor.conv_layers.\1.layer_norm.\2'),
         (r'^w2v_encoder\.w2v_model\.feature_extractor\.conv_layers\.(\d+)\.2\.(weight|bias)$', r'wav2vec2.feature_extractor.conv_layers.\1.layer_norm.\2'),
         (r'^w2v_encoder\.w2v_model\.post_extract_proj\.', 'wav2vec2.feature_projection.projection.'),
         (r'^w2v_encoder\.w2v_model\.layer_norm\.', 'wav2vec2.feature_projection.layer_norm.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.pos_conv\.0\.weight_g$', 'wav2vec2.encoder.pos_conv_embed.conv.parametrizations.weight.original0'),
         (r'^w2v_encoder\.w2v_model\.encoder\.pos_conv\.0\.weight_v$', 'wav2vec2.encoder.pos_conv_embed.conv.parametrizations.weight.original1'),
         (r'^w2v_encoder\.w2v_model\.encoder\.pos_conv\.0\.bias$', 'wav2vec2.encoder.pos_conv_embed.conv.bias'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layers\.(\d+)\.self_attn\.', r'wav2vec2.encoder.layers.\1.attention.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layers\.(\d+)\.self_attn_layer_norm\.', r'wav2vec2.encoder.layers.\1.layer_norm.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layers\.(\d+)\.fc1\.', r'wav2vec2.encoder.layers.\1.feed_forward.intermediate_dense.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layers\.(\d+)\.fc2\.', r'wav2vec2.encoder.layers.\1.feed_forward.output_dense.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layers\.(\d+)\.final_layer_norm\.', r'wav2vec2.encoder.layers.\1.final_layer_norm.'),
         (r'^w2v_encoder\.w2v_model\.encoder\.layer_norm\.', 'wav2vec2.encoder.layer_norm.'),
         (r'^w2v_encoder\.proj\.', 'lm_head.')]
model = Wav2Vec2ForCTC(Wav2Vec2Config.from_pretrained(src))
want, new = model.state_dict(), {}
for k, v in ck['model'].items():
    for pat, rep in RULES:
        k2, n = re.subn(pat, rep, k)
        if n: break
    else: continue
    if k2 in want and want[k2].shape == v.shape: new[k2] = v
missing = [k for k in want if k not in new and k != 'wav2vec2.masked_spec_embed']
if missing: sys.exit(f'weights not mapped: {missing[:5]}')
model.load_state_dict(new, strict=False)
model.eval()
del ck, new, want  # peak memory: the checkpoint and the model are both about 1.3 GB
import gc; gc.collect()

# 4. export and quantise (4-bit MatMul weights)
class Logits(torch.nn.Module):
    def __init__(self, m): super().__init__(); self.m = m
    def forward(self, input_values): return self.m(input_values).logits
fp32 = os.path.join(work, 'model.onnx')
torch.onnx.export(Logits(model), (torch.randn(1, 32000),), fp32, input_names=['input_values'], output_names=['logits'],
                  dynamic_axes={'input_values': {0: 'batch', 1: 'samples'}, 'logits': {0: 'batch', 1: 'frames'}}, opset_version=17, dynamo=False)
del model; gc.collect()
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
q = MatMulNBitsQuantizer(onnx.load(fp32), block_size=32, is_symmetric=True, accuracy_level=4)
q.process()
os.makedirs(out, exist_ok=True)
onnx.save(q.model.model, os.path.join(out, 'model_q4.onnx'))
shutil.copy(os.path.join(src, 'vocab.json'), os.path.join(out, 'vocab.json'))
shutil.rmtree(work, ignore_errors=True)
print('done:', out, round(os.path.getsize(os.path.join(out, 'model_q4.onnx')) / 1e6), 'MB')
