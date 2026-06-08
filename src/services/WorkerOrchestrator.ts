import type { LibraryItem } from '../types/models';
import { fileService } from '../services/FileService';
import { useReaderStore } from '../store/useReaderStore';

/**
 * WorkerOrchestrator
 * Bridges Dashboard UI → ArchiveWorker → ReaderCanvas pipeline.
 * Manages the Worker lifecycle and message routing.
 */
export class WorkerOrchestrator {
    private worker: Worker | null = null;
    private pendingInit: { resolve: (pageCount: number) => void; reject: (err: Error) => void } | null = null;

    /**
     * Initializes an ArchiveWorker with the given LibraryItem.
     * Expects prepareVolume() to have been called first (currentVolume set in store).
     */
    async openArchive(item: LibraryItem): Promise<number> {
        this.dispose();

        const store = useReaderStore.getState();
        store.setLoading(true);
        store.setLoadError(null);

        try {
            const fileHandle = await fileService.getFileHandle(item.filePath);
            const file = await fileHandle.getFile();

            this.worker = new Worker(
                new URL('../engine/ArchiveWorker.ts', import.meta.url),
                { type: 'module' }
            );

            this.worker.onmessage = this.handleMessage.bind(this);
            this.worker.onerror = (err) => {
                console.error('[WorkerOrchestrator] Worker error:', err);
                const message = err.message || 'Worker crashed';
                store.setLoadError(message);
                if (this.pendingInit) {
                    this.pendingInit.reject(new Error(message));
                    this.pendingInit = null;
                }
            };

            const pageCount = await new Promise<number>((resolve, reject) => {
                this.pendingInit = { resolve, reject };
                this.worker!.postMessage({ type: 'INIT', payload: { file } });
            });

            return pageCount;
        } catch (error) {
            store.setLoading(false);
            const message = error instanceof Error ? error.message : 'Failed to open archive';
            store.setLoadError(message);
            throw error;
        }
    }

    requestPage(index: number): void {
        if (!this.worker) {
            console.warn('[WorkerOrchestrator] No active worker. Cannot request page', index);
            return;
        }
        this.worker.postMessage({ type: 'EXTRACT_PAGE', payload: { index } });
    }

    requestCover(): void {
        if (!this.worker) {
            console.warn('[WorkerOrchestrator] No active worker. Cannot request cover.');
            return;
        }
        this.worker.postMessage({ type: 'EXTRACT_COVER' });
    }

    requestMetadata(): void {
        if (!this.worker) return;
        this.worker.postMessage({ type: 'GET_METADATA' });
    }

    prefetchRange(startIndex: number, endIndex: number): void {
        const store = useReaderStore.getState();
        const { pages } = store;
        const start = Math.max(0, startIndex);
        const end = Math.min(endIndex, pages.length - 1);

        for (let i = start; i <= end; i++) {
            if (pages[i] && pages[i].bitmap === null) {
                this.requestPage(i);
            }
        }
    }

    prefetchAll(): void {
        const { pages } = useReaderStore.getState();
        if (pages.length === 0) return;
        this.prefetchRange(0, pages.length - 1);
    }

    waitForPage(index: number, timeoutMs = 120_000): Promise<ImageBitmap> {
        const store = useReaderStore.getState();
        const existing = store.pages[index]?.bitmap;
        if (existing) return Promise.resolve(existing);

        if (this.worker) {
            this.requestPage(index);
        }

        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                unsubscribe();
                reject(new Error(`Timeout waiting for page ${index}`));
            }, timeoutMs);

            const unsubscribe = useReaderStore.subscribe((state) => {
                const bitmap = state.pages[index]?.bitmap;
                if (bitmap) {
                    clearTimeout(timeout);
                    unsubscribe();
                    resolve(bitmap);
                }
            });
        });
    }

    private handleMessage(event: MessageEvent): void {
        const { type, payload } = event.data;
        const store = useReaderStore.getState();

        switch (type) {
            case 'INIT_SUCCESS': {
                const { pageCount } = payload as { pageCount: number };
                const item = store.currentVolume;

                if (item) {
                    store.openVolume(item, pageCount);
                } else {
                    store.setLoading(false);
                }

                if (this.pendingInit) {
                    this.pendingInit.resolve(pageCount);
                    this.pendingInit = null;
                }

                this.prefetchRange(0, 4);
                break;
            }

            case 'PAGE_EXTRACTED': {
                const { index, bitmap } = payload as { index: number; bitmap: ImageBitmap };
                store.setPageBitmap(index, bitmap);
                break;
            }

            case 'COVER_EXTRACTED': {
                const { blob } = payload as { blob: Blob | null };
                if (blob && store.currentVolume) {
                    store.updateItemCover(store.currentVolume.id, blob);
                }
                break;
            }

            case 'METADATA_EXTRACTED': {
                const { metadata } = payload as { metadata: string | null };
                if (metadata) {
                    console.log('[WorkerOrchestrator] ComicInfo.xml extracted:', metadata.substring(0, 200));
                }
                break;
            }

            case 'ERROR_CORRUPT': {
                const { message } = payload as { message: string };
                console.error('[WorkerOrchestrator] Corrupt archive:', message);
                store.setLoadError(message);
                if (this.pendingInit) {
                    this.pendingInit.reject(new Error(message));
                    this.pendingInit = null;
                }
                break;
            }

            case 'ERROR': {
                const { message } = payload as { message: string };
                console.error('[WorkerOrchestrator] Worker error:', message);
                store.setLoadError(message);
                if (this.pendingInit) {
                    this.pendingInit.reject(new Error(message));
                    this.pendingInit = null;
                }
                break;
            }
        }
    }

    dispose(): void {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
        this.pendingInit = null;
    }
}

export const orchestrator = new WorkerOrchestrator();
