import { FuzzyMatcher } from '../utils/FuzzyMatcher';

const ARCHIVE_EXT_REGEX = /\.(cbz|cbr|zip|epub|pdf)$/i;

export interface ScannedFile {
    relativePath: string;
    fileName: string;
    extension: string;
    guessedSeries: string;
    guessedVolume: number | null;
    guessedChapter: number | null;
    type: 'manga' | 'comic' | 'webtoon' | 'ebook';
}

/**
 * DirectoryScanner
 * Recursively walks a FileSystemDirectoryHandle and yields all
 * archive files (.cbz, .zip, .epub) with metadata guessed from filenames.
 */
export class DirectoryScanner {
    /**
     * Scans the given directory recursively and returns all discovered archive files.
     * Uses an iterative BFS approach to avoid call stack overflow on deeply nested directories.
     */
    static async scanDirectory(
        rootHandle: FileSystemDirectoryHandle,
        onProgress?: (found: number) => void
    ): Promise<ScannedFile[]> {
        const results: ScannedFile[] = [];
        const queue: { handle: FileSystemDirectoryHandle; pathPrefix: string }[] = [
            { handle: rootHandle, pathPrefix: '' }
        ];

        let foundCount = 0;

        while (queue.length > 0) {
            const current = queue.shift()!;

            try {
                for await (const entry of (current.handle as any).values()) {
                    if (entry.kind === 'directory') {
                        // Enqueue subdirectory for BFS traversal
                        const subDir = await current.handle.getDirectoryHandle(entry.name);
                        const subPath = current.pathPrefix
                            ? `${current.pathPrefix}/${entry.name}`
                            : entry.name;
                        queue.push({ handle: subDir, pathPrefix: subPath });
                    } else if (entry.kind === 'file' && ARCHIVE_EXT_REGEX.test(entry.name)) {
                        const relativePath = current.pathPrefix
                            ? `${current.pathPrefix}/${entry.name}`
                            : entry.name;

                        const ext = entry.name.match(ARCHIVE_EXT_REGEX)?.[1]?.toLowerCase() || '';
                        const guessed = FuzzyMatcher.guessMetadata(entry.name);

                        // Determine type from extension
                        let type: ScannedFile['type'] = 'manga';
                        if (ext === 'epub') {
                            type = 'ebook';
                        }

                        results.push({
                            relativePath,
                            fileName: entry.name,
                            extension: ext,
                            guessedSeries: guessed.series || current.pathPrefix.split('/').pop() || entry.name,
                            guessedVolume: guessed.volume,
                            guessedChapter: guessed.chapter,
                            type,
                        });

                        foundCount++;
                        if (onProgress && foundCount % 10 === 0) {
                            onProgress(foundCount);
                        }
                    }
                }
            } catch (err) {
                // Permission denied or inaccessible directory — skip silently
                console.warn(`[DirectoryScanner] Skipping inaccessible entry in ${current.pathPrefix}:`, err);
            }
        }

        // Final progress callback
        if (onProgress) {
            onProgress(foundCount);
        }

        return results;
    }
}
