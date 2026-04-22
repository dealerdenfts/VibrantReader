import { app, BrowserWindow, session } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
// Run the internal audio proxy server in the main process
// so it has full access to the .asar virtual file system
import '../server/audioProxy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

// Force single instance lock
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Someone tried to run a second instance, we should focus our window.
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: false,
      },
      title: 'VibeReader',
      autoHideMenuBar: true,
    });

    // Automatically grant permissions for File System Access API and OPFS
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(true);
    });
    
    session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
      return true;
    });

    const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL;

    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      console.log(`[Renderer] ${message}`);
    });

    if (isDev) {
      mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
      mainWindow.webContents.openDevTools();
    } else {
      // Load the app from the local proxy server to enable OPFS
      const loadApp = () => {
        mainWindow.loadURL('http://localhost:3456').catch((err) => {
          console.log('Server not ready yet, retrying in 100ms...');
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
    // Force exit to ensure background node server doesn't keep the process alive as a zombie
    process.exit(0);
  });
}
