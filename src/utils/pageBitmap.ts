import type { PageData } from '../types/models';

const urlCache = new Map<string, string>();

/**
 * Converts an ImageBitmap to an object URL for Gemini / ambient sampling.
 * URLs are cached by page id until explicitly revoked.
 */
export async function bitmapToObjectUrl(pageId: string, bitmap: ImageBitmap): Promise<string> {
    const cached = urlCache.get(pageId);
    if (cached) return cached;

    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context');
    ctx.drawImage(bitmap, 0, 0);

    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    const url = URL.createObjectURL(blob);
    urlCache.set(pageId, url);
    return url;
}

export function revokePageObjectUrl(pageId: string): void {
    const url = urlCache.get(pageId);
    if (url) {
        URL.revokeObjectURL(url);
        urlCache.delete(pageId);
    }
}

export function revokeAllPageObjectUrls(): void {
    for (const url of urlCache.values()) {
        URL.revokeObjectURL(url);
    }
    urlCache.clear();
}

/**
 * Builds { url, name }[] for Music Director from store pages.
 * Waits for each page bitmap via waitForPage callback.
 */
export async function buildMusicPageInputs(
    pages: PageData[],
    waitForPage: (index: number) => Promise<ImageBitmap>,
    onProgress?: (loaded: number, total: number) => void,
): Promise<{ url: string; name: string }[]> {
    const results: { url: string; name: string }[] = [];

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const bitmap = page.bitmap ?? await waitForPage(i);
        const url = await bitmapToObjectUrl(page.id, bitmap);
        results.push({ url, name: page.id });
        onProgress?.(i + 1, pages.length);
    }

    return results;
}
