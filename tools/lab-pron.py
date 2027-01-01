"""Checks the English lab words against CMUdict and writes their pronunciations.

  python3 tools/lab-pron.py            check, then rewrite src/data/lab/en-pron.js
  python3 tools/lab-pron.py --check    check only

For every word: the marked letters must be read the way the group says (or be silent), and the
stress must be one CMUdict lists for that number of syllables. Per-sound scoring needs the symbols of
the phoneme model, so those come from data/en-lexicon.txt. Needs: pip install cmudict, node.
"""
import json, os, re, subprocess, sys
import cmudict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DUMP = """
import { EN_LAB } from './src/data/lab/en.js'; import { EN_PHONES } from './src/phoneme/en-phones.js';
console.log(JSON.stringify({ lab: EN_LAB, phones: EN_PHONES }));"""
data = json.loads(subprocess.run(['node', '--input-type=module', '-e', DUMP], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
cmu = cmudict.dict()
for w in ('cough', 'coffee', 'dogs'): cmu[w].sort(key=lambda p: not any(x.startswith('AO') for x in p))  # /ɔː/, as the course prints it
lexicon = dict(line.rstrip('\n').split('\t', 1) for line in open(f'{ROOT}/data/en-lexicon.txt', encoding='utf-8') if '\t' in line)

IPA = {'AA': 'ɑː', 'AE': 'æ', 'AH0': 'ə', 'AH': 'ʌ', 'AO': 'ɔː', 'AW': 'aʊ', 'AY': 'aɪ', 'B': 'b', 'CH': 'tʃ', 'D': 'd', 'DH': 'ð', 'EH': 'e',
       'ER0': 'ər', 'ER': 'ɝː', 'EY': 'eɪ', 'F': 'f', 'G': 'ɡ', 'HH': 'h', 'IH': 'ɪ', 'IY0': 'i', 'IY': 'iː', 'JH': 'dʒ', 'K': 'k', 'L': 'l', 'M': 'm',
       'N': 'n', 'NG': 'ŋ', 'OW': 'oʊ', 'OY': 'ɔɪ', 'P': 'p', 'R': 'r', 'S': 's', 'SH': 'ʃ', 'T': 't', 'TH': 'θ', 'UH': 'ʊ', 'UW': 'uː', 'V': 'v',
       'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ'}
# What each reading label must look like in CMUdict (stress digits dropped; several spellings allowed).
WANT = {'/æ/': ['AE'], '/eɪ/': ['EY'], '/ɔː/': ['AO', 'AA'], '/ɑː/': ['AA', 'AO'], '/ə/': ['AH'], '/ɪ/': ['IH', 'AH'], '/iː/': ['IY'], '/e/': ['EH'], '/aɪ/': ['AY'],
        '/oʊ/': ['OW'], '/ʌ/': ['AH'], '/uː/': ['UW'], '/juː/': ['Y UW'], '/ʊ/': ['UH'], '/aʊ/': ['AW'], '/ɝː/': ['ER'], '/ɑːr/': ['AA R'], '/ɔːr/': ['AO R'],
        '/er/': ['EH R'], '/ɪr/': ['IH R', 'IY R'], '/k/': ['K'], '/s/': ['S'], '/z/': ['Z'], '/ʃ/': ['SH'], '/ʒ/': ['ZH'], '/tʃ/': ['CH'], '/dʒ/': ['JH'],
        '/ɡ/': ['G'], '/ks/': ['K S'], '/ɡz/': ['G Z'], '/θ/': ['TH'], '/ð/': ['DH'], '/t/': ['T'], '/d/': ['D'], '/f/': ['F'], '/h/': ['HH'],
        '/ɪd/': ['AH D', 'IH D'], '/ɪz/': ['AH Z', 'IH Z'], '/ʃən/': ['SH AH N'], '/ʒən/': ['ZH AH N'], '/tʃən/': ['CH AH N'], '/eɪt/': ['EY T'], '/ət/': ['AH T', 'IH T'],
        '/tʃər/': ['CH ER'], '/ʒər/': ['ZH ER'], '/ʃər/': ['SH ER'], '/aɪs/': ['AY S'], '/ɪs/': ['AH S', 'IH S'], '/iːs/': ['IY S'], '/ʌf/': ['AH F'],
        '/ɔːf/': ['AO F', 'AA F'], '/ɔːt/': ['AO T', 'AA T']}
SOUND_OF = {'k': 'K', 'w': 'W', 'b': 'B', 't': 'T', 'l': 'L', 's': 'S Z', 'g': 'G JH', 'h': 'HH', 'gh': 'G F'}
VOWEL_LETTERS = 'aeiouy'
bare = lambda p: re.sub(r'\d', '', p)
problems, out = [], {}

def vowel_index(word, at):  # how many vowel groups start before the marked letters
    return len(re.findall(r'[aeiouy]+', word[:at].lower()))

def find(word, label, a, b):
    """The first CMUdict pronunciation that reads word[a:b] as `label`, with where: (pron, start, end), or None."""
    marked = word[a:b].lower()
    for pron in cmu.get(word.lower(), []):
        phones = [bare(p) for p in pron]
        if label in ('câm', 'có đọc'):
            if any(p in phones for p in SOUND_OF[marked].split()) == (label == 'có đọc'): return pron, 0, 0
            continue
        for want in WANT[label]:
            w = want.split()
            for i in range(len(phones) - len(w) + 1):
                if phones[i:i + len(w)] != w: continue
                # The match must sit about where the letters do, so "a" in "banana" is not matched by another a.
                if abs(i / len(phones) - a / len(word)) < 0.34: return pron, i, i + len(w)
    return None

ONSETS = set('P B T D K G F V TH DH S Z SH ZH CH JH M N L R W Y HH'.split()) | {
    'P R', 'P L', 'B R', 'B L', 'T R', 'D R', 'K R', 'K L', 'G R', 'G L', 'F R', 'F L', 'TH R', 'SH R', 'S P', 'S T', 'S K', 'S M', 'S N', 'S L', 'S W', 'T W', 'K W',
    'S P R', 'S T R', 'S K R', 'S K W', 'S P L', 'K Y', 'M Y', 'B Y', 'P Y', 'F Y', 'HH Y', 'N Y'}
# CMUdict entries that differ from what learner's dictionaries print for American English.
FIX = {'ability': '/əˈbɪləti/', 'toothbrush': '/ˈtuːθbrʌʃ/', 'thirty': '/ˈθɝːti/', 'library': '/ˈlaɪbreri/', 'every': '/ˈevri/', 'usual': '/ˈjuːʒuəl/',
       'unhappy': '/ʌnˈhæpi/', 'chemistry': '/ˈkemɪstri/', 'practice': '/ˈpræktɪs/', 'remembering': '/rɪˈmembərɪŋ/'}
def ipa(word, pron, stress=None, span=None):
    """Learner's-dictionary style: secondary stress only before the main one and not next to it. `stress`: index
    of the main stress. `span`: (start, end, text), phones printed as the group's own label."""
    if word.lower() in FIX: return FIX[word.lower()]
    phones = [bare(p) for p in pron]
    vowels = [i for i, p in enumerate(pron) if p[-1].isdigit()]
    main = stress if stress is not None else next((k for k, i in enumerate(vowels) if pron[i][-1] == '1'), 0)
    marks = {}
    if len(vowels) > 1:
        for k, i in enumerate(vowels):
            if k != main and not (pron[i][-1] in '12' and k < main - 1): continue
            start, floor = i, max([v + 1 for v in vowels if v < i], default=0)
            while start > floor and ' '.join(phones[start - 1:i]) in ONSETS: start -= 1
            marks[0 if floor == 0 else start] = 'ˈ' if k == main else 'ˌ'
    text = ''
    for i, p in enumerate(pron):
        text += marks.get(i, '')
        if span and span[0] <= i < span[1]: text += span[2] if i == span[0] else ''
        else: text += IPA.get(p) or IPA[bare(p)]
    return '/' + re.sub(r'ər([ˈˌ])(?=[aeiouæɑɔəɛɪʊʌɝ])', r'ə\1r', text) + '/'

for g in data['lab']['sound']['groups']:
    for r in g['readings']:
        for w in r['words']:
            hit = find(w['show'], r['label'], w['from'], w['to'])
            if not hit: problems.append(f"{g['id']} {w['show']}: not {r['label']} in CMUdict {[' '.join(p) for p in cmu.get(w['show'].lower(), [])]}"); continue
            phones = lexicon.get(w['show'].lower())
            if not phones: problems.append(f"{g['id']} {w['show']}: not in the lexicon")
            pron, i, j = hit
            # A stress mark inside the matched sounds would be lost, and silent letters have no sounds to print.
            span = (i, j, r['label'].strip('/')) if j > i else None
            entry = [ipa(w['show'], pron, span=span), phones]
            if out.setdefault(w['show'], entry)[0] != entry[0]: problems.append(f"{w['show']}: two transcriptions {out[w['show']][0]} {entry[0]}")

is_vowel = re.compile('[aeiouæɑɒɔəɚɛɜɪʊʌᵻɐ]')  # as in src/phoneme/english.js
no_stress_model = []
for g in data['lab']['beat']['groups']:
    for it in g['items']:
        n = len(it['syllables'])
        pron = next((p for p in cmu.get(it['word'].lower(), [])
                     if len(v := [x[-1] for x in p if x[-1].isdigit()]) == n and v[it['stress']] == '1'), None)
        if not pron: problems.append(f"{g['id']} {'·'.join(it['syllables'])}: stress {it['stress'] + 1} not in CMUdict {[' '.join(p) for p in cmu.get(it['word'].lower(), [])]}"); continue
        phones = data['phones'].get(f"{it['word']}{it['stress']}") or lexicon.get(it['word'].lower())
        if not phones: problems.append(f"{g['id']} {it['word']}: not in the lexicon"); continue
        if sum(bool(is_vowel.search(p)) for p in phones.split()) != n: no_stress_model.append(it['word'])
        out[it['id'][2:]] = [ipa(it['word'], pron, it['stress']), phones]

for p in problems: print('PROBLEM', p)
print(f"{len(out)} words checked, {len(problems)} problems")
print('stress scored from pitch only (vowel count of the lexicon entry differs):', no_stress_model)
if problems: sys.exit(1)
if '--check' not in sys.argv:
    body = ''.join(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)},\n" for k, v in sorted(out.items()))
    open(f'{ROOT}/src/data/lab/en-pron.js', 'w', encoding='utf-8').write(
        '// Generated by tools/lab-pron.py: [IPA shown after answering (CMUdict), symbols for per-sound scoring\n'
        '// (data/en-lexicon.txt)] for every English lab word. Stress words are keyed with their stressed syllable.\n'
        f'export const EN_PRON = {{\n{body}}};\n')
