import { app, BrowserWindow, session, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { getSecureValue, setSecureValue, deleteSecureValue } from './secureStorageMain.js';
import '../server/audioProxy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

const BLOCKED_PERMISSIONS = new Set([
  'serial',
  'usb',
  'bluetooth',
  'hid',
]);

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  ipcMain.handle('secure-storage:get', (_event, key) => {
    if (typeof key !== 'string' || !key) return null;
    return getSecureValue(key);
  });

  ipcMain.handle('secure-storage:set', (_event, key, value) => {
    if (typeof key !== 'string' || !key) return;
    setSecureValue(key, typeof value === 'string' ? value : '');
  });

  ipcMain.handle('secure-storage:delete', (_event, key) => {
    if (typeof key !== 'string' || !key) return;
    deleteSecureValue(key);
  });

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        preload: path.join(__dirname, 'preload.cjs'),
      },
      title: 'VibeReader',
      autoHideMenuBar: true,
    });

    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(!BLOCKED_PERMISSIONS.has(permission));
    });

    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      return !BLOCKED_PERMISSIONS.has(permission);
    });

    const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL;

    if (isDev) {
      mainWindow.webContents.on('console-message', (_event, _level, message) => {
        console.log(`[Renderer] ${message}`);
      });
    }

    if (isDev) {
      mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
      mainWindow.webContents.openDevTools();
    } else {
      const loadApp = () => {
        mainWindow.loadURL('http://localhost:3456').catch(() => {
          setTimeout(loadApp, 100);
        });
      };
      loadApp();
    }

    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  }

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    process.exit(0);
  });
}
