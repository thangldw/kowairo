import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../vendor/', import.meta.url);

test('vendor/ holds every library file the app loads', () => {
  const files = readFileSync(new URL('SHA256SUMS', root), 'utf8').trim().split('\n').map((l) => l.slice(66));
  for (const f of ['kuromoji@0.1.2/build/kuromoji.js', 'kuromoji@0.1.2/dict/base.dat.gz', 'pinyin-pro@3.29.5/dist/index.mjs',
    'onnxruntime-web@1.31.1/ort.wasm.min.mjs', 'onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm',
    'tinyasr@388ffb2/tinyasr.wasm', 'tinyasr@388ffb2/tinyasr-relaxed.wasm']) {
    assert.ok(files.includes(f), `${f} listed in SHA256SUMS`);
    assert.ok(existsSync(new URL(f, root)), `${f} present`);
  }
});

test('the vendored pinyin-pro gives numbered pinyin', async () => {
  const { pinyin } = await import('../vendor/pinyin-pro@3.29.5/dist/index.mjs');
  assert.deepEqual(pinyin('你好', { toneType: 'num', type: 'array' }), ['ni3', 'hao3']);
});

test('Mandarin text is read as spoken: 一 and 不 change tone, the particle 地 is "de"', async () => {
  const { readingOf, particleDi } = await import('../src/g2p/index.js');
  const read = async (t) => (await readingOf('zh', t)).target.join(' ');
  assert.equal(await read('不断'), 'bu2 duan4');
  assert.equal(await read('不能'), 'bu4 neng2');
  assert.equal(await read('一般'), 'yi4 ban1');
  assert.equal(await read('一定'), 'yi2 ding4');
  assert.equal(await read('第一'), 'di4 yi1');
  assert.equal(await read('你好'), 'ni3 hao3');
  assert.equal(await read('更环保地生活，在土地上。'), 'geng4 huan2 bao3 de5 sheng1 huo2 zai4 tu3 di4 shang4');
  assert.deepEqual((await readingOf('zh', '第一次一样')).yi, [3]);
  const { spokenPinyin } = await import('../src/phoneme/mandarin.js');
  assert.deepEqual(spokenPinyin({ custom: { pinyin: ['yi2', 'yang4'], yi: [0] } }), [{ shown: 'yi2', numbered: 'yi2', also: 1 }, { shown: 'yang4', numbered: 'yang4' }]);
  assert.equal((await readingOf('zh', '慢慢地走')).shown, 'màn màn de zǒu');
  for (const t of ['他轻轻地打开门', '不停地说话', '非常开心地笑了', 'WiFi 很快地连上了']) assert.equal(particleDi(t).length, 1, t);
  for (const t of ['这块地很大', '买了一块地', '他在扫地', '当地人', '世界各地都有', '目的地是北京', '地铁', '草地很绿', '极地地区']) assert.deepEqual(particleDi(t), [], t);
});
