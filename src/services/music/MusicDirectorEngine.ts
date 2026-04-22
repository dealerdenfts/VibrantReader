// ─────────────────────────────────────────────────────────────
// services/music/MusicDirectorEngine.ts
// Main orchestrator for the AI Music Director pipeline
// ─────────────────────────────────────────────────────────────

import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys } from 'idb-keyval';
import type { MusicAnalysis, MusicProfile, NarrativeScene, SceneTransitionEvent } from '../../types/music';
import { DEFAULT_CROSSFADE } from '../../types/music';
import { useMusicStore } from '../../store/useMusicStore';
import * as PlayerController from './YouTubePlayerController';
import { searchYouTubeVideos } from './YouTubeSearchService';
import { analyzePages, type AnalysisProgress } from './GeminiService';

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────
const IDB_PREFIX = 'music_analysis_';
const PRELOAD_DISTANCE = 2; // Preload next scene when within N pages of boundary

// ─────────────────────────────────────────────────────────────
// Internal state
// ─────────────────────────────────────────────────────────────
let isRunning = false;
let currentVolumeId: string | null = null;
let lastSceneId: string | null = null;

/**
 * Ensures the given track has a resolved YouTube video ID.
 * If not, searches YouTube and updates the track object.
 */
async function ensureTrackResolved(track: { title: string; query: string; videoId: string | null }): Promise<void> {
    console.log(`[MusicDirector] ensureTrackResolved: title="${track.title}", query="${track.query}", currentVideoId=${track.videoId}`);
    if (track.videoId) {
        console.log(`[MusicDirector] Track already resolved: ${track.videoId}`);
        return;
    }
    const query = track.query || `${track.title} official audio`;
    if (!query) {
        console.warn(`[MusicDirector] No query for track: ${track.title}`);
        return;
    }

    try {
        console.log(`[MusicDirector] Searching YouTube for: "${query}"`);
        const results = await searchYouTubeVideos(query, 1);
        console.log(`[MusicDirector] Search results: ${results.length} found`);
        if (results.length > 0) {
            track.videoId = results[0].videoId;
            console.log(`[MusicDirector] ✓ Resolved to videoId: ${track.videoId}`);
        } else {
            console.warn(`[MusicDirector] No YouTube results for: "${query}"`);
        }
    } catch (e) {
        console.error(`[MusicDirector] Failed to resolve track: "${query}"`, e);
    }
}

// ─────────────────────────────────────────────────────────────
// Initializer
// ─────────────────────────────────────────────────────────────
// IndexedDB helpers for analysis caching
// ─────────────────────────────────────────────────────────────
function cacheKey(volumeId: string): string {
    return `${IDB_PREFIX}${volumeId}`;
}

async function getCachedAnalysis(volumeId: string, profileHash: string): Promise<MusicAnalysis | null> {
    try {
        const cached = await idbGet<MusicAnalysis>(cacheKey(volumeId));
        if (!cached) return null;

        // Validate cache structure
        if (
            !cached.scenes ||
            !Array.isArray(cached.scenes) ||
            cached.scenes.length === 0 ||
            !cached.volumeId ||
            !cached.analyzedAt
        ) {
            return null;
        }

        // Check if profile preferences changed (stale cache)
        if (cached.profileHash !== profileHash) {
            console.log('[MusicDirector] Profile changed, cache invalidated for', volumeId);
            return null;
        }

        return cached;
    } catch (err) {
        console.warn('[MusicDirector] Cache read failed:', err);
        return null;
    }
}

async function setCachedAnalysis(analysis: MusicAnalysis): Promise<void> {
    try {
        await idbSet(cacheKey(analysis.volumeId), analysis);
    } catch (err) {
        console.warn('[MusicDirector] Cache write failed:', err);
    }
}

// ─────────────────────────────────────────────────────────────
// Scene transition logic
// ─────────────────────────────────────────────────────────────
function findSceneForPage(scenes: NarrativeScene[], page: number): NarrativeScene | null {
    for (const scene of scenes) {
        if (page >= scene.startPage && page <= scene.endPage) {
            return scene;
        }
    }
    // Fallback to closest scene
    if (scenes.length > 0) {
        if (page < scenes[0].startPage) return scenes[0];
        if (page > scenes[scenes.length - 1].endPage) return scenes[scenes.length - 1];
    }
    return null;
}

function findNextScene(scenes: NarrativeScene[], currentScene: NarrativeScene): NarrativeScene | null {
    const idx = scenes.findIndex((s) => s.id === currentScene.id);
    if (idx === -1 || idx >= scenes.length - 1) return null;
    return scenes[idx + 1];
}

function isNearSceneBoundary(_scenes: NarrativeScene[], currentScene: NarrativeScene, page: number): boolean {
    return page >= currentScene.endPage - PRELOAD_DISTANCE + 1;
}

/**
 * Wait for the YouTube player controller to be ready.
 * Polls every 300ms, gives up after 15s.
 */
function waitForPlayerReady(timeoutMs: number = 15000): Promise<boolean> {
    return new Promise((resolve) => {
        if (PlayerController.isReady()) {
            resolve(true);
            return;
        }
        const start = Date.now();
        const interval = setInterval(() => {
            if (PlayerController.isReady()) {
                clearInterval(interval);
                resolve(true);
            } else if (Date.now() - start > timeoutMs) {
                clearInterval(interval);
                console.warn('[MusicDirector] YouTube player failed to initialize within timeout');
                resolve(false);
            }
        }, 300);
    });
}

// ─────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────

/**
 * Starts the full analysis pipeline for a volume.
 * Checks cache first, runs Gemini analysis if needed.
 */
export async function startAnalysis(
    pages: { url: string; name: string }[],
    volumeId: string,
    profile: MusicProfile,
): Promise<void> {
    if (isRunning) {
        console.warn('[MusicDirector] Analysis already in progress');
        return;
    }

    isRunning = true;
    currentVolumeId = volumeId;
    lastSceneId = null;

    const store = useMusicStore.getState();
    const profileHash = store.getProfileHash();

    store.setPlayerState({
        isActive: true,
        analysisStatus: 'analyzing',
        analysisProgress: 0,
        error: null,
    });
    store.setShowMiniPlayer(true);

    try {
        // Check cache first
        const cached = await getCachedAnalysis(volumeId, profileHash);
        if (cached) {
            console.log('[MusicDirector] Using cached analysis for', volumeId, `(${cached.scenes.length} scenes)`);

            store.setAnalysis(cached);
            store.setPlayerState({
                analysisStatus: 'ready',
                analysisProgress: 100,
            });

            isRunning = false;
            return;
        }

        // Run Gemini analysis
        const scenes = await analyzePages(pages, profile, store.recentTracks, (progress: AnalysisProgress) => {
            const statusMap: Record<AnalysisProgress['stage'], 'analyzing' | 'resolving' | 'ready' | 'error'> = {
                compressing: 'analyzing',
                analyzing: 'analyzing',
                searching: 'resolving',
                resolving: 'resolving',
                done: 'ready',
                error: 'error',
            };

            store.setAnalysisStatus(
                statusMap[progress.stage] || 'analyzing',
                progress.progress,
                null,
            );
        });

        if (scenes.length === 0) {
            throw new Error("L'analyse n'a retourné aucune scène");
        }

        // Add newly found tracks to recent tracks history
        const newTrackTitles = scenes.flatMap(s => s.tracks.map(t => t.title)).filter(Boolean);
        store.addRecentTracks(newTrackTitles);

        // Build analysis object
        const analysis: MusicAnalysis = {
            volumeId,
            totalPages: pages.length,
            scenes,
            analyzedAt: Date.now(),
            model: 'gemini-3-flash-preview',
            profileHash,
        };

        // Cache it
        await setCachedAnalysis(analysis);

        // Update store
        store.setAnalysis(analysis);
        store.setPlayerState({
            analysisStatus: 'ready',
            analysisProgress: 100,
        });

        console.log(`[MusicDirector] Analysis complete: ${scenes.length} scenes for volume "${volumeId}"`);

        // Auto-play the first scene for the current page
        // The ReaderPage also calls onPageChange, but we do it here too
        // in case the player wasn't ready when the React effect ran.
        try {
            await autoPlayFirstScene(scenes);
        } catch (err: any) {
            console.error('[MusicDirector] autoPlayFirstScene failed:', err?.message || err);
        }
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Erreur inconnue durant l\'analyse';
        console.error('[MusicDirector] Analysis failed:', err);

        store.setPlayerState({
            analysisStatus: 'error',
            error: message,
        });
    } finally {
        isRunning = false;
    }
}

/**
 * Called when the reader page changes.
 * Checks if we need to transition to a new scene.
 */
export function onPageChange(page: number): void {
    const store = useMusicStore.getState();
    const { currentAnalysis, playerState } = store;

    if (!currentAnalysis || !playerState.isActive || playerState.analysisStatus !== 'ready') {
        return;
    }

    const { scenes } = currentAnalysis;
    if (scenes.length === 0) return;

    const sceneForPage = findSceneForPage(scenes, page);
    if (!sceneForPage) return;

    // Check if this is a new scene
    if (sceneForPage.id !== lastSceneId) {
        const previousScene = playerState.currentScene;
        lastSceneId = sceneForPage.id;

        const event: SceneTransitionEvent = {
            from: previousScene,
            to: sceneForPage,
            triggerPage: page,
        };

        handleSceneTransition(event);
    }

    // Preload next scene if near boundary
    if (isNearSceneBoundary(scenes, sceneForPage, page)) {
        const nextScene = findNextScene(scenes, sceneForPage);
        if (nextScene && nextScene.tracks?.[0]) {
            store.setNextScene(nextScene);
            ensureTrackResolved(nextScene.tracks[0]).then(() => {
                if (nextScene.tracks[0].videoId) {
                    PlayerController.preloadVideo(nextScene.tracks[0].videoId);
                }
            });
        }
    }
}

/**
 * Handle a scene transition: crossfade to the new scene's music.
 */
/**
 * Auto-play the first scene after analysis completes.
 * Waits for the YouTube player to be ready before playing.
 */
async function autoPlayFirstScene(scenes: NarrativeScene[]): Promise<void> {
    if (scenes.length === 0) return;

    const firstScene = scenes[0];
    const firstTrack = firstScene.tracks?.[0];

    if (!firstTrack) {
        console.warn('[MusicDirector] First scene has no tracks');
        return;
    }

    await ensureTrackResolved(firstTrack);

    if (!firstTrack.videoId) {
        console.warn('[MusicDirector] First scene has no YouTube video ID');
        return;
    }

    console.log('[MusicDirector] Waiting for YouTube player to be ready...');
    const ready = await waitForPlayerReady();
    if (!ready) {
        console.error('[MusicDirector] Cannot auto-play: YouTube player not ready');
        return;
    }

    console.log('[MusicDirector] Auto-playing first scene:', firstTrack.title);
    const store = useMusicStore.getState();
    lastSceneId = firstScene.id;
    store.setCurrentScene(firstScene);
    store.setCurrentTrackIndex(0);
    
    // Sync initial volume
    PlayerController.setMasterVolume(store.playerState.volume ?? 70);

    // Register ended handler
    PlayerController.onEnded(() => {
        handleTrackEnded();
    });

    try {
        await PlayerController.playImmediate(firstTrack.videoId);
        store.setPlaying(true);
        store.setActivePlayer(PlayerController.getActiveSlot());
    } catch (err: any) {
        console.warn('[MusicDirector] Auto-play failed (likely autoplay policy):', err?.message || err);
        store.setPlaying(false);
    }
}

/**
 * Handle a scene transition: crossfade to the new scene's music.
 */
async function handleSceneTransition(event: SceneTransitionEvent): Promise<void> {
    const store = useMusicStore.getState();
    const { to } = event;

    console.log(`[MusicDirector] Scene transition: "${event.from?.mood || 'none'}" → "${to.mood}" (page ${event.triggerPage})`);

    store.setCurrentScene(to);
    store.setCurrentTrackIndex(0);
    store.setNextScene(null);

    const firstTrack = to.tracks?.[0];
    if (!firstTrack) return;

    await ensureTrackResolved(firstTrack);

    if (!firstTrack.videoId) {
        console.warn(`[MusicDirector] No YouTube video for scene "${to.id}" (${firstTrack.title})`);
        return;
    }

    // Wait for player if not ready
    if (!PlayerController.isReady()) {
        console.log('[MusicDirector] Waiting for YouTube player...');
        const ready = await waitForPlayerReady();
        if (!ready) {
            console.warn('[MusicDirector] YouTube player still not ready, skipping transition');
            return;
        }
    }

    // Register ended handler
    PlayerController.onEnded(() => {
        handleTrackEnded();
    });

    if (!store.playerState.isPlaying && event.from === null) {
        // First scene: play immediately
        try {
            await PlayerController.playImmediate(firstTrack.videoId);
            store.setPlaying(true);
            store.setActivePlayer(PlayerController.getActiveSlot());
        } catch (err: any) {
            console.warn('[MusicDirector] Play failed on first scene transition:', err?.message || err);
            store.setPlaying(false);
        }
        return;
    }

    if (!store.playerState.isPlaying) {
        // User paused, don't auto-play on scene change
        return;
    }

    // Crossfade to new scene
    const crossfadeConfig = { ...DEFAULT_CROSSFADE };

    // Adjust crossfade based on transition note
    if (to.transitionNote.toLowerCase().includes('hard cut')) {
        crossfadeConfig.durationMs = 200;
        crossfadeConfig.easing = 'linear';
    } else if (to.transitionNote.toLowerCase().includes('fade in slowly')) {
        crossfadeConfig.durationMs = 3500;
        crossfadeConfig.easing = 'easeIn';
    } else if (to.transitionNote.toLowerCase().includes('fade out')) {
        crossfadeConfig.durationMs = 2500;
        crossfadeConfig.easing = 'easeOut';
    }

    store.setTransitioning(true);

    PlayerController.crossfadeTo(firstTrack.videoId, crossfadeConfig, () => {
        store.setTransitioning(false);
        store.setActivePlayer(PlayerController.getActiveSlot());
    });
}

/**
 * Toggle play/pause.
 */
export function togglePlayPause(): void {
    const store = useMusicStore.getState();
    const { playerState, currentAnalysis } = store;

    if (!playerState.isActive || playerState.analysisStatus !== 'ready') return;

    if (playerState.isPlaying) {
        PlayerController.pause();
        store.setPlaying(false);
    } else {
        // If resuming and no current scene, find scene for current page and play
        if (!playerState.currentScene && currentAnalysis) {
            // We don't know the current page here, so just resume
            PlayerController.resume();
        } else {
            PlayerController.resume();
        }
        store.setPlaying(true);
    }
}

/**
 * Skip to the next scene.
 */
export function skipToNextScene(): void {
    const store = useMusicStore.getState();
    const { currentAnalysis, playerState } = store;

    if (!currentAnalysis || !playerState.currentScene) return;

    const nextScene = findNextScene(currentAnalysis.scenes, playerState.currentScene);
    if (!nextScene) return;

    lastSceneId = nextScene.id;
    handleSceneTransition({
        from: playerState.currentScene,
        to: nextScene,
        triggerPage: nextScene.startPage,
    });
}

/**
 * Skip to the previous scene.
 */
export function skipToPreviousScene(): void {
    const store = useMusicStore.getState();
    const { currentAnalysis, playerState } = store;

    if (!currentAnalysis || !playerState.currentScene) return;

    const currentIdx = currentAnalysis.scenes.findIndex((s) => s.id === playerState.currentScene?.id);
    if (currentIdx <= 0) return;

    const prevScene = currentAnalysis.scenes[currentIdx - 1];
    lastSceneId = prevScene.id;
    handleSceneTransition({
        from: playerState.currentScene,
        to: prevScene,
        triggerPage: prevScene.startPage,
    });
}

/**
 * Set volume (0-100).
 */
export function setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    PlayerController.setMasterVolume(clamped);
    useMusicStore.getState().setVolume(clamped);
}

/**
 * Start playback from a specific scene (used when analysis loaded from cache).
 */
export async function playScene(scene: NarrativeScene): Promise<void> {
    const firstTrack = scene.tracks?.[0];
    if (!firstTrack) return;
    
    await ensureTrackResolved(firstTrack);
    
    if (!firstTrack.videoId) return;
    if (!PlayerController.isReady()) return;

    const store = useMusicStore.getState();
    lastSceneId = scene.id;
    store.setCurrentScene(scene);
    store.setCurrentTrackIndex(0);

    // Sync initial volume
    PlayerController.setMasterVolume(store.playerState.volume ?? 70);

    // Register ended handler
    PlayerController.onEnded(() => {
        handleTrackEnded();
    });

    try {
        await PlayerController.playImmediate(firstTrack.videoId);
        store.setPlaying(true);
        store.setActivePlayer(PlayerController.getActiveSlot());
    } catch (err: any) {
        console.warn('[MusicDirector] playScene failed:', err?.message || err);
        store.setPlaying(false);
    }
}

/**
 * Internal handler for when a track ends.
 */
function handleTrackEnded(): void {
    const store = useMusicStore.getState();
    const { currentScene, currentTrackIndex } = store.playerState;

    if (!currentScene || !currentScene.tracks) return;

    // Is there a next track in the current scene?
    if (currentTrackIndex < currentScene.tracks.length - 1) {
        const nextTrackIdx = currentTrackIndex + 1;
        const nextTrack = currentScene.tracks[nextTrackIdx];

        if (nextTrack) {
            ensureTrackResolved(nextTrack).then(() => {
                if (nextTrack.videoId) {
                    console.log(`[MusicDirector] Track ended. Auto-playing next track: ${nextTrack.title}`);
                    store.setCurrentTrackIndex(nextTrackIdx);
                    
                    // Simple crossfade for track transition within same scene
                    const crossfadeConfig = { durationMs: 2500, easing: 'easeOut' as const };
                    store.setTransitioning(true);
                    PlayerController.crossfadeTo(nextTrack.videoId, crossfadeConfig, () => {
                        store.setTransitioning(false);
                        store.setActivePlayer(PlayerController.getActiveSlot());
                    });
                }
            });
        }
    } else {
        console.log(`[MusicDirector] Scene tracks ended. Waiting for next scene...`);
        // If we want to loop the scene tracks, we could reset to 0 here.
        // For now, we just stop or wait.
    }
}

/**
 * Skip to the next track within the current scene.
 */
export async function skipToNextTrack(): Promise<void> {
    const store = useMusicStore.getState();
    const { currentScene, currentTrackIndex } = store.playerState;

    if (!currentScene || !currentScene.tracks) return;

    // Loop back to track 0 if we reached the end
    const nextTrackIdx = (currentTrackIndex + 1) % currentScene.tracks.length;
    const nextTrack = currentScene.tracks[nextTrackIdx];

    if (nextTrack) {
        store.setTransitioning(true);
        await ensureTrackResolved(nextTrack);

        if (nextTrack.videoId) {
            console.log(`[MusicDirector] Manually skipping to track ${nextTrackIdx}: ${nextTrack.title}`);
            store.setCurrentTrackIndex(nextTrackIdx);
            
            const crossfadeConfig = { durationMs: 1500, easing: 'easeInOut' as const };
            PlayerController.crossfadeTo(nextTrack.videoId, crossfadeConfig, () => {
                store.setTransitioning(false);
                store.setActivePlayer(PlayerController.getActiveSlot());
            });
        } else {
            store.setTransitioning(false);
        }
    }
}

/**
 * Stop everything and reset.
 */
export function stop(): void {
    PlayerController.stopAll();

    const store = useMusicStore.getState();
    store.resetPlayerState();
    store.setAnalysis(null);
    store.setShowMiniPlayer(false);

    currentVolumeId = null;
    lastSceneId = null;
    isRunning = false;
}

/**
 * Clear all cached analyses from IndexedDB.
 */
export async function clearAllCaches(): Promise<number> {
    try {
        const allKeys = await idbKeys();
        const musicKeys = allKeys.filter(
            (key) => typeof key === 'string' && key.startsWith(IDB_PREFIX),
        );
        for (const key of musicKeys) {
            await idbDel(key);
        }
        console.log(`[MusicDirector] Cleared ${musicKeys.length} cached analyses`);
        return musicKeys.length;
    } catch (err) {
        console.error('[MusicDirector] Failed to clear caches:', err);
        return 0;
    }
}

/**
 * Clear cache for a specific volume.
 */
export async function clearVolumeCache(volumeId: string): Promise<void> {
    try {
        await idbDel(cacheKey(volumeId));
    } catch {
        // silent
    }
}

/**
 * Check if analysis is currently running.
 */
export function isAnalyzing(): boolean {
    return isRunning;
}

/**
 * Get the current volume ID being analyzed/played.
 */
export function getCurrentVolumeId(): string | null {
    return currentVolumeId;
}
