// Native recordings for course items: checks each downloaded recording with the app's own scorers
// (every sound heard as intended, and the item's pitch accent / tones / stress where it has one),
// then writes the accepted ones as small mp3 files with their credits.
// usage: node tools/native-audio.mjs <found.json> <info.json> <logp dir from native-infer.py> <raw dir> <out audio dir>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { LESSONS } from '../src/data/index.js';
import { DRIVERS } from '../src/scoring/langs.js';
import { pitchItem } from '../src/scoring/listen-pitch.js';
import { assessAccent } from '../src/scoring/ja-accent.js';
import { trackPitch } from '../src/dsp/pitch.js';
import { scoreJapanese, spokenKana } from '../src/phoneme/japanese.js';
import { scoreMandarin, spokenPinyin } from '../src/phoneme/mandarin.js';
import { scoreEnglish, scoreStress, spokenPhones } from '../src/phoneme/english.js';

const [foundPath, infoPath, lpDir, rawDir, outDir] = process.argv.slice(2);
const found = JSON.parse(readFileSync(foundPath, 'utf8')), info = JSON.parse(readFileSync(infoPath, 'utf8'));
const PAD = 0.2;
const itemOf = (lang, id) => LESSONS[lang].groups.flatMap((g) => g.items).find((it) => it.id === id);
const vocabs = {};
function load(name) {
  const key = name.replace(/\.[^.]+$/, '');
  if (!existsSync(`${lpDir}/${key}.json`)) return null;
  const m = JSON.parse(readFileSync(`${lpDir}/${key}.json`, 'utf8'));
  if (!vocabs[m.vocab]) { const v = JSON.parse(readFileSync(m.vocab, 'utf8')), a = []; for (const [t, i] of Object.entries(v)) a[i] = t; vocabs[m.vocab] = a; }
  const lb = readFileSync(`${lpDir}/${key}.logp`), xb = readFileSync(`${lpDir}/${key}.f32`);
  return { ...m, vocab: vocabs[m.vocab], logp: new Float32Array(lb.buffer, lb.byteOffset, lb.byteLength / 4), x: new Float32Array(xb.buffer, xb.byteOffset, xb.byteLength / 4) };
}
// Returns null when accepted, else the reason.
function check(lang, item, r) {
  if (lang === 'ja') {
    const kana = spokenKana(item);
    if (!kana) return 'no kana target';
    const s = scoreJapanese(r.logp, r.frames, r.vocabSize, r.vocab, kana);
    if (!s) return 'not aligned';
    if (s.morae.some((m) => m.verdict === 'wrong')) return `sound heard as another: ${s.morae.filter((m) => m.verdict === 'wrong').map((m) => m.kana).join('')}`;
    const model = item.kind === 'listen' ? pitchItem('ja', item) : item;
    if (model && model.accent !== undefined) {
      const padded = new Float32Array(r.x.length + 2 * PAD * 16000); padded.set(r.x, PAD * 16000);
      const a = assessAccent(padded, s.morae.map((m) => m.onset), DRIVERS.ja.candidateIds(model), DRIVERS.ja.expectedId(model));
      if (!a || a.verdict !== 'match') return `pitch accent ${a ? a.verdict : 'not measured'} (heard ${a?.detectedId}, want ${DRIVERS.ja.expectedId(model)})`;
    }
    return null;
  }
  if (lang === 'zh') {
    const t = spokenPinyin(item);
    if (!t) return 'no pinyin target';
    const s = scoreMandarin(r.logp, r.frames, r.vocabSize, r.vocab, t);
    if (!s) return 'not aligned';
    const bad = s.syllables.filter((x) => x.verdict !== 'ok');
    return bad.length ? `syllable ${bad.map((x) => `${x.shown}(${x.notes.join(';')})`).join(' ')}` : null;
  }
  const phones = spokenPhones(item);
  if (!phones) return null; // letter names: no phoneme target, Wiktionary's curated US recording is kept
  const s = scoreEnglish(r.logp, r.frames, r.vocabSize, r.vocab, phones);
  if (!s) return 'not aligned';
  const wrong = s.sounds.filter((x) => x.verdict === 'wrong').length, unclear = s.sounds.filter((x) => x.verdict === 'unclear').length;
  if (wrong || unclear) return `sounds wrong ${wrong}, unclear ${unclear}`;
  if (item.syllables?.length >= 2) {
    const st = scoreStress(r.logp, r.frames, r.vocabSize, r.vocab, phones, trackPitch(r.x, 16000), item);
    if (st && st.verdict === 'mismatch') return `stress heard on syllable ${st.detected + 1}`;
  }
  return null;
}
const strip = (html) => (html || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
mkdirSync(outDir, { recursive: true });
const credits = {}, report = { accepted: 0, rejected: 0, missing: 0, reasons: [] };
let n = 0;
for (const [key, names] of Object.entries(found)) {
  const [id, lang] = key.split('|'), item = itemOf(lang, id);
  if (!item) continue;
  for (const name of names) {
    const r = load(name);
    if (!r) { report.missing++; continue; }
    const why = check(lang, item, r);
    if (why) { report.rejected++; report.reasons.push(`${lang} ${id} ${name}: ${why}`); continue; }
    const file = `${lang}/${String(++n).padStart(4, '0')}.mp3`;
    mkdirSync(`${outDir}/${lang}`, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${rawDir}/${name}`, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,loudnorm=I=-18:TP=-2,aresample=24000', '-ac', '1', '-b:a', '48k', `${outDir}/${file}`]);
    const i = info[name] || {};
    (credits[lang] ||= {})[id] = { file, source: i.page, author: strip(i.artist), license: i.license };
    report.accepted++;
    break;
  }
}
writeFileSync(`${outDir}/native.json`, JSON.stringify(credits, null, 1));
console.log(`accepted ${report.accepted}, rejected ${report.rejected}, not downloaded ${report.missing}`);
for (const r of report.reasons) console.log('  rejected', r);
