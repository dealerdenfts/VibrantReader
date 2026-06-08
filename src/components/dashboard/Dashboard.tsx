import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '../layout/MainLayout';
import { CurrentlyReadingCarousel } from './CurrentlyReadingCarousel';
import type { LibraryItem } from '../../types/models';
import { useReaderStore } from '../../store/useReaderStore';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { DraggableElement } from '../layout/DraggableElement';
import { useLayoutStore } from '../../store/useLayoutStore';

export const Dashboard: React.FC = () => {
    const navigate = useNavigate();
    const currentlyReadingItems = useReaderStore((s) => s.currentlyReadingItems);
    const searchQuery = useReaderStore((s) => s.searchQuery);
    const [showOnboarding, setShowOnboarding] = useState(false);
    const [needsPermission, setNeedsPermission] = useState(false);
    const [isInitialized, setIsInitialized] = useState(false);
    const initRef = useRef(false);

    // Bootstrap
    useEffect(() => {
        if (initRef.current) return;
        initRef.current = true;

        const bootstrap = async () => {
            try {
                const { dbService } = await import('../../services/db/WorkerDatabase');
                const { fileService } = await import('../../services/FileService');

                try { await dbService.init(); } catch (dbErr) {
                    console.warn('[Dashboard] SQLite init failed:', dbErr);
                }

                const rootHandle = await fileService.getRootHandle(false);
                if (rootHandle === 'needs_permission') {
                    setNeedsPermission(true);
                    setIsInitialized(true);
                    return;
                } else if (!rootHandle) {
                    setShowOnboarding(true);
                    setIsInitialized(true);
                    return;
                }

                try {
                    const { LibraryService } = await import('../../services/LibraryService');
                    const [items, currentlyReading] = await Promise.all([
                        LibraryService.loadLibraryFromDB(),
                        LibraryService.loadCurrentlyReading()
                    ]);

                    if (items.length > 0) {
                        useReaderStore.getState().setLibraryItems(items);
                        useReaderStore.getState().setCurrentlyReadingItems(currentlyReading);

                        // Set hero item to the most recently read item, or a random one
                        if (currentlyReading.length > 0) {
                            useReaderStore.getState().setHeroItem(currentlyReading[0]);
                        } else {
                            useReaderStore.getState().setHeroItem(items[Math.floor(Math.random() * items.length)]);
                        }

                        setIsInitialized(true);
                        return;
                    }
                } catch {
                    console.warn('[Dashboard] Could not load from DB');
                }

                if (useReaderStore.getState().libraryItems.length > 0) {
                    setIsInitialized(true);
                    return;
                }

                setShowOnboarding(true);
                setIsInitialized(true);
            } catch (error) {
                console.error('[Dashboard] Bootstrap failed:', error);
                if (useReaderStore.getState().libraryItems.length > 0) {
                    setIsInitialized(true);
                } else {
                    setShowOnboarding(true);
                    setIsInitialized(true);
                }
            }
        };

        bootstrap();
    }, []);

    const handleItemClick = (item: LibraryItem) => {
        useReaderStore.getState().prepareVolume(item);
        navigate('/reader');
    };

    const handleOnboardingComplete = () => setShowOnboarding(false);

    const positions = useLayoutStore(s => s.positions);

    // Filter dynamic duplicated assets
    const dynamicAssets = Object.keys(positions).filter(id => id.startsWith('asset-') && id.includes('_copy_'));

    const handleResumeSession = async () => {
        try {
            const { fileService } = await import('../../services/FileService');
            const handle = await fileService.getRootHandle(true);
            if (handle && handle !== 'needs_permission') {
                setNeedsPermission(false);
                // Reload DB data
                const { LibraryService } = await import('../../services/LibraryService');
                const [items, currentlyReading] = await Promise.all([
                    LibraryService.loadLibraryFromDB(),
                    LibraryService.loadCurrentlyReading()
                ]);

                if (items.length > 0) {
                    useReaderStore.getState().setLibraryItems(items);
                    useReaderStore.getState().setCurrentlyReadingItems(currentlyReading);
                    if (currentlyReading.length > 0) {
                        useReaderStore.getState().setHeroItem(currentlyReading[0]);
                    } else {
                        useReaderStore.getState().setHeroItem(items[Math.floor(Math.random() * items.length)]);
                    }
                } else {
                    setShowOnboarding(true);
                }
            } else {
                setShowOnboarding(true);
            }
        } catch (e) {
            setShowOnboarding(true);
        }
    };

    if (!isInitialized) {
        return (
            <div className="min-h-screen bg-black flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#646cff] to-purple-600 flex items-center justify-center shadow-xl animate-pulse">
                        <span className="text-white font-black text-2xl">VR</span>
                    </div>
                    <p className="text-zinc-500 text-sm font-medium">Chargement de la bibliothèque...</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <OnboardingModal isOpen={showOnboarding} onComplete={handleOnboardingComplete} />
            <MainLayout>
                {/* Back Layer: Banners to hold dates */}
                <DraggableElement id="asset-banderolle-bleue" keepAspect={true} className="z-[5]">
                    <img src="./assets/ui/banderolle-bleue.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                <DraggableElement id="asset-banderolle-rouge" keepAspect={true} className="z-[5]">
                    <img src="./assets/ui/banderolle-rouge.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                {/* Middle Layer: Wood panels & Shelving */}
                <DraggableElement id="asset-wood-panel" keepAspect={true} className="z-[6]">
                    <img src="./assets/ui/wood-panel.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                {/* Front Layer: Books, Scrolls */}
                <DraggableElement id="asset-books-and-scrolls" keepAspect={true} className="z-10">
                    <img src="./assets/ui/books and scrolls.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                <DraggableElement id="asset-books" keepAspect={true} className="z-10">
                    <img src="./assets/ui/books.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                <DraggableElement id="asset-scroll-closed" keepAspect={true} className="z-10">
                    <img src="./assets/ui/scroll-closed.png" className="w-full h-full object-contain pointer-events-none" />
                </DraggableElement>

                {/* Render Duplicated Assets */}
                {dynamicAssets.map(id => {
                    // Extract original asset name to get the correct image source
                    const baseIdMatch = id.match(/^(asset-[a-zA-Z0-9-]+)_copy_\d+$/);
                    if (!baseIdMatch) return null;
                    const srcId = baseIdMatch[1].replace('asset-', '');

                    // Specific fix for "books and scrolls" which requires a space in the URL but uses dashes for the ID
                    const fileName = srcId === 'books-and-scrolls' ? 'books and scrolls' : srcId;

                    // Keep banderolles behind the content
                    let zIndex = "z-10";
                    if (srcId.includes('banderolle')) zIndex = "z-[5]";
                    if (srcId.includes('wood-panel')) zIndex = "z-[6]";

    if (needsPermission && !showOnboarding) {
        return (
            <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-6">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-[0_0_30px_rgba(100,108,255,0.3)]">
                    <span className="text-white font-black text-3xl">VR</span>
                </div>
                <h1 className="text-3xl font-bold text-white tracking-wide">Reprendre la session</h1>
                <p className="text-zinc-400 max-w-md text-center">
                    Pour des raisons de sécurité, veuillez autoriser à nouveau l'accès à votre dossier de mangas pour continuer votre lecture.
                </p>
                <button
                    onClick={handleResumeSession}
                    className="mt-4 px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-2xl transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-500/30"
                >
                    Autoriser l'accès et reprendre
                </button>
            </div>
        );
    }

    return (
                        <DraggableElement key={id} id={id} keepAspect={true} className={zIndex}>
                            <img src={`./assets/ui/${fileName}.png`} className="w-full h-full object-contain pointer-events-none" onError={() => console.error("Asset not found:", `./assets/ui/${fileName}.png`)} />
                        </DraggableElement>
                    );
                })}

                {/* Search Bar Area */}
                <DraggableElement id="search-bar" className="z-20">
                    <div className="flex items-center justify-center w-full h-full">
                        <div
                            className="w-[100%] h-[100%] bg-contain bg-center bg-no-repeat relative flex items-center justify-center pl-[54px]"
                            style={{ backgroundImage: "url('./assets/ui/scroll-search.png')", filter: 'drop-shadow(0 10px 15px rgba(0,0,0,0.5))' }}
                        >
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => useReaderStore.getState().setSearchQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        navigate('/library');
                                    }
                                }}
                                placeholder="Recherche dans la bibliothèque..."
                                className="w-[70%] bg-transparent border-none outline-none text-[#3b2a1a] placeholder-[#8c7a6b] font-bold text-[20.4px] md:text-[25.5px] text-center"
                            />
                        </div>
                    </div>
                </DraggableElement>

                {/* Desk Area - Currently Reading */}
                <DraggableElement id="currently-reading" className="z-20">
                    <div className="w-full h-full flex flex-col justify-end">
                        <div className="flex items-center gap-3 mb-2 ml-4">
                            <div className="w-3 h-3 bg-[#a23b3b] border-2 border-[#3b2a1a]"></div>
                            <h2 className="text-3xl font-bold text-white tracking-widest" style={{ textShadow: '2px 2px 0 #000' }}>Reprendre la lecture</h2>
                        </div>
                        <div className="flex-1 min-h-0 w-full">
                            {currentlyReadingItems && currentlyReadingItems.length > 0 ? (
                                <CurrentlyReadingCarousel
                                    items={currentlyReadingItems}
                                    onItemClick={handleItemClick}
                                />
                            ) : (
                                <div className="flex items-center justify-center h-full bg-black/40 rounded-xl border border-[#3b2a1a]/50 mx-4">
                                    <p className="text-[#e8dcc4] font-bold text-xl">Aucune lecture en cours...</p>
                                </div>
                            )}
                        </div>
                    </div>
                </DraggableElement>
            </MainLayout>
        </>
    );
};
