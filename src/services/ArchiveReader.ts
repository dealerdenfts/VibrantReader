import { unzipSync } from 'fflate';

const IMAGE_REGEX = /\.(jpg|jpeg|png|webp|gif|bmp|avif)$/i;

/**
 * Sorts filenames naturally (e.g., "page2" before "page10").
 */
function naturalSort(a: string, b: string): number {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * ArchiveReader — Extracts images from .cbz/.zip archives on the main thread.
 * Uses fflate for synchronous decompression.
 */
export class ArchiveReader {
    /**
     * Reads a File and extracts all images as sorted Blob URLs.
     * Returns an array of { url, name } objects.
     */
    static async extractAll(file: File): Promise<{ url: string; name: string }[]> {
        const buffer = await file.arrayBuffer();
        const data = new Uint8Array(buffer);

        const unzipped = unzipSync(data);
        const entries = Object.entries(unzipped)
            .filter(([name]) => IMAGE_REGEX.test(name) && !name.startsWith('__MACOSX'))
            .sort(([a], [b]) => naturalSort(a, b));

        const results: { url: string; name: string }[] = [];

        for (const [name, bytes] of entries) {
            // Detect MIME type from extension
            const ext = name.split('.').pop()?.toLowerCase() || 'jpeg';
            const mime = ext === 'png' ? 'image/png'
                : ext === 'webp' ? 'image/webp'
                    : ext === 'gif' ? 'image/gif'
                        : ext === 'avif' ? 'image/avif'
                            : 'image/jpeg';

            const blob = new Blob([bytes as BlobPart], { type: mime });
            const url = URL.createObjectURL(blob);
            results.push({ url, name });
        }

        return results;
    }

    /**
     * Extracts only the first image from a .cbz/.zip archive (for cover thumbnails).
     * Returns a Blob or null if no images found.
     */
    static async extractCover(file: File): Promise<Blob | null> {
        try {
            const buffer = await file.arrayBuffer();
            const data = new Uint8Array(buffer);

            const unzipped = unzipSync(data);
            const entries = Object.entries(unzipped)
                .filter(([name]) => IMAGE_REGEX.test(name) && !name.startsWith('__MACOSX'))
                .sort(([a], [b]) => naturalSort(a, b));

            if (entries.length === 0) return null;

            const [name, bytes] = entries[0];
            const ext = name.split('.').pop()?.toLowerCase() || 'jpeg';
            const mime = ext === 'png' ? 'image/png'
                : ext === 'webp' ? 'image/webp'
                    : 'image/jpeg';

            return new Blob([bytes as BlobPart], { type: mime });
        } catch (err) {
            console.warn('[ArchiveReader] Cover extraction failed:', err);
            return null;
        }
    }

    /**
     * Revokes all object URLs from a previous extractAll call.
     * CRITICAL: Must be called to prevent memory leaks.
     */
    static revokeAll(pages: { url: string }[]): void {
        for (const page of pages) {
            URL.revokeObjectURL(page.url);
        }
    }
}
