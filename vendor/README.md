# vendor/

Libraries the web app loads on first use, served with the app so it needs no CDN. They are the
packages below, unmodified, trimmed to the files the app reads. `tools/vendor-fetch.sh` rebuilds this
folder from npm (`npm pack` checks each tarball against the registry's integrity hash) and GitHub, and checks every
file against `SHA256SUMS`; after a version bump, run it with `--update` and change the paths in the
code. Folder names carry the version, which the service worker relies on: a file it has kept never changes.

| Folder | Source | Used by | Licence |
|---|---|---|---|
| `kuromoji@0.1.2/` | kuromoji@0.1.2: `build/kuromoji.js`, `dict/` (IPADIC) | `src/g2p/` (Japanese readings) | Apache-2.0; IPADIC notice in `NOTICE.md` |
| `pinyin-pro@3.29.5/` | pinyin-pro@3.29.5: `dist/index.mjs`, `dist/esm/` | `src/g2p/` (pinyin) | MIT (`LICENSE`) |
| `onnxruntime-web@1.31.1/` | onnxruntime-web@1.31.1: the wasm-only build (`ort.wasm.min.mjs`, `ort-wasm-simd-threaded.{mjs,wasm}`) | `src/phoneme/engine.js` | MIT (below) |
| `tinyasr@388ffb2/` | [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr) at commit 388ffb2: `web/tinyasr.wasm`, `web/tinyasr-relaxed.wasm` (one thread; the second uses relaxed SIMD) | `src/asr/tinyasr.js` | Apache-2.0 (`LICENSE`) |

The onnxruntime-web package ships no licence file. Its licence
([microsoft/onnxruntime](https://github.com/microsoft/onnxruntime/blob/v1.31.1/LICENSE)):

```
MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
