const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    isElectron: true,
    secureStorage: {
        get: (key) => ipcRenderer.invoke('secure-storage:get', key),
        set: (key, value) => ipcRenderer.invoke('secure-storage:set', key, value),
        delete: (key) => ipcRenderer.invoke('secure-storage:delete', key),
    },
});
