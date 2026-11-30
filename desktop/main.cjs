const { app, BrowserWindow, Menu, Tray, nativeImage, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const dist = path.join(__dirname, '..', 'dist-desktop');
const icon = path.join(__dirname, 'tray.png');
let window;
let tray;
let quitting = false;

protocol.registerSchemesAsPrivileged([{ scheme: 'calendar', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function showWindow(hidden = false) {
  if (!window) {
    window = new BrowserWindow({
      width: 1180,
      height: 800,
      show: false,
      icon,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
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
    if (process.platform === 'win32') app.setAppUserModelId(process.execPath);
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

    tray = new Tray(nativeImage.createFromPath(icon));
    tray.setToolTip('לוח יהודי');
    tray.on('double-click', () => showWindow());
    const menu = [{ label: 'פתיחת לוח יהודי', click: () => showWindow() }];
    if (process.platform === 'win32') {
      menu.push({
        label: 'הפעלה עם Windows',
        type: 'checkbox',
        checked: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin,
        click: item => app.setLoginItemSettings({ openAtLogin: item.checked, args: ['--hidden'] }),
      });
    }
    menu.push({ type: 'separator' }, { label: 'יציאה', click: () => app.quit() });
    tray.setContextMenu(Menu.buildFromTemplate(menu));
    showWindow(process.argv.includes('--hidden'));
  });
}
