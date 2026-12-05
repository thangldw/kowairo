// Recordings of native speakers for course items (Wikimedia Commons: Lingua Libre and Wiktionary,
// each under its own free licence; credits in audio/native.json). Checked with the app's own
// scorers before inclusion (tools/native-audio.mjs). Items without one fall back to device TTS.

let table = {};
export async function loadNative() {
  try {
    const r = await fetch('audio/native.json');
    if (r.ok) table = await r.json();
  } catch { /* offline first run, or no recordings: TTS only */ }
  return table;
}

// { file, source, author, license } or null.
export const nativeFor = (lang, id) => table[lang]?.[id] || null;
export const nativeUrl = (n) => `audio/${n.file}`;

// The recording's own pitch contour (same shape as a take's), decoded once per recording.
const contours = new Map();
export function nativeContour(n, decode) {
  if (!contours.has(n.file)) contours.set(n.file, decode(nativeUrl(n)).catch(() => null));
  return contours.get(n.file);
}

// One entry per distinct source file, for the credits.
export function nativeCredits() {
  const seen = new Map();
  for (const lang of Object.values(table)) for (const n of Object.values(lang)) if (!seen.has(n.source)) seen.set(n.source, n);
  return [...seen.values()];
}
