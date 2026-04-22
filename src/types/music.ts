// ─────────────────────────────────────────────────────────────
// types/music.ts — AI Music Director type definitions
// ─────────────────────────────────────────────────────────────

/** User's Music Director profile — persisted in localStorage */
export interface MusicProfile {
    /** Google AI Studio API key for Gemini */
    geminiApiKey: string;
    /** Custom additions to the AI director system prompt */
    customPrompt: string;
    /** Preferred artists (e.g. ["Yoko Kanno", "Joe Hisaishi"]) */
    favoriteArtists: string[];
    /** Preferred genres (e.g. ["OST", "Lo-fi", "Classical"]) */
    favoriteGenres: string[];
    /** Preferred albums (e.g. ["Cowboy Bebop OST", "Expedition 33 Soundtrack"]) */
    favoriteAlbums: string[];
}

/** A single narrative scene with music assignment */
export interface NarrativeScene {
    /** Unique scene identifier */
    id: string;
    /** First page of this scene (0-indexed) */
    startPage: number;
    /** Last page of this scene (0-indexed, inclusive) */
    endPage: number;
    /** Emotional tone (e.g. "tense", "romantic", "epic", "melancholic") */
    mood: string;
    /** AI's description of the visual narrative in this scene */
    description: string;
    /** Tracks assigned to this scene (primary and alternative) */
    tracks: Array<{
        /** Full music title: "Artist - Song Name" */
        title: string;
        /** YouTube search query used by the AI */
        query: string;
        /** Resolved YouTube video ID (null if search failed) */
        videoId: string | null;
    }>;
    /** Scene energy/intensity from 1 (calm) to 10 (maximum action) */
    intensity: number;
    /** AI's transition note (e.g. "Fade in slowly", "Hard cut") */
    transitionNote: string;
}

/** Cached analysis result for a single volume */
export interface MusicAnalysis {
    /** Volume ID this analysis belongs to */
    volumeId: string;
    /** Total pages analyzed */
    totalPages: number;
    /** Ordered scene list covering all pages */
    scenes: NarrativeScene[];
    /** Timestamp when analysis completed */
    analyzedAt: number;
    /** Model used for analysis */
    model: string;
    /** Hash of user preferences at analysis time (to detect stale cache) */
    profileHash: string;
}

/** Live playback and analysis state */
export interface MusicPlayerState {
    /** Whether the music director is activated */
    isActive: boolean;
    /** Whether audio is currently playing */
    isPlaying: boolean;
    /** Scene currently playing */
    currentScene: NarrativeScene | null;
    /** Next scene preloaded for crossfade */
    nextScene: NarrativeScene | null;
    /** Master volume 0-100 */
    volume: number;
    /** Whether a crossfade transition is in progress */
    isTransitioning: boolean;
    /** Current analysis pipeline status */
    analysisStatus: 'idle' | 'analyzing' | 'resolving' | 'ready' | 'error';
    /** Analysis progress 0-100 */
    analysisProgress: number;
    /** Error message if analysisStatus === 'error' */
    error: string | null;
    /** Which player is active: 'A' or 'B' (for ping-pong crossfade) */
    activePlayer: 'A' | 'B';
    /** Index of the track currently playing for the current scene */
    currentTrackIndex: number;
}

/** YouTube search result from Invidious API */
export interface YouTubeSearchResult {
    /** YouTube video ID */
    videoId: string;
    /** Video title */
    title: string;
    /** Channel name */
    author: string;
    /** Duration in seconds */
    lengthSeconds: number;
    /** View count */
    viewCount: number;
    /** Video description snippet */
    description: string;
}

/** Gemini function call: search_youtube parameters */
export interface SearchYouTubeParams {
    /** The search query string */
    query: string;
    /** Optional: expected duration range in seconds [min, max] */
    durationRange?: [number, number];
}

/** Gemini function call response: search_youtube results */
export interface SearchYouTubeResponse {
    /** The original query */
    query: string;
    /** Top results from Invidious */
    results: YouTubeSearchResult[];
}

/** Gemini structured output: complete scene analysis */
export interface GeminiSceneAnalysis {
    scenes: Array<{
        startPage: number;
        endPage: number;
        mood: string;
        description: string;
        tracks: Array<{
            title: string;
            query: string;
        }>;
        intensity: number;
        transitionNote: string;
    }>;
}

/** Gemini structured output after YouTube resolution */
export interface GeminiFinalAnalysis {
    scenes: Array<{
        startPage: number;
        endPage: number;
        mood: string;
        description: string;
        tracks: Array<{
            title: string;
            query: string;
            videoId: string | null;
        }>;
        intensity: number;
        transitionNote: string;
    }>;
}

/** Internal event for scene transition */
export interface SceneTransitionEvent {
    /** Scene being exited */
    from: NarrativeScene | null;
    /** Scene being entered */
    to: NarrativeScene;
    /** Page that triggered the transition */
    triggerPage: number;
}

/** Crossfade configuration */
export interface CrossfadeConfig {
    /** Duration of the crossfade in milliseconds */
    durationMs: number;
    /** Easing curve: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' */
    easing: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
}

/** Available genre chips for settings UI */
export const AVAILABLE_GENRES: string[] = [
    'OST / Soundtrack',
    'Lo-fi',
    'Classical',
    'Ambient',
    'Electronic',
    'Jazz',
    'Rock',
    'Metal',
    'Hip-Hop',
    'Pop',
    'R&B / Soul',
    'Folk / Acoustic',
    'Orchestral / Epic',
    'Chiptune / 8-bit',
    'World Music',
    'Synthwave',
] as const;

/** Default Music Profile */
export const DEFAULT_MUSIC_PROFILE: MusicProfile = {
    geminiApiKey: '',
    customPrompt: '',
    favoriteArtists: [],
    favoriteGenres: [],
    favoriteAlbums: [],
};

/** Default Player State */
export const DEFAULT_PLAYER_STATE: MusicPlayerState = {
    isActive: false,
    isPlaying: false,
    currentScene: null,
    nextScene: null,
    volume: 70,
    isTransitioning: false,
    analysisStatus: 'idle',
    analysisProgress: 0,
    error: null,
    activePlayer: 'A',
    currentTrackIndex: 0,
};

/** Default Crossfade Config */
export const DEFAULT_CROSSFADE: CrossfadeConfig = {
    durationMs: 2000,
    easing: 'easeInOut',
};
