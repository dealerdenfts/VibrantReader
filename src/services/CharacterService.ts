import { get, set } from 'idb-keyval';

interface AnilistCharacter {
    id: number;
    name: string;
    image: string;
    role: 'MAIN' | 'SUPPORTING' | 'BACKGROUND';
    description: string | null;
    favourites: number;
}

interface CharacterCache {
    seriesTitle: string;
    characters: AnilistCharacter[];
    fetchedAt: number;
}

const CACHE_PREFIX = 'vr_characters_';
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

const ANILIST_API = 'https://graphql.anilist.co';

const CHARACTERS_QUERY = `
query ($search: String) {
  Media(search: $search, type: MANGA) {
    id
    title { romaji english }
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 25) {
      edges {
        role
        node {
          id
          name { full }
          image { medium }
          description
          favourites
        }
      }
    }
  }
}`;

/**
 * CharacterService — Fetches character data from Anilist API.
 * Implements anti-spoiler filtering: descriptions are truncated based on current volume.
 * Results are cached in IndexedDB for 7 days.
 */
export class CharacterService {
    /**
     * Get characters for a series, with anti-spoiler filtering.
     * @param seriesTitle The series name to search for
     * @param currentVolume The current volume number (used for spoiler filtering)
     */
    static async getCharacters(
        seriesTitle: string,
        currentVolume: number | null
    ): Promise<AnilistCharacter[]> {
        // Check cache first
        const cacheKey = `${CACHE_PREFIX}${seriesTitle.toLowerCase().trim()}`;
        try {
            const cached = await get<CharacterCache>(cacheKey);
            if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
                return this.filterSpoilers(cached.characters, currentVolume);
            }
        } catch { /* cache miss */ }

        // Fetch from Anilist
        try {
            const response = await fetch(ANILIST_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ query: CHARACTERS_QUERY, variables: { search: seriesTitle } }),
            });

            if (!response.ok) {
                if (response.status === 429) {
                    // Rate limited — return cached data or empty
                    console.warn('[CharacterService] Rate limited by Anilist');
                    return [];
                }
                throw new Error(`Anilist API error: ${response.status}`);
            }

            const json = await response.json();
            const edges = json?.data?.Media?.characters?.edges || [];

            const characters: AnilistCharacter[] = edges.map((edge: any) => ({
                id: edge.node.id,
                name: edge.node.name.full,
                image: edge.node.image?.medium || '',
                role: edge.role,
                description: edge.node.description,
                favourites: edge.node.favourites || 0,
            }));

            // Cache result
            const cacheEntry: CharacterCache = {
                seriesTitle,
                characters,
                fetchedAt: Date.now(),
            };
            await set(cacheKey, cacheEntry);

            return this.filterSpoilers(characters, currentVolume);
        } catch (err) {
            console.warn('[CharacterService] Fetch failed:', err);
            return [];
        }
    }

    /**
     * Anti-spoiler filter: truncates character descriptions to prevent spoilers.
     * Characters with descriptions mentioning volumes beyond currentVolume have
     * their descriptions trimmed. This is a heuristic approach.
     */
    private static filterSpoilers(
        characters: AnilistCharacter[],
        currentVolume: number | null
    ): AnilistCharacter[] {
        if (!currentVolume) return characters.map(c => ({
            ...c,
            description: c.description ? this.cleanDescription(c.description) : null,
        }));

        return characters.map(c => {
            if (!c.description) return c;

            let desc = this.cleanDescription(c.description);

            // Split by sentences and truncate at any mention of later volumes/chapters
            const sentences = desc.split(/(?<=[.!?])\s+/);
            const safeSentences: string[] = [];

            for (const sentence of sentences) {
                // Check for volume/chapter references beyond current
                const volMatch = sentence.match(/(?:vol(?:ume)?\.?\s*|tome\s*)(\d+)/i);
                const chMatch = sentence.match(/(?:ch(?:apter)?\.?\s*|chapitre\s*)(\d+)/i);

                if (volMatch && parseInt(volMatch[1]) > currentVolume) {
                    safeSentences.push('[Suite masquée — anti-spoiler]');
                    break;
                }
                if (chMatch) {
                    const chNum = parseInt(chMatch[1]);
                    // Rough heuristic: ~10 chapters per volume
                    if (chNum > currentVolume * 10) {
                        safeSentences.push('[Suite masquée — anti-spoiler]');
                        break;
                    }
                }

                safeSentences.push(sentence);
            }

            return { ...c, description: safeSentences.join(' ') };
        });
    }

    /**
     * Cleans Anilist's markdown-like descriptions.
     */
    private static cleanDescription(desc: string): string {
        return desc
            .replace(/~!/g, '') // Anilist spoiler tags
            .replace(/!~/g, '')
            .replace(/__([^_]+)__/g, '$1') // Bold
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/\n{2,}/g, ' ')
            .replace(/\n/g, ' ')
            .trim();
    }
}
