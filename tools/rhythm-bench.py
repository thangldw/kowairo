# English rhythm (nPVI of vowel-onset gaps) on native FLEURS speech, en vs ja/zh. Run from the work area with lp_en/, lpj_ja/, lpq_zh/, lpp_zh/.
# Same nPVI, but vowel onsets from greedy CTC decoding (no transcript), as free speaking needs.
import json, glob, re, numpy as np
FR = 0.02
def npvi(times, maxgap=0.45):
    d = np.diff(times); v = [abs(d[i]-d[i-1])/((d[i]+d[i-1])/2) for i in range(1, len(d)) if d[i] <= maxgap and d[i-1] <= maxgap]
    return 100*np.mean(v) if len(v) >= 8 else None
def onsets(lp, isvowel):
    a = lp.argmax(1); t = []; prev = -1
    for i, s in enumerate(a):
        if s != prev and s != 0 and isvowel(s): t.append(i * FR)
        prev = s
    return np.array(t)
def run(dirs, vocab_path, isv):
    tok = {i: t for t, i in json.load(open(vocab_path)).items()}; res = []
    for d in dirs:
        for f in glob.glob(f'{d}/*.npy'):
            v = npvi(onsets(np.load(f).astype(np.float32), lambda s: isv(tok.get(int(s), ''))))
            if v is not None: res.append(v)
    return np.array(res)
VOW = re.compile(r'^[aeiouɪʊʌɛæɒɑɔəɜɐᵻɚɝ]')
out = {'en': run(['lp_en'], 'dl/vocab.json', lambda t: bool(VOW.match(t))),
       'ja': run(['lpj_ja'], 'dlja/vocab.json', lambda t: t in ('a','i','u','e','o','N','A','I','U','E','O')),
       'zh': run(['lpq_zh', 'lpp_zh'], 'root/zhm/vocab.json', lambda t: t[-1:].isdigit())}
for k, v in out.items(): print(k, len(v), 'p10 %.1f p50 %.1f p90 %.1f' % tuple(np.percentile(v, [10, 50, 90])))
en, other = out['en'], np.concatenate([out['ja'], out['zh']])
print('AUC %.3f' % ((en[:, None] > other[None, :]).mean() + 0.5 * (en[:, None] == other[None, :]).mean()))
for thr in (26, 28, 30): print(f'thr {thr}: en natives below {np.mean(en < thr):.0%}, ja/zh below {np.mean(other < thr):.0%}')
