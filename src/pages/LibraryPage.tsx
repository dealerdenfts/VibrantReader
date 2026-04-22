import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '../components/layout/MainLayout';
import type { LibraryItem } from '../types/models';
import { useReaderStore } from '../store/useReaderStore';
import { DraggableElement } from '../components/layout/DraggableElement';
import { ArrowUpDown } from 'lucide-react';
import { useLayoutStore } from '../store/useLayoutStore';

type SortOption = 'title-asc' | 'title-desc' | 'volume-asc' | 'volume-desc' | 'series-asc' | 'author-asc' | 'year-desc' | 'year-asc' | 'added-desc' | 'added-asc';

const SORT_LABELS: Record<SortOption, string> = {
    'title-asc': 'Titre A → Z',
    'title-desc': 'Titre Z → A',
    'volume-asc': 'Volume / Chapitre ↑',
    'volume-desc': 'Volume / Chapitre ↓',
    'series-asc': 'Série A → Z',
    'author-asc': 'Auteur A → Z',
    'year-desc': 'Parution ↓ (récent)',
    'year-asc': 'Parution ↑ (ancien)',
    'added-desc': 'Récents d\'abord',
    'added-asc': 'Anciens d\'abord',
};

function numericSortKey(item: LibraryItem): number {
    if (item.volumeNumber != null) return item.volumeNumber;
    if (item.chapterNumber != null) return item.chapterNumber;
    return Infinity;
}

function sortItems(items: LibraryItem[], sort: SortOption): LibraryItem[] {
    const sorted = [...items];
    switch (sort) {
        case 'title-asc': return sorted.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base', numeric: true }));
        case 'title-desc': return sorted.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'fr', { sensitivity: 'base', numeric: true }));
        case 'volume-asc': return sorted.sort((a, b) => { const cmp = (a.seriesId || '').localeCompare(b.seriesId || '', 'fr', { sensitivity: 'base' }); if (cmp !== 0) return cmp; return numericSortKey(a) - numericSortKey(b); });
        case 'volume-desc': return sorted.sort((a, b) => { const cmp = (a.seriesId || '').localeCompare(b.seriesId || '', 'fr', { sensitivity: 'base' }); if (cmp !== 0) return cmp; return numericSortKey(b) - numericSortKey(a); });
        case 'series-asc': return sorted.sort((a, b) => { const cmp = (a.seriesId || '').localeCompare(b.seriesId || '', 'fr', { sensitivity: 'base' }); if (cmp !== 0) return cmp; return numericSortKey(a) - numericSortKey(b); });
        case 'author-asc': return sorted.sort((a, b) => { const aAuthor = a.author || 'zzz'; const bAuthor = b.author || 'zzz'; const cmp = aAuthor.localeCompare(bAuthor, 'fr', { sensitivity: 'base' }); if (cmp !== 0) return cmp; return (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base', numeric: true }); });
        case 'year-desc': return sorted.sort((a, b) => { const aYear = a.year ?? 0; const bYear = b.year ?? 0; if (aYear !== bYear) return bYear - aYear; return numericSortKey(b) - numericSortKey(a); });
        case 'year-asc': return sorted.sort((a, b) => { const aYear = a.year ?? 9999; const bYear = b.year ?? 9999; if (aYear !== bYear) return aYear - bYear; return numericSortKey(a) - numericSortKey(b); });
        case 'added-desc': return sorted.sort((a, b) => (b.sortOrder ?? 0) - (a.sortOrder ?? 0));
        case 'added-asc': return sorted.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        default: return sorted;
    }
}

export const LibraryPage: React.FC = () => {
    const navigate = useNavigate();
    const libraryItems = useReaderStore((s) => s.libraryItems);
    const searchQuery = useReaderStore((s) => s.searchQuery);
    const setSearchQuery = useReaderStore((s) => s.setSearchQuery);
    
    const [sortOption, setSortOption] = useState<SortOption>(() => {
        try { return (localStorage.getItem('vr_sort') as SortOption) || 'added-asc'; }
        catch { return 'added-asc'; }
    });
    const [showSortMenu, setShowSortMenu] = useState(false);
    const sortMenuRef = useRef<HTMLDivElement>(null);

    const sortedItems = useMemo(() => sortItems(libraryItems, sortOption), [libraryItems, sortOption]);

    const filteredItems = useMemo(() => {
        if (!searchQuery.trim()) return sortedItems;
        const q = searchQuery.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return sortedItems.filter((item) => {
            const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            if (normalize(item.title || '').includes(q)) return true;
            if (normalize(item.seriesId || '').includes(q)) return true;
            if (item.author && normalize(item.author).includes(q)) return true;
            if (item.year && String(item.year).includes(searchQuery.trim())) return true;
            return false;
        });
    }, [sortedItems, searchQuery]);

    const handleSortChange = (opt: SortOption) => {
        setSortOption(opt);
        localStorage.setItem('vr_sort', opt);
        setShowSortMenu(false);
    };

    useEffect(() => {
        if (!showSortMenu) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
                setShowSortMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showSortMenu]);

    const handleItemClick = (item: LibraryItem) => {
        useReaderStore.getState().openVolume(item, 0);
        navigate('/reader');
    };

    const positions = useLayoutStore(s => s.positions);
    const dynamicAssets = Object.keys(positions).filter(id => id.startsWith('lib-asset-') && id.includes('_copy_'));

    return (
        <MainLayout>
            {/* Search Bar Area */}
            <DraggableElement id="lib-search-bar" className="z-20">
                <div className="flex items-center justify-center w-full h-full">
                    <div
                        className="w-[100%] h-[100%] bg-contain bg-center bg-no-repeat relative flex items-center justify-center pl-[54px]"
                        style={{ backgroundImage: "url('./assets/ui/scroll-search.png')", filter: 'drop-shadow(0 10px 15px rgba(0,0,0,0.5))' }}
                    >
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Recherche dans la bibliothèque..."
                            className="w-[70%] bg-transparent border-none outline-none text-[#3b2a1a] placeholder-[#8c7a6b] font-bold text-[20.4px] md:text-[25.5px] text-center"
                        />
                    </div>
                </div>
            </DraggableElement>

            {/* Sort Button Area */}
            <DraggableElement id="lib-sort-button-v2" keepAspect={true} className="z-[25] pointer-events-auto">
                <div className="relative w-full h-full" ref={sortMenuRef}>
                    <button
                        onClick={() => setShowSortMenu(!showSortMenu)}
                        className="w-full h-full relative group transition-transform hover:scale-105 active:scale-95"
                    >
                        <img src="./assets/ui/sort-button.png" className="w-full h-full object-contain pointer-events-none" />
                        <div className="absolute inset-0 flex items-center justify-center text-[#3b2a1a] font-bold text-sm sm:text-base md:text-lg px-4">
                            <div className="flex items-center gap-2 -translate-x-[25px]">
                                <ArrowUpDown className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={3} />
                                <span className="truncate">{SORT_LABELS[sortOption]}</span>
                            </div>
                        </div>
                    </button>
                    {showSortMenu && (
                        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-48 bg-[#2a1b38] border-2 border-[#1a1025] p-1 shadow-2xl">
                            {(Object.entries(SORT_LABELS) as [SortOption, string][]).map(([key, label]) => (
                                <button
                                    key={key}
                                    onClick={() => handleSortChange(key as SortOption)}
                                    className={`w-full text-left px-3 py-2 text-xs sm:text-sm font-bold hover:bg-[#5c4575] text-[#e8dcc4] ${sortOption === key ? 'bg-[#5c4575]' : ''}`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </DraggableElement>

            {/* Main Library Grid Area */}
            <DraggableElement id="lib-library-grid" className="z-20">
                <div 
                    className="w-full h-full flex flex-col relative bg-black/40 border-[4px] border-[#3b2a1a] rounded-xl pt-6 pb-6 px-6 sm:px-8 shadow-[8px_8px_0_rgba(0,0,0,0.8)] backdrop-blur-sm"
                >
                    <div className="flex justify-between items-end mb-6 border-b-2 border-[#3b2a1a] pb-2">
                        <h2 className="text-2xl sm:text-3xl font-bold text-[#e8dcc4] tracking-widest" style={{ textShadow: '2px 2px 0 #000' }}>Votre Collection</h2>
                        <span className="text-sm sm:text-base text-[#d4c3a3] font-bold" style={{ textShadow: '1px 1px 0 #000' }}>
                            {searchQuery.trim() ? `${filteredItems.length} résultats pour "${searchQuery}"` : `${filteredItems.length} ouvrages`}
                        </span>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scroll pr-2 relative w-full h-full">
                        {filteredItems.length === 0 ? (
                            <div className="flex items-center justify-center h-full">
                                <p className="text-[#e8dcc4] font-bold text-xl bg-black/50 px-6 py-3 rounded-xl border border-[#3b2a1a]">
                                    Aucun ouvrage trouvé...
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-8 gap-x-4 gap-y-8 place-items-center">
                                {filteredItems.map((item) => {
                                    const coverUrl = item.coverBlob ? URL.createObjectURL(item.coverBlob) : undefined;
                                    return (
                                        <div key={item.id} className="relative w-full aspect-[2/3] flex flex-col justify-end">
                                            {/* Shelf graphic behind the book */}
                                            <div 
                                                className="absolute -bottom-3 -left-4 -right-4 h-6 bg-cover bg-center z-0 border-y-2 border-[#1a1025]"
                                                style={{ backgroundImage: "url('./assets/ui/wood-panel.png')", boxShadow: '0 8px 8px -4px rgba(0,0,0,0.8)' }}
                                            />

                                            {/* Book Item */}
                                            <div
                                                onClick={() => handleItemClick(item)}
                                                className="w-full h-full bg-zinc-900 border-[2px] border-[#3b2a1a] cursor-pointer hover:-translate-y-4 transition-transform shadow-[4px_4px_0_rgba(0,0,0,0.8)] flex flex-col relative group overflow-visible z-10"
                                            >
                                                {coverUrl ? (
                                                    <img src={coverUrl} className="w-full h-full object-cover" alt={item.title} />
                                                ) : (
                                                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-gradient-to-br from-[#2a1b38] to-[#1a1025]">
                                                        <span className="text-xs font-bold text-[#e8dcc4]">{item.title}</span>
                                                        {item.volumeNumber && <span className="text-[10px] text-[#a89c84] font-bold mt-1">Vol. {item.volumeNumber}</span>}
                                                    </div>
                                                )}

                                                {/* Volume Badge */}
                                                {(item.volumeNumber != null || item.chapterNumber != null) && (
                                                    <div className="absolute top-0 right-0 bg-[#3b2a1a] text-[#e8dcc4] text-[10px] font-bold px-1.5 py-0.5 border-b-[2px] border-l-[2px] border-[#1a1025] z-10 shadow-[-2px_2px_0_rgba(0,0,0,0.5)]">
                                                        {item.volumeNumber != null ? `Vol. ${item.volumeNumber}` : `Ch. ${item.chapterNumber}`}
                                                    </div>
                                                )}
                                                
                                                {/* Tooltip on hover */}
                                                <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity bottom-full left-1/2 -translate-x-1/2 mb-2 bg-[#2a1b38] border-[2px] border-[#1a1025] text-[#e8dcc4] text-[10px] px-2 py-1 whitespace-nowrap z-50 shadow-xl pointer-events-none rounded">
                                                    {item.title}
                                                    <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[4px] border-l-transparent border-r-transparent border-t-[#1a1025]"></div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </DraggableElement>
            
            {/* Render Duplicated Assets for Library (if any) */}
            {dynamicAssets.map(id => {
                const baseIdMatch = id.match(/^(lib-asset-[a-zA-Z0-9-]+)_copy_\d+$/);
                if (!baseIdMatch) return null;
                const srcId = baseIdMatch[1].replace('lib-asset-', '');
                const fileName = srcId === 'books-and-scrolls' ? 'books and scrolls' : srcId;

                let zIndex = "z-10";
                if (srcId.includes('banderolle')) zIndex = "z-[5]";
                if (srcId.includes('wood-panel')) zIndex = "z-[6]";

                return (
                    <DraggableElement key={id} id={id} keepAspect={true} className={zIndex}>
                        <img src={`./assets/ui/${fileName}.png`} className="w-full h-full object-contain pointer-events-none" onError={() => console.error("Asset not found:", `./assets/ui/${fileName}.png`)} />
                    </DraggableElement>
                );
            })}
        </MainLayout>
    );
};
