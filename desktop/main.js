// Thin macOS shell around the Kowairo web app: serves ./web over a secure custom scheme so
// ES modules, WebAssembly, Cache Storage and the microphone behave as on the web.
const { app, BrowserWindow, ipcMain, Notification, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

const WEB = path.join(__dirname, 'web');
// Models can live outside the app (~/Library/Application Support/Kowairo) so the app itself stays small.
const EXTRA = app.getPath('userData');
const find = (rel) => [WEB, EXTRA].map((root) => path.normalize(path.join(root, rel)).startsWith(root + path.sep) && path.normalize(path.join(root, rel))).find((f) => f && fs.existsSync(f) && fs.statSync(f).isFile());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

protocol.registerSchemesAsPrivileged([{ scheme: 'kowairo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

function serve(request) {
  const url = new URL(request.url);
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  // Local model files are asked for as /hf/<org>/<model>/<file>; they are stored like the Hugging Face URL, under resolve/main.
  const file = find(rel) || find(rel.replace(/^\/hf\/([^/]+\/[^/]+)\/(?!resolve\/)/, '/hf/$1/resolve/main/'));
  const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };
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
  const win = new BrowserWindow({ width: 1100, height: 820, minWidth: 420, minHeight: 600, title: 'Kowairo', backgroundColor: '#ffffff', webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') } });
  // Models and the ONNX runtime ship inside the app, so nothing is downloaded.
  win.loadURL('kowairo://app/index.html?ort=/ort/&hf=/hf/&tjs=/tjs/&g2p=/g2p/');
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
ipcMain.handle('reminder:get', () => readReminder().time || null);
ipcMain.handle('reminder:set', (e, time) => { const r = readReminder(); writeReminder({ ...r, time: /^\d\d:\d\d$/.test(time || '') ? time : null }); return readReminder().time || null; });
ipcMain.handle('reminder:done', (e, day) => { if (/^\d{4}-\d\d-\d\d$/.test(day || '')) writeReminder({ ...readReminder(), done: day }); });

app.whenReady().then(() => {
  setInterval(checkReminder, 60 * 1000);
  protocol.handle('kowairo', serve);
  // Microphone only, only for our own origin.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' && wc.getURL().startsWith('kowairo://app/')));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media');
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
