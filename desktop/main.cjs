const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, shell, nativeImage, net, protocol, session } = require('electron');
const path = require('node:path');
const { checkUpdate, downloadUpdate, openInstaller } = require('./update.cjs');
const { pathToFileURL } = require('node:url');

const dist = path.join(__dirname, '..', 'dist-desktop');
const icon = path.join(__dirname, 'tray.png');
let window;
let tray;
let quitting = false;
const startup = { name: 'JewishCalendar', args: ['--hidden'] };
const notifications = new Set();

protocol.registerSchemesAsPrivileged([{ scheme: 'calendar', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function showWindow(hidden = false) {
  if (!window) {
    window = new BrowserWindow({
      width: 1180,
      height: 800,
      show: false,
      icon,
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.once('ready-to-show', () => { if (!hidden) window.show(); });
    window.on('close', event => {
      if (!quitting && tray) {
        event.preventDefault();
        window.hide();
      }
    });
    window.on('closed', () => { window = undefined; });
    void window.loadURL('calendar://local/index.html');
    return;
  }
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('org.jewishcalendar.app');
    protocol.handle('calendar', request => {
      const url = new URL(request.url);
      if (url.hostname !== 'local') return new Response(null, { status: 404 });
      const file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(dist + path.sep)) return new Response(null, { status: 404 });
      return net.fetch(pathToFileURL(file).href);
    });

    function allowed(contents, permission) {
      return contents === window?.webContents && permission === 'notifications';
    }
    session.defaultSession.setPermissionRequestHandler((contents, permission, reply) => reply(allowed(contents, permission)));
    session.defaultSession.setPermissionCheckHandler((contents, permission) => allowed(contents, permission));

    function fromApp(event) {
      return window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame
        && event.senderFrame.url === 'calendar://local/index.html';
    }
    ipcMain.handle('alarm:notify', (event, title, sound) => {
      if (!fromApp(event) || typeof title !== 'string' || typeof sound !== 'boolean') return false;
      if (sound) {
        shell.beep();
        if (!window.isVisible()) window.showInactive();
      }
      if (!Notification.isSupported()) {
        if (!window.isVisible()) window.showInactive();
        return false;
      }
      const toast = new Notification({ title: 'שעון מעורר יהודי', body: title.slice(0, 250), silent: true, icon });
      notifications.add(toast);
      const forget = () => {
        clearTimeout(timeout);
        notifications.delete(toast);
      };
      const timeout = setTimeout(forget, 5 * 60_000);
      toast.once('close', forget);
      toast.once('failed', () => { forget(); if (window && !window.isVisible()) window.showInactive(); });
      toast.once('click', showWindow);
      toast.show();
      return true;
    });
    ipcMain.handle('alarm:startup', (event, enabled) => {
      if (!fromApp(event) || process.platform !== 'win32') return null;
      if (typeof enabled === 'boolean') app.setLoginItemSettings({ ...startup, openAtLogin: enabled });
      return app.getLoginItemSettings(startup).openAtLogin;
    });

    let update;
    let updating = false;
    const supported = process.platform === 'win32' && process.arch === 'x64' && app.isPackaged;
    const fetcher = (url, options) => net.fetch(url, options);
    ipcMain.handle('update:check', async event => {
      if (!fromApp(event) || !supported || updating) return null;
      const installed = app.getVersion();
      update = undefined;
      update = await checkUpdate(fetcher, installed);
      return { installed, available: update?.version ?? null };
    });
    ipcMain.handle('update:install', async (event, version) => {
      if (!fromApp(event) || !supported || updating || !update || version !== update.version) return false;
      updating = true;
      try {
        const installer = await downloadUpdate(fetcher, update, path.join(app.getPath('userData'), 'updates'));
        await openInstaller(installer);
        app.quit();
        return true;
      } finally {
        updating = false;
      }
    });

    tray = new Tray(nativeImage.createFromPath(icon));
    tray.setToolTip('לוח יהודי');
    tray.on('double-click', () => showWindow());
    const menu = [{ label: 'פתיחת לוח יהודי', click: () => showWindow() }];
    if (process.platform === 'win32') {
      menu.push({
        label: 'הפעלה עם Windows',
        type: 'checkbox',
        checked: app.getLoginItemSettings(startup).openAtLogin,
        click: item => app.setLoginItemSettings({ ...startup, openAtLogin: item.checked }),
      });
    }
    menu.push({ type: 'separator' }, { label: 'יציאה', click: () => app.quit() });
    const contextMenu = Menu.buildFromTemplate(menu);
    if (process.platform === 'win32') {
      contextMenu.on('menu-will-show', () => { contextMenu.items[1].checked = app.getLoginItemSettings(startup).openAtLogin; });
    }
    tray.setContextMenu(contextMenu);
    showWindow(process.argv.includes('--hidden'));
  });
}
