# Calibrates per-phoneme scoring on native speech and measures it on held-out native speech.
# usage: evalcal.py <lang: en|zh|ja> <vocab.json> <logprob_dir> <out.json>
import glob, json, os, random, re, sys
from collections import Counter, defaultdict
import numpy as np

lang, vocab_path, lp_dir, out_path = sys.argv[1:5]
vocab = json.load(open(vocab_path)); V = len(vocab)
tok = {i: t for t, i in vocab.items()}
random.seed(7)

if lang == 'ja':
    import pyopenjtalk
    def g2p(text): return [p for p in pyopenjtalk.g2p(text).split() if p not in ('pau', 'sil')]
else:
    import espeakng_loader
    from phonemizer.backend.espeak.wrapper import EspeakWrapper
    EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
    from phonemizer.backend import EspeakBackend
    from phonemizer.separator import Separator
    be = EspeakBackend({'en': 'en-us', 'zh': 'cmn'}[lang], language_switch='remove-flags')
    def g2p(text): return be.phonemize([text], separator=Separator(phone=' ', word=' | ', syllable=''), strip=True)[0].replace('|', ' ').split()

TONE = re.compile(r'[1245ɜ]$')
def base_set(t):
    # Mandarin finals carry a tone mark; segment scoring ignores it (tones are scored from pitch).
    if lang == 'zh' and TONE.search(t):
        stem = TONE.sub('', t)
        return {i for s, i in vocab.items() if TONE.sub('', s) == stem and TONE.search(s)} | ({vocab[stem]} if stem in vocab else set())
    return {vocab[t]}

def align(P, sets):
    """P: frames x V probabilities. sets: list of id arrays. Returns per-phoneme (start, end)."""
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
        c0 = prev; c1 = np.concatenate(([-np.inf], prev[:-1])); c2 = np.where(skip_ok, np.concatenate(([-np.inf, -np.inf], prev[:-2])), -np.inf)
        stack = np.stack([c0, c1, c2]); step = stack.argmax(0)
        back[t] = step; prev = stack.max(0) + em[t]
    s = int(S - 2 if prev[S - 2] > prev[S - 1] else S - 1)
    if not np.isfinite(prev[s]): return None
    spans = [[T, 0] for _ in range(L)]
    for t in range(T - 1, -1, -1):
        if s % 2: k = s // 2; spans[k][0] = min(spans[k][0], t); spans[k][1] = max(spans[k][1], t + 1)
        s -= int(back[t, s])
    return spans

def span_mean(P, a, b):
    m = P[a:b].mean(0).copy(); m[0] = 0
    return m

utts = []
dropped = Counter()
for f in sorted(glob.glob(f'{lp_dir}/*.npy')):
    text = json.load(open(f[:-4] + '.json'))['text']
    phones = g2p(text)
    for p in phones:
        if p not in vocab: dropped[p] += 1
    phones = [p for p in phones if p in vocab]
    if phones: utts.append((f, phones))
random.shuffle(utts)
half = len(utts) // 2
cal, test = utts[:half], utts[half:]
load = lambda f: np.exp(np.load(f).astype(np.float32))

# Mandarin: only notational variants are accepted automatically. The other confusions natives show
# in this data (x/sh, n/ng, zh/j, r/l) are the very contrasts a learner must make.
ONLY = {('χ', 'x'), ('j', 'ʲ')} if lang == 'zh' and not os.environ.get('ALLVAR') else None
# English: n for ng is a contrast learners must make (thin / thing), even if the model blurs it.
BLOCK = {('ŋ', 'n')} if lang == 'en' else set()
# Pass 1: which other phonemes does the model prefer when natives say p? Frequent ones are
# variants of p (or labels the model cannot tell apart), not errors.
conf = defaultdict(Counter); count = Counter()
for f, phones in cal:
    P = load(f); sets = [np.array(sorted(base_set(p))) for p in phones]
    spans = align(P, sets)
    if not spans: continue
    for p, ids, (a, b) in zip(phones, sets, spans):
        m = span_mean(P, a, b); count[p] += 1
        top = int(m.argmax())
        if top not in ids and m[top] > m[ids].sum(): conf[p][tok[top]] += 1
accept = {}
for p in count:
    ids = set(base_set(p))
    for c, n in conf[p].items():
        if n >= 4 and n / count[p] >= 0.08 and (ONLY is None or (p, c) in ONLY) and (p, c) not in BLOCK: ids |= base_set(c)
    accept[p] = ids

def score_utt(P, phones, sets=None):
    sets = sets or [np.array(sorted(accept.get(p, base_set(p)))) for p in phones]
    spans = align(P, sets)
    if not spans: return None
    out = []
    for ids, (a, b) in zip(sets, spans):
        m = span_mean(P, a, b); S = float(m[ids].sum()); m[ids] = 0
        out.append((S, int(m.argmax()), float(m.max())))
    return out

# Pass 2: thresholds from the calibration half.
native = defaultdict(list)
for f, phones in cal:
    r = score_utt(load(f), phones)
    if r:
        for p, (S, _, _) in zip(phones, r): native[p].append(S)
allS = np.concatenate([np.array(v) for v in native.values()])
glob_thr = float(np.clip(np.percentile(allS, 5), 0.05, 0.5))
thr = {p: (float(np.clip(np.percentile(v, 5), 0.05, 0.5)) if len(v) >= 30 else glob_thr) for p, v in native.items()}
import os
WIN = float(os.environ.get('WIN', '0.5'))
def verdict(p, S, comp):
    if S >= thr.get(p, glob_thr): return 'ok'
    return 'wrong' if comp >= WIN else 'unclear'

# Held-out natives: how often are they flagged? Compare with the naive rule (own probability < 0.3).
res = Counter(); naive_bad = 0; per = defaultdict(Counter); n_tok = 0
test_tokens = []
for f, phones in test:
    P = load(f); r = score_utt(P, phones)
    if not r: continue
    naive = score_utt(P, phones, [np.array([vocab[p]]) for p in phones])
    for k, (p, (S, c, cs)) in enumerate(zip(phones, r)):
        v = verdict(p, S, cs); res[v] += 1; per[p][v] += 1; n_tok += 1
        naive_bad += naive[k][0] < 0.3
        test_tokens.append((f, k))

# Substitutions: pretend the learner was meant to say q where the native said p.
inventory = [p for p, n in count.items() if n >= 10]
def sub_rate(pairs_filter=None, n=500):
    c = Counter(); pool = test_tokens[:]; random.shuffle(pool); cache = {}
    for f, k in pool:
        if sum(c.values()) >= n: break
        phones = dict(test)[f]; p = phones[k]
        if pairs_filter:
            if p != pairs_filter[0]: continue
            q = pairs_filter[1]
        else:
            cands = [q for q in inventory if not (accept.get(q, base_set(q)) & accept.get(p, base_set(p)))]
            if not cands: continue
            q = random.choice(cands)
        if q not in vocab: return None
        P = cache.setdefault(f, load(f))
        r = score_utt(P, phones[:k] + [q] + phones[k + 1:])
        if r: c[verdict(q, r[k][0], r[k][2])] += 1
    t = sum(c.values())
    return None if not t else {'n': t, 'wrong': c['wrong'] / t, 'unclear': c['unclear'] / t, 'ok': c['ok'] / t}

print(f'== {lang}: {len(utts)} utterances ({len(cal)} calibrate / {len(test)} test), {n_tok} test phonemes, dropped symbols {dict(dropped.most_common(6))}')
print('variants learned from natives:', {p: sorted(tok[i] for i in ids - base_set(p)) for p, ids in accept.items() if ids - base_set(p)})
print(f'global threshold {glob_thr:.2f}; per-phoneme thresholds for {sum(len(v) >= 30 for v in native.values())} phonemes')
print(f'native speech flagged, naive rule (p<0.3): {naive_bad / n_tok:.1%}')
print(f"native speech, new rule: wrong {res['wrong'] / n_tok:.1%}, unclear {res['unclear'] / n_tok:.1%}, ok {res['ok'] / n_tok:.1%}")
worst = sorted(((c['wrong'] / sum(c.values()), p, sum(c.values())) for p, c in per.items() if sum(c.values()) >= 15), reverse=True)[:6]
print('phonemes most often wrongly flagged:', [(p, f'{r:.0%}', n) for r, p, n in worst])
r = sub_rate()
print(f"random substitutions ({r['n']}): flagged wrong {r['wrong']:.1%}, unclear {r['unclear']:.1%}, missed {r['ok']:.1%}")
PAIRS = {'en': [('t', 'θ'), ('d', 'ð'), ('s', 'ʃ'), ('l', 'ɹ'), ('n', 'l'), ('ɪ', 'iː'), ('s', 'z'), ('b', 'p'), ('t', 'd')],
         'ja': [('s', 'ts'), ('sh', 's'), ('ch', 'ts'), ('r', 'd'), ('n', 'N'), ('h', 'f'), ('z', 'j'), ('k', 'ky'), ('u', 'o')],
         'zh': [('ts.', 'tɕ'), ('s.', 'ɕ'), ('s', 's.'), ('p', 'ph'), ('t', 'th'), ('k', 'kh'), ('tɕ', 'tɕh'), ('n', 'ŋ'), ('l', 'n')]}[lang]
for said, meant in PAIRS:
    r = sub_rate((said, meant), 200)
    if r: print(f"  said {said}, meant {meant} ({r['n']}): wrong {r['wrong']:.0%}, unclear {r['unclear']:.0%}, missed {r['ok']:.0%}")
json.dump({'lang': lang, 'win': WIN, 'defaultThreshold': round(glob_thr, 3),
           'phonemes': {p: {'accept': sorted(tok[i] for i in accept[p]), 'threshold': round(thr[p], 3), 'n': len(native[p])} for p in sorted(native)}},
          open(out_path, 'w'), ensure_ascii=False, indent=1)

if lang == 'ja':
    # Length errors: the native said a short vowel / no geminate, the target has a long vowel / っ.
    for name, pick, extra in (('short vowel said, long vowel meant', lambda ph, k: ph[k] in 'aiueo' and (k + 1 == len(ph) or ph[k + 1] != ph[k]) and (k == 0 or ph[k - 1] != ph[k]), lambda p: p),
                              ('no っ said, っ meant', lambda ph, k: ph[k] in ('k', 't', 's', 'p', 'sh', 'ch', 'ts') and k > 0 and ph[k - 1] in 'aiueo', lambda p: 'cl')):
        c = Counter(); pool = test_tokens[:]; random.shuffle(pool)
        for f, k in pool:
            if sum(c.values()) >= 300: break
            phones = dict(test)[f]
            if not pick(phones, k): continue
            q = extra(phones[k]); at = k + 1 if q != 'cl' else k
            r = score_utt(load(f), phones[:at] + [q] + phones[at:])
            if r: c[verdict(q, r[at][0], r[at][2])] += 1
        t = sum(c.values())
        print(f"  {name} ({t}): wrong {c['wrong'] / t:.0%}, unclear {c['unclear'] / t:.0%}, missed {c['ok'] / t:.0%}")
