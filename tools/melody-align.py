"""Step 1 of 2 for src/data/melody.js: runs the app's phoneme models over the shadowing library and
writes, per clip, the model output and the sounds expected for each written unit (word, Japanese
phrase or Chinese character). tools/melody-build.mjs then aligns them with the app's own code.

  uv run --python 3.12 --with onnxruntime --with numpy --with phonemizer-fork --with espeakng-loader --with janome \\
    tools/melody-align.py MODELS_DIR OUT_DIR
  node tools/melody-build.mjs OUT_DIR

MODELS_DIR holds en.onnx, en.json, ja.onnx, ja.json: the files named in src/phoneme/engine.js. The
English model was trained on many languages and also knows espeak's Mandarin phonemes, so it aligns
the Chinese clips; the unlicensed Mandarin model is not needed. Needs ffmpeg on PATH."""
import json, pathlib, re, subprocess, sys
import espeakng_loader, numpy as np, onnxruntime as ort
from janome.tokenizer import Tokenizer
from phonemizer.backend import EspeakBackend
from phonemizer.backend.espeak.wrapper import EspeakWrapper
from phonemizer.separator import Separator

EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
sess = {l: ort.InferenceSession(str(MODELS / f'{l}.onnx')) for l in ('en', 'ja')}
SEP = Separator(phone=' ', word='|', syllable='')
speak = {l: EspeakBackend(c, with_stress=False, language_switch='remove-flags') for l, c in (('en', 'en-us'), ('zh', 'cmn'))}
janome = Tokenizer()
KANA = re.compile(r'^[ァ-ヺー]+$')


def ja_units(text):
    """Phrases: a content word with the particles, auxiliaries and suffixes that follow it."""
    units = []
    for t in janome.tokenize(text):
        pos = t.part_of_speech.split(',')
        if pos[0] == '記号':
            if units: units[-1]['text'] += t.surface
            continue
        p = t.phonetic if KANA.match(t.phonetic) else {'Wi': 'ワイ', 'Fi': 'ファイ', '-': ''}.get(t.surface)
        glue = units and (pos[0] in ('助詞', '助動詞') or pos[1] in ('接尾', '非自立') or units[-1].pop('open', False))
        if p is None: return None
        if glue: units[-1]['text'] += t.surface; units[-1]['kana'] += p
        else: units.append({'text': t.surface, 'kana': p})
        if pos[0] == '接頭詞' or t.surface in ('Wi', '-'): units[-1]['open'] = True
    for u in units: u.pop('open', None)
    return units


def units_of(lang, text):
    if lang == 'ja': return ja_units(text)
    parts = text.split() if lang == 'en' else re.findall(r'[一-鿿][^一-鿿]*', text)
    if lang == 'zh' and re.search(r'[A-Za-z0-9]', text): return None
    # Whole sentence in one call, so weak forms and tone sandhi come out as in running speech; one
    # call per unit when the counts differ.
    def phones(s): return [w.split() for w in speak[lang].phonemize([s], separator=SEP, strip=True)[0].split('|') if w.strip()]
    each = [sum(phones(p), []) for p in parts]
    whole = phones(text)
    ph = whole if len(whole) == len(parts) else each
    return [{'text': t, 'phones': p} for t, p in zip(parts, ph)] if all(ph) else None


lib = json.loads((ROOT / 'audio/shadow/library.json').read_text())['clips']
index = []
for lang, clips in lib.items():
    m = 'ja' if lang == 'ja' else 'en'
    for c in [v | {'text': c['text']} for c in clips for v in [c, *c.get('more', [])]]:
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', ROOT / 'audio/shadow' / c['file'], '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(pcm, np.float32)
        y = np.pad(x, 3200)
        if m == 'en': y = (y - y.mean()) / (y.std() + 1e-7)
        s = sess[m]
        base = c['file'].replace('/', '-')[:-4]
        logits = s.run(None, {s.get_inputs()[0].name: y[None].astype(np.float32)})[0][0].astype(np.float32)
        logits.tofile(OUT / f'{base}.logits'); x.tofile(OUT / f'{base}.pcm')
        index.append({'file': c['file'], 'lang': lang, 'base': base, 'frames': logits.shape[0], 'vocab': logits.shape[1], 'text': c['text'], 'units': units_of(lang, c['text'])})
(OUT / 'index.json').write_text(json.dumps(index, ensure_ascii=False))
for m in ('en', 'ja'): (OUT / f'vocab-{m}.json').write_text((MODELS / f'{m}.json').read_text())
print(len(index), 'clips;', sum(1 for i in index if not i['units']), 'without a reading')
