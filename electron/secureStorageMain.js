import { safeStorage, app } from 'electron';
import fs from 'fs';
import path from 'path';

const STORE_DIR = () => path.join(app.getPath('userData'), 'secure-storage');

function filePath(key) {
    return path.join(STORE_DIR(), `${key}.enc`);
}

export function getSecureValue(key) {
    try {
        if (!safeStorage.isEncryptionAvailable()) return null;
        const fp = filePath(key);
        if (!fs.existsSync(fp)) return null;
        const encrypted = fs.readFileSync(fp);
        return safeStorage.decryptString(encrypted);
    } catch {
        return null;
    }
}

export function setSecureValue(key, value) {
    if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('Encryption unavailable on this system');
    }
    fs.mkdirSync(STORE_DIR(), { recursive: true });
    const fp = filePath(key);
    if (!value) {
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
        return;
    }
    const encrypted = safeStorage.encryptString(value);
    fs.writeFileSync(fp, encrypted);
}

export function deleteSecureValue(key) {
    const fp = filePath(key);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
}
