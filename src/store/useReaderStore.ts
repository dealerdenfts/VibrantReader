import { create } from 'zustand';
import type { LibraryItem, PageData } from '../types/models';

type ReadingDirection = 'rtl' | 'ltr';
export type AmbientMode = 'off' | 'aura' | 'bleed' | 'env' | 'emotion';
export type AmbientDiffusion = 'focused' | 'spread';

interface ReaderState {
    // --- Library State ---
    libraryItems: LibraryItem[];
    heroItem: LibraryItem | null;
    currentlyReadingItems: LibraryItem[];
    searchQuery: string;

    // --- Reader State ---
    isReading: boolean;
    currentVolume: LibraryItem | null;
    pages: PageData[];
    currentPage: number;
    totalPages: number;
    isLoading: boolean;
    loadError: string | null;

    // --- Reader Preferences ---
    readingDirection: ReadingDirection;
    ambientMode: AmbientMode;
    ambientIntensity: number; // 0–100
    ambientDiffusion: AmbientDiffusion;

    // --- Library Actions ---
    setLibraryItems: (items: LibraryItem[]) => void;
    setHeroItem: (item: LibraryItem | null) => void;
    setCurrentlyReadingItems: (items: LibraryItem[]) => void;
    updateItemCover: (id: string, blob: Blob) => void;
    setSearchQuery: (query: string) => void;

    // --- Reader Actions ---
    prepareVolume: (item: LibraryItem) => void;
    openVolume: (item: LibraryItem, totalPages: number) => void;
    closeReader: () => void;
    setCurrentPage: (page: number) => void;
    setLoading: (loading: boolean) => void;
    setLoadError: (error: string | null) => void;
    setPageBitmap: (index: number, bitmap: ImageBitmap | null) => void;
    clearPages: () => void;

    // --- Preference Actions ---
    toggleDirection: () => void;
    setAmbientMode: (mode: AmbientMode) => void;
    setAmbientIntensity: (value: number) => void;
    setAmbientDiffusion: (value: AmbientDiffusion) => void;
}

// Restore persisted preferences from localStorage
function getPersistedDirection(): ReadingDirection {
    try {
        const stored = localStorage.getItem('vr_reading_direction');
        return stored === 'ltr' ? 'ltr' : 'rtl'; // Default = RTL (manga)
    } catch {
        return 'rtl';
    }
}

function getPersistedAmbientMode(): AmbientMode {
    try {
        const stored = localStorage.getItem('vr_ambient_mode');
        if (stored && ['off', 'aura', 'bleed', 'env', 'emotion'].includes(stored)) {
            return stored as AmbientMode;
        }
        return 'off';
    } catch {
        return 'off';
    }
}

function getPersistedAmbientIntensity(): number {
    try {
        const stored = localStorage.getItem('vr_ambient_intensity');
        const val = stored ? parseInt(stored, 10) : 60;
        return Math.max(0, Math.min(100, isNaN(val) ? 60 : val));
    } catch {
        return 60;
    }
}

function getPersistedAmbientDiffusion(): AmbientDiffusion {
    try {
        const stored = localStorage.getItem('vr_ambient_diffusion');
        return stored === 'spread' ? 'spread' : 'focused';
    } catch {
        return 'focused';
    }
}

export const useReaderStore = create<ReaderState>((set, get) => ({
    // --- Initial Library State ---
    libraryItems: [],
    heroItem: null,
    currentlyReadingItems: [],
    searchQuery: '',

    // --- Initial Reader State ---
    isReading: false,
    currentVolume: null,
    pages: [],
    currentPage: 0,
    totalPages: 0,
    isLoading: false,
    loadError: null,

    // --- Persisted Preferences ---
    readingDirection: getPersistedDirection(),
    ambientMode: getPersistedAmbientMode(),
    ambientIntensity: getPersistedAmbientIntensity(),
    ambientDiffusion: getPersistedAmbientDiffusion(),

    // --- Library Actions ---
    setLibraryItems: (items) => set({ libraryItems: items }),

    setHeroItem: (item) => set({ heroItem: item }),
    
    setCurrentlyReadingItems: (items) => set({ currentlyReadingItems: items }),

    setSearchQuery: (query) => set({ searchQuery: query }),

    updateItemCover: (id, blob) => {
        const { libraryItems } = get();
        const idx = libraryItems.findIndex(item => item.id === id);
        if (idx === -1) return;

        const next = [...libraryItems];
        next[idx] = { ...next[idx], coverBlob: blob };
        set({ libraryItems: next });
    },

    // --- Reader Actions ---
    prepareVolume: (item) => {
        set({
            isReading: true,
            currentVolume: item,
            pages: [],
            currentPage: 0,
            totalPages: 0,
            isLoading: true,
            loadError: null,
        });
    },

    openVolume: (item, totalPages) => {
        const pages: PageData[] = Array.from({ length: totalPages }, (_, i) => ({
            id: `${item.id}-page-${i}`,
            index: i,
            bitmap: null,
            isSpread: false,
        }));

        set({
            isReading: true,
            currentVolume: item,
            pages,
            totalPages,
            currentPage: 0,
            isLoading: false,
            loadError: null,
        });
    },

    closeReader: () => {
        const { pages } = get();
        for (const page of pages) {
            if (page.bitmap) {
                try { page.bitmap.close(); } catch { /* already closed */ }
            }
        }

        set({
            isReading: false,
            currentVolume: null,
            pages: [],
            currentPage: 0,
            totalPages: 0,
            loadError: null,
        });
    },

    setCurrentPage: (page) => set({ currentPage: page }),
    setLoading: (loading) => set({ isLoading: loading }),
    setLoadError: (error) => set({ loadError: error, isLoading: error ? false : get().isLoading }),

    setPageBitmap: (index, bitmap) => {
        const { pages } = get();
        if (index < 0 || index >= pages.length) return;

        const next = [...pages];
        const prev = next[index];
        if (prev.bitmap && prev.bitmap !== bitmap) {
            try { prev.bitmap.close(); } catch { /* already closed */ }
        }
        next[index] = bitmap
            ? { ...next[index], bitmap, width: bitmap.width, height: bitmap.height }
            : { ...next[index], bitmap: null, width: undefined, height: undefined };
        set({ pages: next });
    },

    clearPages: () => {
        const { pages } = get();
        for (const page of pages) {
            if (page.bitmap) {
                try { page.bitmap.close(); } catch { /* already closed */ }
            }
        }
        set({ pages: [] });
    },

    // --- Preference Actions ---
    toggleDirection: () => {
        const next = get().readingDirection === 'rtl' ? 'ltr' : 'rtl';
        localStorage.setItem('vr_reading_direction', next);
        set({ readingDirection: next });
    },

    setAmbientMode: (mode) => {
        localStorage.setItem('vr_ambient_mode', mode);
        set({ ambientMode: mode });
    },

    setAmbientIntensity: (value) => {
        const clamped = Math.max(0, Math.min(100, value));
        localStorage.setItem('vr_ambient_intensity', String(clamped));
        set({ ambientIntensity: clamped });
    },

    setAmbientDiffusion: (value) => {
        localStorage.setItem('vr_ambient_diffusion', value);
        set({ ambientDiffusion: value });
    },
}));
