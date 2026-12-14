const { app, BrowserWindow, Menu, protocol, net, dialog, ipcMain, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const { createAudit, installOrderIpc } = require("./order-protection.cjs");
const { installCatalogIpc } = require("./catalog.cjs");
const { activate } = require('./license.cjs');

const ORIGIN = 'checks://app';
protocol.registerSchemesAsPrivileged([{ scheme: 'checks', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true,
} }]);
app.setName('GANYA');
// Keep the existing Windows profile on upgrade so licenses, checks and layouts stay available.
const profileOverride = app.commandLine.getSwitchValue('user-data-dir');
const userData = path.resolve(profileOverride || path.join(app.getPath('appData'), '2HChecks'));
require('node:fs').mkdirSync(userData, { recursive: true });
app.setPath('userData', userData);
app.setAppUserModelId('com.2hchecks.desktop');

const checkForUpdates = require('./update-check.cjs').createUpdateCheck({ app, dialog, net });

let mainWindow;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show(); mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    const license = await activate(app, dialog);
    if (!license) { app.quit(); return; }
    const checkExpiry = () => {
      if (Date.now() >= license.expiresAt) {
        dialog.showErrorBox('GANYA license expired', 'Reopen GANYA and select your renewal license.');
        app.quit();
      }
    };
    const expiryTimer = setInterval(checkExpiry, 30_000);
    expiryTimer.unref();
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows encryption is unavailable.");
    const audit = createAudit(path.join(userData, "activity-audit.jsonl"));
    installOrderIpc({ app, ipcMain, dialog, BrowserWindow, safeStorage, license, audit });
    installCatalogIpc({ audit, app, ipcMain, dialog, publicKeyFile: path.join(__dirname, "license-public.pem") });
    const root = path.join(__dirname, 'renderer');
    protocol.handle('checks', async (request) => {
      const url = new URL(request.url);
      if (url.host !== 'app' || request.method !== 'GET') return new Response(null, { status: 403 });
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); }
      catch { return new Response(null, { status: 400 }); }
      let target = path.resolve(root, '.' + pathname);
      const relative = path.relative(root, target);
      if (relative.startsWith('..') || path.isAbsolute(relative)) return new Response(null, { status: 403 });
      try {
        if (!(await fs.stat(target)).isFile()) throw new Error('Not a file');
      } catch {
        // React routes load the same application; missing assets remain errors.
        if (path.extname(pathname)) return new Response(null, { status: 404 });
        target = path.join(root, 'index.html');
      }
      return net.fetch(pathToFileURL(target).href);
    });
    const session = require('electron').session.defaultSession;
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.setPermissionCheckHandler(() => false);
    session.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({ title: 'Save exported file', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) });
    });
    Menu.setApplicationMenu(null);
    ipcMain.handle('updates:check', event => {
      const frame = event.senderFrame;
      if (!mainWindow || event.sender !== mainWindow.webContents || !frame || frame.parent || !frame.url.startsWith(ORIGIN + '/')) {
        throw new Error('Update check unavailable');
      }
      return checkForUpdates(mainWindow);
    });
    function createWindow() {
      mainWindow = new BrowserWindow({ width: 1280, height: 900, minWidth: 900, minHeight: 650,
        title: 'GANYA', backgroundColor: '#f8fafc', show: false,
        icon: path.join(root, 'icon-512.png'),
        webPreferences: { preload: path.join(__dirname, "catalog-preload.cjs"), nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false },
      });
      mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith(ORIGIN + '/')) event.preventDefault();
      });
      mainWindow.once('ready-to-show', () => mainWindow.show());
      mainWindow.on('closed', () => { mainWindow = null; });
      mainWindow.loadURL(ORIGIN + '/');
    }
    createWindow();
    app.on('activate', () => { if (!mainWindow) createWindow(); });
  }).catch((error) => { dialog.showErrorBox('GANYA could not start', error.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
}
