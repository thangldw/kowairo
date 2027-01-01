# Tone and segment scoring for Mandarin with the pinyin-with-tone CTC model, on native speech.
# usage: phoneme-calibrate-zh.py <vocab.json> <lp_dir> <calib_out.json> [cap]
#   cap: largest threshold allowed (default 0.5). A model whose 5th percentile on natives is above 0.5
#   for every sound needs a higher cap, or every threshold ends up equal to it.
import glob, json, random, re, sys
from collections import Counter, defaultdict
import numpy as np
from pypinyin import lazy_pinyin, Style
CAP = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
vocab = json.load(open(sys.argv[1])); tok = {i: t for t, i in vocab.items()}
random.seed(3)
INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'w']
def syllable_tokens(s):
    """'zhong1' -> ('zh', 'ong', 1); the final is returned without its tone."""
    tone = int(s[-1]); s = s[:-1].replace('v', 'u:')
    if s.startswith('y') or s == 'er': return None, s, tone
    for i in INITIALS:
        if s.startswith(i) and len(s) > len(i): return i, s[len(i):], tone
    return None, s, tone
def final_ids(stem): return {t: vocab[f'{stem}{t}'] for t in range(1, 6) if f'{stem}{t}' in vocab}

def align(P, sets):
    T, L = len(P), len(sets); S = 2 * L + 1
    if T < L: return None
    em = np.full((T, S), 1e-30); em[:, 0::2] = P[:, [0]]
    for k, ids in enumerate(sets): em[:, 2 * k + 1] = P[:, ids].sum(1)
    em = np.log(em + 1e-30)
    same = np.zeros(S, bool)
    for k in range(1, L): same[2 * k + 1] = bool(set(sets[k]) & set(sets[k - 1]))
    skip_ok = (np.arange(S) % 2 == 1) & (np.arange(S) > 1) & ~same
    prev = np.full(S, -np.inf); prev[0] = em[0, 0]; prev[1] = em[0, 1]
    back = np.zeros((T, S), np.int8)
    for t in range(1, T):
        stack = np.stack([prev, np.concatenate(([-np.inf], prev[:-1])), np.where(skip_ok, np.concatenate(([-np.inf, -np.inf], prev[:-2])), -np.inf)])
        back[t] = stack.argmax(0); prev = stack.max(0) + em[t]
    s = int(S - 2 if prev[S - 2] > prev[S - 1] else S - 1)
    if not np.isfinite(prev[s]): return None
    spans = [[T, 0] for _ in range(L)]
    for t in range(T - 1, -1, -1):
        if s % 2: k = s // 2; spans[k][0] = min(spans[k][0], t); spans[k][1] = max(spans[k][1], t + 1)
        s -= int(back[t, s])
    return spans

utts, skipped = [], Counter()
for f in sorted(glob.glob(f'{sys.argv[2]}/*.npy')):
    text = json.load(open(f[:-4] + '.json'))['text']
    hanzi = ''.join(re.findall(r'[一-鿿]', text))
    if len(hanzi) != len(re.sub(r'[\s，。、！？：；“”‘’（）《》·,.!?"\'()\-—…]', '', text)): skipped['digits or latin'] += 1; continue
    sylls = [syllable_tokens(p) for p in lazy_pinyin(hanzi, style=Style.TONE3, neutral_tone_with_five=True, tone_sandhi=True)]
    if any((i and i not in vocab) or not final_ids(fin) for i, fin, _ in sylls): skipped['symbol not in model'] += 1; continue
    utts.append((f, sylls))
random.shuffle(utts)
cal, test = utts[:len(utts) // 2], utts[len(utts) // 2:]

def score(f, sylls):
    """Per syllable: (initial prob or None, final-segment prob, {tone: share}, expected tone)."""
    P = np.exp(np.load(f).astype(np.float32)); sets, where = [], []
    for i, fin, tone in sylls:
        if i: sets.append(np.array([vocab[i]]))
        sets.append(np.array(sorted(final_ids(fin).values()))); where.append(len(sets) - 1)
    spans = align(P, sets)
    if not spans: return None
    out = []
    for (i, fin, tone), k in zip(sylls, where):
        a, b = spans[k]; m = P[a:b].mean(0)
        ids = final_ids(fin); seg = float(sum(m[v] for v in ids.values()))
        share = {t: float(m[v]) / (seg + 1e-9) for t, v in ids.items()}
        ini = None
        if i: a2, b2 = spans[k - 1]; ini = float(P[a2:b2].mean(0)[vocab[i]])
        out.append((ini, seg, share, tone))
    return out

# Tone recognition on held-out natives: predicted tone = largest share among the tones this final has.
conf = np.zeros((5, 5), int); shares = defaultdict(list); n_noexp = 0
def collect(part, into_conf):
    global n_noexp
    for f, sylls in part:
        r = score(f, sylls)
        if not r: continue
        for ini, seg, share, tone in r:
            if tone not in share: n_noexp += into_conf; continue
            shares[tone].append(share[tone]) if not into_conf else None
            if into_conf: conf[tone - 1, max(share, key=share.get) - 1] += 1
collect(cal, False)
thr = {t: float(np.clip(np.percentile(v, 5), 0.05, CAP)) for t, v in shares.items() if len(v) >= 20}
collect(test, True)
n = conf.sum(); acc = np.trace(conf) / n
print(f'{len(utts)} utterances ({len(cal)} calibrate / {len(test)} test), skipped {dict(skipped)}')
print(f'tone recognition on held-out native speech: {acc:.1%} of {n} syllables (tones 1-4: {np.trace(conf[:4, :4]) / conf[:4].sum():.1%}); {n_noexp} syllables skipped (model has no such tone for that final)')
print('confusion, rows = dictionary tone 1,2,3,4,neutral; columns = heard; row %:'); print(np.round(100 * conf / np.maximum(1, conf.sum(1, keepdims=True))).astype(int)); print('row counts', conf.sum(1))
print('tone thresholds (5th percentile of native share):', {t: round(v, 2) for t, v in sorted(thr.items())})

# Verdicts: natives flagged, and wrong tones caught (pretend the target had another tone).
# ok: the target tone holds at least OK of the final's probability. wrong: another tone holds WIN.
items = []
for f, sylls in test:
    r = score(f, sylls)
    if r: items += [(share, tone) for _, _, share, tone in r if tone in share]
def verdict(share, tone, OK, WIN):
    if share.get(tone, 0) >= OK: return 'ok'
    return 'wrong' if max((v for t, v in share.items() if t != tone), default=0) >= WIN else 'unclear'
def rates(OK, WIN):
    nat, sub, pair = Counter(), Counter(), defaultdict(Counter)
    for share, tone in items:
        nat[verdict(share, tone, OK, WIN)] += 1
        for other in share:
            if other != tone and other != 5 and tone != 5:
                v = verdict(share, other, OK, WIN); sub[v] += 1; pair[(tone, other)][v] += 1
    return nat, sub, pair
for OK, WIN in ((0.1, 0.5), (0.2, 0.5), (0.3, 0.5), (0.3, 0.7), (0.4, 0.5), (0.5, 0.5)):
    nat, sub, _ = rates(OK, WIN); t, u = sum(nat.values()), sum(sub.values())
    print(f"rule ok>={OK} wrong>={WIN}: natives wrong {nat['wrong'] / t:.1%} unclear {nat['unclear'] / t:.1%} | wrong tone flagged {sub['wrong'] / u:.1%} unclear {sub['unclear'] / u:.1%} missed {sub['ok'] / u:.1%}")
OK, WIN = 0.3, 0.5
_, _, pair = rates(OK, WIN)
for (said, meant), c in sorted(pair.items()):
    t = sum(c.values()); print(f"  said tone {said}, target tone {meant} ({t}): wrong {c['wrong'] / t:.0%}, unclear {c['unclear'] / t:.0%}, missed {c['ok'] / t:.0%}")

# Segments (initials and finals, tone ignored): thresholds and false alarms, same recipe.
segs = defaultdict(list)
for f, sylls in cal:
    r = score(f, sylls)
    if not r: continue
    for (i, fin, _), (ini, seg, _, _) in zip(sylls, r):
        if i: segs[i].append(ini)
        segs[fin].append(seg)
allv = np.concatenate([np.array(v) for v in segs.values()]); gthr = float(np.clip(np.percentile(allv, 5), 0.05, CAP))
sthr = {k: (float(np.clip(np.percentile(v, 5), 0.05, CAP)) if len(v) >= 30 else gthr) for k, v in segs.items()}
low = tot = 0
for f, sylls in test:
    r = score(f, sylls)
    if not r: continue
    for (i, fin, _), (ini, seg, _, _) in zip(sylls, r):
        if i: tot += 1; low += ini < sthr.get(i, gthr)
        tot += 1; low += seg < sthr.get(fin, gthr)
print(f'native initials and finals below threshold: {low / tot:.1%} of {tot}')
json.dump({'lang': 'zh', 'win': 0.5, 'toneOk': OK, 'toneWin': WIN, 'defaultThreshold': round(gthr, 3), 'toneThreshold': {str(t): round(v, 3) for t, v in thr.items()},
           'segments': {k: {'threshold': round(v, 3), 'n': len(segs[k])} for k, v in sorted(sthr.items())}}, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
