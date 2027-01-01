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
