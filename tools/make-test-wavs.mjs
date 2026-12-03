// Writes synthetic takes as 48 kHz WAV files, used as a fake microphone by tools/e2e.py.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { passage, produceEn, produceJa, produceZh, sentence } from '../test/helpers/produce.js';

const SR = 48000;
const out = process.argv[2];
mkdirSync(out, { recursive: true });

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

const opts = { sr: SR, lead: 0.6, tail: 2.5 };
const takes = {
  'ja-accent1': produceJa(3, 1, { ...opts, gaps: [false, true, false] }),
  'ja-accent0': produceJa(3, 0, { ...opts, gaps: [false, true, false] }),
  'zh-44': produceZh([4, 4], opts),
  'en-stress1': produceEn(2, 1, opts),
  'en-rise': sentence(6, opts),
  'shadow-ref': passage({ sr: SR }),
  'shadow-take': passage({ ...opts, baseHz: 220, seed: 5, onlyFirst: true }),
};
for (const [name, x] of Object.entries(takes)) writeFileSync(join(out, `${name}.wav`), wav(x));
