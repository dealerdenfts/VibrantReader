// ─────────────────────────────────────────────────────────────
// services/music/YouTubePlayerController.ts
// Dual HTML5 Audio player controller with crossfade engine
// Uses Piped API to get direct audio stream URLs from YouTube
// ─────────────────────────────────────────────────────────────

import type { CrossfadeConfig } from '../../types/music';
import { DEFAULT_CROSSFADE } from '../../types/music';
import { debugLog } from '../../utils/debug';

// ─────────────────────────────────────────────────────────────
// Audio proxy (local Express server with ytdl-core)
// Vite proxy maps /api/audio → http://localhost:3456
// ─────────────────────────────────────────────────────────────
const AUDIO_PROXY_BASE = '/api/audio';

// ─────────────────────────────────────────────────────────────
// Easing functions
// ─────────────────────────────────────────────────────────────
type EasingFn = (t: number) => number;

const EASING_FUNCTIONS: Record<CrossfadeConfig['easing'], EasingFn> = {
    linear: (t) => t,
    easeIn: (t) => t * t,
    easeOut: (t) => t * (2 - t),
    easeInOut: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
};

// ─────────────────────────────────────────────────────────────
// Controller state
// ─────────────────────────────────────────────────────────────
type PlayerSlot = 'A' | 'B';

interface SlotState {
    audio: HTMLAudioElement;
    currentVideoId: string | null;
    volume: number; // 0-100 within slot
}

let playerA: SlotState;
let playerB: SlotState;
let activeSlot: PlayerSlot = 'A';
let masterVolume: number = 70;
let isCrossfading: boolean = false;
let crossfadeAnimationId: number | null = null;
let playersReady: boolean = false;
let onTransitionComplete: (() => void) | null = null;

// Cache: videoId → audio stream URL
const audioUrlCache = new Map<string, string>();

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function getSlot(slot: PlayerSlot): SlotState {
    return slot === 'A' ? playerA : playerB;
}

function getInactiveSlot(): PlayerSlot {
    return activeSlot === 'A' ? 'B' : 'A';
}

function scaleVolume(slotVolume: number): number {
    const rawVolume = (slotVolume / 100) * (masterVolume / 100);
    return Math.max(0, Math.min(1, rawVolume));
}

// ─────────────────────────────────────────────────────────────
// Piped API: resolve video ID to audio stream URL
// ─────────────────────────────────────────────────────────────
interface AudioProxyStream {
    url: string;
    mimeType: string;
    bitrate: number;
    quality?: string;
}

interface AudioProxyResponse {
    audioStreams?: AudioProxyStream[];
    title?: string;
    author?: string;
    error?: string;
}

async function resolveAudioUrl(videoId: string): Promise<string | null> {
    debugLog(`[AudioPlayer] resolveAudioUrl called for: ${videoId}`);
    
    // Check cache
    const cached = audioUrlCache.get(videoId);
    if (cached) {
        debugLog(`[AudioPlayer] Cache hit for ${videoId}`);
        return cached;
    }

    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);

        const url = `${AUDIO_PROXY_BASE}/streams/${videoId}`;
        debugLog(`[AudioPlayer] Fetching: ${url}`);
        
        const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'Accept': 'application/json' },
        });
        clearTimeout(timer);

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            console.error(`[AudioPlayer] Proxy error ${response.status} for ${videoId}:`, text.slice(0, 200));
            return null;
        }

        const data: AudioProxyResponse = await response.json();
        debugLog(`[AudioPlayer] Proxy response for ${videoId}:`, {
            hasAudioStreams: !!data.audioStreams,
            streamCount: data.audioStreams?.length || 0,
            title: data.title,
            author: data.author,
        });
        
        if (!data.audioStreams || data.audioStreams.length === 0) {
            console.warn(`[AudioPlayer] No audio streams returned for ${videoId}`);
            return null;
        }

        // Pick highest bitrate audio stream
        const best = [...data.audioStreams].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

        if (best?.url) {
            audioUrlCache.set(videoId, best.url);
            debugLog(`[AudioPlayer] ✓ Resolved ${videoId}: ${best.mimeType} @ ${best.bitrate}kbps`);
            return best.url;
        }

        console.warn(`[AudioPlayer] No URL in best stream for ${videoId}`);
        return null;
    } catch (err: any) {
        console.error(`[AudioPlayer] Failed to resolve ${videoId}:`, err?.message || err);
        return null;
    }
}

// ─────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────

/**
 * Initialize the dual-audio system.
 * No iframes needed — just two HTMLAudioElement instances.
 */
export async function initPlayers(
    _containerIdA: string,
    _containerIdB: string,
): Promise<void> {
    debugLog('[AudioPlayer] Initializing dual HTML5 Audio players...');

    playerA = {
        audio: new Audio(),
        currentVideoId: null,
        volume: 0,
    };
    playerB = {
        audio: new Audio(),
        currentVideoId: null,
        volume: 0,
    };

    // Configure both audio elements
    for (const slot of [playerA, playerB]) {
        slot.audio.crossOrigin = 'anonymous';
        slot.audio.preload = 'auto';
        slot.audio.volume = 0;
    }

    playersReady = true;
    debugLog('[AudioPlayer] ✓ Both players ready');
}

/**
 * Play a video on the active slot (no crossfade, immediate).
 */
export async function playImmediate(videoId: string): Promise<void> {
    debugLog(`[AudioPlayer] playImmediate called with videoId=${videoId}`);
    
    if (!videoId) {
        console.error(`[AudioPlayer] Cannot play: videoId is empty/null`);
        return;
    }
    
    const slot = getSlot(activeSlot);
    debugLog(`[AudioPlayer] Using slot ${activeSlot}, currentVideoId=${slot.currentVideoId}`);

    const audioUrl = await resolveAudioUrl(videoId);
    if (!audioUrl) {
        console.error(`[AudioPlayer] Cannot play ${videoId}: no audio URL resolved`);
        return;
    }
    
    debugLog(`[AudioPlayer] Setting src to: ${audioUrl.substring(0, 80)}...`);

    slot.currentVideoId = videoId;
    slot.volume = 100;
    slot.audio.src = audioUrl;
    slot.audio.volume = scaleVolume(100);

    try {
        await slot.audio.play();
        debugLog(`[AudioPlayer] ▶ Playing on slot ${activeSlot}`);
    } catch (err: any) {
        if (err.name === 'NotAllowedError') {
            console.warn(`[AudioPlayer] Play blocked by browser autoplay policy. User interaction required.`);
        } else {
            console.error(`[AudioPlayer] Play failed:`, err);
        }
    }
}

/**
 * Preload a video on the inactive slot without playing.
 */
export async function preloadVideo(videoId: string): Promise<void> {
    const inactiveSlotName = getInactiveSlot();
    const slot = getSlot(inactiveSlotName);

    const audioUrl = await resolveAudioUrl(videoId);
    if (!audioUrl) return;

    slot.currentVideoId = videoId;
    slot.audio.src = audioUrl;
    slot.audio.volume = 0;
    slot.audio.load(); // Preload without playing
}

/**
 * Crossfade from the active slot to the inactive slot with a new video.
 */
export async function crossfadeTo(
    videoId: string,
    config: CrossfadeConfig = DEFAULT_CROSSFADE,
    onComplete?: () => void,
): Promise<void> {
    if (isCrossfading) {
        cancelCrossfade();
    }

    const fromSlotName = activeSlot;
    const toSlotName = getInactiveSlot();
    const fromSlot = getSlot(fromSlotName);
    const toSlot = getSlot(toSlotName);

    // Resolve audio URL
    const audioUrl = await resolveAudioUrl(videoId);
    if (!audioUrl) {
        console.warn('[AudioPlayer] Cannot crossfade: no audio URL, playing immediate');
        await playImmediate(videoId);
        onComplete?.();
        return;
    }

    // Load video on target if not already loaded
    if (toSlot.currentVideoId !== videoId) {
        toSlot.currentVideoId = videoId;
        toSlot.audio.src = audioUrl;
    }

    toSlot.audio.volume = 0;
    toSlot.volume = 0;

    try {
        await toSlot.audio.play();
    } catch (err: any) {
        if (err.name === 'NotAllowedError') {
            console.warn('[AudioPlayer] Crossfade blocked by browser autoplay policy. User interaction required.');
        } else {
            console.error('[AudioPlayer] Crossfade target play failed:', err);
        }
        onComplete?.();
        return;
    }

    isCrossfading = true;
    onTransitionComplete = onComplete || null;

    const easingFn = EASING_FUNCTIONS[config.easing] || EASING_FUNCTIONS.easeInOut;
    const startTime = performance.now();
    const duration = config.durationMs;

    function animate(now: number): void {
        const elapsed = now - startTime;
        const rawT = Math.min(elapsed / duration, 1);
        const t = easingFn(rawT);

        // Fade out: 100 → 0
        const fromVol = Math.round(100 * (1 - t));
        // Fade in: 0 → 100
        const toVol = Math.round(100 * t);

        fromSlot.volume = fromVol;
        fromSlot.audio.volume = scaleVolume(fromVol);

        toSlot.volume = toVol;
        toSlot.audio.volume = scaleVolume(toVol);

        if (rawT < 1) {
            crossfadeAnimationId = requestAnimationFrame(animate);
        } else {
            // Transition complete
            isCrossfading = false;
            crossfadeAnimationId = null;
            activeSlot = toSlotName;

            // Stop the old player
            fromSlot.audio.pause();
            fromSlot.volume = 0;
            fromSlot.audio.volume = 0;

            onTransitionComplete?.();
            onTransitionComplete = null;
        }
    }

    crossfadeAnimationId = requestAnimationFrame(animate);
}

/**
 * Cancel an active crossfade.
 */
export function cancelCrossfade(): void {
    if (crossfadeAnimationId !== null) {
        cancelAnimationFrame(crossfadeAnimationId);
        crossfadeAnimationId = null;
    }
    isCrossfading = false;
    onTransitionComplete = null;
}

/**
 * Set master volume (0-100). Applies to the active player immediately.
 */
export function setMasterVolume(volume: number): void {
    masterVolume = Math.max(0, Math.min(100, Math.round(volume)));
    const slot = getSlot(activeSlot);
    slot.audio.volume = scaleVolume(slot.volume);
}

/**
 * Pause playback.
 */
export function pause(): void {
    const slot = getSlot(activeSlot);
    slot.audio.pause();
}

/**
 * Resume playback.
 */
export function resume(): void {
    const slot = getSlot(activeSlot);
    slot.audio.play().catch(() => { });
}

/**
 * Stop all playback and reset state.
 */
export function stopAll(): void {
    cancelCrossfade();

    for (const slot of [playerA, playerB]) {
        if (slot?.audio) {
            slot.audio.pause();
            slot.audio.src = '';
            slot.audio.volume = 0;
            slot.currentVideoId = null;
            slot.volume = 0;
        }
    }

    activeSlot = 'A';
}

/**
 * Destroy both players. Call on unmount.
 */
export function destroyPlayers(): void {
    cancelCrossfade();
    stopAll();
    playersReady = false;
}

/**
 * Check if the dual-player system is ready.
 */
export function isReady(): boolean {
    return playersReady;
}

/**
 * Get the currently active slot ('A' or 'B').
 */
export function getActiveSlot(): PlayerSlot {
    return activeSlot;
}

/**
 * Check if a crossfade is in progress.
 */
export function isCrossfadeActive(): boolean {
    return isCrossfading;
}

/**
 * Get the current video title (not available with Audio API).
 */
export function getCurrentVideoInfo(): { videoId: string; title: string; author: string } | null {
    const slot = getSlot(activeSlot);
    if (!slot?.currentVideoId) return null;

    return {
        videoId: slot.currentVideoId,
        title: '', // Not available without iframe
        author: '',
    };
}

/**
 * Register error handler.
 */
export function onError(handler: (videoId: string, errorCode: number) => void): void {
    // Wire up audio error events
    if (playerA?.audio) {
        playerA.audio.onerror = () => handler(playerA.currentVideoId || '', -1);
    }
    if (playerB?.audio) {
        playerB.audio.onerror = () => handler(playerB.currentVideoId || '', -1);
    }
}

/**
 * Register ended handler.
 */
export function onEnded(handler: (videoId: string) => void): void {
    if (playerA?.audio) {
        playerA.audio.onended = () => handler(playerA.currentVideoId || '');
    }
    if (playerB?.audio) {
        playerB.audio.onended = () => handler(playerB.currentVideoId || '');
    }
}

/**
 * Get the current master volume.
 */
export function getMasterVolume(): number {
    return masterVolume;
}

/**
 * Unlocks the audio elements by playing a silent snippet.
 * MUST be called directly from a user interaction event (e.g. onClick).
 */
export function unlockPlayers(): void {
    // 1-sample silent WAV
    const silentAudio = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    for (const slot of [playerA, playerB]) {
        if (slot?.audio) {
            const originalSrc = slot.audio.src;
            slot.audio.src = silentAudio;
            slot.audio.play().catch(() => {});
            slot.audio.pause();
            slot.audio.src = originalSrc || '';
        }
    }
}
