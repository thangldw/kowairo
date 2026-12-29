# Distils Kowairo's Mandarin phoneme model (train.py's wav2vec2-large CTC, about 315M parameters) into
# a small Conformer CTC student, about 12M parameters with the default settings. The student keeps the
# teacher's interface: the same tokens (vocab.json), raw 16 kHz audio in (`input_values`, normalised
# and padded as the app does), `logits` out at one frame per 20 ms. So the app only swaps the model
# file and its thresholds, as for any retrained model.
#
#   Teacher  train.py's output: `kowairo-zh/hf/` from an attached kowairo-zh-train notebook, else the
#            published model (CFG teacher, a Hugging Face repo id)
#   Loss     (1 - kd) * CTC on the corpus labels + kd * KL(teacher || student) per frame, temperature T
#   Student  fixed log-mel front end (25 ms window, 20 ms hop, so frames line up with wav2vec2's),
#            then a Conformer encoder; trained from scratch, resumed across Kaggle sessions like train.py
#   Output   OUT/model_q4.onnx, OUT/vocab.json, OUT/ckpt.pt, OUT/student.pt, OUT/metrics.json,
#            OUT/eval-fleurs*.zip (the same evaluation as train.py, for compare.py)
#
# Data, labels, export and the FLEURS evaluation come from train.py (same folder), unchanged.
import gc, glob, json, math, os, random, re, sys, time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else '.')
import train as T  # reads the same CFG environment variable; the keys below are this script's

D = dict(
    teacher='thangldw/wav2vec2-large-zh-pinyin-tone-ctc',
    d_model=256, heads=4, ff=1024, layers=8, kernel=15, n_mels=80, dropout=0.1,
    kd=0.7, temp=2.0,              # weight of the teacher's soft labels, and their temperature
    lr=1e-3, warmup=2000, epochs=30, weight_decay=0.01,
    run='s1',
)
D.update({k: v for k, v in json.loads(os.environ.get('CFG', '{}')).items() if k in D})
CFG = T.CFG
CFG.update(D)
if 'out' not in json.loads(os.environ.get('CFG', '{}')) and 'OUT' not in os.environ:
    CFG['out'] = '/kaggle/working/kowairo-zh-small'
log, SR = T.log, T.SR
HOP, WIN = 320, 400  # wav2vec2's feature encoder: 400-sample receptive field, 320-sample stride


def frames(n):
    """Frames wav2vec2's feature encoder gives for n samples; the student's front end gives the same."""
    for k, s in ((10, 5), (3, 2), (3, 2), (3, 2), (3, 2), (2, 2), (2, 2)):
        n = (n - k) // s + 1
    return n


def build_student(n_vocab):
    import torch
    from torch import nn
    import torch.nn.functional as F

    def mel_filters(n_fft, n_mels):
        hz = lambda m: 700 * (10 ** (m / 2595) - 1)
        mel = lambda f: 2595 * np.log10(1 + f / 700)
        pts = hz(np.linspace(mel(20), mel(7600), n_mels + 2))
        bins = np.fft.rfftfreq(n_fft, 1 / SR)
        fb = np.zeros((n_mels, len(bins)), np.float32)
        for m in range(n_mels):
            lo, c, hi = pts[m:m + 3]
            fb[m] = np.clip(np.minimum((bins - lo) / (c - lo), (hi - bins) / (hi - c)), 0, None)
        return fb

    class LogMel(nn.Module):
        """STFT as a fixed convolution (exports to plain ONNX ops), power, mel, log."""
        def __init__(self, n_mels):
            super().__init__()
            t = np.arange(WIN); w = np.hanning(WIN + 1)[:-1]
            f = np.arange(WIN // 2 + 1)[:, None]
            k = np.concatenate([np.cos(2 * np.pi * f * t / WIN), -np.sin(2 * np.pi * f * t / WIN)]) * w
            self.register_buffer('dft', torch.tensor(k[:, None, :], dtype=torch.float32))
            self.register_buffer('fb', torch.tensor(mel_filters(WIN, n_mels))[:, :, None])  # a conv, not a MatMul: 4-bit quantisation skips it
        def forward(self, x):  # (B, samples) -> (B, frames, n_mels)
            with torch.autocast(x.device.type, enabled=False):  # speech power passes float16's maximum (65504)
                y = F.conv1d(x.float()[:, None], self.dft, stride=HOP)
                re_, im = y.chunk(2, 1)
                return torch.log(F.conv1d(re_ ** 2 + im ** 2, self.fb) + 1e-6).transpose(1, 2)

    class FF(nn.Module):
        def __init__(s, d, f, p): super().__init__(); s.n = nn.Sequential(nn.LayerNorm(d), nn.Linear(d, f), nn.SiLU(), nn.Dropout(p), nn.Linear(f, d), nn.Dropout(p))
        def forward(s, x): return s.n(x)

    class ConvModule(nn.Module):
        def __init__(s, d, k, p):
            super().__init__()
            s.ln, s.pw1, s.dw = nn.LayerNorm(d), nn.Conv1d(d, 2 * d, 1), nn.Conv1d(d, d, k, padding=k // 2, groups=d)
            s.ln2, s.pw2, s.drop = nn.LayerNorm(d), nn.Conv1d(d, d, 1), nn.Dropout(p)
        def forward(s, x, keep):  # keep: (B, T, 1), zero on padding so it does not leak into the convolution
            y = (s.ln(x) * keep).transpose(1, 2)
            y = s.dw(F.glu(s.pw1(y), dim=1))
            y = F.silu(s.ln2(y.transpose(1, 2))).transpose(1, 2)
            return s.drop(s.pw2(y).transpose(1, 2))

    class Attention(nn.Module):
        """Self-attention written out, so the ONNX graph keeps the time axis dynamic."""
        def __init__(s, d, h, p):
            super().__init__(); s.h, s.p, s.qkv, s.out = h, p, nn.Linear(d, 3 * d), nn.Linear(d, d)
        def forward(s, x, pad):
            q, k, v = (t.reshape(x.shape[0], -1, s.h, x.shape[2] // s.h).transpose(1, 2) for t in s.qkv(x).chunk(3, -1))
            mask = None if pad is None else ~pad[:, None, None, :]
            y = F.scaled_dot_product_attention(q, k, v, attn_mask=mask, dropout_p=s.p if s.training else 0.0)
            return s.out(y.transpose(1, 2).reshape(x.shape[0], -1, x.shape[2]))

    class Block(nn.Module):
        def __init__(s, c):
            super().__init__()
            d, p = c['d_model'], c['dropout']
            s.ff1, s.ff2 = FF(d, c['ff'], p), FF(d, c['ff'], p)
            s.ln_att, s.att, s.drop = nn.LayerNorm(d), Attention(d, c['heads'], p), nn.Dropout(p)
            s.conv, s.ln = ConvModule(d, c['kernel'], p), nn.LayerNorm(d)
        def forward(s, x, keep, pad):
            x = x + 0.5 * s.ff1(x)
            x = x + s.drop(s.att(s.ln_att(x), pad))
            x = x + s.conv(x, keep)
            return s.ln(x + 0.5 * s.ff2(x))

    class Student(nn.Module):
        def __init__(s, c, n_vocab):
            super().__init__()
            d = c['d_model']
            s.mel, s.norm = LogMel(c['n_mels']), nn.LayerNorm(c['n_mels'])
            s.inp = nn.Sequential(nn.Linear(c['n_mels'], d), nn.Dropout(c['dropout']))
            s.blocks = nn.ModuleList(Block(c) for _ in range(c['layers']))
            s.head = nn.Linear(d, n_vocab)
            s.d = d
        def forward(s, input_values, lengths=None):
            x = s.inp(s.norm(s.mel(input_values)))
            n = x.shape[1]
            pos = torch.arange(n, device=x.device, dtype=torch.float32)[:, None]  # float16 would round the phases
            div = torch.exp(torch.arange(0, s.d, 2, device=x.device, dtype=torch.float32) * (-math.log(10000.0) / s.d))
            x = x + torch.stack([torch.sin(pos * div), torch.cos(pos * div)], -1).flatten(1)
            if lengths is None:
                keep, pad = torch.ones_like(x[..., :1]), None
            else:
                pad = torch.arange(n, device=x.device)[None] >= lengths[:, None]
                keep = (~pad)[..., None].to(x.dtype)
            for b in s.blocks: x = b(x, keep, pad)
            return s.head(x)

    return Student(CFG, n_vocab)


class _Exportable:
    """Gives the student the two things train.export() uses: .config.layerdrop and .logits."""
    def __new__(cls, student):
        import torch
        from types import SimpleNamespace
        class M(torch.nn.Module):
            def __init__(s):
                super().__init__(); s.student = student; s.config = SimpleNamespace(layerdrop=0.0)
            def forward(s, input_values): return SimpleNamespace(logits=s.student(input_values))
        return M().eval()


def load_teacher(dev):
    import torch
    from transformers import Wav2Vec2ForCTC
    local = sorted(glob.glob('/kaggle/input/**/kowairo-zh/hf/config.json', recursive=True))
    src = os.path.dirname(local[-1]) if local else CFG['teacher']
    t = Wav2Vec2ForCTC.from_pretrained(src)
    if t.config.vocab_size != len(T.VOCAB):
        raise RuntimeError(f'teacher has {t.config.vocab_size} tokens, the app has {len(T.VOCAB)}')
    log('teacher', src, f'{sum(p.numel() for p in t.parameters()) / 1e6:.0f}M parameters')
    t.config.layerdrop = 0.0
    return t.to(dev).eval().half() if dev.startswith('cuda') else t.to(dev).eval()


def main():
    import torch
    import torch.nn.functional as F
    os.makedirs(CFG['out'], exist_ok=True)
    json.dump({t: i for i, t in enumerate(T.VOCAB)}, open(f"{CFG['out']}/vocab.json", 'w'), ensure_ascii=False)
    index, pcm_path = T.prepare()
    pcm = np.memmap(pcm_path, dtype=np.int16, mode='r')
    rng = random.Random(0)  # the same held-out speakers as train.py
    spk = lambda r: r[0].rsplit('/', 1)[0] + '/' + re.split(r'[_W]', r[0].split('/')[-1])[0][:7]
    keys = sorted({spk(r) for r in index})
    held = set(rng.sample(keys, max(1, len(keys) // 100))) if len(keys) > 1 else set()
    train = [r for r in index if spk(r) not in held]
    val = [r for r in index if spk(r) in held][:300] or index[:20]
    log(f'train {len(train)} utterances ({sum(r[2] for r in train) / SR / 3600:.1f} h), validation {len(val)}')

    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    tdev = 'cuda:1' if dev == 'cuda' and torch.cuda.device_count() > 1 else dev  # T4 x2: the teacher has its own GPU
    teacher = load_teacher(tdev)
    student = build_student(len(T.VOCAB)).to(dev)
    log(f"student {sum(p.numel() for p in student.parameters()) / 1e6:.1f}M parameters "
        f"(d_model {CFG['d_model']}, {CFG['layers']} layers)")
    opt = torch.optim.AdamW(student.parameters(), lr=CFG['lr'], weight_decay=CFG['weight_decay'])
    per_epoch = max(1, int(sum(r[2] for r in train) / SR / CFG['step_sec']))
    total = per_epoch * CFG['epochs']
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / CFG['warmup']) * max(0.02, 0.5 * (1 + math.cos(math.pi * min(1, s / total)))))
    step, epoch, pos = 0, 0, 0
    ck = None
    for p in sorted(glob.glob(f"/kaggle/input/**/{os.path.basename(CFG['out'])}/ckpt.pt", recursive=True)) + [f"{CFG['out']}/ckpt.pt"]:
        if os.path.exists(p): ck = p
    if ck:
        st = torch.load(ck, map_location='cpu', weights_only=True)
        student.load_state_dict(st['model'])
        if st.get('run') == CFG['run']:
            opt.load_state_dict(st['opt']); sched.load_state_dict(st['sched'])
            step, epoch, pos = st['step'], st['epoch'], st['pos']
            log(f'resumed from {ck}: step {step}/{total}, epoch {epoch}')
        else:
            log(f"warm start from {ck} (run {st.get('run')}): new run {CFG['run']}, {total} steps")
        del st; gc.collect()
    scaler = torch.amp.GradScaler(enabled=dev == 'cuda')

    def batches(ep):
        r = random.Random(ep); order = sorted(train, key=lambda x: x[2] + r.random() * SR)
        out, cur = [], []
        for u in order:
            if cur and (len(cur) + 1) * max(u[2], max(x[2] for x in cur)) / SR > CFG['forward_sec']: out.append(cur); cur = []
            cur.append(u)
        if cur: out.append(cur)
        r.shuffle(out); return out

    def augment(x, r):  # as train.py: speed, gain, broadband noise
        if r.random() < 0.5:
            from scipy.signal import resample_poly
            up, down = r.choice([(10, 9), (10, 11)]); x = resample_poly(x, down, up).astype(np.float32)
        x = x * 10 ** (r.uniform(-6, 6) / 20)
        if r.random() < 0.5:
            p = float(np.mean(x ** 2)) + 1e-9
            x = x + np.random.default_rng(r.randrange(1 << 30)).standard_normal(len(x)).astype(np.float32) * math.sqrt(p / 10 ** (r.uniform(10, 30) / 10))
        return x

    def collate(us, r=None):
        xs = []
        for u in us:
            x = pcm[u[1]:u[1] + u[2]].astype(np.float32) / 32768
            if r: x = augment(x, r)
            x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)])  # as the app pads
            xs.append((x - x.mean()) / (x.std() + 1e-7))  # as the app normalises
        n = max(len(x) for x in xs)
        X = np.zeros((len(xs), n), np.float32); M = np.zeros((len(xs), n), np.int64)
        for i, x in enumerate(xs): X[i, :len(x)] = x; M[i, :len(x)] = 1
        lens = torch.tensor([frames(len(x)) for x in xs])
        ys = [torch.tensor(u[3]) for u in us]
        return torch.from_numpy(X), torch.from_numpy(M), lens, torch.cat(ys), torch.tensor([len(y) for y in ys])

    def teach(X, M):
        X = X.to(tdev)
        with torch.no_grad(), torch.autocast(dev, enabled=dev == 'cuda'):
            return teacher(X.half() if dev == 'cuda' else X, attention_mask=M.to(tdev)).logits

    def losses(X, M, lens, Y, ylens):
        tl = teach(X, M)  # queued on its own GPU, so the student's pass below runs at the same time
        X, lens, Y, ylens = X.to(dev), lens.to(dev), Y.to(dev), ylens.to(dev)
        with torch.autocast(dev, enabled=dev == 'cuda'):
            sl = student(X, lens).float()
        tl = tl.to(dev).float()
        n = min(sl.shape[1], tl.shape[1]); sl, tl = sl[:, :n], tl[:, :n]; lens = lens.clamp(max=n)
        lp = sl.log_softmax(-1)
        ctc = F.ctc_loss(lp.transpose(0, 1), Y, lens, ylens, blank=0, reduction='mean', zero_infinity=True)
        valid = (torch.arange(n, device=sl.device)[None] < lens[:, None]).float()
        t = CFG['temp']
        kl = (F.softmax(tl / t, -1) * (F.log_softmax(tl / t, -1) - F.log_softmax(sl / t, -1))).sum(-1)
        kd = (kl * valid).sum() / valid.sum() * t * t
        return (1 - CFG['kd']) * ctc + CFG['kd'] * kd, ctc, kd

    def evaluate():
        student.eval(); err = tot = agree = nf = 0
        with torch.no_grad():
            for u in val:
                X, M, lens, Y, _ = collate([u])
                sl = student(X.to(dev))[0]; tl = teach(X, M)[0].to(dev)
                n = min(len(sl), len(tl)); agree += int((sl[:n].argmax(-1) == tl[:n].argmax(-1)).sum()); nf += n
                p = sl.argmax(-1).tolist(); hyp = [a for k, a in enumerate(p) if a != 0 and (k == 0 or a != p[k - 1])]
                err += T.edit(hyp, u[3]); tot += len(u[3])
        student.train()
        return err / max(1, tot), agree / max(1, nf)

    def save():
        p = f"{CFG['out']}/ckpt.pt"
        torch.save({'model': student.state_dict(), 'opt': opt.state_dict(), 'sched': sched.state_dict(), 'step': step,
                    'epoch': epoch, 'pos': pos, 'run': CFG['run']}, p + '.tmp')
        os.replace(p + '.tmp', p)

    budget = CFG['budget_hours'] * 3600 - 2400
    student.train(); r = random.Random(step); acc, t_last, sec_done, bad = 0.0, time.time(), 0.0, 0
    done = step >= total
    pool = ThreadPoolExecutor(1)  # one thread, so the augmentation draws stay in order
    while not done:
        bs = batches(epoch)
        ahead = deque(pool.submit(collate, b, r) for b in bs[pos:pos + 4])
        while pos < len(bs):
            b = bs[pos]; pos += 1
            if pos + 3 < len(bs): ahead.append(pool.submit(collate, bs[pos + 3], r))
            sec = sum(u[2] for u in b) / SR
            loss, ctc, kd = losses(*ahead.popleft().result())
            bad = 0 if math.isfinite(loss.item()) else bad + 1
            if bad >= 20: raise RuntimeError(f'the loss was not finite for {bad} batches in a row (step {step}, ctc {ctc.item()}, kd {kd.item()})')
            scaler.scale(loss * (sec / CFG['step_sec'])).backward()
            acc += sec; sec_done += sec
            if acc < CFG['step_sec']: continue
            acc = 0.0
            scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(student.parameters(), 5.0)
            scaler.step(opt); scaler.update(); opt.zero_grad(set_to_none=True); sched.step(); step += 1
            if step % 100 == 0:
                speed = sec_done / (time.time() - t_last); sec_done, t_last = 0.0, time.time()
                log(f'step {step}/{total} epoch {epoch} loss {loss.item():.3f} (ctc {ctc.item():.3f}, kd {kd.item():.3f}) '
                    f'{speed:.0f} s of audio/s, about {(total - step) * CFG["step_sec"] / max(speed, 1e-9) / 3600:.1f} h left')
            if step % 1000 == 0: log('validation token error {:.3f}, frames agreeing with teacher {:.3f}'.format(*evaluate()))
            if step % 5000 == 0: save()
            if step >= total or time.time() - T.T0 > budget or (CFG['steps'] and step >= CFG['steps']):
                done = step >= total; break
        else:
            epoch += 1; pos = 0; continue
        break
    ter, agree = evaluate()
    log(f'validation token error {ter:.3f}, frames agreeing with teacher {agree:.3f}')
    save()
    cfg_keys = ('d_model', 'heads', 'ff', 'layers', 'kernel', 'n_mels', 'dropout')
    torch.save({'config': {k: CFG[k] for k in cfg_keys}, 'model': student.state_dict()}, f"{CFG['out']}/student.pt")
    log('checkpoint saved', 'TRAINING DONE' if step >= total else f'(step {step}/{total}: run the next session)')
    del teacher, opt; gc.collect()
    if dev == 'cuda': torch.cuda.empty_cache()
    student = student.float().cpu().eval()
    T.export(_Exportable(student))
    fleurs = {s: T.evaluate_fleurs(s) for s in CFG['fleurs_splits']}
    json.dump({'step': step, 'total': total, 'run': CFG['run'], 'val_token_error': round(ter, 4),
               'teacher_frame_agreement': round(agree, 4), 'fleurs_tone': fleurs,
               'params_m': round(sum(p.numel() for p in student.parameters()) / 1e6, 2),
               'onnx_mb': round(os.path.getsize(f"{CFG['out']}/model_q4.onnx") / 1e6, 1)},
              open(f"{CFG['out']}/metrics.json", 'w'))


if __name__ == '__main__':
    main()
