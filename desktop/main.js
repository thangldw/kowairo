// Thin macOS shell around the Kowairo web app: serves ./web over a secure custom scheme so
// ES modules, WebAssembly, Cache Storage and the microphone behave as on the web.
const { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, net, Notification, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

const WEB = path.join(__dirname, 'web');
// Models can live outside the app (~/Library/Application Support/Kowairo) so the app itself stays small.
const EXTRA = app.getPath('userData');
// Settings of the shell itself (not the learner's progress): { source, sync }.
const SHELL = path.join(EXTRA, 'shell.json');
const readShell = () => { try { return JSON.parse(fs.readFileSync(SHELL, 'utf8')); } catch { return {}; } };
const writeShell = (s) => { try { fs.writeFileSync(SHELL, JSON.stringify(s)); } catch { /* read-only profile */ } };
// A folder holding a newer copy of the web app (a git clone of the project): served before the
// bundled copy, so `git pull` there updates the app without a new build.
const isWebRoot = (dir) => typeof dir === 'string' && ['index.html', 'sw.js', 'src/app.js'].every((f) => fs.existsSync(path.join(dir, f)));
const roots = () => { const s = readShell().source; return [...(isWebRoot(s) ? [s] : []), WEB, EXTRA]; };
const find = (rel) => roots().map((root) => path.normalize(path.join(root, rel)).startsWith(root + path.sep) && path.normalize(path.join(root, rel))).find((f) => f && fs.existsSync(f) && fs.statSync(f).isFile());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

protocol.registerSchemesAsPrivileged([{ scheme: 'kowairo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

// Model files are asked for as /hf/<org>/<model>/resolve/<rev>/<file> (or /hf/<org>/<model>/<file>
// by transformers.js). Bundled copies sit under resolve/main and are the pinned revisions; the light
// build downloads a missing file from Hugging Face once and keeps it in the profile folder.
// Revisions for files asked for without one (transformers.js local paths); kept equal to ASR_REV.
const PINNED = { 'onnx-community/whisper-small': '36050c46d777d46dc4b5f43f6d90574fc38f8732' };
const HUB = /^\/hf\/([\w.-]+\/[\w.-]+)\/(?:resolve\/([\w.-]+)\/)?([\w./-]+)$/;
const downloading = new Map();
function fromHub(rel, m, headers) {
  const [, repo, given, file] = m, rev = given || PINNED[repo] || 'main';
  if (file.split('/').includes('..')) return new Response('bad path', { status: 400, headers });
  const dest = path.join(EXTRA, 'hf', repo, 'resolve', rev, file);
  return net.fetch(`https://huggingface.co/${repo}/resolve/${rev}/${file}`).then((r) => {
    if (!r.ok) return new Response(`HTTP ${r.status}`, { status: r.status, headers });
    const [toDisk, toPage] = r.body.tee();
    if (!downloading.has(dest)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmp = `${dest}.part`;
      downloading.set(dest, new Promise((done) => {
        const out = fs.createWriteStream(tmp);
        Readable.fromWeb(toDisk).on('error', () => { out.destroy(); fs.rm(tmp, { force: true }, () => {}); downloading.delete(dest); done(); })
          .pipe(out).on('finish', () => { fs.renameSync(tmp, dest); downloading.delete(dest); done(); });
      }));
    } else toDisk.cancel();
    headers['Content-Type'] = MIME[path.extname(file)] || 'application/octet-stream';
    const len = r.headers.get('content-length');
    if (len) headers['Content-Length'] = len;
    return new Response(toPage, { status: 200, headers });
  }, () => new Response('offline', { status: 503, headers }));
}

function serve(request) {
  const url = new URL(request.url);
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const hub = HUB.exec(rel);
  const file = find(rel) || (hub && (find(`/hf/${hub[1]}/resolve/${hub[2] || 'main'}/${hub[3]}`) || find(`/hf/${hub[1]}/resolve/main/${hub[3]}`)));
  const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };
  if (!file && hub && request.method === 'GET') return fromHub(rel, hub, headers);
  if (!file) return new Response('not found', { status: 404, headers });
  const size = fs.statSync(file).size;
  headers['Content-Type'] = MIME[path.extname(file)] || 'application/octet-stream';
  headers['Accept-Ranges'] = 'bytes';
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`; headers['Content-Length'] = String(end - start + 1);
    return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: 206, headers });
  }
  headers['Content-Length'] = String(size);
  return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers });
}

function createWindow() {
  const win = new BrowserWindow({ width: 1100, height: 820, minWidth: 420, minHeight: 600, title: 'Kowairo', backgroundColor: '#faf8f5',
    // Windows and Linux take the window icon from here; macOS uses the bundle icon.
    ...(process.platform !== 'darwin' && { icon: path.join(WEB, 'icons', 'icon-512.png') }),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') } });
  // Models and the ONNX runtime ship inside the app, so nothing is downloaded.
  const bundled = fs.existsSync(path.join(WEB, 'hf')) ? '&bundled=1' : '';
  win.loadURL(`kowairo://app/index.html?ort=/ort/&hf=/hf/&tjs=/tjs/&g2p=/g2p/${bundled}`);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

// Daily reminder: one notification a day at the chosen time if no practice was recorded that day.
// It needs the app to be running; on macOS it keeps running after its window is closed.
const REMINDER = path.join(app.getPath('userData'), 'reminder.json');
const readReminder = () => { try { return JSON.parse(fs.readFileSync(REMINDER, 'utf8')); } catch { return {}; } };
const writeReminder = (r) => { try { fs.writeFileSync(REMINDER, JSON.stringify(r)); } catch { /* read-only profile: no reminder */ } };
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Pure decision, exported for a check: should a reminder fire now?
function reminderDue(r, now) {
  if (!/^\d\d:\d\d$/.test(r.time || '')) return false;
  const day = localDay(now), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return hm >= r.time && r.done !== day && r.notified !== day;
}
function checkReminder() {
  const r = readReminder(), now = new Date();
  if (!reminderDue(r, now) || !Notification.isSupported()) return;
  writeReminder({ ...r, notified: localDay(now) });
  const n = new Notification({ title: 'Kowairo', body: 'Hôm nay bạn chưa luyện. Một buổi chỉ khoảng 5 phút.' });
  n.on('click', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { w.show(); w.focus(); } else createWindow(); });
  n.show();
}
// Source folder for updates.
ipcMain.handle('source:get', () => { const s = readShell().source; return isWebRoot(s) ? s : null; });
ipcMain.handle('source:choose', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory'], message: 'Chọn thư mục mã nguồn Kowairo (có index.html)' });
  if (r.canceled || !isWebRoot(r.filePaths[0])) return null;
  writeShell({ ...readShell(), source: r.filePaths[0] });
  return r.filePaths[0];
});
ipcMain.handle('source:off', () => { const s = readShell(); delete s.source; writeShell(s); });

// Sync: the whole backup as one file in a folder the learner chooses (iCloud Drive, Dropbox...).
const SYNC_FILE = 'kowairo-sync.json';
const syncPath = () => { const d = readShell().sync; return typeof d === 'string' && fs.existsSync(d) ? path.join(d, SYNC_FILE) : null; };
ipcMain.handle('sync:get', () => {
  const f = syncPath();
  if (!f) return null;
  let exported = null;
  try { exported = JSON.parse(fs.readFileSync(f, 'utf8')).exported || null; } catch { /* no file yet */ }
  return { dir: path.dirname(f), exported };
});
ipcMain.handle('sync:choose', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory', 'createDirectory'], message: 'Chọn thư mục đồng bộ (ví dụ một thư mục trong iCloud Drive)' });
  if (r.canceled) return null;
  writeShell({ ...readShell(), sync: r.filePaths[0] });
  return r.filePaths[0];
});
ipcMain.handle('sync:off', () => { const s = readShell(); delete s.sync; writeShell(s); });
ipcMain.handle('sync:read', () => { try { return fs.readFileSync(syncPath(), 'utf8'); } catch { return null; } });
ipcMain.handle('sync:write', (e, text) => {
  const f = syncPath();
  if (!f || typeof text !== 'string' || text.length > 20e6) return false;
  try { fs.writeFileSync(`${f}.tmp`, text); fs.renameSync(`${f}.tmp`, f); return true; } catch { return false; }
});

// Look-up from anywhere: copy a word or sentence in any app, press the shortcut, and Kowairo opens
// with it as a sentence to practise. Only the clipboard text at that moment is read.
const LOOKUP_KEY = 'CommandOrControl+Shift+K';
async function lookup() {
  // readText is synchronous in older Electron and returns a promise in newer versions.
  const text = String(await clipboard.readText() || '').trim().replace(/\s+/g, ' ').slice(0, 160);
  if (!text) return;
  let w = BrowserWindow.getAllWindows()[0];
  if (!w) { createWindow(); w = BrowserWindow.getAllWindows()[0]; }
  const send = () => w.webContents.send('lookup', text);
  if (w.webContents.isLoading()) w.webContents.once('did-finish-load', () => setTimeout(send, 500)); else send();
  w.show(); w.focus();
}
ipcMain.handle('lookup:key', () => (globalShortcut.isRegistered(LOOKUP_KEY) ? LOOKUP_KEY : null));
ipcMain.handle('lookup:test', () => lookup()); // the same path as the shortcut, for a check

ipcMain.handle('reminder:get', () => readReminder().time || null);
ipcMain.handle('reminder:set', (e, time) => { const r = readReminder(); writeReminder({ ...r, time: /^\d\d:\d\d$/.test(time || '') ? time : null }); return readReminder().time || null; });
ipcMain.handle('reminder:done', (e, day) => { if (/^\d{4}-\d\d-\d\d$/.test(day || '')) writeReminder({ ...readReminder(), done: day }); });

// New release check: at most once a day, ask GitHub for the latest release and offer to open its page.
// Nothing is downloaded or installed; no request is made more often than daily.
const RELEASES = 'https://api.github.com/repos/thangldw/kowairo/releases/latest';
const VERSION = (() => { try { return require('./package.json').version; } catch { return app.getVersion(); } })();
// Semver compare with pre-release (1.0.0-rc.2 < 1.0.0 < 1.0.1).
function newer(a, b) {
  const p = (v) => { const [core, pre] = String(v).replace(/^v/, '').split('-'); return { n: core.split('.').map(Number), pre: pre ? pre.split('.') : null }; };
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x.n[i] || 0) !== (y.n[i] || 0)) return (x.n[i] || 0) > (y.n[i] || 0);
  if (!x.pre || !y.pre) return !x.pre && !!y.pre;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const u = x.pre[i], v = y.pre[i];
    if (u === undefined || v === undefined) return v === undefined && u !== undefined;
    if (u === v) continue;
    const nu = /^\d+$/.test(u), nv = /^\d+$/.test(v);
    return nu && nv ? Number(u) > Number(v) : nu !== nv ? !nu : u > v;
  }
  return false;
}
async function latestRelease() {
  try {
    const r = await net.fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const rel = await r.json();
    return rel.draft || !rel.tag_name ? null : rel;
  } catch { return null; } // offline
}
async function offerUpdate(rel) {
  const { response } = await dialog.showMessageBox(BrowserWindow.getAllWindows()[0], { type: 'info', buttons: ['Mở trang tải', 'Để sau', 'Bỏ qua bản này'], defaultId: 0, cancelId: 1,
    message: `Đã có Kowairo ${rel.tag_name.replace(/^v/, '')}`, detail: `Bản đang dùng: ${VERSION}. Tải bản mới và thay thế ứng dụng cũ; dữ liệu luyện tập được giữ nguyên.` });
  if (response === 0) shell.openExternal(rel.html_url);
  if (response === 2) writeShell({ ...readShell(), updateSkipped: rel.tag_name });
}
// Automatic: once a day, quiet when there is nothing new or the learner skipped that release.
async function checkUpdate() {
  const s = readShell(), day = localDay(new Date());
  if (s.updateChecked === day) return;
  writeShell({ ...s, updateChecked: day });
  const rel = await latestRelease();
  if (rel && newer(rel.tag_name, VERSION) && readShell().updateSkipped !== rel.tag_name) offerUpdate(rel);
}
// From the button in the app: opens the download page when there is a newer release and reports the result.
ipcMain.handle('update:check', async () => {
  const rel = await latestRelease();
  if (!rel) return null;
  const isNewer = newer(rel.tag_name, VERSION);
  if (isNewer) shell.openExternal(rel.html_url);
  return { current: VERSION, latest: rel.tag_name.replace(/^v/, ''), newer: isNewer };
});

app.whenReady().then(() => {
  setInterval(checkReminder, 60 * 1000);
  globalShortcut.register(LOOKUP_KEY, lookup);
  protocol.handle('kowairo', serve);
  // Microphone only, only for our own origin.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' && wc.getURL().startsWith('kowairo://app/')));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media');
  createWindow();
  setTimeout(checkUpdate, 15 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
