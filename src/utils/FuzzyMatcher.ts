/**
 * FuzzyMatcher.ts
 * Utility to extract manga/comic/novel metadata from chaotic filenames.
 */

// Levenshtein distance implementation
export function levenshteinDistance(a: string, b: string): number {
    const matrix = [];

    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1, // substitution
                    Math.min(
                        matrix[i][j - 1] + 1, // insertion
                        matrix[i - 1][j] + 1 // deletion
                    )
                );
            }
        }
    }

    return matrix[b.length][a.length];
}

// Calculate similarity score between 0 and 1
export function similarityScore(a: string, b: string): number {
    if (a.length === 0 && b.length === 0) return 1.0;
    if (a.length === 0 || b.length === 0) return 0.0;

    const aLower = a.toLowerCase().trim();
    const bLower = b.toLowerCase().trim();

    if (aLower === bLower) return 1.0;

    const distance = levenshteinDistance(aLower, bLower);
    const maxLength = Math.max(aLower.length, bLower.length);

    return (maxLength - distance) / maxLength;
}

export class FuzzyMatcher {
    /**
     * Retrieves the best match above a certain threshold from an array of aliases.
     */
    public static getBestMatch(target: string, aliases: (string | null | undefined)[], threshold: number = 0.6): { match: string; score: number } | null {
        let bestScore = 0;
        let bestMatch = "";

        const validAliases = aliases.filter(a => a != null) as string[];

        for (const alias of validAliases) {
            const score = similarityScore(target, alias);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = alias;
            }
        }

        if (bestScore >= threshold) {
            return { match: bestMatch, score: bestScore };
        }
        return null;
    }

    /**
     * Cleans a string from common scanlation tags: [ScanTrad], (FR), etc.
     */
    public static cleanTitle(raw: string): string {
        let cleaned = raw;
        // Remove extensions
        cleaned = cleaned.replace(/\.(cbz|cbr|zip|epub|pdf|rar)$/i, "");

        // Remove tags in brackets or parentheses that look like scanlation groups or languages
        // e.g., [ScanTrad], (FR), [1080p], (Digital)
        // We only remove tags that are likely non-title info to avoid destroying actual title brackets if they exist.
        // A robust approach is to strip all square brackets at the ends or beginnings, or common keywords inside.
        const aggressiveRemovalRegex = /\[[^\]]*\]|\([^\)]*(FR|ENG|Team|Scan|Rip|Digital|Web|En|Fr)[^\)]*\)/gi;
        cleaned = cleaned.replace(aggressiveRemovalRegex, " ");

        // Alternatively, general bracket removal (can be dangerous if a novel uses brackets in title, but usually ok for mangas)
        cleaned = cleaned.replace(/\[.*?\]/g, " ");

        // Remove multiple spaces, hyphens left hanging
        cleaned = cleaned.replace(/\s+/g, " ").trim();
        cleaned = cleaned.replace(/^-+|-+$/g, "").trim();

        return cleaned;
    }

    /**
     * Extract volume using \d+(\.\d+)? to capture decimals.
     * Matches: Tome 10, Vol. 10.5, T10, Volume 10
     */
    public static extractVolumeNumber(title: string): number | null {
        // Look for V, Vol, Volume, Tome, T followed by optional space/dot then number.
        // Also captures decimal like 10.5
        const volumeRegex = /(?:volume|vol\.?|tome|v|t)[\s\-\_]*(\d+(?:\.\d+)?)/i;
        const match = title.match(volumeRegex);
        if (match && match[1]) {
            return parseFloat(match[1]);
        }
        return null;
    }

    /**
     * Extract chapter using \d+(\.\d+)?
     * Matches: Chapitre 101.5, Ch. 101, c101
     */
    public static extractChapterNumber(title: string): number | null {
        const chapterRegex = /(?:chapitre|chap\.?|ch\.?|c)[\s\-\_]*(\d+(?:\.\d+)?)/i;
        const match = title.match(chapterRegex);
        if (match && match[1]) {
            return parseFloat(match[1]);
        }

        // Fallback: If no volume is found, maybe it's just a number at the end
        // E.g., "Naruto 105" -> chapter 105
        const fallbackRegex = /\s+(\d+(?:\.\d+)?)$/i;
        const fallbackMatch = title.match(fallbackRegex);
        if (fallbackMatch && fallbackMatch[1]) {
            // Ensure we only use this fallback if it doesn't look like a year
            const num = parseFloat(fallbackMatch[1]);
            if (num < 1900 || num > 2100) return num; // Crude year exclusion
        }

        return null;
    }

    /**
     * Guesses the series title, volume, and chapter from a raw string.
     */
    public static guessMetadata(rawTitle: string): { series: string; volume: number | null; chapter: number | null } {
        let clean = FuzzyMatcher.cleanTitle(rawTitle);

        const volume = FuzzyMatcher.extractVolumeNumber(clean);
        // Strip volume string before attempting to find chapter to prevent numerical fallbacks from catching the Tome number
        let cleanWithoutVolume = clean;
        if (volume !== null) {
            const volumeRegex = /(?:volume|vol\.?|tome|v|t)[\s\-\_]*\d+(?:\.\d+)?/i;
            cleanWithoutVolume = cleanWithoutVolume.replace(volumeRegex, " ");
        }

        const chapter = FuzzyMatcher.extractChapterNumber(cleanWithoutVolume);

        // To extract the series, we try to strip out the matched volume/chapter blocks.
        // We can confidently split by " - " or just remove the matching volume/chapter substrings.
        let seriesPart = cleanWithoutVolume;

        if (volume !== null) {
            const volumeRegex = /(?:volume|vol\.?|tome|v|t)[\s\-\_]*\d+(?:\.\d+)?/i;
            seriesPart = seriesPart.replace(volumeRegex, "");
        }

        if (chapter !== null) {
            const chapterRegex = /(?:chapitre|chap\.?|ch\.?|c)[\s\-\_]*\d+(?:\.\d+)?/i;
            seriesPart = seriesPart.replace(chapterRegex, "");

            const fallbackRegex = /\s+\d+(?:\.\d+)?$/i;
            seriesPart = seriesPart.replace(fallbackRegex, "");
        }

        // Clean up dashed and leftover spaces
        seriesPart = seriesPart.replace(/[\s\-_:]+$/g, "").trim();
        seriesPart = seriesPart.replace(/^[\s\-_:]+/g, "").trim();

        return {
            series: seriesPart.trim() || rawTitle.trim(), // fallback to raw string if regex ate everything
            volume,
            chapter
        };
    }
}
