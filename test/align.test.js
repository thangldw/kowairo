import assert from 'node:assert/strict';
import test from 'node:test';

import { forcedAlign, greedyDecode, logSoftmaxRows, scorePhonemes, toneVerdict, verdict } from '../src/phoneme/align.js';
import { acceptedTones, parsePinyin } from '../src/phoneme/pinyin.js';
import { kanaToPhonemes } from '../src/phoneme/kana.js';

// Builds frames x vocab logits where each frame strongly prefers the given label.
const V = 5;
const make = (labels) => {
  const x = new Float32Array(labels.length * V).fill(-4);
  labels.forEach((l, t) => { x[t * V + l] = 4; });
  return logSoftmaxRows(x, labels.length, V);
};
const sets = (...ids) => ids.map((id) => (Array.isArray(id) ? id : [id]));

test('phoneme alignment: spans follow the audio and a substituted phoneme is flagged', () => {
  const said = [0, 1, 1, 0, 2, 2, 2, 0, 3, 0];
  const logp = make(said);
  assert.deepEqual(greedyDecode(logp, said.length, V), [1, 2, 3]);
  assert.deepEqual(forcedAlign(logp, said.length, V, sets(1, 2, 3)), [[1, 3], [4, 7], [8, 9]]);
  const ok = scorePhonemes(logp, said.length, V, sets(1, 2, 3));
  assert.ok(ok.every((p) => p.score > 0.9 && verdict(p, 0.5) === 'ok'));
  // The learner was expected to say 4 in the middle but said 2.
  const bad = scorePhonemes(logp, said.length, V, sets(1, 4, 3));
  assert.deepEqual(bad.map((p) => verdict(p, 0.5)), ['ok', 'wrong', 'ok']);
  assert.equal(bad[1].heard, 2);
  // If 2 is an accepted variant of 4 at that position, the same take is right.
  assert.deepEqual(scorePhonemes(logp, said.length, V, sets(1, [4, 2], 3)).map((p) => verdict(p, 0.5)), ['ok', 'ok', 'ok']);
  // A sound that is simply not there has no competitor: unclear, not wrong.
  const flat = logSoftmaxRows(new Float32Array(4 * V).map((_, i) => (i % V === 0 ? 4 : 0)), 4, V);
  assert.equal(verdict(scorePhonemes(flat, 4, V, sets(1))[0], 0.5), 'unclear');
  // Repeated phonemes need a blank between them; too few frames cannot be aligned.
  assert.deepEqual(forcedAlign(make([1, 0, 1]), 3, V, sets(1, 1)), [[0, 1], [2, 3]]);
  assert.equal(forcedAlign(make([1]), 1, V, sets(1, 2)), null);
});

test('kana to phonemes: special morae, combined sounds, and readings kana cannot decide', () => {
  const seq = (t) => kanaToPhonemes(t).map((e) => e.p).join(' ');
  assert.equal(seq('がっこう'), 'g a cl k o u');
  assert.equal(seq('びょういん'), 'by o u i N');
  assert.equal(seq('びよういん'), 'b i y o u i N');
  assert.equal(seq('コーヒー'), 'k o o h i i');
  assert.equal(seq('しゃちょう'), 'sh a ch o u');
  assert.equal(seq('つづく'), 'ts u z u k u');
  assert.equal(seq('ファイル'), 'f a i r u');
  const gakkou = kanaToPhonemes('がっこう');
  assert.deepEqual(gakkou[5].alt, ['o', 'U']);           // おう: long o or o-u
  assert.deepEqual(kanaToPhonemes('せんせい').at(-1).alt, ['e', 'I']);
  assert.deepEqual(kanaToPhonemes('です')[3].alt, ['U']); // devoiced u is equally right
  assert.deepEqual(kanaToPhonemes('く')[1].alt, ['U']);
});

test('pinyin to model symbols, third-tone sandhi, and tone verdicts', () => {
  const p = parsePinyin('zhong1 guo2, nü3 lve4 yuan2 er4 ai4 de');
  assert.deepEqual(p.map((s) => [s.initial, s.final, s.tone]), [['zh', 'ong', 1], ['g', 'uo', 2], ['n', 'u:', 3], ['l', 'u:e', 4], [null, 'yuan', 2], [null, 'er', 4], [null, 'ai', 4], ['d', 'e', 5]]);
  const nihao = parsePinyin('ni3 hao3');
  assert.deepEqual([acceptedTones(nihao, 0), acceptedTones(nihao, 1)], [[3, 2], [3]]);
  assert.deepEqual(toneVerdict({ 1: 0.05, 2: 0.9, 3: 0.05 }, [3, 2], 0.3), { verdict: 'ok', heard: null });
  assert.deepEqual(toneVerdict({ 1: 0.05, 2: 0.9, 3: 0.05 }, [3], 0.3), { verdict: 'wrong', heard: 2 });
  assert.deepEqual(toneVerdict({ 1: 0.4, 2: 0.35, 3: 0.25 }, [3], 0.3).verdict, 'unclear');
  // The split of a final's probability over its tones is reported in the order of the accepted ids.
  const lp = logSoftmaxRows(Float32Array.from([4, 0, 0, 0, 0, 0, 0, 4, 0, 0, 4, 0, 0, 0, 0]), 3, 5);
  const r = scorePhonemes(lp, 3, 5, [[1, 2, 3]])[0];
  assert.ok(r.parts[1] > 0.8 && r.parts[0] < 0.1 && Math.abs(r.parts.reduce((a, b) => a + b) - r.score) < 1e-9);
});

test('Japanese sounds: a missing long vowel is short, a held plain mora is long, a swapped sound is wrong', async () => {
  const { scoreJapanese, spokenKana } = await import('../src/phoneme/japanese.js');
  const { kanaToPhonemes: k2p } = await import('../src/phoneme/kana.js');
  const vocab = ['PAD', 'a', 'i', 'u', 'e', 'o', 'I', 'U', 'k', 'g', 's', 'b', 'N', 'cl', 'sh', 'r', 't'];
  // Renders phonemes as model frames: each [symbol, frames] is a one-frame spike then blanks.
  const say = (seq) => {
    const labels = seq.flatMap(([p, n]) => [vocab.indexOf(p), ...Array(n - 1).fill(0)]);
    const x = new Float32Array(labels.length * vocab.length).fill(-5);
    labels.forEach((l, t) => { x[t * vocab.length + l] = 5; });
    return [logSoftmaxRows(x, labels.length, vocab.length), labels.length, vocab.length, vocab];
  };
  const verdicts = (r) => r.morae.map((m) => m.verdict);
  assert.deepEqual(k2p('おばあさん').map((e) => [e.m, e.kind]), [[0, 'normal'], [1, 'normal'], [1, 'normal'], [2, 'long'], [3, 'normal'], [3, 'normal'], [4, 'N']]);
  // おばあさん said properly: ば+あ takes two beats.
  const good = say([['o', 5], ['b', 1], ['a', 4], ['a', 5], ['s', 1], ['a', 4], ['N', 5]]);
  assert.deepEqual(verdicts(scoreJapanese(...good, 'おばあさん')), ['ok', 'ok', 'ok', 'ok', 'ok']);
  // Said as おばさん: the long half is not there.
  const short = say([['o', 5], ['b', 1], ['a', 4], ['s', 1], ['a', 4], ['N', 5]]);
  assert.equal(verdicts(scoreJapanese(...short, 'おばあさん'))[2], 'short');
  // おばさん with ば held for two beats.
  const held = say([['o', 5], ['b', 1], ['a', 11], ['s', 1], ['a', 4], ['N', 5]]);
  assert.deepEqual(verdicts(scoreJapanese(...held, 'おばさん')), ['ok', 'long', 'ok', 'ok']);
  // し said where す was asked.
  const swapped = scoreJapanese(...say([['sh', 1], ['i', 4], ['k', 1], ['i', 4]]), 'すき');
  assert.equal(swapped.morae[0].verdict, 'wrong');
  assert.equal(swapped.ok, false);
  assert.equal(spokenKana({ k: '橋', kana: 'はし', particle: 'が' }), 'はしが');
  assert.equal(spokenKana({ kind: 'listen', text: '病院', reading: 'びょういん' }), 'びょういん');
  assert.equal(spokenKana({ kind: 'listen', text: 'さしすせそ', reading: 'sa shi su se so' }), 'さしすせそ');
  assert.equal(spokenKana({ kind: 'terminal', text: '行きます。' }), null);
});

test('Mandarin and English sound scoring from model output', async () => {
  const { markedToNumbered, splitPinyin } = await import('../src/phoneme/pinyin.js');
  const { scoreMandarin, spokenPinyin } = await import('../src/phoneme/mandarin.js');
  const { scoreEnglish, spokenPhones } = await import('../src/phoneme/english.js');
  assert.deepEqual(['zhōng', 'nǚ', 'de', 'lüè', 'ér'].map(markedToNumbered), ['zhong1', 'nv3', 'de5', 'lve4', 'er2']);
  assert.deepEqual(splitPinyin('Wǒmen jīntiān kāihuì, míngtiān chūfā.'), ['wǒ', 'men', 'jīn', 'tiān', 'kāi', 'huì', 'míng', 'tiān', 'chū', 'fā']);
  assert.deepEqual(splitPinyin('xièxie nǐ de bāngzhù'), ['xiè', 'xie', 'nǐ', 'de', 'bāng', 'zhù']);
  assert.deepEqual(spokenPinyin({ py: ['nǐ', 'hǎo'], tones: [2, 3] }).map((t) => t.numbered), ['ni2', 'hao3']);
  assert.deepEqual(spokenPinyin({ reading: 'Tā shì lǎoshī.' }).map((t) => t.numbered), ['ta1', 'shi4', 'lao3', 'shi1']);
  const say = (vocab, seq) => {
    const labels = seq.flatMap((p) => [vocab.indexOf(p), 0, 0]);
    const x = new Float32Array(labels.length * vocab.length).fill(-5);
    labels.forEach((l, t) => { x[t * vocab.length + l] = 5; });
    return [logSoftmaxRows(x, labels.length, vocab.length), labels.length, vocab.length, vocab];
  };
  const zh = ['<pad>', 'm', 'a1', 'a2', 'a3', 'a4', 'sh', 's', 'i1', 'i4'];
  const target = spokenPinyin({ py: ['mā', 'shì'], tones: [1, 4] });
  assert.equal(scoreMandarin(...say(zh, ['m', 'a1', 'sh', 'i4']), target).ok, true);
  const bad = scoreMandarin(...say(zh, ['m', 'a3', 's', 'i4']), target).syllables;
  assert.deepEqual([bad[0].tone, bad[0].heardTone, bad[1].initial, bad[1].tone], ['wrong', 3, 'wrong', 'ok']);
  assert.ok(bad[0].notes.join().includes('thanh 3') && bad[1].notes.join().includes('âm đầu'));
  assert.equal(scoreMandarin(...say(zh, ['m', 'a1']), spokenPinyin({ py: ['kǒu'], tones: [3] })), null); // not in this toy inventory
  // Erhua is scored on the syllable without its r.
  assert.equal(scoreMandarin(...say(zh, ['m', 'a3']), spokenPinyin({ reading: 'mǎr' })).ok, true);
  // -en said as -eng is caught by comparing the two finals, not only by the per-sound threshold.
  const nasal = ['<pad>', 'm', 'en1', 'eng1'], men = spokenPinyin({ py: ['mēn'], tones: [1] });
  assert.equal(scoreMandarin(...say(nasal, ['m', 'en1']), men).ok, true);
  const eng = scoreMandarin(...say(nasal, ['m', 'eng1']), men).syllables[0];
  assert.deepEqual([eng.final, eng.verdict], ['wrong', 'wrong']);
  assert.ok(eng.notes.join().includes('eng'));
  // Notes and tips follow the learner's first language; extra checks catch an L1's typical confusion.
  const badJa = scoreMandarin(...say(zh, ['m', 'a3', 's', 'i4']), target, { l1: 'ja' }).syllables;
  assert.ok(badJa[0].notes.join().includes('第3声') && badJa[1].notes.join().includes('声母が s'));
  assert.ok(badJa[1].tips.join().includes('そり舌') || badJa[1].tips.join().includes('反らせ'));
  assert.ok(scoreMandarin(...say(zh, ['m', 'a3', 's', 'i4']), target, { l1: 'en' }).syllables[1].tips.join().includes('curl'));
  assert.deepEqual(bad[1].heard, { initial: 's' });
  const blur = (vocab, mix) => { // one frame per symbol: { symbol: probability } per position
    const x = new Float32Array(mix.length * 3 * vocab.length).fill(-20);
    mix.forEach((m, k) => { for (const [s, p] of Object.entries(m)) x[(3 * k) * vocab.length + vocab.indexOf(s)] = Math.log(p); x[(3 * k + 1) * vocab.length] = 0; x[(3 * k + 2) * vocab.length] = 0; });
    return [logSoftmaxRows(x, mix.length * 3, vocab.length), mix.length * 3, vocab.length, vocab];
  };
  const an = ['<pad>', 'm', 'an1', 'ang1'], man = spokenPinyin({ py: ['mān'], tones: [1] });
  const half = blur(an, [{ m: 1 }, { an1: 0.55, ang1: 0.45 }]);
  assert.equal(scoreMandarin(...half, man, { pairs: [] }).syllables[0].final, 'ok');
  const caught = scoreMandarin(...half, man, { pairs: [{ part: 'final', target: 'an', vs: 'ang', tau: 0.4 }], l1: 'ja' }).syllables[0];
  assert.deepEqual([caught.final, caught.heard.final], ['wrong', 'ang']);
  assert.ok(caught.tips[0].includes('-n'));
  const tones = ['<pad>', 'm', 'a2', 'a3'], ma3 = spokenPinyin({ py: ['mǎ'], tones: [3] });
  const rising = blur(tones, [{ m: 1 }, { a3: 0.6, a2: 0.4 }]);
  assert.equal(scoreMandarin(...rising, ma3, { pairs: [] }).syllables[0].tone, 'ok');
  assert.equal(scoreMandarin(...rising, ma3, { pairs: [{ part: 'tone', target: 3, vs: 2, tau: 0.35 }] }).syllables[0].heardTone, 2);
  const en = ['<pad>', 'θ', 't', 'ɪ', 'ŋ', 'k', 's'];
  assert.deepEqual(spokenPhones({ id: 'L:think' }), ['θ', 'ɪ', 'ŋ', 'k']);
  assert.equal(scoreEnglish(...say(en, ['θ', 'ɪ', 'ŋ', 'k']), ['θ', 'ɪ', 'ŋ', 'k']).ok, true);
  const tink = scoreEnglish(...say(en, ['t', 'ɪ', 'ŋ', 'k']), ['θ', 'ɪ', 'ŋ', 'k']).sounds;
  assert.deepEqual([tink[0].verdict, tink[0].heard, tink[1].verdict], ['wrong', 't', 'ok']);
});

test('sentence drills get a kana target, with particle は and へ said as わ and え', async () => {
  const { spokenKana } = await import('../src/phoneme/japanese.js');
  assert.equal(spokenKana({ kind: 'focus', reading: 'わたしは あした とうきょうへ いきます' }), 'わたしわあしたとうきょうえいきます');
  assert.equal(spokenKana({ kind: 'chunk', reading: 'きのう / かいぎが ありました' }), 'きのうかいぎがありました');
  assert.equal(spokenKana({ kind: 'terminal', reading: 'たべる' }), 'たべる');
  assert.equal(spokenKana({ kind: 'focus', reading: '東京 に' }), null);
});

test('g2p helpers: kana from tokens, phones from the lexicon, pinyin numbering, custom targets', async () => {
  const g = await import('../src/g2p/index.js');
  const tok = (surface_form, pronunciation, pos = '名詞') => ({ surface_form, pronunciation, pos });
  assert.deepEqual(g.kanaFromTokens([tok('私', 'ワタシ'), tok('は', 'ワ', '助詞'), tok('東京', 'トーキョー'), tok('を', 'ヲ', '助詞'), tok('。', '。', '記号'), tok('API', undefined), tok('です', 'デス')]), { kana: 'ワタシワトーキョーオデス', skipped: ['API'] });
  const lex = g.parseLexicon('nice\tn aɪ s\nto\ttə\nmeet\tm iː t\nyou\tj uː\nteam\tt iː m\n');
  assert.deepEqual(g.phonesFromText("Nice to meet you, Kowairo! The team's", lex), { phones: ['n', 'aɪ', 's', 'tə', 'm', 'iː', 't', 'j', 'uː', 't', 'iː', 'm'], skipped: ['kowairo', 'the'] });
  assert.deepEqual(g.numberedFromPinyin(['ni3', 'hao3', 'de0', 'lv4', 'x']), ['ni3', 'hao3', 'de5', 'lv4']);
  const { spokenKana } = await import('../src/phoneme/japanese.js');
  const { spokenPinyin } = await import('../src/phoneme/mandarin.js');
  const { spokenPhones } = await import('../src/phoneme/english.js');
  assert.equal(spokenKana({ kind: 'listen', text: '東京', custom: { kana: 'トーキョー' } }), 'トーキョー');
  assert.deepEqual(spokenPinyin({ kind: 'listen', custom: { pinyin: ['ni3', 'hao3'] } }), [{ shown: 'ni3', numbered: 'ni3' }, { shown: 'hao3', numbered: 'hao3' }]);
  assert.deepEqual(spokenPhones({ id: 'M:x', custom: { phones: ['n', 'aɪ', 's'] } }), ['n', 'aɪ', 's']);
});

test('phrasing: pauses are found by energy and placed at mora junctions; っ and unit starts are not breaks', async () => {
  const { silences, locatePauses, unitStartsOf, BREAK_SEC } = await import('../src/scoring/phrasing.js');
  const { spokenWords, spokenKana } = await import('../src/phoneme/japanese.js');
  const sr = 16000, x = new Float32Array(sr * 2);
  const tone = (a, b) => { for (let i = Math.round(a * sr); i < b * sr; i++) x[i] = 0.3 * Math.sin(i * 0.2); };
  tone(0.1, 0.6); tone(0.9, 1.3); tone(1.35, 1.9); // a 0.3 s gap and a 0.05 s gap
  for (let i = 0; i < x.length; i++) x[i] += 0.0005 * Math.sin(i * 1.7);
  const sil = silences(x, sr, 0.05).filter((s) => s.start > 0.2 && s.end < 1.9);
  assert.equal(sil.length, 2);
  assert.ok(Math.abs(sil[0].end - sil[0].start - 0.3) < 0.03);
  const onsets = [0.1, 0.35, 0.9, 1.1, 1.35, 1.6], kinds = ['cv', 'cv', 'cv', 'cv', 'cv', 'cv'];
  const inside = locatePauses(sil, onsets, new Set([0, 4]), kinds);
  assert.deepEqual(inside.map((p) => [p.after, p.boundary]), [[1, false]]);       // the short gap is under BREAK_SEC
  assert.equal(locatePauses(sil, onsets, new Set([0, 2]), kinds)[0].boundary, true); // same pause at a word start
  assert.equal(locatePauses(sil, onsets, new Set([0]), ['cv', 'cv', 'cl', 'cv', 'cv', 'cv']).length, 0); // closure of っ
  assert.ok(BREAK_SEC >= 0.2);
  assert.deepEqual([...unitStartsOf(['きょうわ', 'いい', 'てんき'], (w) => w.length)], [0, 4, 6]);
  const item = { kind: 'terminal', reading: 'きょうは いい てんきです' };
  assert.deepEqual(spokenWords(item), ['きょうわ', 'いい', 'てんきです']);
  assert.equal(spokenKana(item), 'きょうわいいてんきです');
  assert.equal(spokenWords({ kana: 'あめ' }), null);
});
