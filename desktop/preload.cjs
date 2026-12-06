const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAlarm', {
  notify: (title, sound) => ipcRenderer.invoke('alarm:notify', title, sound),
  startup: enabled => ipcRenderer.invoke('alarm:startup', enabled),
});
