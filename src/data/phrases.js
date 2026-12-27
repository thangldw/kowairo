// Where a practice sentence is cut into pieces short enough to say in one breath.
// English is cut by hand into thought groups. Japanese and Chinese are cut at punctuation and at
// the native speaker's own pauses.
import { median } from '../dsp/util.js';
import { MELODY } from './melody.js';

const EN = {
  'en/05.mp3': 'There are many beaches, | due to Auckland\'s straddling of two harbours. | The most popular ones | are in three areas.',
  'en/06.mp3': null, // the recording ends in words that do not belong to the sentence
  'en/07.mp3': 'This became common practice, | but the iron caused more wear | on the wooden wheels of the wagons.',
  'en/08.mp3': 'It is Martelly\'s | fifth CEP in four years.',
  'en/09.mp3': 'The East African Islands | are in the Indian Ocean | off the eastern coast of Africa.',
  'en/10.mp3': 'Some patients might have contracted the bug | in the hospital, | Dr. Moll thinks, | and at least two were hospital health workers.',
  'en/11.mp3': 'A curry can be | either "dry" or "wet" | depending on the amount of liquid.',
  'en/12.mp3': 'Although three people were inside the house | when the car impacted it, | none of them were hurt.',
  'en/13.mp3': 'Money can be exchanged | at the only bank in the islands | which is located in Stanley | across from the FIC West store.',
  'en/14.mp3': 'NHK also reported | that the Kashiwazaki Kariwa | nuclear power plant | in Niigata prefecture | was operating normally.',
  'en/15.mp3': 'They are still trying to determine | just how large the crash was | and how the Earth will be affected.',
  'en/16.mp3': 'A course will normally cover | all the issues discussed here | in far greater detail, | usually with practical experience.',
  'en/17.mp3': 'Research in AI | involves making machines | to automate tasks | that require intelligent behavior.',
  'en/18.mp3': 'Handicraft products | might be defined as antiques, | though they are younger | than similar mass-produced goods.',
  'en/19.mp3': 'In principle | the Tibetan Buddhism is very simple. | It consists of Kundalini Yoga, | meditation | and the path of all-embracing love.',
  'en/20.mp3': 'Examples of on-site activities | include hunting, fishing, photography, | bird watching, | and visiting parks | and studying information about the ecosystem.',
  'en/21.mp3': 'I lost my sister and her friend, | and on my way there | were two disabled people in wheelchairs, | people just jumping over and pushing them," | Armand Versace said.',
  'en/22.mp3': 'Pronunciation is relatively easy in Italian | since most words are pronounced | exactly how they are written',
  'en/23.mp3': 'A satellite phone | is not generally a replacement | for a mobile phone, | as you have to be outdoors | with clear line of sight to the satellite | to make a phone call.',
  'en/24.mp3': 'Christmas is one of the most important holidays | of Christianity, | and is celebrated | as the birthday of Jesus.',
};

const MIN_SEC = 1.1; // a piece cut by rule and shorter than this is joined to a neighbour

// Returns [first, end) unit pairs.
export function phrasesOf(file, data = MELODY[file]) {
  const { units } = data, own = EN[file.replace(/-[a-z]\.mp3$/, '.mp3')]; // other readers of the sentence: en/07-b.mp3
  let cuts = [];
  if (own) {
    let i = 0;
    for (const part of own.split(' | ')) { i += part.split(' ').length; cuts.push(i); }
  } else units.forEach(([text, , end], i) => { if (/[，、。；;,.]["”」]?$/.test(text) || (units[i + 1] && units[i + 1][1] - end >= 0.2)) cuts.push(i + 1); });
  cuts = [...new Set(cuts.filter((c) => c > 0 && c < units.length))];
  let parts = [0, ...cuts].map((a, k) => [a, cuts[k] ?? units.length]);
  const sec = ([a, b]) => units[b - 1][2] - units[a][1];
  while (!own) {
    const k = parts.findIndex((p) => sec(p) < MIN_SEC);
    if (k < 0 || parts.length === 1) break;
    const j = k === 0 ? 1 : k === parts.length - 1 ? k - 1 : sec(parts[k - 1]) < sec(parts[k + 1]) ? k - 1 : k + 1, a = Math.min(j, k);
    parts.splice(a, 2, [parts[a][0], parts[a + 1][1]]);
  }
  return parts;
}

// Sentences that cannot be practised as written.
export const BROKEN = new Set(Object.keys(EN).filter((f) => EN[f] === null));
// A clip narrowed to units [a, b), in the same shape as the clip. Heights are taken around the
// piece's own middle, as the learner's are.
export function cutMelody(data, [a, b]) {
  const units = data.units.slice(a, b), t0 = units[0][1], t1 = units.at(-1)[2];
  const own = data.pitch.filter(([t]) => t >= t0 && t <= t1), mid = median(own.map((p) => p[1])) || 0;
  return { units, pitch: own.map(([t, st]) => [t, +(st - mid).toFixed(1)]) };
}
