// Runs a phoneme model off the page's thread: a model needs about as long as the recording lasts,
// and on the page itself that would freeze every button until it is done.
// In: { id, open } once, then { id, samples }. Out: { id, result } or { id, error }.

import { openModel } from './run.js';

let run = null; // Promise<(samples) => result>
let last = Promise.resolve(); // one take at a time: a session cannot run two at once

self.onmessage = ({ data: { id, open, samples } }) => {
  if (open) run = openModel(open);
  last = last.then(async () => {
    try {
      const f = await run, result = samples ? await f(samples) : true;
      self.postMessage({ id, result }, result.logp ? [result.logp.buffer] : []);
    } catch (e) { self.postMessage({ id, error: e?.message || String(e) }); }
  });
};
