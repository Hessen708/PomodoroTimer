const { app, BrowserWindow, Tray, Menu, nativeImage, Notification, ipcMain } = require('electron');
const path = require('path');
const Store = require('electron-store');

const store = new Store();

let mainWindow;
let tray;
let timerInterval = null;
let isPaused = false;
let remainingSeconds = 25 * 60;
let currentMode = 'work';
let pomodoroCount = 0;

const MODES = {
  work: { duration: 25 * 60, color: '#E74C3C', label: '专注' },
  shortBreak: { duration: 5 * 60, color: '#27AE60', label: '短休息' },
  longBreak: { duration: 15 * 60, color: '#3498DB', label: '长休息' }
};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 500,
    minWidth: 300,
    minHeight: 400,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#1A1A2E'
  });

  mainWindow.loadFile('index.html');
}

function createTray() {
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAA7AAAAOwBeShxvQAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAAGKSURBVFiF7ZY9SwNBEIaf3SxBEQQRxUJsFbFWBARBsLGysrG0trG0srG0sbK0sfEHWFnYWImVlYWIlV0s7C0sCAKxoIUFQcSCxH3rx97e3uVyIYTPwjDszOzs7O5sZ0YxxhhDHmhJROA9xC+BiOgBjoB9YN+xPQPqQC5iH/gEngALoAmcAGtAqW8C0AHOgDllhyrgCvgGvAaKAfsAa4B+UDOMREHuAAsB2znAd+A7cBNwH3V3gL2gQKw7thIALeBdWAWWHFsJAE+gDwwBqw6dhLAHWAQGAQ2HOsJwK+AGWAMWAWG/RtxgK+AaeAH4BwY9m/EAaaBOWAMWPZvJAA/AYb92wlg0r8dB5jyb8YBpgL+HTqGmQCOgWPgGqj5d+IAT/1bcYBp/3YCMOnfTgBM+rcTgEn/dgKYCjgw4d9OACb92wnAVMCBCf92AjAVcGDCv50ATIV8OOXfTgAm/NoJwGTA0wn/ZgIwGfB0yr+dAExNOjYScB/7/wN8G/A+8T6xAAAAAElFTkSuQmCC');

  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    { label: '显示窗口', click: () => mainWindow.show() },
    { label: '退出', click: () => app.quit() }
  ]);

  tray.setToolTip('番茄钟 - 专注');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
  });
}

function updateTray() {
  if (!tray) return;
  const mode = MODES[currentMode];
  tray.setToolTip(`番茄钟 - ${mode.label}`);
}

function showNotification(title, body) {
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
}

function sendTimerUpdate() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const mode = MODES[currentMode];
    const progress = 1 - (remainingSeconds / mode.duration);
    mainWindow.webContents.send('timer-update', {
      remaining: remainingSeconds,
      progress,
      mode: currentMode,
      color: mode.color,
      label: mode.label,
      pomodoroCount
    });
  }
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  isPaused = false;
  timerInterval = setInterval(() => {
    if (!isPaused && remainingSeconds > 0) {
      remainingSeconds--;
      sendTimerUpdate();
      if (remainingSeconds === 0) {
        handleTimerComplete();
      }
    }
  }, 1000);
}

function resetTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  isPaused = false;
  remainingSeconds = MODES[currentMode].duration;
  sendTimerUpdate();
}

function skipTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  handleTimerComplete();
}

function handleTimerComplete() {
  if (currentMode === 'work') {
    pomodoroCount++;
    saveStats();
    showNotification('番茄钟', '专注时间结束，休息一下吧！');
  } else {
    showNotification('番茄钟', '休息结束，开始专注吧！');
  }

  switchMode();
}

function switchMode(newMode) {
  if (newMode) {
    currentMode = newMode;
  } else {
    if (currentMode === 'work') {
      currentMode = pomodoroCount % 4 === 0 ? 'longBreak' : 'shortBreak';
    } else {
      currentMode = 'work';
    }
  }
  remainingSeconds = MODES[currentMode].duration;
  updateTray();
  sendTimerUpdate();
  if (timerInterval) {
    clearInterval(timerInterval);
  }
  startTimer();
}

function saveStats() {
  const today = new Date().toISOString().split('T')[0];
  const weekStats = store.get('weekStats', {});

  weekStats[today] = (weekStats[today] || 0) + 1;
  store.set('weekStats', weekStats);
}

app.whenReady().then(() => {
  createWindow();
  createTray();

  const savedStats = store.get('weekStats', {});
  const today = new Date().toISOString().split('T')[0];
  pomodoroCount = savedStats[today] || 0;

  remainingSeconds = MODES[currentMode].duration;
  sendTimerUpdate();
  startTimer();
});

ipcMain.on('start-timer', () => {
  if (timerInterval) clearInterval(timerInterval);
  isPaused = false;
  startTimer();
});

ipcMain.on('pause-timer', () => {
  isPaused = true;
});

ipcMain.on('reset-timer', () => {
  resetTimer();
});

ipcMain.on('skip-timer', () => {
  skipTimer();
});

ipcMain.on('switch-mode', (_, mode) => {
  currentMode = mode;
  remainingSeconds = MODES[mode].duration;
  updateTray();
  sendTimerUpdate();
  if (timerInterval) {
    clearInterval(timerInterval);
  }
  startTimer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (timerInterval) clearInterval(timerInterval);
});