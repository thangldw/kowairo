# Do CTC alignment spans carry vowel length? (They do not: AUC ~0.5.) Run from the work area that holds lp_wen/ and dl/vocab.json.
import sys, json, glob, re, random
import numpy as np
sys.argv = ['x', 'en', 'dl/vocab.json', 'lp_wen', '/tmp/o.json']
src = open('evalcal.py').read().split("utts = []")[0]
exec(src)
LONG = {'iː','uː','ɑː','ɔː','ɜː'}; SHORT = {'ɪ','ʊ','ʌ','ɛ','æ','ɒ'}
rows = []
for f in sorted(glob.glob('lp_wen/*.npy')):
    text = json.load(open(f[:-4]+'.json'))['text']
    ph = [p for p in g2p(text) if p in vocab]
    if len(ph) < 3: continue
    P = np.exp(np.load(f).astype(np.float32))
    sets = [np.array(sorted(base_set(p))) for p in ph]
    spans = align(P, sets)
    if not spans: continue
    speech = (1 - P[:,0] > 0.5)
    tot = max(1, speech.sum()); n = len(ph)
    for k,(p,(a,b)) in enumerate(zip(ph, spans)):
        if p in LONG or p in SHORT:
            hard = b - a
            soft = P[max(0,a-2):b+2, sets[k]].sum()
            # frames where the model is non-blank around the span (vowel body)
            nb = int((1 - P[a:b+2,0] > 0.3).sum())
            rows.append((p in LONG, hard/ (tot/n), soft/(tot/n), nb/(tot/n), n))
R = np.array(rows, float)
def auc(x, y):
    from itertools import product
    xs = x[:, None]; ys = y[None, :]
    return float(((xs > ys).mean() + 0.5 * (xs == ys).mean()))
L = R[R[:,0]==1]; S = R[R[:,0]==0]
print('n long', len(L), 'short', len(S))
for i, name in ((1,'hard span'),(2,'soft mass'),(3,'nonblank frames')):
    print(f'{name}: long mean {L[:,i].mean():.2f} short mean {S[:,i].mean():.2f} AUC {auc(L[:,i], S[:,i]):.3f}')
