# Where does a fine-tuning step of the TinyASR encoder spend its time on this GPU? Made-up audio, real weights.
import sys, time, threading, random, math, os, urllib.request
sys.path[:0] = ['/tmp/kowairo/tools/zh-train/tinyasr']
import numpy as np, torch, torch.nn.functional as F
from torch.nn.utils import parametrize
import model as M, tzf, zipformer as Z
dev = 'cuda'; pack = '/tmp/zh.tzf.gz'
if not os.path.exists(pack): urllib.request.urlretrieve(M.MODEL, pack)
cfg, _, w, _, _ = tzf.read(pack); V = 200
print(torch.__version__, torch.cuda.get_device_name(0), torch.cuda.device_count(), 'GPUs', os.cpu_count(), 'CPUs', flush=True)

def make(q):
    m = M.Full(M.Features(Z.Encoder(cfg, w)), M.Head('conv', 'all', torch.zeros(2144), torch.ones(2144), V))
    return (M.four_bit(m) if q else m).to(dev).train()

def batch(sec, r):
    n = r.uniform(2, 9); k = max(1, int(sec / n)); S = [int((n + .4 - r.random() * .05 * n) * 16000) for _ in range(k)]
    x = torch.randn(k, max(S)) * .5; l = torch.tensor(S); f = M.frames(l)
    y = [max(1, int(s / 16000 * 5)) for s in S]
    return sum(S) / 16000 - .4 * k, x.pin_memory(), l, f, torch.randint(1, V, (sum(y),)), torch.tensor(y)

def step(m, opt, sc, bs, cached):
    import contextlib
    with (parametrize.cached() if cached else contextlib.nullcontext()):
        for _, x, l, f, y, yl in bs:
            with torch.autocast(dev): s = m(x.to(dev, non_blocking=True), l.to(dev)).float()
            lp = s.log_softmax(-1); t = torch.zeros_like(lp).softmax(-1)
            loss = F.ctc_loss(lp.transpose(0, 1), y.to(dev), f.to(dev), yl.to(dev), zero_infinity=True) + F.kl_div(lp, t, reduction='batchmean') / lp.shape[1]
            loss.item(); sc.scale(loss / len(bs)).backward()
    sc.unscale_(opt); torch.nn.utils.clip_grad_norm_(m.parameters(), 5.0); sc.step(opt); sc.update(); opt.zero_grad(set_to_none=True)

def run(name, q=True, sec=100, per=3, cached=False, busy=False, comp=False, N=20, prof=False, dp=False):
    try:
        torch.cuda.empty_cache(); torch.cuda.reset_peak_memory_stats(); r = random.Random(0)
        m = make(q)
        if comp:
            for s in m.net.enc.stacks:
                for l in s.layers: l.compile(dynamic=True)
        if dp: m = torch.nn.DataParallel(m)
        opt = torch.optim.AdamW(m.parameters(), lr=1e-6); sc = torch.amp.GradScaler()
        data = [[batch(sec, r) for _ in range(per)] for _ in range(N)]; stop = []
        def load():
            while not stop: np.random.default_rng().standard_normal(80000).astype(np.float32)
        th = [threading.Thread(target=load) for _ in range(3 if busy else 0)]; [t.start() for t in th]
        t0 = time.time(); warm = 6 if not comp else 20
        for i, b in enumerate(data):
            if i == warm: torch.cuda.synchronize(); w0 = time.time() - t0; t0 = time.time()
            step(m, opt, sc, b, cached)
        torch.cuda.synchronize(); dt = time.time() - t0; a = sum(b[0] for d in data[warm:] for b in d)
        stop.append(1); [t.join() for t in th]
        print(f'{name:44s} {a / dt:6.0f} s/s  {dt / (N - warm) * 1000:6.0f} ms/step  warm {w0:.0f}s  peak {torch.cuda.max_memory_allocated() / 1e9:.1f} GB', flush=True)
        if prof:
            from torch.profiler import profile, ProfilerActivity as A
            with profile(activities=[A.CPU, A.CUDA]) as p:
                t0 = time.time()
                for b in data[-3:]: step(m, opt, sc, b, cached)
                torch.cuda.synchronize(); dt = time.time() - t0
            k = p.key_averages(); g = sum(e.self_device_time_total for e in k) / 1e6
            print(f'  profiled: wall {dt:.2f} s, GPU busy {g:.2f} s ({100 * g / dt:.0f}%)')
            print(k.table(sort_by='self_device_time_total', row_limit=14, max_name_column_width=60)); print(k.table(sort_by='self_cpu_time_total', row_limit=10, max_name_column_width=60), flush=True)
    except Exception as e: print(name, 'FAILED', type(e).__name__, str(e)[:300], flush=True)
    finally: m = opt = None

run('250 s x 1', sec=250, per=1)
run('250 s x 1, 3 loader threads', sec=250, per=1, busy=True)
run('500 s x 1, both GPUs (DataParallel)', sec=500, per=1, dp=True)
run('250 s x 1, compiled layers', sec=250, per=1, comp=True, N=35)
run('150 s x 2, rounding once', sec=150, per=2, cached=True)
run('100 s x 3, rounding once', cached=True)
run('100 s x 3, no rounding', q=False)
run('400 s x 1', sec=400, per=1)
run('250 s x 1 profiled', sec=250, per=1, prof=True)
print('SPEED DONE')
