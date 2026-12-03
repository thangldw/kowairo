"""Checks course labels against reference dictionaries and prints every disagreement.

  python3 tools/verify-content.py items.json accents.txt

items.json : node dump of all course items (see README)
accents.txt: kanjium pitch-accent list (github.com/mifunetoshiro/kanjium, data/source_files/raw)
Needs: pip install pypinyin cmudict
"""
import json, re, sys, unicodedata
import cmudict
from pypinyin import lazy_pinyin, Style

items = json.load(open(sys.argv[1]))
acc = {}
for line in open(sys.argv[2], encoding='utf-8'):
    parts = line.rstrip('\n').split('\t')
    if len(parts) == 3:
        acc.setdefault((parts[0], parts[1]), set()).update(int(n) for n in re.findall(r'\d+', parts[2]))

def hira(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)

report = {'ja': [], 'zh': [], 'en': []}
checked = {'ja': 0, 'zh': 0, 'en': 0}
missing = {'ja': [], 'zh': [], 'en': []}

for it in items['ja']:
    if it.get('kind'): continue
    ref = acc.get((it['k'], hira(it['kana']))) or acc.get((it['k'], it['kana']))
    if ref is None: missing['ja'].append(it['k']); continue
    checked['ja'] += 1
    if it['accent'] not in ref: report['ja'].append(f"{it['k']}（{it['kana']}）: course [{it['accent']}], dictionary {sorted(ref)}")

MARKS = {1: 'āēīōūǖ', 2: 'áéíóúǘ', 3: 'ǎěǐǒǔǚ', 4: 'àèìòùǜ'}
def cited(syl):
    return next((t for t, chars in MARKS.items() if any(c in chars for c in syl.lower())), 0)

def spoken(hanzi, cit):
    """Citation tones -> tones as spoken: 3+3 -> 2+3, 不 and 一 sandhi. Unmarked syllables stay neutral."""
    out = list(cit)
    for i, ch in enumerate(hanzi[:-1]):
        nxt = cit[i + 1]
        if cit[i] == 3 and nxt == 3: out[i] = 2
        elif ch == '不' and cit[i] == 4 and nxt == 4: out[i] = 2
        elif ch == '一' and cit[i] == 1: out[i] = 2 if nxt == 4 else 4 if nxt in (1, 2, 3) else 1
    return out

neutral = []
for it in items['zh']:
    if it.get('kind'): continue
    cit = [cited(s) for s in it['py']]
    ref = [int(p[-1]) % 5 for p in lazy_pinyin(it['hanzi'], style=Style.TONE3, neutral_tone_with_five=True)]
    checked['zh'] += 1
    # 1) the pinyin written in the course against the dictionary's citation tones
    diff = [i for i in range(len(cit)) if cit[i] != ref[i]]
    if any(cit[i] != 0 for i in diff): report['zh'].append(f"{it['hanzi']} {' '.join(it['py'])}: citation {cit}, dictionary {ref}")
    elif diff: neutral.append(it['hanzi'])
    # 2) the spoken tones the app scores against the sandhi rules applied to that pinyin
    if spoken(it['hanzi'], cit) != it['tones']: report['zh'].append(f"{it['hanzi']}: scored as {it['tones']}, sandhi rules give {spoken(it['hanzi'], cit)}")

cmu = cmudict.dict()
for it in items['en']:
    if it.get('kind'): continue
    prons = cmu.get(it['word'].lower())
    if not prons: missing['en'].append(it['word']); continue
    checked['en'] += 1
    stresses = set()
    for p in prons:
        vowels = [ph[-1] for ph in p if ph[-1].isdigit()]
        if len(vowels) == len(it['syllables']): stresses.update(i for i, v in enumerate(vowels) if v == '1')
    if not stresses: report['en'].append(f"{it['word']}: course has {len(it['syllables'])} syllables, dictionary {sorted({sum(ph[-1].isdigit() for ph in p) for p in prons})}")
    elif it['stress'] not in stresses: report['en'].append(f"{it['word']} ({'·'.join(it['syllables'])}): course stress {it['stress']}, dictionary {sorted(stresses)}")

for lang in ('ja', 'zh', 'en'):
    print(f"{lang}: checked {checked[lang]}, disagreements {len(report[lang])}, not in dictionary {len(missing[lang])} {missing[lang]}")
    for line in report[lang]: print('   ', line)
print(f"zh: neutral-tone syllables this dictionary lists with a full tone (lexical neutral tone, not checkable here): {neutral}")
