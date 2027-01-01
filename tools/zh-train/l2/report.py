# Compares the app's verdicts (score.mjs) with the OMPAL raters, per syllable.
# usage: python3 report.py <labels.json> <out.md> <scores.json> [<scores.json> ...]
#   each scores.json holds one model; configs are named "<model>:<calibration>".
# A syllable counts as mispronounced when at least two of its three raters marked it wrong.
# "flagged" = the app says wrong; "flagged or unclear" adds the app's "unclear" verdict, which the
# learner also sees as a problem. Tone <-> the app's tone verdict, consonant <-> initial (syllables
# with an initial only), vowel <-> final.
import json, random, sys
import numpy as np
labels = json.load(open(sys.argv[1], encoding='utf-8'))
CATS = (('tone', 2), ('phoneme_consonant', 0), ('phoneme_vowel', 1))
rows = {}  # config -> list of (key, speaker, native, cat, truth_wrong, verdict)
for path in sys.argv[3:]:
    s = json.load(open(path))
    model = s.get('model', path)
    for c in s['configs']:
        name = f"{model}:{c['name']}"; rows[name] = []
        for key, res in s['utts'].items():
            u, v = labels[key], res[c['name']]
            if not v or len(v) != len(u['pinyin']): continue
            for k, syl in enumerate(v):
                lab = u['labels'][k]
                for cat, j in CATS:
                    if cat == 'phoneme_consonant' and not syl[3]: continue
                    if cat == 'tone' and u['tone_skip'][k]: continue
                    rows[name].append((key, u['speaker'], u['native'], cat, len(lab[cat]) - sum(lab[cat]) >= 2, syl[j]))

def prf(items, any_=False):
    tp = fp = fn = tn = 0
    for *_, truth, v in items:
        flag = v == 'wrong' or (any_ and v == 'unclear')
        if flag and truth: tp += 1
        elif flag: fp += 1
        elif truth: fn += 1
        else: tn += 1
    p = tp / (tp + fp) if tp + fp else 0.0; r = tp / (tp + fn) if tp + fn else 0.0
    return {'n': tp + fp + fn + tn, 'errors': tp + fn, 'precision': p, 'recall': r, 'f1': 2 * p * r / (p + r) if p + r else 0.0, 'false_alarm': fp / (fp + tn) if fp + tn else 0.0}

def boot_f1(items, any_, reps=1000, seed=7):
    by = {}
    for it in items: by.setdefault(it[1], []).append(it)
    spk = sorted(by); rng = random.Random(seed); f = []
    for _ in range(reps):
        f.append(prf([it for s in (rng.choice(spk) for _ in spk) for it in by[s]], any_)['f1'])
    return float(np.percentile(f, 2.5)), float(np.percentile(f, 97.5))

# Raters: each rater against the other two, where those two agree (the ceiling a scorer can expect).
human = {}
for cat, _ in CATS:
    tp = fp = fn = tn = 0
    for u in labels.values():
        if u['native']: continue
        for k, lab in enumerate(u['labels']):
            if cat == 'tone' and u['tone_skip'][k]: continue
            m = lab[cat]
            if len(m) != 3: continue
            for i in range(3):
                o = [m[j] for j in range(3) if j != i]
                if o[0] != o[1]: continue
                truth, flag = o[0] == 0, m[i] == 0
                tp += flag and truth; fp += flag and not truth; fn += truth and not flag; tn += not flag and not truth
    p, r = tp / (tp + fp), tp / (tp + fn)
    human[cat] = {'precision': p, 'recall': r, 'f1': 2 * p * r / (p + r), 'false_alarm': fp / (fp + tn)}

res = {'human': human, 'configs': {}}
for name, items in rows.items():
    out = {}
    for cat, _ in CATS:
        L = [it for it in items if it[3] == cat and not it[2]]; N = [it for it in items if it[3] == cat and it[2]]
        out[cat] = {'learners': prf(L), 'learners_any': prf(L, True), 'natives_flagged': prf(N)['false_alarm'], 'natives_flagged_any': prf(N, True)['false_alarm'],
                    'natives_n': len(N), 'f1_ci': boot_f1(L, False), 'f1_any_ci': boot_f1(L, True)}
    res['configs'][name] = out

# Tone rule chosen on half of the learners (even speaker numbers), reported on the other half: for
# each model, the calibration with the best F1 (flagged or unclear) on the first half.
half = {}
for name, items in rows.items():
    T = [it for it in items if it[3] == 'tone' and not it[2]]
    A = [it for it in T if int(it[1][-2:]) % 2 == 0]; B = [it for it in T if int(it[1][-2:]) % 2 == 1]
    half[name] = {'tune': prf(A, True)['f1'], 'held_out': prf(B, True)}
best = {}
for name, o in half.items():
    m = name.split(':')[0]
    if m not in best or o['tune'] > half[best[m]]['tune']: best[m] = name
res['halves'] = half; res['tone_choice'] = best
json.dump(res, open(sys.argv[2].replace('.md', '.json'), 'w'), indent=1)

pct = lambda x: f'{100 * x:.1f}%'
md = ['# OMPAL (French learners of Mandarin): app verdicts against the raters', '',
      f"{sum(not u['native'] for u in labels.values())} learner and {sum(u['native'] for u in labels.values())} native utterances. "
      'A syllable is mispronounced when two of its three raters say so.', '']
for cat, _ in CATS:
    h = human[cat]
    md += [f'## {cat}', '', f"Raters, each against the other two: precision {pct(h['precision'])}, recall {pct(h['recall'])}, F1 {pct(h['f1'])}, false alarm {pct(h['false_alarm'])}.", '',
           '| Model:calibration | learner errors | flagged: precision | recall | F1 (95% CI by speaker) | false alarm | + unclear: precision | recall | F1 (95% CI) | false alarm | natives flagged (+unclear) |',
           '|---|---|---|---|---|---|---|---|---|---|---|']
    for name, o in res['configs'].items():
        a, b = o[cat]['learners'], o[cat]['learners_any']
        md.append(f"| {name} | {a['errors']}/{a['n']} | {pct(a['precision'])} | {pct(a['recall'])} | {pct(a['f1'])} ({pct(o[cat]['f1_ci'][0])}–{pct(o[cat]['f1_ci'][1])}) | {pct(a['false_alarm'])} | "
                  f"{pct(b['precision'])} | {pct(b['recall'])} | {pct(b['f1'])} ({pct(o[cat]['f1_any_ci'][0])}–{pct(o[cat]['f1_any_ci'][1])}) | {pct(b['false_alarm'])} | {pct(o[cat]['natives_flagged'])} ({pct(o[cat]['natives_flagged_any'])}) |")
    md.append('')
md += ['## Tone rule picked on even-numbered learners, checked on odd-numbered ones (flagged or unclear)', '', '| Model:calibration | F1, picking half | other half: precision | recall | F1 | false alarm | picked |', '|---|---|---|---|---|---|---|']
for name, o in half.items():
    b = o['held_out']; md.append(f"| {name} | {pct(o['tune'])} | {pct(b['precision'])} | {pct(b['recall'])} | {pct(b['f1'])} | {pct(b['false_alarm'])} | {'yes' if best[name.split(':')[0]] == name else ''} |")
open(sys.argv[2], 'w').write('\n'.join(md) + '\n')
print('\n'.join(md))
