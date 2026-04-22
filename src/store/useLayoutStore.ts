import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface ElementPosition {
    top: number;
    left: number;
    width: number;
    height: number;
    hidden?: boolean;
}

interface LayoutState {
    isEditMode: boolean;
    setEditMode: (mode: boolean) => void;
    positions: Record<string, ElementPosition>;
    updatePosition: (id: string, pos: Partial<ElementPosition>) => void;
    duplicateAsset: (id: string) => void;
    removeAsset: (id: string) => void;
}

export const defaultPositions: Record<string, ElementPosition> = {
    "banner-home": {
        "top": 7.876743959225232,
        "left": 3.996875000000003,
        "width": 7.140625,
        "height": 10
    },
    "banner-library": {
        "top": 24.88660185678035,
        "left": 4.231249999999999,
        "width": 7.0625,
        "height": 10
    },
    "banner-bookmarks": {
        "top": 40.258861387939874,
        "left": 4.5046875,
        "width": 6.984375,
        "height": 10
    },
    "banner-folder": {
        "top": 57.423626850468864,
        "left": 4.1140625,
        "width": 7.4140625,
        "height": 10
    },
    "banner-help": {
        "top": 86.8255750012551,
        "left": 92.4734375,
        "width": 6.6328125,
        "height": 10
    },
    "search-bar": {
        "top": 9.889660451637596,
        "left": 2.9609375,
        "width": 40.703125,
        "height": 11.609710755098693
    },
    "currently-reading": {
        "top": 23.959364422550838,
        "left": 12.859375,
        "width": 42,
        "height": 38
    },
    "library-area": {
        "top": 91.51643064136913,
        "left": 24.1171875,
        "width": 39.4765625,
        "height": 67.27300563180054
    },
    "asset-wood-panel": {
        "top": 30.444529498605718,
        "left": 60.390625,
        "width": 15,
        "height": 15,
        "hidden": true
    },
    "asset-scroll-closed": {
        "top": 35.133686915632346,
        "left": 68.671875,
        "width": 3.0078125,
        "height": 10,
        "hidden": true
    },
    "asset-books": {
        "top": 71.10722292088141,
        "left": 58.984375,
        "width": 12.03125,
        "height": 10,
        "hidden": true
    },
    "asset-books-and-scrolls": {
        "top": 59.76926021105582,
        "left": 58.6328125,
        "width": 13.828125,
        "height": 10,
        "hidden": true
    },
    "asset-banderolle-rouge": {
        "top": 19.316529061184315,
        "left": 59.0625,
        "width": 12.8125,
        "height": 10,
        "hidden": true
    },
    "asset-banderolle-bleue": {
        "top": 19.246541637049592,
        "left": 72.109375,
        "width": 13.75,
        "height": 10,
        "hidden": true
    },
    "asset-sort-button": {
        "top": 13.087648313193723,
        "left": 89.2578125,
        "width": 10.4296875,
        "height": 10
    },
    "asset-shelf-label": {
        "top": 12.94767346492427,
        "left": 78.90625,
        "width": 10,
        "height": 5
    },
    "asset-scroll-closed_copy_1": {
        "top": 35.45398873639893,
        "left": 82.3515625,
        "width": 3.0078125,
        "height": 10
    },
    "asset-scroll-closed_copy_2": {
        "top": 35.49434086062661,
        "left": 96.0703125,
        "width": 3.0078125,
        "height": 10
    },
    "asset-wood-panel_copy_1": {
        "top": 30.414894198698672,
        "left": 73.6796875,
        "width": 15,
        "height": 15
    },
    "asset-wood-panel_copy_2": {
        "top": 30.385258898791626,
        "left": 87.515625,
        "width": 15,
        "height": 15
    },
    "asset-books-and-scrolls_copy_1": {
        "top": 69.81781398654928,
        "left": 72.2734375,
        "width": 13.7109375,
        "height": 10
    },
    "asset-books_copy_1": {
        "top": 61.4193230903822,
        "left": 72.7421875,
        "width": 12.03125,
        "height": 10
    },
    "asset-books_copy_2": {
        "top": 71.2579145934715,
        "left": 86.6171875,
        "width": 11.6796875,
        "height": 10
    },
    "asset-books-and-scrolls_copy_2": {
        "top": 59.73962491114878,
        "left": 86.21875,
        "width": 13.828125,
        "height": 10
    },
    "asset-scroll-closed_copy_3": {
        "top": 47.49182568757176,
        "left": 68.640625,
        "width": 3.0078125,
        "height": 10
    },
    "asset-scroll-closed_copy_4": {
        "top": 47.67215266006889,
        "left": 82.2421875,
        "width": 3.0078125,
        "height": 10
    },
    "asset-scroll-closed_copy_5": {
        "top": 48.13242932910492,
        "left": 96.0390625,
        "width": 3.0078125,
        "height": 10
    },
    "asset-banderolle-rouge_copy_1": {
        "top": 19.42686860954672,
        "left": 86.3359375,
        "width": 12.8125,
        "height": 10
    },
    "lib-search-bar": {
        "top": 3.105916727538349,
        "left": 3.5546875000000004,
        "width": 40,
        "height": 11
    },
    "lib-sort-button-v2": {
        "top": 8.730460189919649,
        "left": 86.5546875,
        "width": 16,
        "height": 11
    },
    "lib-library-grid": {
        "top": 25,
        "left": 10,
        "width": 80,
        "height": 70
    }
};

export const useLayoutStore = create<LayoutState>()(
    persist(
        (set) => ({
            isEditMode: false,
            setEditMode: (mode) => set({ isEditMode: mode }),
            positions: defaultPositions,
            updatePosition: (id, pos) => set((state) => ({
                positions: {
                    ...state.positions,
                    [id]: { ...state.positions[id], ...pos }
                }
            })),
            duplicateAsset: (id) => set((state) => {
                const original = state.positions[id];
                if (!original) return state;

                // Extract base name to handle multiple duplications
                const baseIdMatch = id.match(/^([a-zA-Z0-9-]+)(?:_copy_\d+)?$/);
                const baseId = baseIdMatch ? baseIdMatch[1] : id;

                // Find next available copy number
                let copyNum = 1;
                let newId = `${baseId}_copy_${copyNum}`;
                while (state.positions[newId]) {
                    copyNum++;
                    newId = `${baseId}_copy_${copyNum}`;
                }

                return {
                    positions: {
                        ...state.positions,
                        [newId]: {
                            ...original,
                            top: original.top + 2, // Offset slightly
                            left: original.left + 2
                        }
                    }
                };
            }),
            removeAsset: (id) => set((state) => {
                const newPositions = { ...state.positions };
                if (id.includes('_copy_')) {
                    delete newPositions[id];
                } else {
                    newPositions[id] = { ...(newPositions[id] || defaultPositions[id]), hidden: true };
                }
                return { positions: newPositions };
            }),
        }),
        {
            name: 'vr-layout-storage',
        }
    )
);