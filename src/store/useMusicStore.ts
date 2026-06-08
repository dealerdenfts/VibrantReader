import { create } from 'zustand';
import type {
    MusicProfile,
    MusicPlayerState,
    MusicAnalysis,
    NarrativeScene,
} from '../types/music';
import { saveGeminiApiKey } from '../services/SecureKeyStorage';

// Re-import defaults as values (not types)
import {
    DEFAULT_MUSIC_PROFILE as PROFILE_DEFAULTS,
    DEFAULT_PLAYER_STATE as PLAYER_DEFAULTS,
} from '../types/music';

// ─────────────────────────────────────────────────────────────
// localStorage persistence keys
// ─────────────────────────────────────────────────────────────
const LS_KEY_PROFILE = 'vr_music_profile';
const LS_KEY_VOLUME = 'vr_music_volume';
const LS_KEY_RECENT_TRACKS = 'vr_music_recent_tracks';

// ─────────────────────────────────────────────────────────────
// Safe localStorage helpers
// ─────────────────────────────────────────────────────────────
function loadProfile(): MusicProfile {
    try {
        const raw = localStorage.getItem(LS_KEY_PROFILE);
        if (!raw) return { ...PROFILE_DEFAULTS };
        const parsed = JSON.parse(raw);
        return {
            geminiApiKey: '',
            customPrompt: typeof parsed.customPrompt === 'string' ? parsed.customPrompt : '',
            favoriteArtists: Array.isArray(parsed.favoriteArtists) ? parsed.favoriteArtists.filter((x: unknown) => typeof x === 'string') : [],
            favoriteGenres: Array.isArray(parsed.favoriteGenres) ? parsed.favoriteGenres.filter((x: unknown) => typeof x === 'string') : [],
            favoriteAlbums: Array.isArray(parsed.favoriteAlbums) ? parsed.favoriteAlbums.filter((x: unknown) => typeof x === 'string') : [],
        };
    } catch {
        return { ...PROFILE_DEFAULTS };
    }
}

function saveProfile(profile: MusicProfile): void {
    try {
        const { geminiApiKey: _key, ...rest } = profile;
        localStorage.setItem(LS_KEY_PROFILE, JSON.stringify(rest));
        saveGeminiApiKey(profile.geminiApiKey).catch(() => {
            console.warn('[MusicStore] Failed to persist API key securely');
        });
    } catch {
        console.warn('[MusicStore] Failed to persist profile to localStorage');
    }
}

function loadVolume(): number {
    try {
        const raw = localStorage.getItem(LS_KEY_VOLUME);
        if (!raw) return 70;
        const val = Number(raw);
        return Number.isFinite(val) && val >= 0 && val <= 100 ? val : 70;
    } catch {
        return 70;
    }
}

function saveVolume(volume: number): void {
    try {
        localStorage.setItem(LS_KEY_VOLUME, String(Math.round(volume)));
    } catch {
        // silent
    }
}

function loadRecentTracks(): string[] {
    try {
        const raw = localStorage.getItem(LS_KEY_RECENT_TRACKS);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((x: unknown) => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

function saveRecentTracks(tracks: string[]): void {
    try {
        localStorage.setItem(LS_KEY_RECENT_TRACKS, JSON.stringify(tracks));
    } catch {
        // silent
    }
}

// ─────────────────────────────────────────────────────────────
// Store interface
// ─────────────────────────────────────────────────────────────
interface MusicStoreState {
    // --- Profile ---
    profile: MusicProfile;

    // --- Player State ---
    playerState: MusicPlayerState;

    // --- Current Analysis ---
    currentAnalysis: MusicAnalysis | null;

    // --- UI Visibility ---
    showMiniPlayer: boolean;
    showAnalysisPopup: boolean;

    // --- History ---
    recentTracks: string[];

    // --- Profile Actions ---
    setProfile: (profile: MusicProfile) => void;
    updateProfile: (partial: Partial<MusicProfile>) => void;

    // --- Player Actions ---
    setPlayerState: (partial: Partial<MusicPlayerState>) => void;
    resetPlayerState: () => void;
    setVolume: (volume: number) => void;
    setPlaying: (isPlaying: boolean) => void;
    setCurrentScene: (scene: NarrativeScene | null) => void;
    setNextScene: (scene: NarrativeScene | null) => void;
    setAnalysisStatus: (status: MusicPlayerState['analysisStatus'], progress?: number, error?: string | null) => void;
    setActivePlayer: (player: 'A' | 'B') => void;
    setTransitioning: (transitioning: boolean) => void;
    setCurrentTrackIndex: (index: number) => void;

    // --- Analysis Actions ---
    setAnalysis: (analysis: MusicAnalysis | null) => void;
    getSceneForPage: (page: number) => NarrativeScene | null;

    // --- UI Actions ---
    toggleMiniPlayer: () => void;
    setShowMiniPlayer: (show: boolean) => void;
    setShowAnalysisPopup: (show: boolean) => void;

    // --- History Actions ---
    addRecentTracks: (tracks: string[]) => void;
    clearRecentTracks: () => void;

    // --- Utility ---
    hasValidApiKey: () => boolean;
    getProfileHash: () => string;
}

// ─────────────────────────────────────────────────────────────
// Store implementation
// ─────────────────────────────────────────────────────────────
export const useMusicStore = create<MusicStoreState>((set, get) => {
    const initialProfile = loadProfile();
    const initialVolume = loadVolume();
    const initialRecentTracks = loadRecentTracks();

    return {
        // --- Initial State ---
        profile: initialProfile,
        playerState: {
            ...PLAYER_DEFAULTS,
            volume: initialVolume,
        },
        currentAnalysis: null,
        showMiniPlayer: false,
        showAnalysisPopup: false,
        recentTracks: initialRecentTracks,

        // --- Profile Actions ---
        setProfile: (profile) => {
            saveProfile(profile);
            set({ profile });
        },

        updateProfile: (partial) => {
            const { profile } = get();
            const next = { ...profile, ...partial };
            saveProfile(next);
            set({ profile: next });
        },

        // --- Player Actions ---
        setPlayerState: (partial) => {
            const { playerState } = get();
            const next = { ...playerState, ...partial };
            set({ playerState: next });
        },

        resetPlayerState: () => {
            const volume = get().playerState.volume;
            set({
                playerState: {
                    ...PLAYER_DEFAULTS,
                    volume,
                },
            });
        },

        setVolume: (volume) => {
            const clamped = Math.max(0, Math.min(100, Math.round(volume)));
            saveVolume(clamped);
            const { playerState } = get();
            set({ playerState: { ...playerState, volume: clamped } });
        },

        setPlaying: (isPlaying) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, isPlaying } });
        },

        setCurrentScene: (scene) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, currentScene: scene } });
        },

        setNextScene: (scene) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, nextScene: scene } });
        },

        setAnalysisStatus: (status, progress, error) => {
            const { playerState } = get();
            set({
                playerState: {
                    ...playerState,
                    analysisStatus: status,
                    analysisProgress: progress !== undefined ? progress : playerState.analysisProgress,
                    error: error !== undefined ? error : playerState.error,
                },
            });
        },

        setActivePlayer: (player) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, activePlayer: player } });
        },

        setTransitioning: (transitioning) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, isTransitioning: transitioning } });
        },

        setCurrentTrackIndex: (index) => {
            const { playerState } = get();
            set({ playerState: { ...playerState, currentTrackIndex: index } });
        },

        // --- Analysis Actions ---
        setAnalysis: (analysis) => set({ currentAnalysis: analysis }),

        getSceneForPage: (page) => {
            const { currentAnalysis } = get();
            if (!currentAnalysis || !currentAnalysis.scenes.length) return null;
            for (const scene of currentAnalysis.scenes) {
                if (page >= scene.startPage && page <= scene.endPage) {
                    return scene;
                }
            }
            // Fallback: if page is beyond last scene, return last scene
            const lastScene = currentAnalysis.scenes[currentAnalysis.scenes.length - 1];
            if (page > lastScene.endPage) return lastScene;
            // If page is before first scene, return first scene
            const firstScene = currentAnalysis.scenes[0];
            if (page < firstScene.startPage) return firstScene;
            return null;
        },

        // --- UI Actions ---
        toggleMiniPlayer: () => {
            set((state) => ({ showMiniPlayer: !state.showMiniPlayer }));
        },

        setShowMiniPlayer: (show) => set({ showMiniPlayer: show }),

        setShowAnalysisPopup: (show) => set({ showAnalysisPopup: show }),

        // --- History Actions ---
        addRecentTracks: (tracks) => {
            const { recentTracks } = get();
            const next = Array.from(new Set([...recentTracks, ...tracks])).slice(-50);
            saveRecentTracks(next);
            set({ recentTracks: next });
        },

        clearRecentTracks: () => {
            saveRecentTracks([]);
            set({ recentTracks: [] });
        },

        // --- Utility ---
        hasValidApiKey: () => {
            const { profile } = get();
            return typeof profile.geminiApiKey === 'string' && profile.geminiApiKey.trim().length >= 10;
        },

        getProfileHash: () => {
            const { profile } = get();
            const raw = [
                profile.customPrompt,
                ...profile.favoriteArtists.sort(),
                ...profile.favoriteGenres.sort(),
                ...profile.favoriteAlbums.sort(),
            ].join('|');
            let hash = 0;
            for (let i = 0; i < raw.length; i++) {
                const ch = raw.charCodeAt(i);
                hash = ((hash << 5) - hash + ch) | 0;
            }
            return hash.toString(36);
        },
    };
});
