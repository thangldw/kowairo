# Real-word benchmark for the prosody scorer: cuts words / accent phrases out of native sentences
# (FLEURS) using the phoneme models' alignments, with dictionary labels for accent, tone, stress.
import glob, json, random, re, sys
import numpy as np
random.seed(11)
src = open('/home/claude/phon/tone_eval.py').read(); exec(src[src.index('INITIALS'):src.index('utts, skipped')])
out = []

# ---- Japanese: accent phrases with OpenJTalk's accent type
import pyopenjtalk
vocab = json.load(open('dlja/vocab.json'))
SMALL = 'ャュョァィゥェォヮ'
def morae(kana): return re.findall(rf'.[{SMALL}]?', kana)
for f in sorted(glob.glob('lpj_ja/*.npy')):
    text = json.load(open(f[:-4] + '.json'))['text']
    labels = pyopenjtalk.extract_fullcontext(text)
    phones, phrase_of, info, cur, prev_a2 = [], [], [], -1, 99
    for lab in labels:
        p = re.search(r'-(.+?)\+', lab).group(1)
        if p in ('sil', 'pau'): prev_a2 = 99; continue
        a = re.search(r'/A:(-?\d+)\+(\d+)\+(\d+)', lab); fm = re.search(r'/F:(\d+)_(\d+)#', lab)
        if not a or not fm: continue
        a2 = int(a.group(2))
        if a2 < prev_a2 or (a2 == 1 and prev_a2 != 1): cur += 1; info.append((int(fm.group(1)), int(fm.group(2))))
        prev_a2 = a2; phones.append(p); phrase_of.append(cur)
    njd = pyopenjtalk.run_frontend(text); kanas = []
    for w in njd:
        pron = w['pron'].replace('’', '')
        if w['pos'] == '記号' or not re.fullmatch(r'[ァ-ヶー]+', pron): continue
        if w['chain_flag'] == 1 and kanas: kanas[-1] += pron
        else: kanas.append(pron)
    if len(kanas) != len(info) or any(len(morae(k)) != n for k, (n, _) in zip(kanas, info)): continue
    P = np.exp(np.load(f).astype(np.float32)); sp = align(P, [np.array([vocab[p]]) for p in phones])
    if not sp: continue
    first = {}
    for k, ph in enumerate(phrase_of): first.setdefault(ph, k)
    for ph, (n, acc) in enumerate(info):
        # OpenJTalk writes the flat (heiban) type as accent == mora count in these labels.
        if acc >= n: acc = 0
        if not (3 <= n <= 6) or ph + 1 not in first or 'ー' in kanas[ph]: continue
        hira = ''.join(chr(ord(c) - 0x60) for c in kanas[ph])
        out.append({'lang': 'ja', 'wav': f"fleurs/ja_jp/dev/{f.split('/')[-1][:-4]}.wav", 'a': sp[first[ph]][0] * 0.02, 'b': sp[first[ph + 1]][0] * 0.02, 'expected': str(acc),
                    'item': {'id': hira, 'k': hira, 'kana': hira, 'accent': acc, 'particle': ''}})

# ---- Mandarin: adjacent syllable pairs with dictionary tones (sandhi applied)
from pypinyin import lazy_pinyin, Style
vocab = json.load(open('dlpy_hf/vocab.json'))
for f in sorted(glob.glob('lpq_zh/*.npy')):
    text = json.load(open(f[:-4] + '.json'))['text']
    chunks = re.split(r'[，。、！？：；“”‘’（）《》·,.!?"\'()\-—…\s]+', text); pos = 0
    hanzi = ''.join(chunks)
    if not re.fullmatch(r'[一-鿿]+', hanzi): continue
    num = lazy_pinyin(hanzi, style=Style.TONE3, neutral_tone_with_five=True, tone_sandhi=True); mark = lazy_pinyin(hanzi, style=Style.TONE)
    sylls = [syllable_tokens(p) for p in num]
    if any((i and i not in vocab) or not final_ids(fin) for i, fin, _ in sylls): continue
    P = np.exp(np.load(f).astype(np.float32)); sets, first = [], []
    for i, fin, tone in sylls:
        first.append(len(sets))
        if i: sets.append(np.array([vocab[i]]))
        sets.append(np.array(sorted(final_ids(fin).values())))
    sp = align(P, sets)
    if not sp: continue
    for c in chunks:
        for k in range(pos, pos + len(c) - 2, 2):
            tones = [sylls[k][2], sylls[k + 1][2]]
            if 5 in tones: continue
            out.append({'lang': 'zh', 'wav': f"fleurs/cmn_hans_cn/dev/{f.split('/')[-1][:-4]}.wav", 'a': sp[first[k]][0] * 0.02, 'b': sp[first[k + 2]][0] * 0.02, 'expected': ''.join(map(str, tones)),
                        'item': {'id': hanzi[k:k + 2], 'hanzi': hanzi[k:k + 2], 'py': mark[k:k + 2], 'tones': tones}})
        pos += len(c)

# ---- English: words of 2-4 syllables with one primary stress (CMUdict)
import cmudict, espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer.backend import EspeakBackend
from phonemizer.separator import Separator
be = EspeakBackend('en-us', language_switch='remove-flags'); vocab = json.load(open('dl/vocab.json')); cmu = cmudict.dict()
for f in sorted(glob.glob('lp_en/*.npy')):
    text = json.load(open(f[:-4] + '.json'))['text']
    words = re.findall(r"[a-z']+", text.lower())
    ph = [w.split() for w in be.phonemize([text], separator=Separator(phone=' ', word=' | ', syllable=''), strip=True)[0].split('|')]
    if len(ph) != len(words): continue
    phones = [p for w in ph for p in w if p in vocab]; starts = np.cumsum([0] + [len([p for p in w if p in vocab]) for w in ph])
    P = np.exp(np.load(f).astype(np.float32)); sp = align(P, [np.array([vocab[p]]) for p in phones])
    if not sp: continue
    for wi, w in enumerate(words):
        prons = cmu.get(w, [])
        if len(prons) != 1 or wi + 1 >= len(words): continue
        stress = [s[-1] for s in prons[0] if s[-1].isdigit()]
        if not (2 <= len(stress) <= 4) or stress.count('1') != 1 or starts[wi + 1] >= len(sp): continue
        out.append({'lang': 'en', 'wav': f"fleurs/en_us/dev/{f.split('/')[-1][:-4]}.wav", 'a': sp[starts[wi]][0] * 0.02, 'b': sp[starts[wi + 1]][0] * 0.02, 'expected': str(stress.index('1')),
                    'item': {'id': w, 'word': w, 'syllables': ['x'] * len(stress), 'stress': stress.index('1'), 'phones': [p for p in ph[wi] if p in vocab]}})
out = [o for o in out if 0.25 <= o['b'] - o['a'] <= 1.5]
json.dump(out, open('bench.json', 'w'), ensure_ascii=False)
from collections import Counter
print(Counter(o['lang'] for o in out)); print({l: Counter(o['expected'] for o in out if o['lang'] == l).most_common(6) for l in ('ja', 'zh', 'en')})
