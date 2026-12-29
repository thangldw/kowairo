# Prepares the OMPAL corpus (Mandarin read by French learners, CC BY 4.0,
# github.com/phantomhsieh/OMPAL-corpus) for tools/zh-train/l2/score.mjs: one row per utterance with
# the syllables the app would ask for and the three raters' word-level marks.
# usage: python3 ompal.py <OMPAL clone> <out dir>
#   writes <out>/list.tsv (key, wav, text) and <out>/labels.json
# Target pinyin: ompal-pinyin.tsv, checked by hand: tones as spoken for 一, 不 and the neutral tone,
# third tones left as written (the app itself accepts tone 2 or 3 before a third tone,
# src/phoneme/pinyin.js). Syllables marked * have two common readings; their tone is not scored.
import glob, json, os, sys

root, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
PY = {}
for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ompal-pinyin.tsv'), encoding='utf-8'):
    if line.startswith('#') or not line.strip(): continue
    t, p, *_ = line.rstrip('\n').split('\t'); PY[t] = None if p == '-' else p.split()
def marks(v): return [int(x) for x in v] if isinstance(v, list) else [int(v)] * 3  # natives: one mark
utts = {}
for name, native in (('non-native_scores-detail.json', False), ('native_scores.json', True)):
    for key, u in json.load(open(f'{root}/{name}', encoding='utf-8')).items():
        chars, lab = [], []
        for w in u['words']:
            for ch in ''.join(w['text']):  # a few words hold two characters: both get the word's marks
                chars.append(ch); lab.append({k: marks(w[k]) for k in ('tone', 'phoneme_consonant', 'phoneme_vowel')})
        text = ''.join(chars)
        py = PY[text]  # a sentence missing from the table is an error, not a silent skip
        if py is None: continue
        wav = glob.glob(f'{root}/wav/*/{key}.wav')
        if not wav: continue
        utts[key] = {'text': text, 'pinyin': [p.rstrip('*') for p in py], 'tone_skip': [p.endswith('*') for p in py], 'native': native, 'speaker': os.path.basename(os.path.dirname(wav[0])), 'labels': lab, 'wav': wav[0]}
with open(f'{out}/list.tsv', 'w', encoding='utf-8') as f:
    for k, u in sorted(utts.items()): f.write(f"{k}\t{u['wav']}\t{u['text']}\n")
json.dump(utts, open(f'{out}/labels.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(utts), 'utterances,', sum(u['native'] for u in utts.values()), 'native')
