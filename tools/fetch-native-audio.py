#!/usr/bin/env python3
# Downloads the native recordings listed in tools/native/ from Wikimedia Commons, slowly enough
# to respect its limits (one file every few seconds, waiting as long as it asks after a 429).
# Run it on your own computer (not a shared server); it resumes where it stopped.
#   python3 tools/fetch-native-audio.py            -> files land in _native/raw/
# Then ask Claude to run tools/native-infer.py and tools/native-audio.mjs on them.
import json, os, sys, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, '_native', 'raw')
UA = 'KowairoPersonal/0.1 (personal, non-commercial pronunciation trainer)'
found = json.load(open(os.path.join(HERE, 'native', 'found.json')))
info = json.load(open(os.path.join(HERE, 'native', 'info.json')))
os.makedirs(OUT, exist_ok=True)
# First choice for every item, then second choices (used when a first one fails the checks).
order = [v[r] for r in range(3) for v in found.values() if len(v) > r]
todo = [n for n in dict.fromkeys(order) if info.get(n, {}).get('url') and not os.path.exists(os.path.join(OUT, n))]
print(f'{len(todo)} files to fetch into {OUT}')
for k, n in enumerate(todo, 1):
    while True:
        try:
            data = urllib.request.urlopen(urllib.request.Request(info[n]['url'], headers={'User-Agent': UA}), timeout=60).read()
            open(os.path.join(OUT, n), 'wb').write(data)
            break
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = int(e.headers.get('retry-after') or 300)
                print(f'  asked to wait {wait} s', flush=True); time.sleep(wait + 5)
            else:
                print(f'  skip {n}: HTTP {e.code}'); break
        except Exception as e:
            print(f'  retry {n}: {e}'); time.sleep(30)
    print(f'{k}/{len(todo)} {n}', flush=True)
    time.sleep(4)
print('done')
