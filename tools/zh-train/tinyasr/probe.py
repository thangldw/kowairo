# How much pinyin and tone the Mandarin encoder of TinyASR keeps: small CTC heads on its frozen
# frames, trained on a few hours of the corpora of train.py, scored on FLEURS as train.py does.
# CPU only. The best head is exported with the encoder as one ONNX file that the l2 scripts accept.
#   CFG keys: hours (training audio per corpus), heads (which to train, in order), minutes (cap per head)
# usage: python3 probe.py   (Kaggle: kowairo-zh-data-a and -b attached, Internet on)
import csv, glob, gzip, hashlib, json, math, os, random, sys, tarfile, time, urllib.request
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]  # train.py is one folder up
C = dict(hours={'thchs30': 3, 'aishell3': 7, 'aishell1': 4}, minutes=30, epochs=10, out='/kaggle/working/probe', tmp='/tmp/probe',
         heads=['conv:all', 'linear:all', 'conv:mel', *(f'linear:s{i}' for i in range(6)), 'conv:all@4', 'conv:all+mel'])
C.update(json.loads(os.environ.get('CFG', '{}'))); os.environ['CFG'] = '{}'
import train as T
import torch, torch.nn.functional as F
from torch import nn
import tzf, zipformer as Z
log, SR = T.log, T.SR
os.makedirs(C['out'], exist_ok=True); os.makedirs(C['tmp'], exist_ok=True)
torch.manual_seed(0)
MODEL = 'https://raw.githubusercontent.com/dkaraush/tinyasr/82df8aaa266baacd80f54f80459028dd24e55b31/models/zh.tzf.gz'
DIMS = [192, 256, 384, 512, 384, 256]                      # the six stacks; mel: two 10 ms frames
CUT = {**{f's{i}': (sum(DIMS[:i]), sum(DIMS[:i + 1])) for i in range(6)}, 'mel': (1984, 2144), 'all': (0, 1984), 'all+mel': (0, 2144)}


class Front(nn.Module):
    """zipformer.Fbank as one convolution on the app's normalised audio (padded by `pad`). Its output is
    shifted by two frames so that the encoder's 20 ms frames sit where wav2vec2's do."""
    def __init__(self, level=0.06):
        super().__init__()
        fb = Z.Fbank(); n = 400
        pre = np.eye(n) - 0.97 * np.eye(n, k=-1); pre[0, 0] = 0.03
        a = np.arange(257)[:, None] * np.arange(n)[None] * 2 * np.pi / 512
        k = np.concatenate([np.cos(a), -np.sin(a)]) @ np.diag(fb.win.double().numpy()) @ pre @ (np.eye(n) - 1 / n) * level
        self.register_buffer('k', torch.tensor(k[:, None], dtype=torch.float32)); self.register_buffer('fb', fb.fb)

    def forward(self, x):                                  # (B, n + 1440)
        r, i = F.conv1d(x[:, None], self.k, stride=160).chunk(2, 1)
        return ((r * r + i * i).transpose(1, 2) @ self.fb).clamp_min(1.1920929e-07).log()


def frames(n): return (n - 400) // 320 + 1                 # wav2vec2's, for n padded samples


class Features(nn.Module):
    """Normalised, padded audio -> the six stacks and the log-mel, 50 frames per second."""
    def __init__(self, enc): super().__init__(); self.front, self.enc = Front(), enc

    def forward(self, x, lens=None):
        m = self.front(x)
        s = self.enc(m, None if lens is None else (lens + 1040) // 160 + 1, tap=True)['stacks'][1:]
        t = s[0].shape[1]                                  # an encoder frame is centred on mel frame 2i + 3
        return torch.cat(s + [m[:, 2:2 + 2 * t:2], m[:, 3:3 + 2 * t:2]], -1)


class Head(nn.Module):
    def __init__(self, kind, feats, mean, std):
        super().__init__()
        self.a, self.b = CUT[feats]; d = self.b - self.a
        self.register_buffer('mean', mean[self.a:self.b].clone()); self.register_buffer('std', std[self.a:self.b].clone())
        n = len(T.VOCAB); w = 256; self.kind = kind
        if kind == 'linear': self.out = nn.Linear(d, n); return
        self.inp, self.out, self.drop = nn.Linear(d, w), nn.Linear(w, n), nn.Dropout(0.15)
        self.blocks = nn.ModuleList(nn.ModuleDict(dict(n=nn.LayerNorm(w), i=nn.Linear(w, 2 * w), c=nn.Conv1d(w, w, 15, padding=7, groups=w),
                                                       o=nn.Linear(w, w), m=nn.LayerNorm(w), f=nn.Linear(w, 2 * w), g=nn.Linear(2 * w, w))) for _ in range(3))

    def forward(self, x, keep=None):                       # all features in, its own slice used
        x = (x[..., self.a:self.b] - self.mean) / self.std
        if self.kind == 'linear': return self.out(x)
        x = self.inp(self.drop(x))
        for b in self.blocks:
            h = F.glu(b['i'](b['n'](x)), -1)
            if keep is not None: h = h * keep
            x = x + self.drop(b['o'](F.silu(b['c'](h.transpose(1, 2)).transpose(1, 2))))
            x = x + self.drop(b['g'](F.silu(b['f'](b['m'](x)))))
        return self.out(x)


def pad_norm(x):                                           # as the app pads and normalises
    x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)])
    return ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)


def corpus_rows():
    """(key, audio, labels) from whole one-hour files spread over each corpus; the last of them validates."""
    import soundfile as sf
    train, val = [], []
    for c, hours in C['hours'].items():
        d = T.cached(c); rows = json.load(open(f'{d}/index.json')); shards = sorted(glob.glob(f'{d}/audio-*.flac'))
        pick = [int(k) for k in np.linspace(0, len(shards) - 1, hours + 1).round()]
        size = T.SHARD
        for k in sorted(set(pick)):
            x, _ = sf.read(shards[k], dtype='float32'); a = k * size
            got = [(r[0], x[r[1] - a:r[1] - a + r[2]], r[3]) for r in rows if r[1] >= a and r[1] + r[2] <= a + len(x)]
            (val if k == pick[-1] else train).extend(got if k != pick[-1] else got[:150])
        log(f'{c}: files {pick[:-1]} of {len(shards)}, validation from {pick[-1]}')
    return train, val


def fleurs(split):
    import soundfile as sf
    d = f"{C['tmp']}/fleurs"; os.makedirs(d, exist_ok=True)
    root = 'https://huggingface.co/datasets/google/fleurs/resolve/main/data/cmn_hans_cn'
    urllib.request.urlretrieve(f'{root}/{split}.tsv', f'{d}/{split}.tsv'); urllib.request.urlretrieve(f'{root}/audio/{split}.tar.gz', f'{d}/{split}.tar.gz')
    with tarfile.open(f'{d}/{split}.tar.gz') as tf: tf.extractall(f'{d}/{split}', filter='data')
    text = {r[1]: r[2] for r in csv.reader(open(f'{d}/{split}.tsv'), delimiter='\t')}; out = []
    for w in sorted(glob.glob(f'{d}/{split}/**/*.wav', recursive=True)):
        if os.path.basename(w) in text:
            x, sr = sf.read(w, dtype='float32'); out.append((os.path.basename(w), T.resample(x if x.ndim == 1 else x.mean(1), sr).astype(np.float32), text[os.path.basename(w)]))
    return out


class Store:
    """Encoder output of a set of clips, float16 on disk."""
    def __init__(self, name, rows, net):
        t0 = time.time(); xs = [len(r[1]) + 6400 for r in rows]
        self.n = [frames(x) for x in xs]; self.at = np.concatenate([[0], np.cumsum(self.n)]); self.y = [r[2] for r in rows]; self.key = [r[0] for r in rows]
        self.f = np.memmap(f"{C['tmp']}/{name}.f16", np.float16, 'w+', shape=(int(self.at[-1]), 2144))
        order = sorted(range(len(rows)), key=lambda i: xs[i]); b = []; done = 0
        with torch.inference_mode():
            for j, i in enumerate(order):
                b.append(i)
                if j + 1 < len(order) and (len(b) + 1) * xs[order[j + 1]] < 60 * SR: continue
                X = np.zeros((len(b), xs[b[-1]] + 1440), np.float32)
                for k, i in enumerate(b): X[k, :xs[i] + 1440] = np.pad(pad_norm(rows[i][1]), (440, 1000), 'edge')
                o = net(torch.from_numpy(X), torch.tensor([xs[i] for i in b])).numpy()
                for k, i in enumerate(b): self.f[self.at[i]:self.at[i + 1]] = o[k, :self.n[i]]
                done += len(b); b = []
        sec = sum(xs) / SR
        log(f'{name}: {len(rows)} clips, {sec / 3600:.1f} h encoded at {sec / (time.time() - t0):.0f} s of audio/s')

    def batch(self, ids, a=0, b=2144):
        m = max(self.n[i] for i in ids); X = np.zeros((len(ids), m, 2144), np.float32); K = np.zeros((len(ids), m, 1), np.float32)
        for k, i in enumerate(ids): X[k, :self.n[i], a:b] = self.f[self.at[i]:self.at[i + 1], a:b]; K[k, :self.n[i]] = 1
        return torch.from_numpy(X), torch.from_numpy(K)


def packs(s, ids, cap):
    out, cur = [], []
    for i in ids:
        if cur and (len(cur) + 1) * max(s.n[i], s.n[cur[0]]) > cap: out.append(cur); cur = []
        cur.append(i)
    return out + [cur]


def train_head(spec, tr, va, mean, std):
    """spec: kind:features, with @h to use the first h hours only."""
    spec_, _, hrs = spec.partition('@'); kind, feats = spec_.split(':')
    ids = list(range(len(tr.n))); random.Random(0).shuffle(ids)
    if hrs: ids = [i for i, c in zip(ids, np.cumsum([tr.n[i] for i in ids])) if c <= float(hrs) * 180000]
    h = Head(kind, feats, mean, std); opt = torch.optim.AdamW(h.parameters(), 2e-3 if kind == 'conv' else 1e-3, weight_decay=0.01)
    per = len(packs(tr, sorted(ids, key=lambda i: tr.n[i]), 6000)); total = per * C['epochs']; step = 0; t0 = time.time(); frac = 0
    for ep in range(1000):
        r = random.Random(ep); bs = packs(tr, sorted(ids, key=lambda i: tr.n[i] + r.random() * 50), 6000); r.shuffle(bs); h.train()
        for b in bs:
            frac = max(step / total, (time.time() - t0) / 60 / C['minutes'])   # the schedule ends with whichever runs out first
            if frac >= 1: break
            for g in opt.param_groups: g['lr'] = (2e-3 if kind == 'conv' else 1e-3) * min(1, (step + 1) / 100) * max(0.02, 0.5 * (1 + math.cos(math.pi * frac)))
            X, K = tr.batch(b, h.a, h.b); Y = torch.tensor([t for i in b for t in tr.y[i]])
            lp = h(X, K).log_softmax(-1).transpose(0, 1)
            loss = F.ctc_loss(lp, Y, torch.tensor([tr.n[i] for i in b]), torch.tensor([len(tr.y[i]) for i in b]), zero_infinity=True)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(h.parameters(), 5.0); opt.step(); step += 1
            if step % 500 == 0: log(f'  {spec} step {step}/{total} epoch {ep} loss {loss.item():.3f}')
        if frac >= 1: break
    h.eval(); err = tot = 0
    with torch.inference_mode():
        for b in packs(va, sorted(range(len(va.n)), key=lambda i: va.n[i]), 6000):
            X, K = va.batch(b, h.a, h.b); p = h(X, K).argmax(-1).numpy()
            for k, i in enumerate(b):
                q = p[k, :va.n[i]]; hyp = [int(v) for v, w in zip(q, np.concatenate([[-1], q[:-1]])) if v != w and v != 0]
                err += T.edit(hyp, va.y[i]); tot += len(va.y[i])
    return h, dict(params=sum(p.numel() for p in h.parameters()), hours=round(sum(tr.n[i] for i in ids) / 180000, 1), epochs=round(step / per, 1),
                   minutes=round((time.time() - t0) / 60, 1), val_token_error=round(err / tot, 4))


def tones(h, s):
    right = n = 0
    with torch.inference_mode():
        for i in range(len(s.n)):
            X, _ = s.batch([i], h.a, h.b); a, b = T.tone_check(h(X)[0].log_softmax(-1).numpy(), s.y[i]); right += a; n += b
    return dict(right=right, n=n, pct=round(100 * right / max(1, n), 1))


class Full(nn.Module):
    def __init__(self, net, head): super().__init__(); self.net, self.head = net, head

    def forward(self, input_values):
        n = (input_values.shape[1] - 400) // 320 + 1
        return self.head(self.net(F.pad(input_values[:, None], (440, 1000), mode='replicate')[:, 0])[:, :n])


def export(net, head, w, weights, out):
    """One ONNX file with the interface of v2. The pack's own 4-bit codes go in as they are (blocks of 64)."""
    import onnx, onnxruntime as ort
    from onnx import numpy_helper as nh
    from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
    os.makedirs(out, exist_ok=True); fp = f"{C['tmp']}/full.onnx"; m = Full(net, head).eval()
    with torch.inference_mode():
        torch.onnx.export(m, (torch.randn(1, 48000),), fp, dynamo=False, opset_version=17, input_names=['input_values'], output_names=['logits'],
                          dynamic_axes={'input_values': {1: 'samples'}, 'logits': {1: 'frames'}})
    g = onnx.load(fp); own = {}
    for k in weights: own[hashlib.sha1(np.ascontiguousarray(w[k]).astype('<f4').tobytes()).hexdigest()] = k
    hit = {}
    for i in g.graph.initializer:
        a = nh.to_array(i)
        if a.ndim == 2: hit[i.name] = own.get(hashlib.sha1(np.ascontiguousarray(a.T).astype('<f4').tobytes()).hexdigest())
    skip = [n.name for n in g.graph.node if n.op_type == 'MatMul' and not any(hit.get(i) for i in n.input)]  # the head stays in full precision
    q = MatMulNBitsQuantizer(g, block_size=64, is_symmetric=True, accuracy_level=0, nodes_to_exclude=skip); q.process(); g = q.model.model
    ini = {i.name: i for i in g.graph.initializer}; n = 0
    for node in g.graph.node:
        if node.op_type != 'MatMulNBits': continue
        k = next((v for name, v in hit.items() if v and node.input[1].startswith(name)), None)
        if not k: continue
        codes, scale = weights[k]; c = (codes + 8).astype(np.uint8).reshape(len(codes), -1, 32, 2)
        ini[node.input[1]].CopyFrom(nh.from_array(c[..., 0] | c[..., 1] << 4, node.input[1]))
        s = ini[node.input[2]]; s.CopyFrom(nh.from_array(scale.astype(np.float32).reshape(nh.to_array(s).shape), node.input[2])); n += 1
    onnx.save(g, f'{out}/model_q4.onnx'); json.dump(T.ID, open(f'{out}/vocab.json', 'w'), ensure_ascii=False)
    s = ort.InferenceSession(f'{out}/model_q4.onnx', providers=['CPUExecutionProvider'])
    return s, n, os.path.getsize(f'{out}/model_q4.onnx') / 1e6


def main():
    p = os.environ.get('TZF') or f"{C['tmp']}/zh.tzf.gz"
    if not os.path.exists(p): urllib.request.urlretrieve(MODEL, p)
    log('TinyASR zh pack sha256', hashlib.sha256(open(p, 'rb').read()).hexdigest())
    cfg, _, w, _, codes = tzf.read(p); net = Features(Z.Encoder(cfg, w)).eval()
    log(f'encoder parameters {sum(x.numel() for x in net.parameters()) / 1e6:.1f} M')
    train, val = corpus_rows(); tr, va = Store('train', train, net), Store('val', val, net); del train, val
    k = np.sort(np.random.default_rng(0).choice(len(tr.f), min(50000, len(tr.f)), replace=False)); z = torch.from_numpy(np.asarray(tr.f[k], np.float32))
    mean, std = z.mean(0), z.std(0).clamp_min(1e-4)
    fl = {s: Store(f'fleurs-{s}', fleurs(s), net) for s in ('dev', 'test')}
    res, best = {}, None
    for spec in C['heads']:
        h, r = train_head(spec, tr, va, mean, std); r['fleurs'] = {s: tones(h, f) for s, f in fl.items()}; res[spec] = r
        torch.save(h.state_dict(), f"{C['out']}/{spec.replace(':', '-')}.pt"); json.dump(res, open(f"{C['out']}/probe.json", 'w'), indent=1)
        log(spec, json.dumps(r))
        if '+mel' not in spec and (best is None or r['fleurs']['dev']['pct'] > best[1]): best = (h, r['fleurs']['dev']['pct'], spec)
    for s, f in fl.items():                                # what the l2 scripts read
        d = f"{C['out']}/fleurs-{s}"; os.makedirs(d, exist_ok=True)
        with torch.inference_mode():
            for i, key in enumerate(f.key):
                np.save(f'{d}/{key[:-4]}.npy', best[0](f.batch([i])[0])[0].log_softmax(-1).numpy().astype(np.float16)); json.dump({'text': f.y[i]}, open(f'{d}/{key[:-4]}.json', 'w'), ensure_ascii=False)
    sess, n, mb = export(net, best[0], w, codes, f"{C['out']}/model"); full, worst = Full(net, best[0]).eval(), 0
    for k in (9000, 12345, 31999, 48160, 100001):
        x = pad_norm(np.random.default_rng(k).standard_normal(k).astype(np.float32))[None]
        with torch.inference_mode(): a = full(torch.from_numpy(x)).numpy()
        worst = max(worst, np.linalg.norm(a - sess.run(None, {'input_values': x})[0]) / np.linalg.norm(a))
    log(f'exported {best[2]}: {mb:.1f} MB, {n} of {len(codes)} 4-bit matrices as in the pack, difference from PyTorch at most {worst:.4f}')
    log('PROBE DONE')


if __name__ == '__main__': main()
