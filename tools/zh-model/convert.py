# fairseq wav2vec2 CTC checkpoint -> transformers Wav2Vec2ForCTC (weights renamed, nothing retrained).
import json, re, sys
sys.path.insert(0, '/home/claude/phon')
import torch, safeload
from transformers import Wav2Vec2Config, Wav2Vec2ForCTC
src, out = '/home/claude/phon/dlpy', '/home/claude/phon/dlpy_hf'
ck = safeload.load(f'{src}/pytorch_model.bin')
vocab = json.load(open(f'{src}/vocab.json'))
syms = ck['task_state']['target_dictionary'].symbols
print('fairseq symbols', syms[:8], '| vocab.json', sorted(vocab, key=vocab.get)[:8], '| same from 4:', syms[4:] == sorted(vocab, key=vocab.get)[4:len(syms)], len(syms), len(vocab))
cfg = Wav2Vec2Config.from_pretrained(src)
model = Wav2Vec2ForCTC(cfg)
want = model.state_dict()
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
new, unmapped = {}, []
for k, v in ck['model'].items():
    for pat, rep in RULES:
        k2, n = re.subn(pat, rep, k)
        if n: break
    else: unmapped.append(k); continue
    if k2 not in want: unmapped.append(f'{k} -> {k2} (not in model)'); continue
    if want[k2].shape != v.shape: unmapped.append(f'{k2} shape {tuple(v.shape)} vs {tuple(want[k2].shape)}'); continue
    new[k2] = v
missing = [k for k in want if k not in new]
print('mapped', len(new), 'unmapped', unmapped[:8], 'missing', missing[:8])
model.load_state_dict(new, strict=False)
model.save_pretrained(out, safe_serialization=True)
for f in ('vocab.json', 'preprocessor_config.json'): open(f'{out}/{f}', 'w').write(open(f'{src}/{f}').read())
