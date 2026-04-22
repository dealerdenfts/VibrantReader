import { DirectoryScanner } from './DirectoryScanner';
import { ArchiveReader } from './ArchiveReader';
import type { LibraryItem } from '../types/models';

/**
 * LibraryService
 * Orchestrates the full library scan pipeline:
 * 1. Request directory access from user
 * 2. Scan directory recursively for archives
 * 3. Build LibraryItem objects with cover extraction
 * 4. Update the Zustand store
 */
export class LibraryService {
    /**
     * Generates a deterministic ID from a series title for deduplication.
     */
    private static seriesIdFromTitle(title: string): string {
        const normalized = title.toLowerCase().trim().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
        return `series-${normalized}`;
    }

    /**
     * Generates a deterministic volume ID from the file path for deduplication.
     */
    private static volumeIdFromPath(filePath: string): string {
        const normalized = filePath.toLowerCase().replace(/\\/g, '/').replace(/[^a-z0-9/.-]/g, '-');
        return `vol-${normalized}`;
    }

    /**
     * Resolves a file from a relative path within a directory handle.
     * Walks subdirectories as needed.
     */
    private static async resolveFile(
        rootHandle: FileSystemDirectoryHandle,
        relativePath: string
    ): Promise<File | null> {
        try {
            const parts = relativePath.split('/');
            let currentDir = rootHandle;

            // Walk subdirectories
            for (let i = 0; i < parts.length - 1; i++) {
                currentDir = await currentDir.getDirectoryHandle(parts[i]);
            }

            const fileHandle = await currentDir.getFileHandle(parts[parts.length - 1]);
            return await fileHandle.getFile();
        } catch {
            return null;
        }
    }

    /**
     * Full library import pipeline.
     * Returns the list of imported LibraryItems for the store.
     */
    static async importLibrary(
        rootHandle: FileSystemDirectoryHandle,
        onScanProgress?: (found: number) => void,
        onImportProgress?: (imported: number, total: number) => void
    ): Promise<LibraryItem[]> {
        const { dbService } = await import('./db/WorkerDatabase');
        try { await dbService.init(); } catch { /* ignore */ }

        // Step 1: Scan the directory
        const scannedFiles = await DirectoryScanner.scanDirectory(rootHandle, onScanProgress);
        if (scannedFiles.length === 0) {
            return [];
        }

        // Get existing items to avoid re-extracting covers
        const existingItems = await dbService.getAllVolumes();
        const existingMap = new Map(existingItems.map(item => [item.id, item]));

        // Step 2: Process each file and extract covers
        const libraryItems: LibraryItem[] = [];

        for (let i = 0; i < scannedFiles.length; i++) {
            const scan = scannedFiles[i];
            const seriesId = this.seriesIdFromTitle(scan.guessedSeries);
            const volumeId = this.volumeIdFromPath(scan.relativePath);

            const existing = existingMap.get(volumeId);
            
            // Extract cover from the archive if not already in DB
            let coverBlob: Blob | null = null;
            let coverThumb: Uint8Array | null = existing?.coverThumb || null;

            if (existing && existing.coverThumb) {
                const bytes = existing.coverThumb instanceof Uint8Array
                    ? existing.coverThumb
                    : new Uint8Array(existing.coverThumb);
                coverBlob = new Blob([bytes as BlobPart], { type: 'image/webp' });
            }

            if (!coverBlob) {
                try {
                    const file = await this.resolveFile(rootHandle, scan.relativePath);
                    if (file && /\.(cbz|zip)$/i.test(scan.fileName)) {
                        coverBlob = await ArchiveReader.extractCover(file);
                        if (coverBlob) {
                            const buffer = await coverBlob.arrayBuffer();
                            coverThumb = new Uint8Array(buffer);
                        }
                    }
                } catch {
                    // Cover extraction is best-effort
                }
            }

            // Extract year from filename — e.g. "(2017)" or "(2023)"
            const yearMatch = scan.fileName.match(/\((\d{4})\)/);
            const year = yearMatch ? parseInt(yearMatch[1]) : null;

            // Try to extract author/group from parenthetical tags
            const skipTags = /\b(digital|scan|web|fr|eng|en|hq|1080|720|cbz|zip|rip)\b/i;
            const authorMatch = scan.fileName.match(/\(([^)]+)\)/g);
            let author: string | null = null;
            if (authorMatch) {
                for (const tag of authorMatch) {
                    const inner = tag.slice(1, -1).trim();
                    if (/^\d{4}$/.test(inner)) continue;
                    if (skipTags.test(inner)) continue;
                    if (inner.length > 2 && inner.length < 60) {
                        author = inner;
                        break;
                    }
                }
            }

            const title = scan.fileName.replace(/\.(cbz|cbr|zip|epub|pdf)$/i, '');

            // Save to Database
            try {
                await dbService.upsertSeries(seriesId, scan.guessedSeries);
                await dbService.upsertVolume({
                    volumeId,
                    seriesId,
                    type: scan.type,
                    title,
                    volumeNumber: scan.guessedVolume,
                    sortOrder: i,
                    filePath: scan.relativePath,
                });

                if (coverThumb && !existing?.coverThumb) {
                    await dbService.updateCoverThumb(volumeId, coverThumb);
                }
            } catch (err) {
                console.warn(`[LibraryService] Failed to sync ${title} to DB:`, err);
            }

            const item: LibraryItem = {
                id: volumeId,
                seriesId,
                type: scan.type,
                title,
                volumeNumber: scan.guessedVolume,
                chapterNumber: scan.guessedChapter,
                author,
                year,
                sortOrder: i,
                tags: [],
                coverThumb,
                coverBlob,
                filePath: scan.relativePath,
                progressPage: existing?.progressPage || 0,
                totalPages: existing?.totalPages || 0,
            };

            libraryItems.push(item);

            if (onImportProgress) {
                onImportProgress(i + 1, scannedFiles.length);
            }
        }

        return libraryItems;
    }

    /**
     * Loads all volumes from the database and converts them to LibraryItems.
     * Falls back to empty array if DB is unavailable.
     */
    static async loadLibraryFromDB(): Promise<LibraryItem[]> {
        try {
            const { dbService } = await import('./db/WorkerDatabase');
            const rows = await dbService.getAllVolumes();
            return rows.map(this.dbRowToLibraryItem);
        } catch {
            console.warn('[LibraryService] Could not load from DB');
            return [];
        }
    }

    /**
     * Loads currently reading volumes from the database.
     */
    static async loadCurrentlyReading(): Promise<LibraryItem[]> {
        try {
            const { dbService } = await import('./db/WorkerDatabase');
            const rows = await dbService.getCurrentlyReadingVolumes();
            return rows.map(this.dbRowToLibraryItem);
        } catch {
            console.warn('[LibraryService] Could not load currently reading from DB');
            return [];
        }
    }

    /**
     * Converts a raw SQLite row object into a typed LibraryItem.
     */
    private static dbRowToLibraryItem(row: any): LibraryItem {
        let coverBlob: Blob | null = null;
        if (row.coverThumb) {
            const bytes = row.coverThumb instanceof Uint8Array
                ? row.coverThumb
                : new Uint8Array(row.coverThumb);
            coverBlob = new Blob([bytes as BlobPart], { type: 'image/webp' });
        }

        return {
            id: row.id || '',
            seriesId: row.seriesId || '',
            type: (row.type as LibraryItem['type']) || 'manga',
            title: row.title || '',
            volumeNumber: row.volumeNumber ?? null,
            chapterNumber: row.chapterNumber ?? null,
            author: row.author ?? null,
            year: row.year ?? null,
            sortOrder: row.sortOrder ?? 0,
            tags: [],
            coverThumb: row.coverThumb || null,
            coverBlob,
            filePath: row.filePath || '',
            progressPage: row.progressPage || 0,
            totalPages: row.totalPages || 0,
        };
    }
}
