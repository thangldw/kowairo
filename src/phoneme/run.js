// One phoneme model, opened and run with onnxruntime-web. Used inside engine-worker.js, and by
// engine.js itself where a worker cannot be started.

import { logSoftmaxRows } from './align.js';

export async function openModel({ ortBase, model, normalize, padSec }) {
  const ort = await import(/* @vite-ignore */ `${ortBase}ort.wasm.min.mjs`);
  ort.env.wasm.wasmPaths = ortBase;
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  return async (samples) => {
    const pad = Math.round(padSec * 16000);
    let x = new Float32Array(samples.length + 2 * pad);
    x.set(samples, pad);
    if (normalize) {
      let mean = 0, sq = 0;
      for (const v of x) mean += v / x.length;
      for (const v of x) sq += (v - mean) ** 2 / x.length;
      x = Float32Array.from(x, (v) => (v - mean) / (Math.sqrt(sq) + 1e-7));
    }
    const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, x.length]) }))[session.outputNames[0]];
    const [, frames, vocabSize] = out.dims;
    return { logp: logSoftmaxRows(out.data, frames, vocabSize), frames, vocabSize };
  };
}
