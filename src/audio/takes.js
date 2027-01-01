// The learner's own recordings of their own sentences: the first take and the latest one, kept in
// IndexedDB on this device, so progress can be heard and not only counted. Sixteen-bit, 16 kHz.

const DB = 'kowairo-takes', STORE = 'takes';
let db = null;
function open() {
  db ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return db;
}
const tx = async (mode, fn) => {
  const d = await open();
  return new Promise((resolve, reject) => { const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => resolve(q?.result); t.onerror = () => reject(t.error); });
};

export const toPcm16 = (x) => { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))); return o; };
export const fromPcm16 = (p) => { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i++) o[i] = p[i] / 32767; return o; };

// owner: profile and language, e.g. "default|ja". Keeps the first take for good and replaces the latest.
export async function saveTake(owner, id, samples16k, day) {
  try {
    const base = `${owner}|${id}`, pcm = toPcm16(samples16k);
    const first = await tx('readonly', (s) => s.get(`${base}|first`));
    await tx('readwrite', (s) => { if (!first) s.put({ key: `${base}|first`, pcm, day }); return s.put({ key: `${base}|latest`, pcm, day }); });
  } catch { /* private mode or no IndexedDB: nothing kept */ }
}

// -> { first: { samples, day } | null, latest: ... | null }
export async function loadTakes(owner, id) {
  try {
    const base = `${owner}|${id}`;
    const [first, latest] = await Promise.all(['first', 'latest'].map((k) => tx('readonly', (s) => s.get(`${base}|${k}`))));
    const out = (r) => (r ? { samples: fromPcm16(r.pcm), day: r.day } : null);
    return { first: out(first), latest: out(latest) };
  } catch { return { first: null, latest: null }; }
}

// Recordings of a voice check: one per sentence and day, never replaced by a later check.
const checkKey = (owner, day, id) => `${owner}|check|${day}|${id}`;
export async function saveCheckTake(owner, day, id, samples16k) {
  try { await tx('readwrite', (s) => s.put({ key: checkKey(owner, day, id), pcm: toPcm16(samples16k), day })); } catch { /* nothing kept */ }
}
export async function loadCheckTake(owner, day, id) {
  try { const r = await tx('readonly', (s) => s.get(checkKey(owner, day, id))); return r ? fromPcm16(r.pcm) : null; } catch { return null; }
}

// Every recording of one person, when their profile is removed.
export async function removeTakes(profileId) {
  try { await tx('readwrite', (s) => s.delete(IDBKeyRange.bound(`${profileId}|`, `${profileId}|\uffff`))); } catch { /* nothing kept */ }
}
