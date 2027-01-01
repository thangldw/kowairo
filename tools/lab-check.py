"""Checks the Japanese and Mandarin practice labs (src/data/lab/) against reference dictionaries.

  python3 tools/lab-check.py accents.txt

accents.txt: kanjium pitch-accent list (github.com/mifunetoshiro/kanjium, data/source_files/raw)
Needs node and: pip install pypinyin

Prints every disagreement, and every entry the dictionary does not hold, so that nothing passes
silently. Exits with 1 if anything disagrees.
"""
import json, re, subprocess, sys
from pathlib import Path
from pypinyin import Style, pinyin

ROOT = Path(__file__).resolve().parent.parent
LABS = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import { LABS } from './src/data/lab/index.js'; console.log(JSON.stringify(LABS))"], cwd=ROOT))
bad, unlisted, n = [], [], {'ja': 0, 'zh': 0}

# ---------- Japanese ----------

accents = {}
for line in open(sys.argv[1], encoding='utf-8'):
    p = line.rstrip('\n').split('\t')
    if len(p) == 3: accents.setdefault((p[0], p[1] or p[0]), []).extend(int(x) for x in re.findall(r'\d+', p[2]))

hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
READINGS = {}
for (k, r), a in accents.items(): READINGS.setdefault(k, {}).setdefault(hira(r), []).extend(a)

def morae(kana):
    out = []
    for c in kana:
        if c in 'ゃゅょぁぃぅぇぉャュョァィゥェォ' and out: out[-1] += c
        else: out.append(c)
    return out

for g in LABS['ja']['beat']['groups']:
    for it in g['items']:
        n['ja'] += 1
        at, k, kana, a = f"ja/{g['id']} {it['k']} {it['kana']}{it['accent']}", it['k'], it['kana'], it['accent']
        m = morae(kana)
        if g['id'] == 'masu':  # a rule without exceptions: after ま, せ or しょ
            want = len(m) - 1 if kana.endswith(('ます', 'ません', 'ましょう')) else len(m) - 2 if kana.endswith('ました') else None
            if a != want: bad.append(f'{at}: the rule gives {want}')
            continue
        if g['id'] == 'loan3':  # third mora from the end, or one earlier when that one cannot carry the drop
            at3 = len(m) - 2
            if m[at3 - 1] in 'ーンッ': at3 -= 1
            if a != at3: bad.append(f'{at}: the rule gives {at3}')
        ref = READINGS.get(k, {}).get(hira(kana))
        if ref is None: unlisted.append(at)
        elif a not in ref: bad.append(f'{at}: dictionary {ref}')
        elif a != ref[0]: print(f'note: {at} is not the first accent listed: {ref}')

NEXT = {'m': 'ぱぴぷぺぽばびぶべぼまみむめも', 'n': 'たちつてとだぢづでどなにぬねのらりるれろざじずぜぞ', 'ng': 'かきくけこがぎぐげご'}
VOICELESS = set('かきくけこさしすせそたちつてとはひふへほぱぴぷぺぽっ')
for g in LABS['ja']['sound']['groups']:
    for r in g['readings']:
        for w in r['words']:
            n['ja'] += 1
            show, other = w['show'], w['other']
            at = f"ja/{g['id']} {show} {other or ''}"
            kana, kanji = (other, show) if g.get('hide') else (show, other)
            if g['id'] in ('hon', 'fun'):  # counters: the dictionary lists few, so the rule is checked instead
                before = kana[:-2][-2:] if kana[:-2].endswith(('よん', 'さん', 'せん', 'なん')) else kana[:-2][-1:]
                want = {'hon': 'ぽん' if before == 'っ' else 'ぼん' if before in ('さん', 'せん', 'なん') else 'ほん',
                        'fun': 'ぷん' if before in ('っ', 'よん', 'さん', 'なん') else 'ふん'}[g['id']]
                if r['label'] != want: bad.append(f'{at}: the rule gives {want}')
                continue
            if kanji:
                base, spelled = (kana[:-1], kanji[:-1]) if g['id'] in ('wa', 'e') and w['to'] == len(show) else (kana, kanji)
                if spelled not in READINGS: unlisted.append(at)
                elif hira(base) not in READINGS[spelled]: bad.append(f'{at}: dictionary {sorted(READINGS[spelled])}')
            after = show[w['to']:w['to'] + 1]
            if g['id'] == 'n':
                want = next((lab for lab, set_ in NEXT.items() if after and after in set_), 'mũi, lưỡi không chạm')
                if r['label'] != want: bad.append(f'{at}: ん before {after or "the end"} is {want}')
            if g['id'] == 'dev' and (not after or after in VOICELESS) != (r['label'] == 'chỉ còn hơi'): bad.append(f'{at}: {after}')
            if g['id'] in ('ichi', 'hon', 'fun', 'hito', 'hi', 'sei') and r['label'] not in kana: bad.append(f"{at}: no {r['label']}")

# ---------- Mandarin ----------

MARKS = {1: 'āēīōūǖ', 2: 'áéíóúǘ', 3: 'ǎěǐǒǔǚ', 4: 'àèìòùǜ'}
PLAIN = {c: p for chars in MARKS.values() for c, p in zip(chars, 'aeiouü')}
cited = lambda syl: next((t for t, chars in MARKS.items() if any(c in chars for c in syl)), 0)
plain = lambda syl: ''.join(PLAIN.get(c, c) for c in syl)

def spoken(hanzi, cit, ordinal):
    """Citation tones to tones as spoken: 3+3 becomes 2+3, and the sandhi of 不 and 一."""
    out = list(cit)
    for i, ch in enumerate(hanzi[:-1]):
        nxt = 4 if hanzi[i:i + 2] == '一个' else cit[i + 1]
        if cit[i] == 3 and nxt == 3: out[i] = 2
        elif ch == '不' and nxt == 4: out[i] = 2
        elif ch == '一' and not ordinal: out[i] = 2 if nxt == 4 else 4 if nxt in (1, 2, 3) else 1
    return out

def check_pinyin(at, hanzi, py):
    """The pinyin against the dictionary; a syllable we write as neutral must be neutral or listed with a tone there."""
    ref = [{'不': 'bù', '一': 'yī'}.get(c, x[0]) for c, x in zip(hanzi, pinyin(hanzi, style=Style.TONE))]  # some phrases carry sandhi
    if len(ref) != len(py): bad.append(f'{at}: {ref}'); return
    for ours, theirs in zip(py, ref):
        if ours == theirs or (plain(ours) == plain(theirs) and cited(ours) == 0): continue
        every = {x for x in pinyin(hanzi, style=Style.TONE, heteronym=True)[py.index(ours)]}
        (unlisted if ours in every else bad).append(f'{at}: {ours}, dictionary {theirs}')
    if any(cited(o) == 0 and cited(t) for o, t in zip(py, ref)): print(f'note: {at}: neutral here, full tone in the dictionary {ref}')

def value(syl, i):
    """Which reading of the marked letter the spelling rules give, for the pinyin groups."""
    s = plain(syl); ini = re.match(r'(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?', s).group(0); fin = s[len(ini):]
    front = ini in ('j', 'q', 'x', 'y')
    return {
        'i': 'ư, lưỡi cong' if ini in ('zh', 'ch', 'sh', 'r') else 'ư, lưỡi phẳng' if ini in ('z', 'c', 's') else 'i',
        'u': 'ü' if front else 'u',
        'e': {'e': 'ơ, lưỡi cao', 'ei': 'ê', 'en': 'ơ ngắn', 'eng': 'ơ ngắn', 'ie': 'e', 'ue': 'e'}.get(fin),
        'a': 'ê hoặc e' if fin == 'ian' else 'a sau' if fin in ('ao', 'ang') else 'a trước' if fin in ('a', 'ai', 'an') else None,
        'o': 'u hơi mở' if fin == 'ong' else 'ô' if fin == 'ou' else 'uô' if fin == 'uo' or (fin == 'o' and ini in 'bpmf') else None,
        'hid': 'ü-n' if fin == 'un' and front else {'iu': 'i-ô-u', 'ui': 'u-ê-i', 'un': 'u-ơ-n'}.get(fin),
    }.get(i)

for g in LABS['zh']['sound']['groups']:
    for r in g['readings']:
        for w in r['words']:
            n['zh'] += 1
            hanzi, py = (w['show'], w['other'].split(' ')) if g.get('hide') else (w['other'], w['show'].split(' '))
            at = f"zh/{g['id']} {hanzi} {' '.join(py)}"
            check_pinyin(at, hanzi, py)
            cit = [cited(s) for s in py]
            if spoken(hanzi, cit, False) != cit: bad.append(f'{at}: tone sandhi applies, so the marks are not what is said')
            if g.get('hide'):
                if py[w['from']] != r['label']: bad.append(f"{at}: listed under {r['label']}")
            elif value(py[0], g['id']) != r['label']: bad.append(f"{at}: listed under {r['label']}, spelling gives {value(py[0], g['id'])}")

for g in LABS['zh']['beat']['groups']:
    for it in g['items']:
        n['zh'] += 1
        at = f"zh/{g['id']} {it['hanzi']} {' '.join(it['py'])} {it['tones']}"
        check_pinyin(at, it['hanzi'], it['py'])
        want = spoken(it['hanzi'], [cited(s) for s in it['py']], 'Số thứ tự' in it.get('note', '') or it['hanzi'] == '星期一')
        if want != it['tones']: bad.append(f'{at}: rules give {want}')

print(f"{n['ja']} Japanese and {n['zh']} Mandarin entries checked, {len(bad)} disagree, {len(unlisted)} not in the dictionary as such")
for b in bad: print('  WRONG', b)
for u in unlisted: print('  not listed', u)
sys.exit(1 if bad else 0)
