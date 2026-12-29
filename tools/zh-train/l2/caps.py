# Calibrates the Mandarin thresholds (tools/phoneme-calibrate-zh.py) with several ceilings and
# summarises where the thresholds land. usage: python3 caps.py <vocab.json> <lp dir> <out dir> <cap> ...
import json, os, re, subprocess, sys
import numpy as np
vocab, lp, out, caps = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
os.makedirs(out, exist_ok=True)
tool = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'phoneme-calibrate-zh.py')
summary = {}
for cap in caps:
    path = f"{out}/calib-{os.environ.get('CALIB_TAG', 'v2')}-cap{cap}.json"
    log = subprocess.run([sys.executable, tool, vocab, lp, path, cap], capture_output=True, text=True, check=True).stdout
    open(path.replace('.json', '.log'), 'w').write(log)
    c = json.load(open(path)); t = np.array([v['threshold'] for v in c['segments'].values()])
    held = re.search(r'below threshold: ([\d.]+)%', log).group(1)
    summary[cap] = {'segments': len(t), 'at_cap': int((t >= float(cap) - 1e-6).sum()), 'min': float(t.min()), 'p25': float(np.percentile(t, 25)), 'median': float(np.median(t)),
                    'p75': float(np.percentile(t, 75)), 'max': float(t.max()), 'default': c['defaultThreshold'], 'held_out_native_below_threshold_pct': float(held)}
    print(f"cap {cap}: {summary[cap]['at_cap']}/{len(t)} at the cap, min {t.min():.3f}, median {np.median(t):.3f}, max {t.max():.3f}, default {c['defaultThreshold']}; held-out natives below threshold {held}%", flush=True)
json.dump(summary, open(f'{out}/caps-summary.json', 'w'), indent=1)
