import { get, set } from 'idb-keyval';
import type { FileService as IFileService } from '../types/models';

const ROOT_DIR_KEY = 'vibrant_reader_root_dir_handle';

export class FileService implements IFileService {
    private rootHandle: FileSystemDirectoryHandle | null = null;

    async getRootHandle(requestIfPrompt = false): Promise<FileSystemDirectoryHandle | null | 'needs_permission'> {
        if (this.rootHandle) return this.rootHandle;
        try {
            const handle = await get<FileSystemDirectoryHandle>(ROOT_DIR_KEY);
            if (handle) {
                // @ts-expect-error Not in standard types
                let permission = await handle.queryPermission({ mode: 'readwrite' });
                
                if (permission === 'prompt') {
                    if (requestIfPrompt) {
                        try {
                            // @ts-expect-error Not in standard types
                            permission = await handle.requestPermission({ mode: 'readwrite' });
                        } catch (err) {
                            console.warn('Auto request permission failed:', err);
                            return 'needs_permission';
                        }
                    } else {
                        return 'needs_permission';
                    }
                }

                if (permission === 'granted') {
                    this.rootHandle = handle;
                    return handle;
                }
            }
        } catch (e) {
            console.error('Failed to get root handle from IndexedDB', e);
        }
        return null;
    }

    async verifyOrRequestPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
        const options: any = { mode: 'readwrite' };
        // @ts-expect-error Not in standard types
        if ((await handle.queryPermission(options)) === 'granted') {
            return true;
        }
        // @ts-expect-error Not in standard types
        if ((await handle.requestPermission(options)) === 'granted') {
            return true;
        }
        return false;
    }

    async requestRootHandle(): Promise<FileSystemDirectoryHandle> {
        try {
            // @ts-expect-error window.showDirectoryPicker
            const handle = await window.showDirectoryPicker({
                mode: 'readwrite',
            });
            await set(ROOT_DIR_KEY, handle);
            this.rootHandle = handle;
            return handle;
        } catch (e) {
            console.error('User denied directory picker or error occurred', e);
            throw e;
        }
    }

    async getFileHandle(path: string): Promise<FileSystemFileHandle> {
        const root = await this.getRootHandle(false);
        if (!root || root === 'needs_permission') throw new Error('Root directory not set. Please call requestRootHandle first.');

        // Normalize path by removing leading/trailing slashes and Windows style backslashes
        const normalizedPath = path.replace(/\\/g, '/').replace(/^\/|\/$/g, '');
        const parts = normalizedPath.split('/').filter(Boolean);
        let currentDir = root;

        for (let i = 0; i < parts.length - 1; i++) {
            currentDir = await currentDir.getDirectoryHandle(parts[i]);
        }

        return currentDir.getFileHandle(parts[parts.length - 1]);
    }
}

export const fileService = new FileService();
