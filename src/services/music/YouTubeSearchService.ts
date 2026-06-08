// ─────────────────────────────────────────────────────────────
// services/music/YouTubeSearchService.ts
// YouTube video search via local proxy using youtube-ext
// ─────────────────────────────────────────────────────────────

import type { YouTubeSearchResult } from '../../types/music';
import { debugLog } from '../../utils/debug';

/** Request timeout per instance (ms) */
const REQUEST_TIMEOUT_MS = 15000;

/** In-memory cache: query → results */
const searchCache = new Map<string, YouTubeSearchResult[]>();

function normalizeCacheKey(query: string): string {
    return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

// ─────────────────────────────────────────────────────────────
// Fetch utility
// ─────────────────────────────────────────────────────────────

async function fetchJSON(url: string, timeoutMs: number): Promise<unknown | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'Accept': 'application/json' },
        });
        clearTimeout(timer);

        if (!response.ok) {
            console.warn(`[YouTubeSearch] HTTP ${response.status} from ${url.slice(0, 80)}`);
            return null;
        }

        return await response.json();
    } catch (err: unknown) {
        clearTimeout(timer);
        if (err instanceof DOMException && err.name === 'AbortError') {
            console.warn(`[YouTubeSearch] Timeout: ${url.slice(0, 80)}`);
        }
        return null;
    }
}

// ─────────────────────────────────────────────────────────────
// Main search function
// ─────────────────────────────────────────────────────────────

interface ProxySearchItem {
    id?: string;
    title?: string;
    channel?: { name?: string };
    duration?: { lengthSec?: string | number };
    views?: { text?: string };
    shortDescription?: string;
}

/**
 * Searches YouTube for videos matching the given query using our local proxy.
 * Results are cached in-memory. Never throws.
 */
export async function searchYouTubeVideos(
    query: string,
    maxResults: number = 5,
): Promise<YouTubeSearchResult[]> {
    if (!query || !query.trim()) return [];

    const cacheKey = normalizeCacheKey(query);
    const cached = searchCache.get(cacheKey);
    if (cached) return cached;

    const encodedQuery = encodeURIComponent(query.trim());
    const url = `/api/audio/search/${encodedQuery}`;

    const rawData = await fetchJSON(url, REQUEST_TIMEOUT_MS);
    if (!Array.isArray(rawData)) {
        console.warn(`[YouTubeSearch] Local proxy failed for query: "${query}"`);
        return [];
    }

    const results: YouTubeSearchResult[] = [];

    for (const item of rawData as ProxySearchItem[]) {
        if (!item.id || !item.title) continue;

        let lengthSeconds = 0;
        if (item.duration?.lengthSec) {
            lengthSeconds = typeof item.duration.lengthSec === 'string' 
                ? parseInt(item.duration.lengthSec, 10) 
                : item.duration.lengthSec;
        }

        results.push({
            videoId: item.id,
            title: item.title,
            author: item.channel?.name || '',
            lengthSeconds: lengthSeconds || 0,
            viewCount: 0, // Views are tricky to parse from string, defaulting to 0 for now
            description: item.shortDescription || '',
        });
    }

    const finalResults = results.slice(0, maxResults);
    
    if (finalResults.length > 0) {
        debugLog(`[YouTubeSearch] Proxy hit: ${finalResults.length} results`);
        searchCache.set(cacheKey, finalResults);
    }

    return finalResults;
}

/**
 * Searches for a single best-matching video.
 * Returns the video ID or null.
 */
export async function searchSingleVideo(query: string): Promise<string | null> {
    const results = await searchYouTubeVideos(query, 1);
    return results.length > 0 ? results[0].videoId : null;
}

/**
 * Clears the in-memory search cache.
 */
export function clearSearchCache(): void {
    searchCache.clear();
}

/**
 * Returns the current cache size (for diagnostics).
 */
export function getSearchCacheSize(): number {
    return searchCache.size;
}
