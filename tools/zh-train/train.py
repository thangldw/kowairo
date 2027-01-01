# Trains Kowairo's Mandarin phoneme model: pinyin initials and tone-carrying finals, CTC, on corpora
# under open licences. Built to run in Kaggle sessions of at most 12 hours: each run resumes from the
# checkpoint of the previous one (attached as input), trains until its time budget, saves, and exports
# the current model to ONNX (4-bit) with an evaluation on FLEURS Mandarin (not used for training).
#
#   Base model  TencentGameMate/chinese-wav2vec2-large (MIT), pretrained on Mandarin speech
#   Data        AISHELL-3 (OpenSLR 93) and THCHS-30 (OpenSLR 18), Apache-2.0; AISHELL-1 (OpenSLR 33)
#               optional. Labels: the corpora's pinyin, with pypinyin's tone sandhi, mapped to tokens
#               by the app's own pinyin parser (syllable-tokens.json, from src/phoneme/pinyin.js).
#   Output      OUT/model_q4.onnx, OUT/vocab.json, OUT/ckpt.pt, OUT/eval/ (log-probs on FLEURS dev)
import gc, glob, io, json, math, os, random, re, shutil, sys, tarfile, time, urllib.request
import numpy as np
import logging; logging.getLogger("onnxruntime").setLevel(logging.WARNING)

CFG = dict(
    base='TencentGameMate/chinese-wav2vec2-large',
    corpora=['thchs30', 'aishell3'],   # add 'aishell1' for 178 more hours (needs about 20 GB more disk)
    epochs=8, budget_hours=11.0,     # session 1 reached 1.5% token error at epoch 4-5      # Kaggle stops sessions at 12 h; export and eval need about 40 min
    max_sec=15.0, forward_sec=100.0, step_sec=200.0,  # audio seconds per forward pass / per optimiser step
    lr=5e-5, head_lr=1e-3, warmup=1000, freeze_encoder_steps=500,
    out=os.environ.get('OUT', '/kaggle/working/kowairo-zh'),
    tmp=os.environ.get('TMP_DIR', '/kaggle/tmp' if os.path.isdir('/kaggle') else '/tmp/kowairo-zh'),
    limit=int(os.environ.get('LIMIT', '0')),  # utterances per corpus, for a dry run
    steps=int(os.environ.get('STEPS', '0')),  # stop after this many steps, for a dry run
    eval_limit=int(os.environ.get('EVAL_LIMIT', '0')),
    run='v1',               # a checkpoint from another run only seeds the weights (fresh optimiser and schedule)
    prep_only=False,        # CPU session: download and convert the corpora, save them as notebook output
    fleurs_splits=['dev'],  # evaluation splits; the model card reports test, which no choice was tuned on
)
CFG.update(json.loads(os.environ.get('CFG', '{}')))
MIRRORS = ['https://www.openslr.org/resources', 'https://us.openslr.org/resources', 'https://openslr.elda.org/resources', 'https://openslr.magicdatatech.com/resources']
CORPORA = {'thchs30': '18/data_thchs30.tgz', 'aishell3': '93/data_aishell3.tgz', 'aishell1': '33/data_aishell.tgz'}
SR = 16000
HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else '.'
T0 = time.time()
def log(*a): print(f'[{(time.time() - T0) / 3600:5.2f} h]', *a, flush=True)

# ---------------------------------------------------------------- labels
from pypinyin import Style, lazy_pinyin
TOK = json.load(open(os.path.join(HERE, 'syllable-tokens.json')))
SPECIAL = ['<pad>', '<s>', '</s>', '<unk>']  # <pad> (id 0) is the CTC blank, as in the app's aligner
VOCAB = SPECIAL + sorted({t for v in TOK.values() for t in v} | {'a'})
ID = {t: i for i, t in enumerate(VOCAB)}
HAN = re.compile(r'[一-鿿]')

def norm_syl(s):
    s = s.lower().replace('ü', 'v').replace('u:', 'v')
    if re.match(r'^[jqxy]v', s): s = s[0] + 'u' + s[2:]  # ju, qu, xu, yu are spelt with u
    return s if re.fullmatch(r'[a-z]+[1-5]', s) else None

def label(chars, given=None):
    """Token ids for a hanzi string, or None. pypinyin gives spoken tones (sandhi applied); where the
    corpus's own pinyin names another syllable (a heteronym) or a neutral tone, the corpus wins."""
    if not chars or not all(HAN.match(c) for c in chars): return None
    py = lazy_pinyin(chars, style=Style.TONE3, neutral_tone_with_five=True, tone_sandhi=True)
    if len(py) != len(chars): return None
    out = []
    for k, p in enumerate(py):
        s = norm_syl(p)
        if given:
            g = norm_syl(given[k]) if k < len(given) else None
            if g and (s is None or g[:-1] != s[:-1] or g[-1] == '5'): s = g
        if s is None or s not in TOK: return None
        out += [ID[t] for t in TOK[s]]
    return out

# ---------------------------------------------------------------- data: stream, resample, store
def resample(x, sr):
    if sr == SR: return x
    from scipy.signal import resample_poly
    g = math.gcd(SR, sr)
    return resample_poly(x, SR // g, sr // g).astype(np.float32)

def stream_tar(path):
    for base in MIRRORS:
        url = f'{base}/{path}'
        try:
            log('downloading', url)
            with urllib.request.urlopen(url, timeout=60) as r, tarfile.open(fileobj=r, mode='r|gz') as tf:
                for m in tf:
                    if m.isfile(): yield m.name, tf.extractfile(m).read()
            return
        except Exception as e:  # a broken stream restarts from another mirror
            log('download failed:', e)
    raise RuntimeError(f'could not download {path}')

def read_corpus(name, f, off):
    """Streams one corpus into the open audio file f (int16, 16 kHz) from offset off. Audio is written
    as it arrives; transcripts may come before or after it in the archive, so the index is built at
    the end from what has both. Returns (index rows, new offset)."""
    import soundfile as sf
    texts, audio = {}, {}
    def add(key, data):
        nonlocal off
        x, sr = sf.read(io.BytesIO(data), dtype='float32')
        if x.ndim > 1: x = x.mean(1)
        if len(x) / sr > CFG['max_sec']: return
        pcm = (np.clip(resample(x, sr), -1, 1) * 32767).astype(np.int16)
        f.write(pcm.tobytes()); audio[key] = (off, len(pcm)); off += len(pcm)
    for fname, data in stream_tar(CORPORA[name]):
        base = os.path.basename(fname)
        if name == 'thchs30' and fname.endswith('.wav.trn') and '/data/' in fname:
            lines = data.decode('utf8').strip().split('\n')
            if len(lines) >= 2: texts[base[:-4]] = (lines[0].replace(' ', ''), lines[1].split())
        elif name == 'aishell3' and base == 'content.txt':
            for line in data.decode('utf8').splitlines():
                parts = line.strip().split()
                chars = [x for x in parts[1:] if HAN.fullmatch(x)]
                py = [x for x in parts[1:] if re.fullmatch(r'[a-z]+[1-5]', x)]
                if parts and chars: texts[parts[0]] = (''.join(chars), py if len(py) == len(chars) else None)
        elif name == 'aishell1' and base.startswith('aishell_transcript'):
            for line in data.decode('utf8').splitlines():
                parts = line.strip().split()
                if len(parts) >= 2: texts[parts[0] + '.wav'] = (''.join(parts[1:]), None)
        elif name == 'aishell1' and base.endswith('.tar.gz'):  # AISHELL-1 packs one tar per speaker
            with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as inner:
                for m in inner:
                    if m.isfile() and m.name.endswith('.wav'): add(os.path.basename(m.name), inner.extractfile(m).read())
        elif fname.endswith('.wav') and (name != 'thchs30' or '/data/' in fname):
            add(base, data)
        if CFG['limit'] and len(audio) % 50 == 0 and sum(k in texts for k in audio) >= CFG['limit']: break
    rows = []
    for key, (o, n) in audio.items():
        ids = label(*texts[key]) if key in texts else None
        if ids: rows.append([f'{name}/{key}', o, n, ids])
    if not rows: raise RuntimeError(f'{name}: no labelled utterance ({len(audio)} audio files, {len(texts)} transcripts, e.g. {list(texts.items())[:2]})')
    inv = {i: t for t, i in ID.items()}
    log(f'{name} sample: {rows[0][0]} ->', ' '.join(inv[i] for i in rows[0][3][:16]))
    return rows[: CFG['limit'] or None], off

SHARD = 3600 * SR  # samples per FLAC file in the saved data

def cached(corpus):
    """A corpus saved by an earlier prep_only run, attached as notebook input: its folder or None."""
    for d in sorted(glob.glob(f'/kaggle/input/**/kowairo-zh-data/{corpus}', recursive=True)) + [f"{CFG['out']}-data/{corpus}"]:
        if os.path.exists(f'{d}/index.json'): return d
    return None

def prepare():
    """All audio as int16 in one file plus an index; built once per session in temporary space.
    Corpora saved by a prep_only run are decoded from their FLAC files; the others are downloaded."""
    import soundfile as sf
    os.makedirs(CFG['tmp'], exist_ok=True)
    idx_path, pcm_path = f"{CFG['tmp']}/index.json", f"{CFG['tmp']}/audio.pcm"
    if os.path.exists(idx_path): return json.load(open(idx_path)), pcm_path
    log(f"free disk for audio: {shutil.disk_usage(CFG['tmp']).free / 1e9:.0f} GB (needs about 1.2 GB per 10 h)")
    index, off = [], 0
    with open(pcm_path, 'wb') as f:
        for c in CFG['corpora']:
            d = cached(c)
            if d:
                rows = json.load(open(f'{d}/index.json'))
                for shard in sorted(glob.glob(f'{d}/audio-*.flac')):
                    f.write(sf.read(shard, dtype='int16')[0].tobytes())
                for r in rows: r[1] += off
                off = f.tell() // 2
                log(f'{c}: {len(rows)} utterances, {sum(r[2] for r in rows) / SR / 3600:.1f} h (from {d})')
            else:
                rows, off = read_corpus(c, f, off)
                log(f'{c}: {len(rows)} utterances, {sum(r[2] for r in rows) / SR / 3600:.1f} h')
            index += rows
    json.dump(index, open(idx_path, 'w'))
    return index, pcm_path

def save_data(index, pcm_path):
    """prep_only: each corpus as FLAC files of one hour plus its index, for later sessions to attach."""
    import soundfile as sf
    pcm = np.memmap(pcm_path, dtype=np.int16, mode='r')
    for c in CFG['corpora']:
        rows = [list(r) for r in index if r[0].startswith(f'{c}/')]
        if not rows: continue
        d = f"{CFG['out']}-data/{c}"; os.makedirs(d, exist_ok=True)
        start, end = min(r[1] for r in rows), max(r[1] + r[2] for r in rows)
        for r in rows: r[1] -= start
        for k, a in enumerate(range(start, end, SHARD)):
            sf.write(f'{d}/audio-{k:04d}.flac', np.asarray(pcm[a:min(a + SHARD, end)]), SR, format='FLAC', subtype='PCM_16')
        json.dump(rows, open(f'{d}/index.json', 'w'))
        log(f'saved {c}: {len(rows)} utterances, {sum(os.path.getsize(x) for x in glob.glob(d + "/*")) / 1e9:.1f} GB')

# ---------------------------------------------------------------- training
def main():
    import torch
    from transformers import Wav2Vec2ForCTC
    os.makedirs(CFG['out'], exist_ok=True)
    json.dump({t: i for i, t in enumerate(VOCAB)}, open(f"{CFG['out']}/vocab.json", 'w'), ensure_ascii=False)
    index, pcm_path = prepare()
    if CFG['prep_only']:
        save_data(index, pcm_path); log('DATA SAVED'); return
    pcm = np.memmap(pcm_path, dtype=np.int16, mode='r')
    rng = random.Random(0)
    spk = lambda r: r[0].rsplit('/', 1)[0] + '/' + re.split(r'[_W]', r[0].split('/')[-1])[0][:7]  # speaker
    keys = sorted({spk(r) for r in index})
    held = set(rng.sample(keys, max(1, len(keys) // 100))) if len(keys) > 1 else set()
    train = [r for r in index if spk(r) not in held]
    val = [r for r in index if spk(r) in held][:300] or index[:20]
    log(f'train {len(train)} utterances ({sum(r[2] for r in train) / SR / 3600:.1f} h), validation {len(val)}')

    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    ck = None
    for p in sorted(glob.glob('/kaggle/input/**/kowairo-zh/ckpt.pt', recursive=True)) + [f"{CFG['out']}/ckpt.pt"]:
        if os.path.exists(p): ck = p
    model = Wav2Vec2ForCTC.from_pretrained(CFG['base'], vocab_size=len(VOCAB), pad_token_id=0, ctc_loss_reduction='mean',
        ctc_zero_infinity=True, layerdrop=0.05, mask_time_prob=0.05, attention_dropout=0.1, hidden_dropout=0.1,
        feat_proj_dropout=0.0, ignore_mismatched_sizes=True)
    model.freeze_feature_encoder()
    model.gradient_checkpointing_enable()
    model.to(dev)
    head = [p for n, p in model.named_parameters() if n.startswith('lm_head')]
    body = [p for n, p in model.named_parameters() if not n.startswith('lm_head') and p.requires_grad]
    opt = torch.optim.AdamW([{'params': body, 'lr': CFG['lr']}, {'params': head, 'lr': CFG['head_lr']}], weight_decay=0.01)
    per_epoch = max(1, int(sum(r[2] for r in train) / SR / CFG['step_sec']))
    total = per_epoch * CFG['epochs']
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / CFG['warmup']) * max(0.02, 0.5 * (1 + math.cos(math.pi * min(1, s / total)))))
    step, epoch, pos = 0, 0, 0
    if ck:
        st = torch.load(ck, map_location='cpu', weights_only=False)
        model.load_state_dict(st['model'])
        if st.get('run', 'v1') == CFG['run']:
            opt.load_state_dict(st['opt']); sched.load_state_dict(st['sched'])
            step, epoch, pos = st['step'], st['epoch'], st['pos']
            log(f'resumed from {ck}: step {step}/{total}, epoch {epoch}')
        else:
            log(f"warm start from {ck} (run {st.get('run', 'v1')}): new run {CFG['run']}, {total} steps")
        del st; gc.collect()
    scaler = torch.amp.GradScaler(enabled=dev == 'cuda')

    def batches(ep):
        """Utterances of similar length together, at most forward_sec of audio per batch."""
        r = random.Random(ep); order = sorted(train, key=lambda x: x[2] + r.random() * SR)
        out, cur, sec = [], [], 0.0
        for u in order:
            d = u[2] / SR
            if cur and (len(cur) + 1) * max(d, max(x[2] for x in cur) / SR) > CFG['forward_sec']: out.append(cur); cur = []
            cur.append(u)
        if cur: out.append(cur)
        r.shuffle(out); return out

    def augment(x, r):
        if r.random() < 0.5:  # speed perturbation
            from scipy.signal import resample_poly
            up, down = r.choice([(10, 9), (10, 11)]); x = resample_poly(x, down, up).astype(np.float32)
        x = x * 10 ** (r.uniform(-6, 6) / 20)
        if r.random() < 0.5:  # broadband noise at 10-30 dB SNR
            p = float(np.mean(x ** 2)) + 1e-9
            x = x + np.random.default_rng(r.randrange(1 << 30)).standard_normal(len(x)).astype(np.float32) * math.sqrt(p / 10 ** (r.uniform(10, 30) / 10))
        return x

    def collate(us, r=None):
        xs = []
        for u in us:
            x = pcm[u[1]:u[1] + u[2]].astype(np.float32) / 32768
            if r: x = augment(x, r)
            xs.append(np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)]))  # as the app pads
        n = max(len(x) for x in xs)
        X = np.zeros((len(xs), n), np.float32); M = np.zeros((len(xs), n), np.int64)
        for i, x in enumerate(xs):
            X[i, :len(x)] = (x - x.mean()) / (x.std() + 1e-7); M[i, :len(x)] = 1  # as the app normalises
        L = max(len(u[3]) for u in us); Y = np.full((len(us), L), -100, np.int64)
        for i, u in enumerate(us): Y[i, :len(u[3])] = u[3]
        return torch.from_numpy(X).to(dev), torch.from_numpy(M).to(dev), torch.from_numpy(Y).to(dev)

    def evaluate():
        model.eval(); err = tot = 0
        with torch.no_grad():
            for u in val:
                X, M, _ = collate([u])
                with torch.autocast(dev, enabled=dev == 'cuda'): lg = model(X, attention_mask=M).logits[0]
                p = lg.argmax(-1).tolist(); hyp = [a for k, a in enumerate(p) if a != 0 and (k == 0 or a != p[k - 1])]
                err += edit(hyp, u[3]); tot += len(u[3])
        model.train(); return err / max(1, tot)

    budget = CFG['budget_hours'] * 3600 - 2400
    model.train(); r = random.Random(step); acc, t_last, sec_done = 0.0, time.time(), 0.0
    for p in model.wav2vec2.encoder.parameters(): p.requires_grad = step >= CFG['freeze_encoder_steps'] or bool(ck)
    done = step >= total
    while not done:
        bs = batches(epoch)
        while pos < len(bs):
            b = bs[pos]; pos += 1
            X, M, Y = collate(b, r)
            with torch.autocast(dev, enabled=dev == 'cuda'):
                loss = model(X, attention_mask=M, labels=Y).loss * (sum(u[2] for u in b) / SR / CFG['step_sec'])
            scaler.scale(loss).backward()
            acc += sum(u[2] for u in b) / SR; sec_done += sum(u[2] for u in b) / SR
            if acc < CFG['step_sec']: continue
            acc = 0.0
            scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            scaler.step(opt); scaler.update(); opt.zero_grad(set_to_none=True); sched.step(); step += 1
            if step == CFG['freeze_encoder_steps']:
                for p in model.wav2vec2.encoder.parameters(): p.requires_grad = True
            if step % 100 == 0:
                speed = sec_done / (time.time() - t_last); sec_done, t_last = 0.0, time.time()
                log(f'step {step}/{total} epoch {epoch} loss {loss.item() * CFG["step_sec"] / max(1e-9, sum(u[2] for u in b) / SR):.3f} '
                    f'{speed:.0f} s of audio/s, about {(total - step) * CFG["step_sec"] / max(speed, 1e-9) / 3600:.1f} h left')
            if step % 1000 == 0: log(f'validation token error rate {evaluate():.3f}')
            if step >= total or time.time() - T0 > budget or (CFG['steps'] and step >= CFG['steps']):
                done = step >= total; break
        else:
            epoch += 1; pos = 0; continue
        break
    log(f'validation token error rate {evaluate():.3f}')
    torch.save({'model': model.state_dict(), 'opt': opt.state_dict(), 'sched': sched.state_dict(), 'step': step, 'epoch': epoch, 'pos': pos, 'run': CFG['run']}, f"{CFG['out']}/ckpt.pt")
    log('checkpoint saved', 'TRAINING DONE' if step >= total else f'(step {step}/{total}: run the next session)')
    model = model.float().cpu().eval(); del opt; gc.collect()
    if dev == 'cuda': torch.cuda.empty_cache()
    model.save_pretrained(f"{CFG['out']}/hf", safe_serialization=True)  # PyTorch weights for fine-tuning
    export(model)
    metrics = {s: evaluate_fleurs(s) for s in CFG['fleurs_splits']}
    json.dump({'step': step, 'total': total, 'run': CFG['run'], 'fleurs_tone': metrics}, open(f"{CFG['out']}/metrics.json", 'w'))

def edit(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(b) + 1): prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
    return d[len(b)]

# ---------------------------------------------------------------- export and evaluation
def export(model, accuracy_level=4):
    import torch, onnx
    class Logits(torch.nn.Module):
        def __init__(self, m): super().__init__(); self.m = m
        def forward(self, input_values): return self.m(input_values).logits
    model.config.layerdrop = 0.0
    fp32 = f"{CFG['tmp']}/model.onnx"
    kw = dict(input_names=['input_values'], output_names=['logits'], opset_version=17,
              dynamic_axes={'input_values': {0: 'batch', 1: 'samples'}, 'logits': {0: 'batch', 1: 'frames'}})
    try: torch.onnx.export(Logits(model), (torch.randn(1, 32000),), fp32, dynamo=False, **kw)
    except TypeError: torch.onnx.export(Logits(model), (torch.randn(1, 32000),), fp32, **kw)  # torch < 2.5
    try:
        from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
        q = MatMulNBitsQuantizer(onnx.load(fp32), block_size=32, is_symmetric=True, accuracy_level=accuracy_level); q.process()
        onnx.save(q.model.model, f"{CFG['out']}/model_q4.onnx")
    except Exception as e:  # keep the full-precision model rather than nothing
        log('4-bit quantisation failed:', repr(e), '- keeping the fp32 model as model_q4.onnx')
        m = onnx.load(fp32); onnx.save(m, f"{CFG['out']}/model_q4.onnx", save_as_external_data=False)
    for f in glob.glob(f"{CFG['tmp']}/model.onnx*"): os.remove(f)
    log('exported', f"{CFG['out']}/model_q4.onnx", round(os.path.getsize(f"{CFG['out']}/model_q4.onnx") / 1e6), 'MB')

def evaluate_fleurs(split='dev', run=None):
    """FLEURS Mandarin dev, run exactly as the app runs the model (0.2 s padding, normalised input,
    4-bit ONNX on CPU). Log-probabilities are kept (float16) for the comparison with the old model;
    the tone accuracy printed here uses the method of tools/phoneme-calibrate-zh.py.
    run: (1, samples) -> logits, to check a model in training instead; nothing is kept then."""
    import csv, subprocess, onnxruntime as ort, soundfile as sf
    d = f"{CFG['tmp']}/fleurs"; os.makedirs(d, exist_ok=True)
    root = 'https://huggingface.co/datasets/google/fleurs/resolve/main/data/cmn_hans_cn'
    if not os.path.exists(f'{d}/{split}.tsv'):
        urllib.request.urlretrieve(f'{root}/{split}.tsv', f'{d}/{split}.tsv')
        urllib.request.urlretrieve(f'{root}/audio/{split}.tar.gz', f'{d}/{split}.tar.gz')
        with tarfile.open(f'{d}/{split}.tar.gz') as tf: tf.extractall(f'{d}/{split}')
    rows = {r[1]: r[2] for r in csv.reader(open(f'{d}/{split}.tsv'), delimiter='\t')}
    if run is None:
        s = ort.InferenceSession(f"{CFG['out']}/model_q4.onnx", providers=['CPUExecutionProvider'])
        infer = lambda x: s.run(None, {'input_values': x})[0]
    else: infer = run
    ev = f"{CFG['out']}/eval"; os.makedirs(ev, exist_ok=True)
    wavs = sorted(glob.glob(f'{d}/{split}/**/*.wav', recursive=True))[: CFG['eval_limit'] or None]
    right = n = 0
    for w in wavs:
        name = os.path.basename(w)
        if name not in rows: continue
        x, sr = sf.read(w, dtype='float32'); x = resample(x if x.ndim == 1 else x.mean(1), sr)
        x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)]); x = (x - x.mean()) / (x.std() + 1e-7)
        lg = infer(x[None].astype(np.float32))[0]
        lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
        np.save(f'{ev}/{name[:-4]}.npy', lg.astype(np.float16)); json.dump({'text': rows[name]}, open(f'{ev}/{name[:-4]}.json', 'w'), ensure_ascii=False)
        r, k = tone_check(lg, rows[name])
        right += r; n += k
    pct = round(100 * right / max(1, n), 2)
    if run is not None:
        shutil.rmtree(ev); log(f'FLEURS {split}, in training: tones right {right}/{n} ({pct:.1f}%)'); return pct
    name = 'eval-fleurs' if split == 'dev' else f'eval-fleurs-{split}'
    shutil.make_archive(f"{CFG['out']}/{name}", 'zip', ev); shutil.rmtree(ev)
    log(f'FLEURS {split}: {len(wavs)} clips, tones right {right}/{n} ({100 * right / max(1, n):.1f}%) -> {name}.zip')
    return pct

def tone_check(lg, text):
    """(right, total) tones in one clip: align initials and finals (any tone), then pick the tone
    with the largest probability inside each final, as tools/phoneme-calibrate-zh.py does."""
    han = ''.join(HAN.findall(text))
    if len(han) != len(re.sub(r'[\s，。、！？：；“”‘’（）《》·,.!?"\'()\-—…]', '', text)): return 0, 0
    sets, finals = [], []
    for p in lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True, tone_sandhi=True):
        s = norm_syl(p)
        if s not in TOK: return 0, 0
        toks = TOK[s]
        if len(toks) == 2: sets.append([ID[toks[0]]])
        stem, tone = toks[-1][:-1], int(toks[-1][-1])
        ids = {t: ID[f'{stem}{t}'] for t in range(1, 6) if f'{stem}{t}' in ID}
        sets.append(sorted(ids.values())); finals.append((len(sets) - 1, ids, tone))
    P = np.exp(lg.astype(np.float64)); spans = align(P, sets)
    if not spans: return 0, 0
    right = 0
    for k, ids, tone in finals:
        a, b = spans[k]; m = P[a:b].mean(0)
        right += max(ids, key=lambda t: m[ids[t]]) == tone
    return right, len(finals)

def align(P, sets):
    T, L = len(P), len(sets); S = 2 * L + 1
    if T < L: return None
    em = np.full((T, S), 1e-30); em[:, 0::2] = P[:, [0]]
    for k, ids in enumerate(sets): em[:, 2 * k + 1] = P[:, ids].sum(1)
    em = np.log(em + 1e-30); same = np.zeros(S, bool)
    for k in range(1, L): same[2 * k + 1] = bool(set(sets[k]) & set(sets[k - 1]))
    skip_ok = (np.arange(S) % 2 == 1) & (np.arange(S) > 1) & ~same
    prev = np.full(S, -np.inf); prev[0] = em[0, 0]; prev[1] = em[0, 1]; back = np.zeros((T, S), np.int8)
    for t in range(1, T):
        st = np.stack([prev, np.concatenate(([-np.inf], prev[:-1])), np.where(skip_ok, np.concatenate(([-np.inf, -np.inf], prev[:-2])), -np.inf)])
        back[t] = st.argmax(0); prev = st.max(0) + em[t]
    s = int(S - 2 if prev[S - 2] > prev[S - 1] else S - 1)
    if not np.isfinite(prev[s]): return None
    spans = [[T, 0] for _ in range(L)]
    for t in range(T - 1, -1, -1):
        if s % 2: k = s // 2; spans[k][0] = min(spans[k][0], t); spans[k][1] = max(spans[k][1], t + 1)
        s -= int(back[t, s])
    return spans

if __name__ == '__main__':
    main()
