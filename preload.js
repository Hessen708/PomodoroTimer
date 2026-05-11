const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  onTimerUpdate: (callback) => ipcRenderer.on('timer-update', (_, data) => callback(data)),
  startTimer: () => ipcRenderer.send('start-timer'),
  pauseTimer: () => ipcRenderer.send('pause-timer'),
  resetTimer: () => ipcRenderer.send('reset-timer'),
  skipTimer: () => ipcRenderer.send('skip-timer'),
  switchMode: (mode) => ipcRenderer.send('switch-mode', mode)
});