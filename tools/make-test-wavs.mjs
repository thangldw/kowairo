// Writes synthetic takes as 48 kHz WAV files, used as a fake microphone by tools/e2e.py.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MELODY } from '../src/data/melody.js';
import { phrasesOf } from '../src/data/phrases.js';
import { passage, produceEn, produceJa, produceZh, sentence } from '../test/helpers/produce.js';

const ROOT = join(import.meta.dirname, '..');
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

// Native clips standing in for a learner: one voice-check sentence, a practice sentence, free speech.
const clip = (name, ...files) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...files.flatMap((f) => ['-i', join(ROOT, 'audio/shadow/en', f)]),
  '-filter_complex', `${files.map((_, i) => `[${i}:a]`).join('')}concat=n=${files.length}:v=0:a=1`, '-ar', String(SR), '-ac', '1', join(out, `${name}.wav`)]);
clip('voice-en', '01.mp3');
clip('voice-en05', '05.mp3');
clip('voice-en07', '07.mp3');
clip('free-en', '01.mp3', '05.mp3', '02.mp3');
// The same practice sentence phrase by phrase, for the drill.
phrasesOf('en/07.mp3').forEach(([a, b], i) => {
  const { units } = MELODY['en/07.mp3'];
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(units[a][1] - 0.05), '-to', String(units[b - 1][2] + 0.05), '-i', join(ROOT, 'audio/shadow/en/07.mp3'),
    '-af', 'adelay=300,apad=pad_dur=2', '-ar', String(SR), '-ac', '1', join(out, `voice-en07-${i}.wav`)]);
});

// Takes for the blocks that need the models: the voices that come with macOS say the words and the
// reading passages. They show that the path works, not how well people are scored.
if (process.platform === 'darwin') {
  const { PASSAGES } = await import('../src/data/passages.js');
  const speak = (name, voice, text) => {
    execFileSync('say', ['-v', voice, '-o', join(out, `${name}.aiff`), text]);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(out, `${name}.aiff`), '-ar', '48000', '-ac', '1', '-af', 'adelay=300,apad=pad_dur=2', join(out, `${name}.wav`)]);
  };
  // Japanese by its kana: the voice may read a kanji another way than the passage asks.
  const passage = (lang) => PASSAGES[lang].map((s) => s.words.map(([t, said, after = '']) => (lang === 'ja' ? said : t) + after).join(lang === 'en' ? ' ' : '')).join(' ');
  for (const [name, voice, text] of [['ja-ashita0', 'Kyoko', 'あした'], ['ja-ame-hll', 'Kyoko', '雨が'], ['en-word', 'Samantha', 'important'], ['zh-word', 'Tingting', '工作'],
    ['read-ja', 'Sandy (Japanese (Japan))', passage('ja')], ['read-en', 'Samantha', passage('en')], ['read-zh', 'Tingting', passage('zh')]]) speak(name, voice, text);
}
