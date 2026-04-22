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
    private pendingInit: { resolve: () => void; reject: (err: Error) => void } | null = null;

    /**
     * Initializes an ArchiveWorker with the given LibraryItem.
     * 1. Resolves the FileSystemFileHandle from FileService
     * 2. Reads the File object
     * 3. Posts INIT to the Worker
     * 4. Waits for INIT_SUCCESS
     */
    async openArchive(item: LibraryItem): Promise<number> {
        // Terminate any existing worker
        this.dispose();

        const store = useReaderStore.getState();
        store.setLoading(true);

        try {
            // Step 1: Get file handle from File System Access API
            const fileHandle = await fileService.getFileHandle(item.filePath);
            const file = await fileHandle.getFile();

            // Step 2: Spawn the ArchiveWorker
            this.worker = new Worker(
                new URL('../engine/ArchiveWorker.ts', import.meta.url),
                { type: 'module' }
            );

            // Step 3: Set up message handler
            this.worker.onmessage = this.handleMessage.bind(this);
            this.worker.onerror = (err) => {
                console.error('[WorkerOrchestrator] Worker error:', err);
                if (this.pendingInit) {
                    this.pendingInit.reject(new Error(err.message));
                    this.pendingInit = null;
                }
            };

            // Step 4: Send INIT and wait for INIT_SUCCESS
            const pageCount = await new Promise<number>((resolve, reject) => {
                this.pendingInit = {
                    resolve: () => resolve(0), // Will be replaced inside handleMessage
                    reject,
                };
                this.worker!.postMessage({ type: 'INIT', payload: { file } });
            });

            return pageCount;
        } catch (error) {
            store.setLoading(false);
            throw error;
        }
    }

    /**
     * Requests extraction of a specific page bitmap from the archive.
     */
    requestPage(index: number): void {
        if (!this.worker) {
            console.warn('[WorkerOrchestrator] No active worker. Cannot request page', index);
            return;
        }
        this.worker.postMessage({ type: 'EXTRACT_PAGE', payload: { index } });
    }

    /**
     * Requests extraction of the cover image.
     */
    requestCover(): void {
        if (!this.worker) {
            console.warn('[WorkerOrchestrator] No active worker. Cannot request cover.');
            return;
        }
        this.worker.postMessage({ type: 'EXTRACT_COVER' });
    }

    /**
     * Requests metadata extraction from ComicInfo.xml.
     */
    requestMetadata(): void {
        if (!this.worker) return;
        this.worker.postMessage({ type: 'GET_METADATA' });
    }

    /**
     * Pre-loads a range of pages around the current viewport.
     * Typically called by the ReaderCanvas visibility callback.
     */
    prefetchRange(startIndex: number, endIndex: number): void {
        const store = useReaderStore.getState();
        const { pages } = store;

        for (let i = startIndex; i <= endIndex && i < pages.length; i++) {
            // Only request pages that haven't been loaded yet
            if (pages[i] && pages[i].bitmap === null) {
                this.requestPage(i);
            }
        }
    }

    /**
     * Routes incoming Worker messages to the Zustand store.
     */
    private handleMessage(event: MessageEvent): void {
        const { type, payload } = event.data;
        const store = useReaderStore.getState();

        switch (type) {
            case 'INIT_SUCCESS': {
                const { pageCount } = payload;

                // Resolve the pending promise from openArchive
                if (this.pendingInit) {
                    // We need to resolve with the pageCount, so we directly update the store
                    // and resolve the promise
                    store.setLoading(false);
                    this.pendingInit.resolve();
                    this.pendingInit = null;
                }

                // Return pageCount through the store
                if (store.currentVolume) {
                    store.openVolume(store.currentVolume, pageCount);
                }

                // Auto-prefetch first 5 pages for instant display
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
                // Metadata string can be consumed by Agent 4's FuzzyMatcher
                const { metadata } = payload as { metadata: string | null };
                if (metadata) {
                    console.log('[WorkerOrchestrator] ComicInfo.xml extracted:', metadata.substring(0, 200));
                }
                break;
            }

            case 'ERROR_CORRUPT': {
                const { message } = payload;
                console.error('[WorkerOrchestrator] Corrupt archive:', message);
                store.setLoading(false);
                break;
            }

            case 'ERROR': {
                const { message } = payload;
                console.error('[WorkerOrchestrator] Worker error:', message);
                store.setLoading(false);
                break;
            }
        }
    }

    /**
     * Terminates the worker and cleans up resources.
     */
    dispose(): void {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
        this.pendingInit = null;
    }
}

// Singleton instance
export const orchestrator = new WorkerOrchestrator();
