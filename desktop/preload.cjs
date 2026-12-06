const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAlarm', {
  notify: (title, sound) => ipcRenderer.invoke('alarm:notify', title, sound),
  startup: enabled => ipcRenderer.invoke('alarm:startup', enabled),
});

contextBridge.exposeInMainWorld('desktopUpdate', {
  supported: process.platform === 'win32' && process.arch === 'x64',
  check: () => ipcRenderer.invoke('update:check'),
  install: version => ipcRenderer.invoke('update:install', version),
});
