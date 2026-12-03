// Japanese pitch accent on real speech: JSUT basic5000 phrases with hand H/L labels per mora
// (DynamicSuperb/JapanesePitchAccentRecognition_JSUT-basic5000Phrase).
// usage: node tools/ja-accent-bench.mjs <dir with meta.json and wav/*.raw>
import { readFileSync } from 'node:fs';
import { DRIVERS } from '../src/scoring/langs.js';
import { analyze } from '../src/scoring/analyze.js';
import { splitMorae } from '../src/lang/kana.js';

// 16-bit PCM WAV, mono.
function decodeWav(buf) {
  let off = 12, sampleRate = 16000;
  while (off < buf.length) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') sampleRate = buf.readUInt32LE(off + 12);
    if (id === 'data') {
      const samples = new Float32Array(size / 2);
      for (let i = 0; i < samples.length; i++) samples[i] = buf.readInt16LE(off + 8 + 2 * i) / 32768;
      return { samples, sampleRate };
    }
    off += 8 + size + (size & 1);
  }
  throw new Error('no data chunk');
}

const dir = process.argv[2];
const meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'));
export function accentOf(label) {
  if (label[0] === 'H') return 1;
  const i = label.indexOf('L', 1);
  return i < 0 ? 0 : i;
}
let n = 0, right = 0, uncertain = 0, wrong = 0, skipped = 0, offSet = 0;
const conf = {};
for (const m of meta) {
  const kana = m.kana.replace(/[[\]]/g, '');
  const morae = splitMorae(kana);
  if (morae.length !== m.label.length) { skipped++; continue; }
  const accent = accentOf(m.label);
  const item = { kana, accent: accent === morae.length ? 0 : accent };
  if (!DRIVERS.ja.candidateIds(item).includes(String(item.accent))) { offSet++; continue; }
  const wav = decodeWav(readFileSync(`${dir}/wav/${m.file}.raw`));
  const out = analyze(wav.samples, wav.sampleRate, item, 'ja');
  if (!out.result) { skipped++; continue; }
  n++;
  const v = out.result.verdict;
  if (v === 'match') right++; else if (v === 'uncertain') uncertain++; else wrong++;
  const key = `${accent === 0 ? 'heiban' : accent === 1 ? 'atamadaka' : 'nakadaka'}`;
  (conf[key] ||= { n: 0, match: 0, detectedRight: 0 }).n++;
  conf[key].match += v === 'match';
  conf[key].detectedRight += out.result.detectedId === out.result.expectedId;
}
console.log(`${n} phrases scored, ${skipped} skipped (mora count mismatch or no voice), ${offSet} with the drop after a special mora`);
console.log(`verdict: match ${(100 * right / n).toFixed(1)}%, uncertain ${(100 * uncertain / n).toFixed(1)}%, mismatch (false alarm on a native) ${(100 * wrong / n).toFixed(1)}%`);
for (const [k, c] of Object.entries(conf)) console.log(`  ${k}: ${c.n}, verdict match ${(100 * c.match / c.n).toFixed(0)}%, best pattern = labelled ${(100 * c.detectedRight / c.n).toFixed(0)}%`);
