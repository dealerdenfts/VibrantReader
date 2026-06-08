// ─────────────────────────────────────────────────────────────
// services/music/GeminiService.ts
// Single-pass Gemini analysis with google_search grounding.
// YouTube track resolution happens separately in MusicDirectorEngine.
// ─────────────────────────────────────────────────────────────

import type {
    MusicProfile,
    NarrativeScene,
} from '../../types/music';
import { debugLog } from '../../utils/debug';

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────
const GEMINI_MODEL = 'gemini-3-flash-preview';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_IMAGE_WIDTH = 2048;
const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 1000;
/** Max pages sent to Gemini in one request — larger volumes are uniformly sampled. */
const MAX_ANALYSIS_PAGES = 80;

// ─────────────────────────────────────────────────────────────
// System prompt builder
// ─────────────────────────────────────────────────────────────
function buildUserPrefs(profile: MusicProfile): string {
    let userPrefs = '';
    if (profile.favoriteArtists.length > 0) {
        userPrefs += `\n\nPREFERRED ARTISTS (prioritize music from these artists when appropriate):\n- ${profile.favoriteArtists.join('\n- ')}`;
    }
    if (profile.favoriteGenres.length > 0) {
        userPrefs += `\n\nPREFERRED GENRES:\n- ${profile.favoriteGenres.join('\n- ')}`;
    }
    if (profile.favoriteAlbums.length > 0) {
        userPrefs += `\n\nPREFERRED ALBUMS/SOUNDTRACKS (use Google Search to research the full tracklist of these albums, then select tracks by mood):\n- ${profile.favoriteAlbums.join('\n- ')}`;
    }
    if (profile.customPrompt.trim()) {
        userPrefs += `\n\nADDITIONAL USER INSTRUCTIONS:\n${profile.customPrompt.trim()}`;
    }
    return userPrefs;
}

/**
 * Uniformly sample pages when a volume exceeds MAX_ANALYSIS_PAGES.
 * Returns original page indices to label each image correctly for Gemini.
 */
export function selectPagesForAnalysis(totalPages: number): number[] {
    if (totalPages <= MAX_ANALYSIS_PAGES) {
        return Array.from({ length: totalPages }, (_, i) => i);
    }

    const indices = new Set<number>();
    indices.add(0);
    indices.add(totalPages - 1);

    const innerSlots = MAX_ANALYSIS_PAGES - 2;
    for (let i = 1; i <= innerSlots; i++) {
        indices.add(Math.round((i / (innerSlots + 1)) * (totalPages - 1)));
    }

    return Array.from(indices).sort((a, b) => a - b);
}

/**
 * One-Shot Master Prompt: Visual Analysis & Synthesis.
 * Gemini analyzes ALL high-res manga pages natively in a single prompt and creates the final timeline map.
 */
function buildOneShotPrompt(profile: MusicProfile, totalPages: number, recentTracks: string[], sampledCount: number): string {
    const userPrefs = buildUserPrefs(profile);
    
    let recentTracksPrompt = "";
    if (recentTracks && recentTracks.length > 0) {
        recentTracksPrompt = `\nHISTORIQUE RÉCENT : Afin d'éviter la redondance (notamment lors de la lecture de plusieurs tomes d'affilée), voici les musiques qui ont été choisies récemment. Tu dois au maximum éviter de les réutiliser pour garder de la variété :\n${recentTracks.map(t => `- ${t}`).join('\n')}\n`;
    }

    const samplingNote = sampledCount < totalPages
        ? `\nNOTE IMPORTANTE : Ce volume contient ${totalPages} pages au total, mais seulement ${sampledCount} images représentatives te sont fournies (échantillonnage uniforme). Chaque image est étiquetée avec son numéro de page RÉEL dans le tome (ex: [Page 42]). Tu dois quand même produire un plan couvrant l'intégralité des pages 0 à ${totalPages - 1} en t'appuyant sur la progression visuelle observée.\n`
        : '';

    return `Tu es un expert en Sound Design Cinématographique et un réalisateur expérimenté. Tu vas analyser un manga (ou chapitre) de ${totalPages} pages.${samplingNote}
Ton objectif n'est pas de faire une simple playlist aléatoire, mais de composer une véritable BANDE ORIGINALE (OST) cohérente qui sublime l'expérience du lecteur. L'histoire va de la page 0 à ${totalPages - 1}. Chaque page (image) que tu reçois est précédée d'un texte explicite (ex: [Page 0], [Page 1]...) qui t'indique son numéro exact pour t'aider à délimiter les scènes sans te décaler.
IMPORTANT: Les pages d'introduction, pages de titre, résumés, présentation des personnages ou crédits ne comptent pas dans la limite de taille des scènes. Seules les pages de l'histoire (où il y a des cases et de la narration) comptent dans cette limite.

Ton rôle :
1. Découper ces pages en SCÈNES NARRATIVES logiques (ex: intro, buildup, action, climax, résolution).
2. Attribuer à chaque scène DEUX PISTES MUSICALES (OST, BGM, ambiante) qui correspondent parfaitement à l'émotion de ces pages.

RÈGLES DU DIRECTEUR MUSICAL :
1. Continuité : La musique DOIT raconter l'histoire.
2. Contraste : Alterne les moments calmes et intenses.
3. Silence : S'il y a une page de choc absolu (ex: une mort soudaine), choisis une musique avec un buildup qui explose à ce moment-là.
4. Justification : Choisis tes 'transitionNote' de façon logique (ex: utilise 'hard cut' lors d'un changement de décor brutal/page turner, ou 'fade out' pour les morts/mélancolie).

RÈGLES STRICTES DE DÉCOUPAGE (À RESPECTER ABSOLUMENT) :
1. Une scène DOIT faire entre 4 pages (minimum) et 12 pages (maximum) (hors pages d'intro).
2. EXCEPTION : Si une scène est un combat/action pure SANS INTERRUPTION, elle peut s'étendre de 1 à 2 pages supplémentaires maximum (soit 14 pages grand maximum).
3. Tu dois couvrir l'intégralité des pages (de 0 à ${totalPages - 1}) sans laisser aucun trou. Les pages sont 0-indexées.

CHOIX DE LA MUSIQUE :
1. Utilise TOUJOURS l'outil de grounding "google_search" pour vérifier l'existence de l'album ou de l'OST avant de le choisir.
2. Pour CHAQUE scène, tu DOIS proposer exactement DEUX musiques différentes : une principale et une alternative (qui explore potentiellement une autre émotion ou un autre rythme).
3. Sois CRÉATIF et audacieux ! Ne te limite pas aux musiques de l'oeuvre lue (ex: si l'utilisateur lit "One Piece", NE propose PAS que des musiques de One Piece). Utilise des OST de films épiques, de jeux vidéo pour créer une vraie atmosphère de cinéma.
4. Préfère l'instrumental / OST (Original Soundtrack) sans paroles pour ne pas distraire la lecture.
5. Adapte l'intensité (1-10) au dessin : beaucoup de texte = bas/moyen. Traits cinétiques intenses = très haut.
${recentTracksPrompt}
PRÉFÉRENCES UTILISATEUR :
(Les genres/artistes/instructions suivantes sont des préférences fortes de l'utilisateur. Essaie de les respecter au maximum, mais tu as l'autorisation d'être flexible si la scène l'exige).
${userPrefs}

Rends UNIQUEMENT un objet JSON (pas de markdown ! Pas de texte avant ou après !) respectant cette structure exacte :
{
  "scenes": [
    {
      "startPage": 0,
      "endPage": 7,
      "mood": "mysterious",
      "description": "Courte description (1 à 2 phrases max)",
      "tracks": [
        {
          "title": "Artiste - Titre de la chanson 1",
          "query": "artiste titre 1 official audio"
        },
        {
          "title": "Artiste - Titre de la chanson 2",
          "query": "artiste titre 2 official audio"
        }
      ],
      "intensity": 5,
      "transitionNote": "Crossfade (très court)"
    }
  ]
}
Les "query" doivent être optimisées pour être tapées directement dans YouTube.`;
}

// ─────────────────────────────────────────────────────────────
// Image compression utility
// ─────────────────────────────────────────────────────────────
async function compressImageToBase64(
    imageUrl: string,
    targetWidth: number = MAX_IMAGE_WIDTH,
): Promise<{ base64: string; mimeType: string } | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
            try {
                // If the original image is smaller than targetWidth, don't upsample. Just keep ratio.
                const finalWidth = Math.min(img.naturalWidth, targetWidth);

                const canvas = document.createElement('canvas');
                const ratio = finalWidth / img.naturalWidth;
                canvas.width = finalWidth;
                canvas.height = Math.round(img.naturalHeight * ratio);

                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    console.warn('[GeminiService] Canvas 2D context unavailable');
                    resolve(null);
                    return;
                }

                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                // Use high quality JPEG (0.9) to preserve art details for AI analysis
                const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                const base64 = dataUrl.split(',')[1];
                if (!base64) {
                    resolve(null);
                    return;
                }

                resolve({ base64, mimeType: 'image/jpeg' });
            } catch (err) {
                console.warn('[GeminiService] Image compression failed:', err);
                resolve(null);
            }
        };

        img.onerror = () => {
            console.warn('[GeminiService] Image load failed:', imageUrl.slice(0, 50));
            resolve(null);
        };

        img.src = imageUrl;
    });
}

// ─────────────────────────────────────────────────────────────
// Gemini API call with retry logic
// ─────────────────────────────────────────────────────────────
async function callGeminiAPI(
    apiKey: string,
    contents: unknown[],
    tools: unknown[],
    retryCount: number = 0,
): Promise<unknown> {
    const url = `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent`;

    const body = {
        contents,
        tools,
        generationConfig: {
            temperature: 0.7,
            topP: 0.9,
            maxOutputTokens: 8192,
        },
    };

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(body),
        });

        if (response.status === 429 && retryCount < MAX_RETRIES) {
            const delay = BASE_RETRY_DELAY_MS * Math.pow(2, retryCount);
            console.warn(`[GeminiService] Rate limited, retrying in ${delay}ms (attempt ${retryCount + 1}/${MAX_RETRIES})`);
            await new Promise((r) => setTimeout(r, delay));
            return callGeminiAPI(apiKey, contents, tools, retryCount + 1);
        }

        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            throw new Error(`Gemini API error ${response.status}: ${errorText}`);
        }

        return await response.json();
    } catch (err: unknown) {
        if (retryCount < MAX_RETRIES && err instanceof TypeError) {
            // Network error, retry
            const delay = BASE_RETRY_DELAY_MS * Math.pow(2, retryCount);
            console.warn(`[GeminiService] Network error, retrying in ${delay}ms`);
            await new Promise((r) => setTimeout(r, delay));
            return callGeminiAPI(apiKey, contents, tools, retryCount + 1);
        }
        throw err;
    }
}

// ─────────────────────────────────────────────────────────────
// Tool declarations for Gemini (separate, never mixed)
// ─────────────────────────────────────────────────────────────
function getGoogleSearchTool(): unknown[] {
    return [
        { google_search: {} },
    ];
}

// ─────────────────────────────────────────────────────────────
// Response parsing utilities
// ─────────────────────────────────────────────────────────────

interface GeminiFunctionCall {
    name: string;
    args: Record<string, unknown>;
}

interface GeminiCandidate {
    content?: {
        parts?: Array<{
            text?: string;
            functionCall?: GeminiFunctionCall;
        }>;
        role?: string;
    };
    finishReason?: string;
}

interface GeminiResponse {
    candidates?: GeminiCandidate[];
}

function extractTextContent(response: GeminiResponse): string {
    return response.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

function repairAndParseJSON(jsonStr: string): any {
    try {
        return JSON.parse(jsonStr);
    } catch (e) {
        console.warn('[GeminiService] Initial JSON parse failed, attempting naive repair...');
        
        let repaired = jsonStr.trim();
        // Remove trailing commas
        repaired = repaired.replace(/,\s*$/, '');
        
        const stack: string[] = [];
        let inString = false;
        let isEscaped = false;
        
        for (let i = 0; i < repaired.length; i++) {
            const char = repaired[i];
            if (isEscaped) {
                isEscaped = false;
                continue;
            }
            if (char === '\\') {
                isEscaped = true;
                continue;
            }
            if (char === '"') {
                inString = !inString;
                continue;
            }
            if (!inString) {
                if (char === '{' || char === '[') stack.push(char);
                else if (char === '}') {
                    if (stack[stack.length - 1] === '{') stack.pop();
                } else if (char === ']') {
                    if (stack[stack.length - 1] === '[') stack.pop();
                }
            }
        }
        
        if (inString) repaired += '"';
        
        // If the last character in string context was a colon or something, we might need a value.
        // Let's just aggressively close.
        while (stack.length > 0) {
            const open = stack.pop();
            repaired += open === '{' ? '}' : ']';
        }
        
        return JSON.parse(repaired);
    }
}

function parseSceneJSON(text: string): NarrativeScene[] {
    debugLog('[GeminiService] Parsing scene JSON from text length:', text.length);

    // Strategy 1: Extract JSON from markdown code fences ```json ... ```
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    let jsonStr = fenceMatch ? fenceMatch[1].trim() : text;

    // Strategy 2: Remove inline citations like [1], [2], [1][2], etc. (from google_search grounding)
    jsonStr = jsonStr.replace(/\[\d+\]/g, '');

    // Strategy 3: Remove any text before the first { or [
    const firstBrace = jsonStr.indexOf('{');
    const firstBracket = jsonStr.indexOf('[');
    const startIdx = firstBrace >= 0 && firstBracket >= 0
        ? Math.min(firstBrace, firstBracket)
        : Math.max(firstBrace, firstBracket);

    if (startIdx > 0) {
        jsonStr = jsonStr.slice(startIdx);
    }

    // Strategy 4: Remove any text after the last } or ]
    const lastBrace = jsonStr.lastIndexOf('}');
    const lastBracket = jsonStr.lastIndexOf(']');
    const endIdx = Math.max(lastBrace, lastBracket);

    if (endIdx >= 0 && endIdx < jsonStr.length - 1) {
        jsonStr = jsonStr.slice(0, endIdx + 1);
    }

    // Strategy 5: Try to find a nested { "scenes": [...] } object
    const scenesObjMatch = jsonStr.match(/\{\s*"scenes"\s*:\s*\[[\s\S]*\]\s*\}/);
    if (scenesObjMatch) {
        jsonStr = scenesObjMatch[0];
    }

    try {
        const parsed = repairAndParseJSON(jsonStr);
        const scenesArray = Array.isArray(parsed) ? parsed : parsed.scenes;

        if (!Array.isArray(scenesArray)) {
            throw new Error('No scenes array found in Gemini response');
        }

        debugLog(`[GeminiService] Successfully parsed ${scenesArray.length} scenes`);

        return scenesArray.map((s: Record<string, unknown>, i: number) => {
            const tracks = Array.isArray(s.tracks) ? s.tracks : [];
            const fallbackTracks = (typeof s.musicTitle === 'string' && typeof s.searchQuery === 'string')
                ? [{ title: s.musicTitle, query: s.searchQuery, videoId: typeof s.youtubeVideoId === 'string' ? s.youtubeVideoId : null }]
                : [{ title: 'Unknown', query: '', videoId: null }];

            return {
                id: `scene-${i}`,
                startPage: typeof s.startPage === 'number' ? s.startPage : 0,
                endPage: typeof s.endPage === 'number' ? s.endPage : 0,
                mood: typeof s.mood === 'string' ? s.mood : 'neutral',
                description: typeof s.description === 'string' ? s.description : '',
                tracks: tracks.length > 0 ? tracks.map(t => ({
                    title: typeof t.title === 'string' ? t.title : 'Unknown',
                    query: typeof t.query === 'string' ? t.query : '',
                    videoId: typeof t.videoId === 'string' ? t.videoId : null,
                })) : fallbackTracks,
                intensity: typeof s.intensity === 'number' ? Math.max(1, Math.min(10, s.intensity)) : 5,
                transitionNote: typeof s.transitionNote === 'string' ? s.transitionNote : 'Crossfade',
            };
        });
    } catch (err) {
        console.error('[GeminiService] Failed to parse scene JSON:', err);
        console.error('[GeminiService] Cleaned JSON string:', jsonStr.slice(0, 800));
        console.error('[GeminiService] Original text:', text.slice(0, 800));
        throw new Error('Failed to parse Gemini scene analysis response');
    }
}

// ─────────────────────────────────────────────────────────────
// Main analysis function
// ─────────────────────────────────────────────────────────────

export interface AnalysisProgress {
    stage: 'compressing' | 'analyzing' | 'searching' | 'resolving' | 'done' | 'error';
    progress: number; // 0-100
    message: string;
}

/**
 * Analyzes manga pages with a single-pass Gemini pipeline:
 *
 * Pass 1 (google_search grounding):
 *   Gemini analyzes pages + researches OSTs/albums via Google Search
 *   → outputs a scene plan JSON with track names and search queries
 *
 * Pass 2 (search_youtube function calling):
 *   Gemini calls search_youtube for each scene
 *   → we execute via Invidious → Gemini selects best video
 *   → outputs final JSON with youtubeVideoId
 *
 * This two-pass approach is required because Gemini cannot use
 * google_search and functionDeclarations in the same request.
 */
export async function analyzePages(
    pages: { url: string; name: string }[],
    profile: MusicProfile,
    recentTracks: string[],
    onProgress?: (progress: AnalysisProgress) => void,
): Promise<NarrativeScene[]> {
    if (!profile.geminiApiKey || profile.geminiApiKey.trim().length < 10) {
        throw new Error('Invalid Gemini API key');
    }
    if (pages.length === 0) {
        throw new Error('No pages to analyze');
    }

    const report = (stage: AnalysisProgress['stage'], progress: number, message: string) => {
        onProgress?.({ stage, progress, message });
    };

    // ────── STEP 1: Compress images ──────
    report('compressing', 0, 'Compression des images...');

    const imagePartsAll: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    const totalPages = pages.length;
    const pageIndices = selectPagesForAnalysis(totalPages);

    for (let si = 0; si < pageIndices.length; si++) {
        const pageIndex = pageIndices[si];
        const result = await compressImageToBase64(pages[pageIndex].url);

        imagePartsAll.push({ text: `[Page ${pageIndex}]` });

        if (result) {
            imagePartsAll.push({
                inlineData: { mimeType: result.mimeType, data: result.base64 },
            });
        } else {
            imagePartsAll.push({ text: '(Image indisponible)' });
        }
        report('compressing', Math.round(((si + 1) / pageIndices.length) * 20), `Compression ${si + 1}/${pageIndices.length}`);
    }

    const hasImages = imagePartsAll.some(p => p.inlineData);
    if (!hasImages) {
        throw new Error('Failed to compress any page images');
    }

    // ══════════════════════════════════════════════════════════
    // PASS 1: Master Batch One-Shot Analysis
    // ══════════════════════════════════════════════════════════
    report('analyzing', 15, 'Envoi du tome entier pour analyse (Veuillez patienter)...');

    const oneShotPrompt = buildOneShotPrompt(profile, totalPages, recentTracks, pageIndices.length);
    const oneShotContents: unknown[] = [
        {
            role: 'user',
            parts: [
                { text: oneShotPrompt },
                ...imagePartsAll,
            ],
        },
    ];

    report('analyzing', 50, 'Le Directeur Musical (Gemini 3) analyse le manga...');

    const oneShotResponse = await callGeminiAPI(
        profile.geminiApiKey,
        oneShotContents,
        getGoogleSearchTool(),
    ) as GeminiResponse;

    const scenePlanText = extractTextContent(oneShotResponse);
    if (!scenePlanText) {
        throw new Error('Pass 1 (One-Shot) failed: empty response from Gemini');
    }

    report('analyzing', 70, 'Plan de scènes reçu, validation...');

    // Try to parse Synthesis output to validate it
    let scenePlan: NarrativeScene[];
    try {
        scenePlan = parseSceneJSON(scenePlanText);
    } catch (err) {
        console.error('[GeminiService] Error parsing scene JSON:', err);
        throw new Error('Pass 1 (One-Shot) failed: could not parse scene plan from Gemini response');
    }

    debugLog(`[GeminiService] Analysis complete: ${scenePlan.length} scenes for ${totalPages} pages (${pageIndices.length} images sent)`);

    report('done', 100, 'Analyse terminée !');
    return scenePlan;
}


/**
 * Tests Gemini API connection with a simple request.
 * Returns true if the key is valid and the API is reachable.
 */
export async function testGeminiConnection(apiKey: string): Promise<{
    ok: boolean;
    error: string | null;
    model: string;
}> {
    if (!apiKey || apiKey.trim().length < 10) {
        return { ok: false, error: 'Clé API invalide', model: GEMINI_MODEL };
    }

    try {
        const url = `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: OK' }] }],
                generationConfig: { maxOutputTokens: 10 },
            }),
        });

        if (!response.ok) {
            const errorText = await response.text().catch(() => '');
            if (response.status === 400) return { ok: false, error: 'Clé API invalide ou modèle non accessible', model: GEMINI_MODEL };
            if (response.status === 403) return { ok: false, error: 'Clé API non autorisée', model: GEMINI_MODEL };
            if (response.status === 429) return { ok: true, error: null, model: GEMINI_MODEL }; // Rate limited but key is valid
            return { ok: false, error: `Erreur ${response.status}: ${errorText.slice(0, 100)}`, model: GEMINI_MODEL };
        }

        return { ok: true, error: null, model: GEMINI_MODEL };
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Erreur réseau inconnue';
        return { ok: false, error: message, model: GEMINI_MODEL };
    }
}

/** Returns the model name currently in use */
export function getModelName(): string {
    return GEMINI_MODEL;
}
