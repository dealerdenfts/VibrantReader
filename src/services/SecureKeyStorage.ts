const LS_FALLBACK_KEY = 'vr_gemini_api_key';
const LEGACY_PROFILE_KEY = 'vr_music_profile';

/**
 * Loads the Gemini API key from Electron safeStorage (encrypted on disk)
 * or falls back to localStorage in web-only dev mode.
 */
export async function loadGeminiApiKey(): Promise<string> {
    if (window.electronAPI?.secureStorage) {
        const secured = await window.electronAPI.secureStorage.get('gemini_api_key');
        if (secured) return secured;
    }

    const fallback = localStorage.getItem(LS_FALLBACK_KEY);
    if (fallback) return fallback;

    // Migrate from legacy profile blob that stored the key in plaintext JSON
    try {
        const raw = localStorage.getItem(LEGACY_PROFILE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as { geminiApiKey?: string };
            if (typeof parsed.geminiApiKey === 'string' && parsed.geminiApiKey.length > 0) {
                await saveGeminiApiKey(parsed.geminiApiKey);
                return parsed.geminiApiKey;
            }
        }
    } catch {
        // ignore corrupt legacy data
    }

    return '';
}

export async function saveGeminiApiKey(key: string): Promise<void> {
    if (window.electronAPI?.secureStorage) {
        if (key.trim()) {
            await window.electronAPI.secureStorage.set('gemini_api_key', key.trim());
        } else {
            await window.electronAPI.secureStorage.delete('gemini_api_key');
        }
        localStorage.removeItem(LS_FALLBACK_KEY);
        return;
    }

    if (key.trim()) {
        localStorage.setItem(LS_FALLBACK_KEY, key.trim());
    } else {
        localStorage.removeItem(LS_FALLBACK_KEY);
    }
}
