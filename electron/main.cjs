const { app, BrowserWindow, Menu, protocol, net, dialog, ipcMain, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const { createAudit, installOrderIpc } = require("./order-protection.cjs");
const ownerEdition = require("./package.json").ganyaEdition === "owner";
const { loadLicense, saveLicense } = require('./license.cjs');

const ORIGIN = 'checks://app';
protocol.registerSchemesAsPrivileged([{ scheme: 'checks', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true,
} }]);
const windowTitle = ownerEdition ? "CHEQBUK Owner" : "CHEQBUK";
app.setName(windowTitle);
// Keep the existing Windows profile on upgrade so licenses, checks and layouts stay available.
const profileOverride = app.commandLine.getSwitchValue('user-data-dir');
const userData = path.resolve(profileOverride || path.join(app.getPath('appData'), '2HChecks'));
require('node:fs').mkdirSync(userData, { recursive: true });
app.setPath('userData', userData);
app.setAppUserModelId('com.2hchecks.desktop');

const checkForUpdates = require('./update-check.cjs').createUpdateCheck({ app, dialog, net, ownerEdition });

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
    let license = loadLicense(app);
    const accountEndpoint = require('./package.json').accountEndpoint;
    const useOnlineAccount = !ownerEdition || Boolean(accountEndpoint);
    const onlineAccount = useOnlineAccount ? require('./online-account.cjs').createOnlineAccount({ app, safeStorage, net, endpoint: accountEndpoint }) : null;
    await onlineAccount?.load();
    const localStatus = () => ({
      active: Boolean(license && license.expiresAt > Date.now()),
      expiresAt: license?.expiresAt ?? null,
      plan: license?.planName ?? null,
    });
    const accountStatus = () => onlineAccount ? onlineAccount.status() : Promise.resolve(localStatus());
    async function requireActiveAccount() {
      if (!(await accountStatus()).active) throw new Error('An active CHEQBUK sign-in is required.');
    }
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows encryption is unavailable.");
    const audit = createAudit(path.join(userData, "activity-audit.jsonl"));
    installOrderIpc({ app, ipcMain, dialog, BrowserWindow, safeStorage, getLicense: () => license, authorize: requireActiveAccount, audit });
    if (ownerEdition) {
      const { installCatalogIpc } = require("./catalog.cjs");
      installCatalogIpc({ audit, app, ipcMain, dialog, publicKeyFile: path.join(__dirname, "license-public.pem"), isLicensed: () => onlineAccount ? true : localStatus().active, authorize: requireActiveAccount });
    }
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
    function requireMainFrame(event) {
      const frame = event.senderFrame;
      if (!mainWindow || event.sender !== mainWindow.webContents || !frame || frame.parent || !frame.url.startsWith(ORIGIN + '/')) {
        throw new Error('This action is unavailable.');
      }
    }
    ipcMain.handle('updates:check', event => { requireMainFrame(event); return checkForUpdates(mainWindow); });
    ipcMain.handle('account:status', event => { requireMainFrame(event); return accountStatus(); });
    ipcMain.handle('account:activate', (event, token) => {
      requireMainFrame(event);
      if (onlineAccount) return onlineAccount.signIn(token);
      license = saveLicense(app, token);
      return localStatus();
    });
    ipcMain.handle('account:import-license', async event => {
      requireMainFrame(event);
      const selected = await dialog.showOpenDialog(mainWindow, {
        title: 'Select your CHEQBUK license file', properties: ['openFile'],
        filters: [{ name: 'CHEQBUK license', extensions: ['2hc'] }],
      });
      if (selected.canceled) return accountStatus();
      const [file] = selected.filePaths;
      if ((await fs.stat(file)).size > 8192) throw new Error('This license file is invalid.');
      const token = await fs.readFile(file, 'utf8');
      if (onlineAccount) return onlineAccount.signIn(token);
      license = saveLicense(app, token);
      return localStatus();
    });
    ipcMain.handle('account:sign-out', async event => {
      requireMainFrame(event);
      if (onlineAccount) return onlineAccount.signOut();
      await fs.rm(path.join(userData, 'activation.2hc'), { force: true });
      license = null;
      return localStatus();
    });
    const { submitSupportTicket } = require('./support-client.cjs');
    ipcMain.handle('support:submit', (event, ticket) => {
      requireMainFrame(event);
      return submitSupportTicket(net, require('./package.json').supportEndpoint, ticket);
    });
    function createWindow() {
      mainWindow = new BrowserWindow({ width: 1280, height: 900, minWidth: 900, minHeight: 650,
        title: windowTitle, backgroundColor: '#f8fafc', show: false,
        icon: path.join(root, 'brand', 'cheqbuk-app-icon.png'),
        webPreferences: { preload: path.join(__dirname, "catalog-preload.cjs"), additionalArguments: ownerEdition ? ["--ganya-owner-edition"] : [], nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false },
      });
      mainWindow.webContents.on('page-title-updated', event => event.preventDefault());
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
  }).catch((error) => { dialog.showErrorBox('CHEQBUK could not start', error.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
}
