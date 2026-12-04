// The only bridge between the web app and the desktop shell: the daily reminder.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kowairoDesktop', {
  getReminder: () => ipcRenderer.invoke('reminder:get'),          // -> 'HH:MM' or null
  setReminder: (time) => ipcRenderer.invoke('reminder:set', time), // 'HH:MM' or null to turn it off
  markDone: (day) => ipcRenderer.invoke('reminder:done', day),     // 'YYYY-MM-DD': practised that day
});
