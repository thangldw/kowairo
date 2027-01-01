import { percentile } from '../dsp/util.js';
import { BROKEN } from './phrases.js';

// The voice check: a fixed set per language, so a later check can be compared with an earlier one.
// Change anything here and `version` must go up; results of different versions are not compared.
//   ears:  items whose melody is hummed for the listening part
//   clips: native sentences to say back (audio/shadow/), never offered as practice sentences
//   words: read aloud only when the phoneme model is on the device. Without it the contour scorer
//          is right about half the time on real voices, too unsure to rank anybody by.
export const PROBE = {
  version: 2,
  ja: { ears: ['箸1', '橋2', '飴0', '先生3'], clips: ['ja/01.mp3', 'ja/04.mp3'], words: ['箸1', '橋2', '鼻0', '猫1', '山2', '友達0', '先生3', '食べる2'] },
  zh: { ears: ['妈1', '麻2', '马3', '骂4'], clips: ['zh/03.mp3', 'zh/04.mp3'], words: ['妈1', '麻2', '马3', '骂4', '老师31', '中国12', '电话44', '你好23'] },
  en: { ears: ['computer1', 'calendar0', 'information2', 'understand2'], clips: ['en/01.mp3', 'en/04.mp3'], words: ['record0', 'record1', 'hotel1', 'computer1', 'calendar0', 'information2', 'engineer2', 'photography1'] },
};
// News sentences about deaths or politicians, or that make no sense alone: fine in the library, not as a daily exercise.
const NOT_DAILY = new Set(['en/02.mp3', 'en/03.mp3', 'en/08.mp3', 'zh/05.mp3', 'zh/18.mp3', 'zh/22.mp3']);

// A reader who hardly moves their voice is no model for intonation: such clips stay in the library only.
const LIVELY_ST = 5.2;
export const lively = ({ pitch }) => {
  const st = pitch.map((p) => p[1]);
  return percentile(st, 0.95) - percentile(st, 0.05) >= LIVELY_ST;
};

export const usable = (lang, file) => !PROBE[lang].clips.includes(file) && !NOT_DAILY.has(file) && !BROKEN.has(file);

// Practice sentences in library order (short to long): those with a melody, outside the check. Each
// comes with `voices`: the clip files of its readers worth copying, the library's own reader first.
export const practiceClips = (lang, clips, melody) => clips
  .filter((c) => usable(lang, c.file))
  .map((c) => ({ ...c, voices: [c.file, ...(c.more || []).map((v) => v.file)].filter((f) => melody[f] && lively(melody[f])) }))
  .filter((c) => c.voices.length);
