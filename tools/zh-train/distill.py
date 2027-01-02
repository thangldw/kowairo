# Distils Kowairo's Mandarin phoneme model (train.py's wav2vec2-large CTC, about 315M parameters) into
# a small Conformer CTC student, about 12M parameters with the default settings. The student keeps the
# teacher's interface: the same tokens (vocab.json), raw 16 kHz audio in (`input_values`, normalised
# and padded as the app does), `logits` out at one frame per 20 ms. So the app only swaps the model
# file and its thresholds, as for any retrained model.
#
#   Teacher  train.py's output: `kowairo-zh/hf/` from an attached kowairo-zh-train notebook, else the
#            published model (CFG teacher, a Hugging Face repo id)
#   Loss     (1 - kd) * CTC on the corpus labels + kd * KL(teacher || student) per frame, temperature T.
#            The teacher runs once over the corpus, at each augmentation speed and on every GPU, and its
#            TOP best logits per frame are kept in temporary space, so an epoch costs only the student's
#            pass. The teacher hears clean audio; the student hears it with gain and noise
#   Student  fixed log-mel front end (25 ms window, 20 ms hop, so frames line up with wav2vec2's),
#            then a Conformer encoder; trained from scratch, resumed across Kaggle sessions like train.py
#   Output   OUT/model_q4.onnx, OUT/vocab.json, OUT/ckpt.pt, OUT/student.pt, OUT/metrics.json,
#            OUT/eval-fleurs*.zip (the same evaluation as train.py, for compare.py)
#
# Data, labels, export and the FLEURS evaluation come from train.py (same folder), unchanged.
#
# With CFG student 'tinyasr' the student is instead TinyASR's Mandarin encoder (tinyasr/model.py, 57M
# parameters) with the head that tinyasr/probe.py trained on it (its output attached), all of it trained.
import gc, glob, json, math, os, queue, random, re, sys, threading, time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else '.')
import train as T  # reads the same CFG environment variable; the keys below are this script's

D = dict(
    teacher='thangldw/wav2vec2-large-zh-pinyin-tone-ctc',
    d_model=256, heads=4, ff=1024, layers=8, kernel=15, n_mels=80, dropout=0.1,
    kd=0.7, temp=2.0,              # weight of the teacher's soft labels, and their temperature
    lr=1e-3, warmup=2000, epochs=0, weight_decay=0.01,  # epochs 0: as many as fit in this session, at most 30
    student='conformer', encoder_lr=1e-4,  # 'tinyasr': lr is its head's, encoder_lr the pretrained encoder's
    one_speed=False,               # each utterance keeps one speed for the whole run: a third of the teacher's work
    gate_epoch=0, gate=0.0,        # stop after this many epochs if tones right on FLEURS dev are under `gate` %
    run='s1',
)
D.update({k: v for k, v in json.loads(os.environ.get('CFG', '{}')).items() if k in D})
CFG = T.CFG
CFG.update(D)
if 'out' not in json.loads(os.environ.get('CFG', '{}')) and 'OUT' not in os.environ:
    CFG['out'] = '/kaggle/working/kowairo-zh-small'
log, SR = T.log, T.SR
SPEEDS = ((1, 1), (10, 9), (10, 11))  # train.py's speed augmentation, as resample_poly(x, down, up)
TOP = 16  # teacher logits kept per frame; the rest share one value that keeps their total probability
HOP, WIN = 320, 400  # wav2vec2's feature encoder: 400-sample receptive field, 320-sample stride


def frames(n):
    """Frames wav2vec2's feature encoder gives for n samples; the student's front end gives the same."""
    for k, s in ((10, 5), (3, 2), (3, 2), (3, 2), (3, 2), (2, 2), (2, 2)):
        n = (n - k) // s + 1
    return n


def at_speed(x, v):
    from scipy.signal import resample_poly
    return x if v == 0 else resample_poly(x, SPEEDS[v][1], SPEEDS[v][0]).astype(np.float32)


def pad_norm(x):  # as the app pads and normalises
    x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)])
    return (x - x.mean()) / (x.std() + 1e-7)


def pack(tl, t):
    """(frames, vocab) logits -> the TOP best, their tokens, and one logit for all the others at temperature t."""
    import torch
    tl = tl.float(); top, idx = tl.topk(TOP, -1)
    rest = tl.scatter(-1, idx, float('-inf'))
    return top, idx, t * (torch.logsumexp(rest / t, -1) - math.log(tl.shape[-1] - TOP))


def unpack(top, idx, rest, n_vocab):
    return rest.float()[..., None].repeat(1, 1, n_vocab).scatter_(-1, idx.long(), top.float())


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


def build_tinyasr():
    import urllib.request, torch
    sys.path.insert(0, f'{os.path.dirname(os.path.abspath(__file__))}/tinyasr')
    import model as M, tzf, zipformer as Z
    head = os.environ.get('HEAD') or sorted(glob.glob('/kaggle/input/**/probe/conv-all.pt', recursive=True))[-1]
    pack = os.environ.get('TZF') or f"{CFG['tmp']}/zh.tzf.gz"
    if not os.path.exists(pack): urllib.request.urlretrieve(M.MODEL, pack)
    cfg, _, w, _, _ = tzf.read(pack); st = torch.load(head, map_location='cpu', weights_only=True)
    h = M.Head('conv', 'all', torch.zeros(2144), torch.ones(2144), len(T.VOCAB)); h.load_state_dict(st)
    log('student: TinyASR zh encoder with the head', head)
    return M.four_bit(M.Full(M.Features(Z.Encoder(cfg, w)), h))  # trained as it will be exported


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
    if CFG['limit']: train = train[:CFG['limit']]  # for a dry run
    log(f'train {len(train)} utterances ({sum(r[2] for r in train) / SR / 3600:.1f} h), validation {len(val)}')

    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    tdev = 'cuda:1' if dev == 'cuda' and torch.cuda.device_count() > 1 else dev  # T4 x2: both run the teacher first
    teacher = load_teacher(tdev)
    tiny = CFG['student'] == 'tinyasr'
    student = (build_tinyasr() if tiny else build_student(len(T.VOCAB))).to(dev)
    log(f"student {sum(p.numel() for p in student.parameters()) / 1e6:.1f}M parameters"
        + ('' if tiny else f" (d_model {CFG['d_model']}, {CFG['layers']} layers)"))
    # its many small operations leave a GPU waiting for the CPU, so it takes big batches, shared by both GPUs
    net = torch.nn.DataParallel(student) if tiny and dev == 'cuda' else student
    opt = torch.optim.AdamW([{'params': student.head.parameters()}, {'params': student.net.parameters(), 'lr': CFG['encoder_lr']}] if tiny
                            else student.parameters(), lr=CFG['lr'], weight_decay=CFG['weight_decay'])

    def batches(ep):
        r = random.Random(ep); order = sorted(train, key=lambda x: x[2] + r.random() * SR)
        out, cur = [], []
        for u in order:
            if cur and (len(cur) + 1) * max(u[2], max(x[2] for x in cur)) / SR > CFG['forward_sec']: out.append(cur); cur = []
            cur.append(u)
        if cur: out.append(cur)
        r.shuffle(out); return out

    per_epoch, acc = 0, 0.0  # optimiser steps: batches are whole, so a step holds more audio than step_sec
    for b in batches(0):
        acc += sum(u[2] for u in b) / SR
        if acc >= CFG['step_sec']: per_epoch += 1; acc = 0.0
    per_epoch = max(1, per_epoch); step_sec = sum(r[2] for r in train) / SR / per_epoch
    total = per_epoch * CFG['epochs'] or math.inf  # inf until the speed is known; the learning rate then stays at its peak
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
            if not CFG['epochs']: total = st['total']
            log(f'resumed from {ck}: step {step}/{total}, epoch {epoch}')
        else:
            log(f"warm start from {ck} (run {st.get('run')}): new run {CFG['run']}, {total} steps")
        del st; gc.collect()
    scaler = torch.amp.GradScaler(enabled=dev == 'cuda')

    def audio(u): return pcm[u[1]:u[1] + u[2]].astype(np.float32) / 32768

    def augment(x, r):  # as train.py, after the speed change: gain, broadband noise
        x = x * 10 ** (r.uniform(-6, 6) / 20)
        if r.random() < 0.5:
            p = float(np.mean(x ** 2)) + 1e-9
            x = x + np.random.default_rng(r.randrange(1 << 30)).standard_normal(len(x)).astype(np.float32) * math.sqrt(p / 10 ** (r.uniform(10, 30) / 10))
        return x

    def stack(xs):
        X = np.zeros((len(xs), max(len(x) for x in xs)), np.float32); M = np.zeros(X.shape, np.int64)
        for i, x in enumerate(xs): X[i, :len(x)] = x; M[i, :len(x)] = 1
        return torch.from_numpy(X), torch.from_numpy(M)

    def teach(X, M, model=teacher):
        d = next(model.parameters()).device; X = X.to(d)
        with torch.no_grad(), torch.autocast(dev, enabled=dev == 'cuda'):
            return model(X.half() if dev == 'cuda' else X, attention_mask=M.to(d)).logits

    def pick(r): return r.choice((1, 2)) if r.random() < 0.5 else 0  # a speed, as in train.py
    def speeds(u): return (pick(random.Random(u[1])),) if CFG['one_speed'] else range(len(SPEEDS))

    row, off, n_frames = {u[1]: i for i, u in enumerate(train)}, np.zeros((len(train), len(SPEEDS) + 1), np.int64), 0
    for i, u in enumerate(train):
        for v, (up, down) in enumerate(SPEEDS):
            off[i, v] = n_frames
            if v in speeds(u): n_frames += frames(-(-u[2] * down // up) + 6400)
        off[i, -1] = n_frames
    kept = [np.memmap(f"{CFG['tmp']}/teacher.{k}", dtype=t, mode='w+', shape=(n_frames, *d))
            for k, t, d in (('top', np.float16, (TOP,)), ('idx', np.uint16, (TOP,)), ('rest', np.float16, ()))]

    def run_teacher():
        jobs, cur = queue.Queue(), []
        length = lambda j: j[0][2] * SPEEDS[j[1]][1] / SPEEDS[j[1]][0]
        for u, v in sorted(((u, v) for u in train for v in speeds(u)), key=length, reverse=True):
            if cur and (len(cur) + 1) * length(cur[0]) / SR > min(100, CFG['forward_sec']): jobs.put(cur); cur = []
            cur.append((u, v))
        if cur: jobs.put(cur)
        total_jobs, errors = jobs.qsize(), []
        def work(model, lock):
            try:
                while not errors:
                    job = jobs.get_nowait()
                    X, M = stack([pad_norm(at_speed(audio(u), v)) for u, v in job])
                    with lock:
                        tl = teach(X, M, model)
                        packed = [y.cpu().numpy() for y in pack(tl, CFG['temp'])]
                    if job[0] == first:  # what keeping only the best logits costs, against the loss's own size
                        full, back = (y.float().cpu() / CFG['temp'] for y in (tl[:1], unpack(*map(torch.from_numpy, packed), tl.shape[-1])[:1]))
                        log('teacher: KL lost by keeping the best %d logits: %.5f' % (TOP, F.kl_div(back.log_softmax(-1), full.softmax(-1), reduction='sum') / full.shape[1]))
                    for k, (u, v) in enumerate(job):
                        o, e = off[row[u[1]], v], off[row[u[1]], v + 1]
                        for y, m in zip(packed, kept): m[o:e] = y[k, :e - o]
                    done_jobs = total_jobs - jobs.qsize()
                    if done_jobs % 500 == 0: log(f'teacher: batch {done_jobs}/{total_jobs}')
            except queue.Empty: pass
            except Exception as e: errors.append(e)
        first = jobs.queue[0][0]
        models = [teacher] + [load_teacher(d) for d in ([dev] if tdev != dev else [])]
        threads = [threading.Thread(target=work, args=(m, l)) for m, l in ((m, threading.Lock()) for m in models) for _ in range(2)]
        t0 = time.time()
        for t in threads: t.start()
        for t in threads: t.join()
        del models[1:]
        if errors: raise errors[0]
        hours = sum(u[2] * SPEEDS[v][1] / SPEEDS[v][0] for u in train for v in speeds(u)) / SR / 3600
        log(f'teacher done: {hours:.1f} h of audio at {hours * 3600 / (time.time() - t0):.0f} s of audio/s')

    def collate(us, seed):
        r = random.Random(seed)
        vs = [speeds(u)[0] if CFG['one_speed'] else pick(r) for u in us]
        xs = [pad_norm(augment(at_speed(audio(u), v), r)) for u, v in zip(us, vs)]; X, _ = stack(xs)
        if tiny:  # its front end goes on with a clip's last sample, as after a clip alone
            for x, y in zip(X, xs): x[len(y):] = float(y[-1])
        spans = [(off[row[u[1]], v], off[row[u[1]], v + 1]) for u, v in zip(us, vs)]
        lens = [int(e - o) for o, e in spans]
        soft = [np.zeros((len(us), max(lens), *m.shape[1:]), m.dtype) for m in kept]
        for y, m in zip(soft, kept):
            for i, (o, e) in enumerate(spans): y[i, :e - o] = m[o:e]
        ys = [torch.tensor(u[3]) for u in us]
        return X, torch.tensor(lens), torch.cat(ys), torch.tensor([len(y) for y in ys]), [torch.from_numpy(y) for y in soft], torch.tensor([len(x) for x in xs])

    def losses(X, lens, Y, ylens, soft, samples):
        X, lens, Y, ylens = X.to(dev), lens.to(dev), Y.to(dev), ylens.to(dev)
        with torch.autocast(dev, enabled=dev == 'cuda'):
            sl = net(X, samples.to(dev) if tiny else lens).float()
        tl = unpack(*(y.to(dev) for y in soft), sl.shape[-1]); n = sl.shape[1]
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
                X, M = stack([pad_norm(audio(u))])
                sl = student(X.to(dev))[0]; tl = teach(X, M)[0].to(dev)
                n = min(len(sl), len(tl)); agree += int((sl[:n].argmax(-1) == tl[:n].argmax(-1)).sum()); nf += n
                p = sl.argmax(-1).tolist(); hyp = [a for k, a in enumerate(p) if a != 0 and (k == 0 or a != p[k - 1])]
                err += T.edit(hyp, u[3]); tot += len(u[3])
        student.train()
        return err / max(1, tot), agree / max(1, nf)

    def fleurs_run(x):
        with torch.no_grad(): return student(torch.from_numpy(x).to(dev)).float().cpu().numpy()

    def save():
        p = f"{CFG['out']}/ckpt.pt"
        torch.save({'model': student.state_dict(), 'opt': opt.state_dict(), 'sched': sched.state_dict(), 'step': step,
                    'epoch': epoch, 'pos': pos, 'total': total, 'run': CFG['run']}, p + '.tmp')
        os.replace(p + '.tmp', p)

    budget = CFG['budget_hours'] * 3600 - 2400
    if step < total: run_teacher()
    student.train(); acc, t_last, sec_done, bad = 0.0, time.time(), 0.0, 0
    done = step >= total
    pool = ThreadPoolExecutor(3)
    while not done:
        bs = batches(epoch)
        ahead = deque(pool.submit(collate, bs[k], f'{epoch}/{k}') for k in range(pos, min(pos + 8, len(bs))))
        while pos < len(bs):
            b = bs[pos]; pos += 1
            if pos + 7 < len(bs): ahead.append(pool.submit(collate, bs[pos + 7], f'{epoch}/{pos + 7}'))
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
                if total == math.inf and step >= 500:  # 0.92: validation and checkpoints take time too
                    left = budget - (time.time() - T.T0)
                    total = min(per_epoch * 30, step + int(0.92 * left * speed / step_sec))
                    log(f'{left / 3600:.1f} h left at {speed:.0f} s of audio/s: {total} steps, {total / per_epoch:.1f} epochs')
                log(f'step {step}/{total} epoch {epoch} loss {loss.item():.3f} (ctc {ctc.item():.3f}, kd {kd.item():.3f}) '
                    f'{speed:.0f} s of audio/s, about {(total - step) * step_sec / max(speed, 1e-9) / 3600:.1f} h left')
            if step in (1000, 2000) or step % 5000 == 0: log('validation token error {:.3f}, frames agreeing with teacher {:.3f}'.format(*evaluate()))
            if step % 5000 == 0: save()
            if step >= total or time.time() - T.T0 > budget or (CFG['steps'] and step >= CFG['steps']):
                done = step >= total; break
        else:
            epoch += 1; pos = 0
            if epoch <= CFG['gate_epoch']:
                student.eval(); pct = T.evaluate_fleurs('dev', fleurs_run); student.train(); t_last, sec_done = time.time(), 0.0
                if epoch == CFG['gate_epoch'] and pct < CFG['gate']:
                    log(f"STOPPED: {pct:.1f}% of tones right on FLEURS dev after {epoch} epochs, under {CFG['gate']}%"); break
            continue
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
    if tiny: sys.modules['model'].four_bit(student, False)
    T.export(_Exportable(student), accuracy_level=0 if tiny else 4)  # 8-bit activations cost TinyASR's first stack up to 28%
    fleurs = {s: T.evaluate_fleurs(s) for s in CFG['fleurs_splits']}
    json.dump({'step': step, 'total': total if total < math.inf else None, 'run': CFG['run'], 'val_token_error': round(ter, 4),
               'teacher_frame_agreement': round(agree, 4), 'fleurs_tone': fleurs,
               'params_m': round(sum(p.numel() for p in student.parameters()) / 1e6, 2),
               'onnx_mb': round(os.path.getsize(f"{CFG['out']}/model_q4.onnx") / 1e6, 1)},
              open(f"{CFG['out']}/metrics.json", 'w'))


if __name__ == '__main__':
    main()
