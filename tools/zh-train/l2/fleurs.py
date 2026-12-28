# Native-speech side of the evaluation, on cached FLEURS log-probabilities (eval-fleurs*.zip from
# the kowairo-zh-train notebook, or infer.py output).
#   python3 fleurs.py labels <lp dir> <labels.json>
#       labels in the format of ompal.py, every syllable marked right, pinyin from pypinyin
#       (tones as spoken for 一 and 不, third tones as written), clips with digits or Latin skipped.
#   python3 fleurs.py summary <labels.json> <scores.json> [...]
#       share of native syllables the app flags (wrong) and flags or calls unclear, per calibration.
import glob, json, os, re, sys
if sys.argv[1] == 'labels':
    from pypinyin import Style, lazy_pinyin
    lp, out = sys.argv[2], sys.argv[3]; utts = {}
    for f in sorted(glob.glob(f'{lp}/*.json')):
        text = json.load(open(f, encoding='utf-8'))['text']; han = ''.join(re.findall(r'[一-鿿]', text))
        if len(han) != len(re.sub(r'[\s，。、！？：；“”‘’（）《》·,.!?"\'()\-—…]', '', text)) or not han: continue
        cit = lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True)
        sp = lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True, tone_sandhi=True)
        if len(cit) != len(han) or not all(p[-1].isdigit() for p in cit): continue
        py = [c if c[-1] == '3' and s[-1] == '2' else s for c, s in zip(cit, sp)]
        one = {'tone': [1, 1, 1], 'phoneme_consonant': [1, 1, 1], 'phoneme_vowel': [1, 1, 1]}
        utts[os.path.basename(f)[:-5]] = {'text': han, 'pinyin': py, 'tone_skip': [False] * len(py), 'native': True, 'speaker': 'fleurs', 'labels': [one] * len(py)}
    json.dump(utts, open(out, 'w', encoding='utf-8'), ensure_ascii=False); print(len(utts), 'native clips ->', out)
else:
    labels = json.load(open(sys.argv[2], encoding='utf-8')); res = {}
    for path in sys.argv[3:]:
        s = json.load(open(path))
        for c in s['configs']:
            n = 0; cnt = {'initial': [0, 0, 0], 'final': [0, 0, 0], 'tone': [0, 0, 0]}  # [syllables, wrong, unclear]
            for key, r in s['utts'].items():
                v = r[c['name']]
                if not v: continue
                n += 1
                for ini, fin, tone, has_ini in v:
                    for part, val, use in (('initial', ini, has_ini), ('final', fin, 1), ('tone', tone, 1)):
                        if not use: continue
                        cnt[part][0] += 1; cnt[part][1] += val == 'wrong'; cnt[part][2] += val == 'unclear'
            res[f"{s.get('model', path)}:{c['name']}"] = {'clips': n, **{p: {'n': a, 'flagged': w / max(1, a), 'flagged_or_unclear': (w + u) / max(1, a)} for p, (a, w, u) in cnt.items()}}
    for k, v in res.items():
        print(k, v['clips'], 'clips |', ' | '.join(f"{p}: flagged {100 * v[p]['flagged']:.1f}%, +unclear {100 * v[p]['flagged_or_unclear']:.1f}% of {v[p]['n']}" for p in ('initial', 'final', 'tone')))
    json.dump(res, open(sys.argv[3].replace('.json', '-natives.json'), 'w'), indent=1)
