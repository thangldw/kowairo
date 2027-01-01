import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { kindOf, LANGS, LESSONS } from '../src/data/index.js';
import { isHeavyTail, splitMorae } from '../src/lang/kana.js';
import { DRIVERS } from '../src/scoring/langs.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const all = (lang) => LESSONS[lang].groups.flatMap((g) => g.items);
const items = (lang) => all(lang).filter((it) => kindOf(it) === 'prosody');

test('mora splitting', () => {
  assert.deepEqual(splitMorae('とうきょう'), ['と', 'う', 'きょ', 'う']);
  assert.deepEqual(splitMorae('がっこう'), ['が', 'っ', 'こ', 'う']);
  assert.deepEqual(splitMorae('コーヒー'), ['コ', 'ー', 'ヒ', 'ー']);
  assert.deepEqual(splitMorae('ちゅうごく'), ['ちゅ', 'う', 'ご', 'く']);
  assert.equal(isHeavyTail(splitMorae('とうきょう'), 1), true);
  assert.equal(isHeavyTail(splitMorae('かう'), 1), false);
  assert.equal(isHeavyTail(splitMorae('せんせい'), 3), true);
});

test('item ids are unique and every expected pattern is among its candidates', () => {
  for (const lang of LANGS) {
    const seen = new Set();
    for (const it of all(lang)) {
      assert.ok(!seen.has(it.id), `duplicate id ${it.id}`);
      seen.add(it.id);
      assert.ok(it.vi, `${it.id}: no gloss`);
    }
    for (const it of items(lang)) {
      const d = DRIVERS[lang];
      const ids = d.candidateIds(it);
      assert.ok(ids.includes(d.expectedId(it)), `${it.id}: expected pattern not a candidate`);
      assert.ok(ids.length >= 2, `${it.id}: nothing to confuse it with`);
      assert.ok(it.vi, `${it.id}: no gloss`);
    }
  }
});

test('course structure: four levels per language, unique unit ids, one drill kind per unit', () => {
  for (const lang of LANGS) {
    assert.deepEqual(LESSONS[lang].levels.map((l) => l.id), ['foundation', 'beginner', 'intermediate', 'advanced']);
    for (const l of LESSONS[lang].levels) assert.ok(l.goal?.length > 20, `${lang}/${l.id}: no goal`);
    const ids = LESSONS[lang].groups.map((g) => g.id);
    assert.equal(new Set(ids).size, ids.length, `${lang}: duplicate unit id`);
    for (const g of LESSONS[lang].groups) {
      assert.ok(g.concept.length && g.items.length, `${lang}/${g.id}: empty unit`);
      assert.equal(new Set(g.items.map(kindOf)).size, 1, `${lang}/${g.id}: mixed drill kinds`);
      for (const it of g.items) {
        if (it.kind === 'terminal') assert.ok((it.mode === 'register' ? ['base', 'raised'] : ['rise', 'fall']).includes(it.expect), it.id);
        if (it.mode === 'register') assert.ok(g.items.some((o) => o.set === it.set && o.expect !== it.expect), `${it.id}: no paired sentence`);
        if (it.kind) assert.ok(it.text, it.id);
      }
    }
  }
});

test('every wrong pattern of every scored item has concrete correction steps', () => {
  for (const lang of LANGS) {
    const d = DRIVERS[lang];
    for (const it of items(lang)) {
      const exp = d.expectedId(it);
      for (const det of d.candidateIds(it)) {
        if (det === exp) continue;
        const steps = d.fix(it, exp, det);
        assert.ok(steps.length >= 2, `${it.id} ${det}: too few steps`);
        for (const t of steps) assert.ok(t.length > 20 && !/undefined|NaN|「」/.test(t), `${it.id} ${det}: ${t}`);
      }
    }
  }
});

test('Japanese accents are structurally valid', () => {
  for (const it of items('ja')) {
    const m = splitMorae(it.kana);
    assert.ok(it.accent >= 0 && it.accent <= m.length, it.id);
    if (!it.particle) assert.ok(it.accent < m.length, `${it.id}: odaka needs a particle`);
    if (it.accent > 0) assert.ok(!isHeavyTail(m, it.accent - 1), `${it.id}: accent on a special mora`);
  }
});

test('Mandarin and English items are structurally valid', () => {
  for (const it of items('zh')) {
    assert.equal([...it.hanzi].length, it.tones.length, it.id);
    assert.equal(it.py.length, it.tones.length, it.id);
    assert.ok(it.tones.every((t) => t >= 0 && t <= 4), it.id);
    assert.notEqual(it.tones[0], 0, it.id);
  }
  for (const it of items('en')) {
    assert.ok(it.stress >= 0 && it.stress < it.syllables.length, it.id);
    assert.equal(it.syllables.join('').toLowerCase(), it.word.toLowerCase(), it.id);
  }
});

test('service worker precache list matches the files on disk', () => {
  const walk = (dir) => readdirSync(dir).filter((f) => !f.startsWith('.')).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [relative(ROOT, p)];
  });
  const onDisk = ['index.html', 'styles.css', 'manifest.webmanifest', ...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'icons'))].sort();
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const listed = [...sw.matchAll(/'([^']+\.(?:js|css|html|png|webmanifest|woff2|txt))'/g)].map((m) => m[1]).sort();
  assert.deepEqual(listed, onDisk);
});

test('sw.js is what `npm run sw` writes (list and cache name)', async () => {
  const { render } = await import('../tools/sync-sw.mjs');
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.equal(sw, render(sw), 'sw.js is stale: run `npm run sw`');
});

test('mouth diagrams: every mapped id exists, every key has a drawing', async () => {
  const { MOUTH_OF } = await import('../src/data/mouth-map.js');
  const { MOUTH, mouthSvg } = await import('../src/ui/mouth.js');
  for (const lang of LANGS) {
    const ids = new Set(all(lang).map((it) => it.id));
    for (const [id, key] of Object.entries(MOUTH_OF[lang])) {
      assert.ok(ids.has(id), `${lang}: no item ${id}`);
      assert.ok(MOUTH[key], `${lang}: no drawing ${key}`);
    }
    assert.ok(all(lang).filter((it) => it.mouth).length >= 10, `${lang}: too few diagrams`);
  }
  for (const key of Object.keys(MOUTH)) assert.ok(mouthSvg(key).includes('<svg') && !/NaN|undefined/.test(mouthSvg(key)), key);
  // every diagram moves, and each animated path keeps its command structure from rest to target
  for (const key of Object.keys(MOUTH)) {
    const anims = [...mouthSvg(key).matchAll(/attributeName="d"[^>]*values="([^"]+)"/g)];
    assert.ok(anims.length >= 1, `${key} does not move`);
    for (const [, values] of anims) assert.equal(new Set(values.split(';').map((d) => d.replace(/[-\d.]+/g, '#'))).size, 1, key);
  }
});

test('backup exports and re-imports only this app\'s keys', async () => {
  const { exportBackup, importBackup } = await import('../src/store.js');
  const mk = (init) => { const m = new Map(Object.entries(init)); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
  const a = mk({ 'kowairo.progress.v1': '{"items":{"ja":{"x":{"attempts":2}}}}', other: 'keep' });
  const text = exportBackup(a);
  assert.ok(!text.includes('keep'));
  const b = mk({ 'kowairo.progress.v1': '{"items":{}}', 'kowairo.old': '1', other: 'stay' });
  assert.equal(importBackup(text, b), 1);
  assert.equal(b.getItem('kowairo.progress.v1'), a.getItem('kowairo.progress.v1'));
  assert.equal(b.getItem('kowairo.old'), null);
  assert.equal(b.getItem('other'), 'stay');
  assert.throws(() => importBackup('{"app":"x"}', b), /Kowairo/);
  assert.throws(() => importBackup('nope', b), /JSON/);
});

test('conversation: Claude request shape, JSON parsing, and the key stays out of backups', async () => {
  const mem = new Map();
  globalThis.localStorage = { get length() { return mem.size; }, key: (i) => [...mem.keys()][i], getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const { ask, parseJson, saveApiKey, getApiKey, DEFAULT_MODEL } = await import('../src/ai/claude.js');
  const { exportBackup } = await import('../src/store.js');
  const { systemPrompt, SCENES } = await import('../src/ui/talk-screen.js');
  await assert.rejects(ask('s', []), /API key/);
  saveApiKey('  sk-ant-test  ');
  assert.equal(getApiKey(), 'sk-ant-test');
  mem.set('kowairo.progress.v1', '{}');
  assert.ok(!exportBackup(globalThis.localStorage).includes('sk-ant'));
  let sent;
  const fetchImpl = async (url, opt) => { sent = { url, opt }; return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'ok {"reply":"はい"} done' }] }) }; };
  const text = await ask('sys', [{ role: 'user', content: 'hi' }], { fetchImpl });
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.opt.headers['x-api-key'], 'sk-ant-test');
  assert.equal(sent.opt.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(JSON.parse(sent.opt.body).model, DEFAULT_MODEL);
  assert.equal(parseJson(text).reply, 'はい');
  assert.throws(() => parseJson('no json'), /định dạng/);
  const p = systemPrompt('ja', SCENES[0]);
  assert.ok(p.includes('hiragana') && p.includes('"fix"') && p.includes('Japanese'));
  assert.ok(systemPrompt('zh', SCENES[1]).includes('tone numbers'));
  delete globalThis.localStorage;
});

test('conversation extras: own scene, report prompt, flagged sounds', async () => {
  const t = await import('../src/ui/talk-screen.js');
  const sc = t.ownScene('Tôi họp với khách hàng "Nhật" để giải thích vì sao dự án trễ một tuần.');
  assert.equal(sc.id, 'own');
  assert.ok(sc.en.includes("'Nhật'") && !sc.en.includes('"Nhật"') && sc.vi.endsWith('…'));
  assert.ok(t.systemPrompt('en', sc).includes('dự án trễ'));
  const rp = t.reportPrompt('ja', sc);
  assert.ok(rp.includes('speaking coach') && rp.includes('"work_on"') && rp.includes('exactly 3 phrases'));
  const turns = [{ who: 'me', sounds: [{ shown: 'つ', verdict: 'wrong' }, { shown: 'か', verdict: 'ok' }] }, { who: 'ai' }, { who: 'me', sounds: [{ shown: 'つ', verdict: 'unclear' }, { shown: 'ー', verdict: 'short' }] }, { who: 'me', sounds: 'loading' }];
  assert.deepEqual(t.flaggedSounds(turns), [{ shown: 'つ', n: 2 }, { shown: 'ー', n: 1 }]);
});

test('profiles: separate progress per person, first profile keeps the original key', async () => {
  const mem = new Map();
  globalThis.localStorage = { get length() { return mem.size; }, key: (i) => [...mem.keys()][i], getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const st = await import('../src/store.js');
  mem.set('kowairo.progress.v1', JSON.stringify({ items: {}, lang: 'ja', goals: { ja: { level: 'beginner', date: '2026-12-31' } } }));
  assert.deepEqual(st.getProfiles().list.map((p) => p.id), ['default']);
  assert.equal(st.getGoal('ja').level, 'beginner');
  const kid = st.addProfile('  Bé Na  ');
  assert.equal(st.getProfiles().current, kid);
  assert.equal(st.getGoal('ja'), null);                               // a new person starts empty
  st.saveGoal('ja', { level: 'foundation', date: '2027-01-31' });
  assert.ok(mem.has(`kowairo.progress.v1.${kid}`));
  st.switchProfile('default');
  assert.equal(st.getGoal('ja').level, 'beginner');                   // the first person's data is untouched
  st.renameProfile('default', 'Thắng');
  assert.deepEqual(st.getProfiles().list.map((p) => p.name), ['Thắng', 'Bé Na']);
  assert.ok(st.exportBackup(globalThis.localStorage).includes(kid)); // backups carry every profile
  assert.equal(st.removeProfile(kid), true);
  assert.ok(!mem.has(`kowairo.progress.v1.${kid}`));
  assert.equal(st.removeProfile('default'), false);                   // never the last one
  delete globalThis.localStorage;
});

test('scripted conversations: three scenes in three languages, readable by the scorers', async () => {
  const { SCRIPTS } = await import('../src/data/scripts.js');
  const { SCENES } = await import('../src/ui/talk-screen.js');
  for (const [id, byLang] of Object.entries(SCRIPTS)) {
    assert.ok(SCENES.some((s) => s.id === id), id);
    for (const lang of ['ja', 'zh', 'en']) {
      assert.equal(byLang[lang].length, 5, `${id} ${lang}`);
      for (const l of byLang[lang]) assert.ok(l.t && l.vi && l.hint && l.hintVi);
    }
  }
});

test('transcripts: a phrase looped by the recogniser is kept once', async () => {
  const { collapseRepeats } = await import('../src/asr/whisper.js');
  assert.equal(collapseRepeats('彼の名前を言うと、彼の名前を言うと、彼の名前を言うと、彼の名前を言うと、'), '彼の名前を言うと、');
  assert.equal(collapseRepeats('Thank you. Thank you. Thank you. Thank you.'), 'Thank you.');
  assert.equal(collapseRepeats('I said no, no, no way.'), 'I said no, no, no way.');           // short repeats are speech
  assert.equal(collapseRepeats('今日は雨です。明日は晴れです。'), '今日は雨です。明日は晴れです。');
});

test('explaining flagged sounds: the request carries the word and the flags, nothing else', async () => {
  const { explainPrompt, explainRequest } = await import('../src/ai/claude.js');
  assert.ok(explainPrompt('Japanese').includes('Vietnamese') && explainPrompt('Japanese').includes('Japanese'));
  assert.equal(explainRequest('つき', 'tsuki', [{ shown: 'つ', note: 'nghe như ち' }, { shown: 'き', note: '' }]), 'Target: つき (tsuki)\nFlagged sounds:\n- つ: nghe như ち\n- き: unclear');
});

test('mini-stories: bundled stories are valid and every answer key is checkable', async () => {
  const { STORIES, validStory } = await import('../src/data/stories.js');
  const { answerOk, storyPrompt } = await import('../src/ui/story-screen.js');
  const { tokensOf } = await import('../src/ui/dictation-screen.js');
  for (const lang of ['ja', 'zh', 'en']) {
    assert.ok(STORIES[lang].length >= 2, lang);
    const ids = new Set();
    for (const s of STORIES[lang]) {
      assert.ok(validStory(s), `${lang} ${s.id}`);
      assert.ok(!ids.has(s.id)); ids.add(s.id);
      assert.equal(s.pov.lines.length, s.lines.length, `${lang} ${s.id} pov`);
    }
    assert.match(storyPrompt(lang, 'Sơ cấp', 'họp'), /JSON only/);
  }
  assert.equal(validStory({ title: 'x', lines: [] }), false);
  const key = tokensOf('en', 'an umbrella');
  assert.equal(answerOk(key, tokensOf('en', 'He bought an umbrella.')), true);
  assert.equal(answerOk(key, tokensOf('en', 'He bought a coat.')), false);
  assert.equal(answerOk([], ['a']), false);
});

test('sounds each first language finds hard: every key has words to drill', async () => {
  const { L1_ERRORS, L1_PANEL, zhFix } = await import('../src/data/l1.js');
  const { LESSONS } = await import('../src/data/index.js');
  const { soundKeysOf } = await import('../src/scoring/sound-profile.js');
  const { readFileSync } = await import('node:fs');
  for (const [l1, byLang] of Object.entries(L1_ERRORS)) {
    assert.ok(L1_PANEL[l1], l1);
    for (const [lang, list] of Object.entries(byLang)) {
      const items = LESSONS[lang].groups.flatMap((g) => g.items).map((it) => soundKeysOf(lang, it));
      for (const e of list) {
        assert.ok(e.why.length > 12, `${l1} ${e.key}`);
        assert.ok(items.filter((k) => k.includes(e.key)).length >= 2, `${l1} ${lang} ${e.key}`);
      }
    }
  }
  // Every simulated confusion has a fix in every first language.
  const conf = JSON.parse(readFileSync(new URL('../tools/zh-train/l1/confusions.json', import.meta.url), 'utf8'));
  for (const [part, x, y] of ['vi', 'ja', 'en'].flatMap((l) => conf[l])) {
    for (const l1 of ['vi', 'ja', 'en']) assert.ok(zhFix(l1, part, x, y), `${l1} ${part} ${x}>${y}`);
  }
});

test('goal packs: four packs, six short sentences per language, English fully in the lexicon', async () => {
  const { PACKS } = await import('../src/data/packs.js');
  const { STORIES } = await import('../src/data/stories.js');
  const { parseLexicon, phonesFromText } = await import('../src/g2p/index.js');
  const { readFileSync } = await import('node:fs');
  const lex = parseLexicon(readFileSync(new URL('../data/en-lexicon.txt', import.meta.url), 'utf8'));
  assert.equal(PACKS.length, 4);
  for (const pk of PACKS) for (const lang of ['ja', 'zh', 'en']) {
    assert.equal(pk.items[lang].length, 6, `${pk.id} ${lang}`);
    for (const it of pk.items[lang]) {
      assert.ok(it.t.length <= 160 && it.vi, it.t);
      if (lang !== 'en') assert.doesNotMatch(it.t, /[A-Za-z0-9]/, it.t);
      else assert.deepEqual(phonesFromText(it.t, lex).skipped, [], it.t);
    }
  }
  for (const s of STORIES.en) for (const t of [...s.lines.map((l) => l.t), ...s.qa.map((q) => q.key)]) assert.deepEqual(phonesFromText(t, lex).skipped, [], t);
});

test('folder sync decisions and language guess for looked-up text', async () => {
  const { syncAction, guessLang, backupHash } = await import('../src/store.js');
  const meta = { hash: 'a', exported: 't1' };
  assert.equal(syncAction({ hash: 'a', meta, remote: 't1' }), 'idle');
  assert.equal(syncAction({ hash: 'b', meta, remote: 't1' }), 'push');
  assert.equal(syncAction({ hash: 'a', meta, remote: 't2' }), 'pull');    // another device wrote, nothing new here
  assert.equal(syncAction({ hash: 'b', meta, remote: 't2' }), 'offer');   // both changed: the learner chooses
  assert.equal(syncAction({ hash: 'a', meta: {}, remote: null }), 'push'); // first write
  assert.equal(syncAction({ hash: 'a', meta: {}, remote: 't9' }), 'offer'); // joining a folder that has data
  const store = (o) => ({ length: Object.keys(o).length, key: (i) => Object.keys(o)[i], getItem: (k) => o[k] });
  assert.equal(backupHash(store({ 'kowairo.a': '1', 'kowairo.b': '2', other: 'x' })), backupHash(store({ 'kowairo.b': '2', 'kowairo.a': '1' })));
  assert.notEqual(backupHash(store({ 'kowairo.a': '1' })), backupHash(store({ 'kowairo.a': '2' })));
  assert.equal(guessLang('お世話になっております', 'en'), 'ja');
  assert.equal(guessLang('会議', 'ja'), 'ja');
  assert.equal(guessLang('会议', 'en'), 'zh');
  assert.equal(guessLang('on the same page', 'ja'), 'en');
  assert.equal(guessLang('123', 'zh'), 'zh');
});

test('release: versions match and every shipped native recording has a credit', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const v = JSON.parse(read('package.json')).version;
  assert.equal(JSON.parse(read('desktop/package.json')).version, v);
  assert.match(read('src/app.js'), new RegExp(`const VERSION = '${v.replace(/\./g, '\\.')}'`));
  for (const lang of Object.values(JSON.parse(read('audio/native.json')))) for (const n of Object.values(lang)) {
    assert.ok(n.source?.startsWith('https://commons.wikimedia.org/') && n.license, n.file);
    if (n.license !== 'Public domain') assert.ok(n.author, n.file);
  }
  assert.match(JSON.parse(read('audio/shadow/library.json')).source, /CC BY 4\.0/);
  const { MODELS } = await import('../src/data/credits.js');
  assert.ok(MODELS.every((m) => m.licence && m.url));
  for (const f of ['THIRD_PARTY_NOTICES.md', 'PRIVACY.md']) assert.ok(read(f).length > 500);
});

test('a phoneme model is never downloaded by scoring, only by a caller that reports progress', async () => {
  const { loadEngine } = await import('../src/phoneme/engine.js');
  const keep = { caches: globalThis.caches, fetch: globalThis.fetch }, asked = [];
  globalThis.caches = { open: async () => ({ match: async () => undefined }) };
  globalThis.fetch = async (url) => { asked.push(String(url)); throw new Error('offline'); };
  try { for (const lang of ['ja', 'en', 'zh']) await assert.rejects(loadEngine(lang), /chưa có model/); } finally { Object.assign(globalThis, keep); }
  assert.deepEqual(asked, []);
});

test('models are pinned to commits, and the desktop shell pins Whisper the same way', async () => {
  const { MODELS } = await import('../src/phoneme/engine.js');
  const { readFileSync } = await import('node:fs');
  for (const lang of ['ja', 'en', 'zh']) assert.match(MODELS[lang].rev, /^[0-9a-f]{40}$/, lang);
  // The Mandarin thresholds belong to the published weights: the app must use the ones calibrated on them.
  const { CALIB } = await import('../src/phoneme/calib.js');
  assert.deepEqual(CALIB.zh, JSON.parse(readFileSync(new URL('../tools/zh-train/calib-v2.json', import.meta.url), 'utf8')));
  const rev = /ASR_REV = '([0-9a-f]{40})'/.exec(readFileSync(new URL('../src/asr/whisper.js', import.meta.url), 'utf8'))[1];
  assert.ok(readFileSync(new URL('../desktop/main.js', import.meta.url), 'utf8').includes(`'onnx-community/whisper-small': '${rev}'`));
});
