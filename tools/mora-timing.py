# Mora timing of native Japanese (FLEURS) from the phoneme model's alignment: how long is each
# kind of mora relative to the utterance's median mora?  usage: mora.py <vocab> <lp_dir>
import glob, json, sys, importlib.util
import numpy as np, pyopenjtalk
spec = importlib.util.spec_from_file_location('te', '/home/claude/phon/tone_eval.py')
src = open('/home/claude/phon/tone_eval.py').read(); ns = {}
exec(src[src.index('def align'):src.index('utts, skipped')], {'np': np}, ns); align = ns['align']
vocab = json.load(open(sys.argv[1])); V = 'aiueoIU'
kinds = {'normal': [], 'long': [], 'cl': [], 'N': [], 'devoiced': []}
pairs = []
for f in sorted(glob.glob(f'{sys.argv[2]}/*.npy')):
    P = np.exp(np.load(f).astype(np.float32)); text = json.load(open(f[:-4] + '.json'))['text']
    chunks = [c.split() for c in pyopenjtalk.g2p(text).split('pau')]
    phones = [p for c in chunks for p in c if p != 'sil']
    brk = set(np.cumsum([len(c) for c in chunks])[:-1].tolist())   # phoneme index after a pause
    sp = align(P, [np.array([vocab[p]]) for p in phones])
    if not sp: continue
    morae, k = [], 0
    while k < len(phones):
        p = phones[k]
        if p in ('N', 'cl'): morae.append((k, p)); k += 1
        elif p in V:
            prev = phones[k - 1].lower() if k else ''
            morae.append((k, 'long' if prev == p.lower() and k not in brk else ('devoiced' if p in 'IU' else 'normal'))); k += 1
        else: morae.append((k, 'devoiced' if k + 1 < len(phones) and phones[k + 1] in 'IU' else 'normal')); k += 2
    onset = [sp[k][0] * 0.02 for k, _ in morae]
    d = np.diff(onset); ok = [i for i in range(len(d)) if not any(b in range(morae[i][0] + 1, morae[i + 1][0] + 1) for b in brk)]
    med = np.median(d[ok])
    for i in ok:
        kinds[morae[i][1]].append(d[i] / med)
        if morae[i][1] in ('long', 'cl', 'N') and i > 0 and (i - 1) in ok: pairs.append((d[i - 1] + d[i]) / med)
for k, v in kinds.items():
    v = np.array(v); print(f'{k:9s} n={len(v):5d} median {np.median(v):.2f}  5%..95% {np.percentile(v, 5):.2f}..{np.percentile(v, 95):.2f}  share<0.5: {np.mean(v < 0.5):.1%}  >1.8: {np.mean(v > 1.8):.1%}')
p = np.array(pairs); print(f'mora + following special mora together: median {np.median(p):.2f}, 5%..95% {np.percentile(p, 5):.2f}..{np.percentile(p, 95):.2f}, share<1.4: {np.mean(p < 1.4):.1%}')
n = np.array(kinds['normal']); print(f'single normal mora >1.4 (would look like a long one): {np.mean(n > 1.4):.1%}')
