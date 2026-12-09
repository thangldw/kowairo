// The only bridge between the web app and the desktop shell: reminder, look-up shortcut, sync folder, source folder, new-release check.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kowairoDesktop', {
  getReminder: () => ipcRenderer.invoke('reminder:get'),          // -> 'HH:MM' or null
  setReminder: (time) => ipcRenderer.invoke('reminder:set', time), // 'HH:MM' or null to turn it off
  markDone: (day) => ipcRenderer.invoke('reminder:done', day),     // 'YYYY-MM-DD': practised that day
  lookupKey: () => ipcRenderer.invoke('lookup:key'),               // -> the registered accelerator or null
  lookupTest: () => ipcRenderer.invoke('lookup:test'),
  onLookup: (cb) => ipcRenderer.on('lookup', (e, text) => cb(String(text))), // clipboard text when the shortcut is pressed
  sync: { get: () => ipcRenderer.invoke('sync:get'), choose: () => ipcRenderer.invoke('sync:choose'), off: () => ipcRenderer.invoke('sync:off'),
    read: () => ipcRenderer.invoke('sync:read'), write: (text) => ipcRenderer.invoke('sync:write', text) },
  checkUpdate: () => ipcRenderer.invoke('update:check'),        // -> { current, latest, newer } or null when offline
  source: { get: () => ipcRenderer.invoke('source:get'), choose: () => ipcRenderer.invoke('source:choose'), off: () => ipcRenderer.invoke('source:off') },
});
