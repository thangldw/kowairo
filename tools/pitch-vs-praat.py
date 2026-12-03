import json, sys, numpy as np, parselmouth
res = json.load(open(sys.argv[1])); agg = {}
for f, r in res.items():
    snd = parselmouth.Sound(f); p = snd.to_pitch(time_step=0.01, pitch_floor=70, pitch_ceiling=500)
    pt, pf = p.xs(), p.selected_array['frequency']
    t = np.array(r['times']); ref = np.interp(t, pt, pf); refv = np.interp(t, pt, (pf > 0).astype(float)) > 0.99
    lang = f.split('/')[-3] if 'fleurs' in f else 'clip'
    for name, f0 in r.items():
        if name == 'times': continue
        f0 = np.array(f0, float); v = f0 > 0; both = v & refv
        a = agg.setdefault((lang, name), [0, 0, 0, 0, 0])
        a[0] += refv.sum(); a[1] += both.sum(); a[2] += (v & ~refv).sum(); a[3] += (np.abs(np.log2(f0[both] / ref[both])) > np.log2(1.2)).sum(); a[4] += len(t)
for (lang, name), a in sorted(agg.items()):
    print(f'{lang:12s} {name:8s} voiced frames found {a[1] / a[0]:.0%}  extra voiced {a[2] / a[4]:.1%} of all frames  gross pitch errors {a[3] / max(1, a[1]):.1%}')
