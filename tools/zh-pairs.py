# Mandarin minimal pairs on native speech (an/ang, en/eng, in/ing, j/zh, q/ch, x/sh ...). Run from the work area with lpq_zh/, lpp_zh/ and root/zhm/vocab.json.
# Minimal-pair check for Mandarin: does P(counterpart)/(P(target)+P(counterpart)) separate natives of each?
import sys, glob, json, re, random
import numpy as np
from collections import defaultdict
sys.argv = ['x', 'root/zhm/vocab.json', 'lpq_zh', '/tmp/c.json']
src = open('/home/claude/kowairo/tools/phoneme-calibrate-zh.py').read().split("# Tone recognition on held-out")[0]
src = src.replace("glob.glob(f'{sys.argv[2]}/*.npy')", "glob.glob('lpq_zh/*.npy') + glob.glob('lpp_zh/*.npy')")
exec(src)
PAIRS = [('an','ang'),('en','eng'),('in','ing'),('j','zh'),('q','ch'),('x','sh'),('j','z'),('q','c'),('x','s')]
def ids_of(sym, kind):
    return list(final_ids(sym).values()) if kind == 'f' else [vocab[sym]]
def tokens(part):
    for f, sylls in part:
        P = np.exp(np.load(f).astype(np.float32)); sets, meta = [], []
        for i, fin, tone in sylls:
            if i: sets.append(np.array([vocab[i]])); meta.append((i, 'i', len(sets)-1))
            sets.append(np.array(sorted(final_ids(fin).values()))); meta.append((fin, 'f', len(sets)-1))
        sp = align(P, sets)
        if not sp: continue
        yield P, sp, meta
def collect(part):
    tok = defaultdict(list)  # (sym) -> list of mean-prob vectors
    for P, sp, meta in tokens(part):
        for sym, kind, k in meta:
            a, b = sp[k]; tok[(sym, kind)].append(P[a:b].mean(0))
    return tok
call, ctest = collect(cal), collect(test)
def d_of(m, tgt, cp, kind):
    pa = sum(m[i] for i in ids_of(tgt, kind)); pb = sum(m[i] for i in ids_of(cp, kind)); return pb / (pa + pb + 1e-9)
print('pair (target<-counterpart): natives n | tau | native flagged | counterpart caught | old rule caught')
for A, B in PAIRS:
    for tgt, cp in ((A, B), (B, A)):
        kind = 'f' if tgt in ('an','ang','en','eng','in','ing') else 'i'
        cal_nat = [d_of(m, tgt, cp, kind) for m in call.get((tgt, kind), [])]
        te_nat = [d_of(m, tgt, cp, kind) for m in ctest.get((tgt, kind), [])]
        te_cp = [d_of(m, tgt, cp, kind) for m in ctest.get((cp, kind), [])]
        if len(cal_nat) < 15 or len(te_cp) < 8: print(f'{tgt}<-{cp}: too few tokens ({len(cal_nat)},{len(te_cp)})'); continue
        tau = max(0.5, float(np.percentile(cal_nat, 95)))
        # old rule: target prob below its global per-symbol threshold (5th pct of native prob)
        thr = float(np.clip(np.percentile([sum(m[i] for i in ids_of(tgt, kind)) for m in call[(tgt, kind)]], 5), 0.05, 0.5))
        old = np.mean([sum(m[i] for i in ids_of(tgt, kind)) < thr for m in ctest[(cp, kind)]])
        print(f'{tgt}<-{cp}: n={len(cal_nat)}/{len(te_cp)} tau={tau:.2f} native flagged {np.mean(np.array(te_nat) > tau):.0%} caught {np.mean(np.array(te_cp) > tau):.0%} old {old:.0%}')
