export interface ElectronSecureStorage {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
    delete: (key: string) => Promise<void>;
}

export interface ElectronAPI {
    isElectron: boolean;
    secureStorage: ElectronSecureStorage;
}

declare global {
    interface Window {
        electronAPI?: ElectronAPI;
    }
}

export {};
