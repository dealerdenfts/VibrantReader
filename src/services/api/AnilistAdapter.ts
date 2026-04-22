import { FuzzyMatcher } from '../../utils/FuzzyMatcher';

interface AnilistTitle {
    romaji: string;
    english: string | null;
    native: string | null;
}

interface AnilistCoverImage {
    extraLarge: string | null;
    large: string | null;
    medium: string | null;
    color: string | null;
}

export interface AnilistMedia {
    id: number;
    idMal: number | null;
    title: AnilistTitle;
    synonyms: string[];
    description: string | null;
    format: 'MANGA' | 'NOVEL' | 'ONE_SHOT' | null;
    status: string | null;
    chapters: number | null;
    volumes: number | null;
    coverImage: AnilistCoverImage;
    bannerImage: string | null;
    genres: string[];
    averageScore: number | null;
}

export interface SearchSeriesResult {
    matchScore: number;
    media: AnilistMedia;
}

export class AnilistAdapter {
    private static readonly ENDPOINT = 'https://graphql.anilist.co';
    private static readonly RATE_LIMIT_INTERVAL_MS = 670; // ~90 req per minute
    private static readonly MAX_RETRIES = 5;

    private static lastRequestTime = 0;

    /**
     * Internal queue/throttle to respect the 90 req/min limit
     */
    private static async throttle(): Promise<void> {
        const now = Date.now();
        const elapsed = now - this.lastRequestTime;
        if (elapsed < this.RATE_LIMIT_INTERVAL_MS) {
            const waitTime = this.RATE_LIMIT_INTERVAL_MS - elapsed;
            await new Promise(resolve => setTimeout(resolve, waitTime));
        }
        this.lastRequestTime = Date.now();
    }

    /**
     * Fetch Wrapper with Exponential Backoff specifically for 429 limits
     */
    private static async fetchWithBackoff(query: string, variables: any, retryCount = 0): Promise<any> {
        await this.throttle();

        const options: RequestInit = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            },
            body: JSON.stringify({ query, variables })
        };

        try {
            const response = await fetch(this.ENDPOINT, options);

            // Handle rate limits natively via backoff
            if (response.status === 429) {
                if (retryCount >= this.MAX_RETRIES) {
                    throw new Error('Anilist API Rate Limit exceeded and max retries reached.');
                }

                // Anilist usually sends a Retry-After header
                const retryAfterHeader = response.headers.get('Retry-After');
                const fallbackWait = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s, 8s...
                const waitTime = retryAfterHeader ? parseInt(retryAfterHeader, 10) * 1000 : fallbackWait;

                console.warn(`[AnilistAdapter] 429 Too Many Requests. Retrying in ${waitTime}ms (Attempt ${retryCount + 1}/${this.MAX_RETRIES})`);
                await new Promise(resolve => setTimeout(resolve, waitTime));

                // Retry recursively
                return this.fetchWithBackoff(query, variables, retryCount + 1);
            }

            if (!response.ok) {
                throw new Error(`Anilist API error: ${response.status} ${response.statusText}`);
            }

            const json = await response.json();
            if (json.errors) {
                throw new Error(`Anilist GraphQL Error: ${json.errors.map((e: any) => e.message).join(', ')}`);
            }

            return json.data;
        } catch (error) {
            // If network error, retry might make sense depending on use case, but we focus on 429
            if ((error as TypeError).name === 'TypeError' || (error as Error).message.includes('fetch')) {
                if (retryCount < this.MAX_RETRIES) {
                    const waitTime = Math.pow(2, retryCount) * 1000;
                    await new Promise(resolve => setTimeout(resolve, waitTime));
                    return this.fetchWithBackoff(query, variables, retryCount + 1);
                }
            }
            throw error;
        }
    }

    /**
     * Search for a Manga or Novel based on the string and format.
     * Leverages Levenshtein distance against all aliases to find the best hit.
     */
    public static async searchSeries(rawFolderTitle: string, isNovel: boolean = false): Promise<SearchSeriesResult | null> {
        const formatReq = isNovel ? 'NOVEL' : 'MANGA';
        // We only fetch the top 5 results to match locally via Levenshtein
        const query = `
      query ($search: String, $format: MediaFormat) {
        Page (page: 1, perPage: 5) {
          media (search: $search, type: MANGA, format: $format) {
            id
            idMal
            title {
              romaji
              english
              native
            }
            synonyms
            description
            format
            status
            chapters
            volumes
            coverImage {
              extraLarge
              large
              medium
              color
            }
            bannerImage
            genres
            averageScore
          }
        }
      }
    `;

        // Use FuzzyMatcher to clean the target title before searching so the API has better chances
        const cleanSearchTitle = FuzzyMatcher.cleanTitle(rawFolderTitle);

        const variables = {
            search: cleanSearchTitle,
            format: formatReq
        };

        try {
            const data = await this.fetchWithBackoff(query, variables);
            const items: AnilistMedia[] = data?.Page?.media || [];

            if (items.length === 0) {
                return null;
            }

            // We have multiple hits, use Levenshtein distance on synonyms and titles to pick the most accurate.
            let bestMedia: AnilistMedia | null = null;
            let highestOverallScore = 0;

            for (const media of items) {
                const possibleTitles = [
                    media.title.romaji,
                    media.title.english,
                    media.title.native,
                    ...media.synonyms
                ];

                const matchResult = FuzzyMatcher.getBestMatch(cleanSearchTitle, possibleTitles, 0.0); // Allow any score for ranking
                const mediaHitScore = matchResult ? matchResult.score : 0;

                if (mediaHitScore > highestOverallScore) {
                    highestOverallScore = mediaHitScore;
                    bestMedia = media;
                }
            }

            // If the highest score is reasonably acceptable (e.g. > 0.4), return it.
            if (bestMedia && highestOverallScore > 0.4) {
                return {
                    matchScore: highestOverallScore,
                    media: bestMedia
                };
            }

            // Else fallback to the very first result trusting Anilist's own search rankings if fuzzy was bad
            // Meaning fuzzy might have failed because we have a short abbreviation
            if (items.length > 0) {
                return {
                    matchScore: 0.1, // very low confidence
                    media: items[0]
                };
            }

        } catch (error) {
            console.error(`[AnilistAdapter] searchSeries failed for title: ${rawFolderTitle}`, error);
            return null;
        }

        return null;
    }
}
