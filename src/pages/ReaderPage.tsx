import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReaderStore } from '../store/useReaderStore';
import { dbService } from '../services/db/WorkerDatabase';
import { orchestrator } from '../services/WorkerOrchestrator';
import { CharacterPanel } from '../components/reader/CharacterPanel';
import { AmbientRenderer } from '../components/reader/AmbientRenderer';
import { AmbientModePanel } from '../components/reader/AmbientModePanel';
import { PageBitmapView } from '../components/reader/PageBitmapView';
import { ReaderCanvas, type ReaderCanvasHandle } from '../components/canvas/ReaderCanvas';
import { MusicMiniPlayer } from '../components/music/MusicMiniPlayer';
import { AnalysisConfirmDialog } from '../components/music/AnalysisConfirmDialog';
import { useMusicStore } from '../store/useMusicStore';
import * as MusicDirector from '../services/music/MusicDirectorEngine';
import * as PlayerController from '../services/music/YouTubePlayerController';
import { buildMusicPageInputs, revokeAllPageObjectUrls } from '../utils/pageBitmap';
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize2, X, BookOpen, Sun, Users, Music } from 'lucide-react';

export const ReaderPage: React.FC = () => {
    const navigate = useNavigate();
    const currentVolume = useReaderStore((s) => s.currentVolume);
    const isReading = useReaderStore((s) => s.isReading);
    const pages = useReaderStore((s) => s.pages);
    const currentPage = useReaderStore((s) => s.currentPage);
    const setCurrentPage = useReaderStore((s) => s.setCurrentPage);
    const isLoading = useReaderStore((s) => s.isLoading);
    const loadError = useReaderStore((s) => s.loadError);
    const { readingDirection, ambientMode, ambientIntensity, ambientDiffusion } = useReaderStore();
    const toggleDirection = useReaderStore((s) => s.toggleDirection);

    const [showUI, setShowUI] = useState(true);
    const [toast, setToast] = useState<string | null>(null);
    const [showAmbientPanel, setShowAmbientPanel] = useState(false);
    const [showCharacters, setShowCharacters] = useState(false);
    const [showMusicConfirm, setShowMusicConfirm] = useState(false);
    const [isResettingMusic, setIsResettingMusic] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const musicPlayerState = useMusicStore((s) => s.playerState);
    const showMiniPlayer = useMusicStore((s) => s.showMiniPlayer);
    const musicProfile = useMusicStore((s) => s.profile);

    const [showResumePopup, setShowResumePopup] = useState(false);
    const [resumePage, setResumePage] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const canvasRef = useRef<ReaderCanvasHandle>(null);
    const isInitialLoad = useRef(true);
    const loadStartedRef = useRef<string | null>(null);

    const isWebtoon = currentVolume?.type === 'webtoon';
    const canvasDirection = readingDirection === 'rtl' ? 'RTL' : 'LTR';

    // Redirect if not reading
    useEffect(() => {
        if (!isReading || !currentVolume) navigate('/', { replace: true });
    }, [isReading, currentVolume, navigate]);

    // Load archive via WorkerOrchestrator
    useEffect(() => {
        if (!currentVolume) return;
        if (pages.length > 0) return;
        if (loadStartedRef.current === currentVolume.id) return;

        loadStartedRef.current = currentVolume.id;
        let cancelled = false;

        const loadArchive = async () => {
            try {
                const pageCount = await orchestrator.openArchive(currentVolume);
                if (cancelled) return;

                if (currentVolume.progressPage && currentVolume.progressPage > 0 && currentVolume.progressPage < pageCount) {
                    setResumePage(currentVolume.progressPage);
                    setShowResumePopup(true);
                }
            } catch (err: unknown) {
                if (!cancelled) {
                    const message = err instanceof Error ? err.message : 'Failed to load archive';
                    useReaderStore.getState().setLoadError(message);
                }
            }
        };

        loadArchive();

        return () => {
            cancelled = true;
        };
    }, [currentVolume, pages.length]);

    // Cleanup worker + object URLs on unmount
    useEffect(() => {
        return () => {
            orchestrator.dispose();
            revokeAllPageObjectUrls();
            MusicDirector.stop();
        };
    }, []);

    // Prefetch pages around current page (paginated mode)
    useEffect(() => {
        if (pages.length === 0 || isWebtoon) return;
        orchestrator.prefetchRange(currentPage - 2, currentPage + 4);
    }, [currentPage, pages.length, isWebtoon]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Save progress to DB on page turn
    useEffect(() => {
        if (!currentVolume || pages.length === 0 || isLoading) return;

        if (isInitialLoad.current) {
            isInitialLoad.current = false;
            dbService.updateProgress(currentVolume.id, currentVolume.progressPage || 0, pages.length).catch((err) => {
                console.warn('[ReaderPage] Failed to init progress:', err);
            });
            return;
        }

        dbService.updateProgress(currentVolume.id, currentPage, pages.length).catch((err) => {
            console.warn('[ReaderPage] Failed to save progress:', err);
        });
    }, [currentPage, currentVolume, pages.length, isLoading]);

    const showToast = useCallback((message: string) => {
        setToast(message);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 1500);
    }, []);

    const resetHideTimer = useCallback(() => {
        setShowUI(true);
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        hideTimerRef.current = setTimeout(() => setShowUI(false), 3000);
    }, []);

    useEffect(() => {
        resetHideTimer();
        return () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current); };
    }, [resetHideTimer]);

    const handleClose = useCallback(() => {
        MusicDirector.stop();
        orchestrator.dispose();
        revokeAllPageObjectUrls();
        useReaderStore.getState().closeReader();
        loadStartedRef.current = null;
        navigate('/');
    }, [navigate]);

    const goToPrevPage = useCallback(() => {
        if (isWebtoon) {
            const idx = Math.max(0, currentPage - 1);
            canvasRef.current?.scrollToPage(idx);
            setCurrentPage(idx);
        } else {
            setCurrentPage(Math.max(0, currentPage - 1));
        }
        resetHideTimer();
    }, [currentPage, isWebtoon, resetHideTimer, setCurrentPage]);

    const goToNextPage = useCallback(() => {
        if (isWebtoon) {
            const idx = Math.min(pages.length - 1, currentPage + 1);
            canvasRef.current?.scrollToPage(idx);
            setCurrentPage(idx);
        } else {
            setCurrentPage(Math.min(pages.length - 1, currentPage + 1));
        }
        resetHideTimer();
    }, [currentPage, pages.length, isWebtoon, resetHideTimer, setCurrentPage]);

    const handleLeftZoneClick = () => {
        PlayerController.unlockPlayers();
        if (readingDirection === 'ltr') goToPrevPage();
        else goToNextPage();
    };

    const handleRightZoneClick = () => {
        PlayerController.unlockPlayers();
        if (readingDirection === 'ltr') goToNextPage();
        else goToPrevPage();
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
    };

    const handleCanvasPageVisible = useCallback((index: number) => {
        orchestrator.prefetchRange(index - 2, index + 4);
    }, []);

    const handleCanvasPageHidden = useCallback((index: number) => {
        useReaderStore.getState().setPageBitmap(index, null);
    }, []);

    const handleCanvasCurrentPageChange = useCallback((index: number) => {
        setCurrentPage(index);
    }, [setCurrentPage]);

    const handleMusicAnalysisConfirm = useCallback(async () => {
        setShowMusicConfirm(false);
        if (!currentVolume || pages.length === 0) return;

        if (isResettingMusic) {
            await MusicDirector.clearVolumeCache(currentVolume.id);
            setIsResettingMusic(false);
        }

        try {
            orchestrator.prefetchAll();
            const musicPages = await buildMusicPageInputs(
                pages,
                (i) => orchestrator.waitForPage(i),
            );
            MusicDirector.startAnalysis(musicPages, currentVolume.id, musicProfile);
        } catch (err) {
            console.error('[ReaderPage] Music analysis prep failed:', err);
            showToast('Erreur préparation analyse musicale');
        }
    }, [currentVolume, pages, musicProfile, isResettingMusic, showToast]);

    // Music Director: page change listener
    useEffect(() => {
        if (musicPlayerState.isActive && musicPlayerState.analysisStatus === 'ready') {
            MusicDirector.onPageChange(currentPage);
        }
    }, [currentPage, musicPlayerState.isActive, musicPlayerState.analysisStatus]);

    // Keyboard navigation
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            resetHideTimer();
            if (e.key === 'ArrowRight' || e.key === ' ') {
                e.preventDefault();
                if (readingDirection === 'ltr') goToNextPage();
                else goToPrevPage();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (readingDirection === 'ltr') goToPrevPage();
                else goToNextPage();
            } else if (e.key === 'Escape') {
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                else handleClose();
            } else if (e.key.toLowerCase() === 'm') {
                toggleDirection();
                showToast(useReaderStore.getState().readingDirection === 'rtl' ? '← Manga (RTL)' : '→ Comic (LTR)');
            } else if (e.key.toLowerCase() === 'l') {
                setShowAmbientPanel((prev) => !prev);
            } else if (e.key.toLowerCase() === 'c') {
                setShowCharacters((prev) => {
                    showToast(!prev ? '👤 Personnages' : '👤 Panneau fermé');
                    return !prev;
                });
            } else if (e.key.toLowerCase() === 'f') {
                toggleFullscreen();
            } else if (e.key.toLowerCase() === 's') {
                const mStore = useMusicStore.getState();
                if (mStore.playerState.analysisStatus === 'ready' || mStore.showMiniPlayer) {
                    mStore.toggleMiniPlayer();
                    showToast(mStore.showMiniPlayer ? '🎵 Music: OFF' : '🎵 Music: ON');
                } else {
                    setIsResettingMusic(false);
                    setShowMusicConfirm(true);
                }
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [readingDirection, resetHideTimer, toggleDirection, showToast, goToNextPage, goToPrevPage, handleClose]);

    if (!currentVolume || !isReading) return null;

    if (isLoading) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center z-[200]">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-accent/30 border-t-accent rounded-full animate-spin" />
                    <p className="text-zinc-400 text-sm">Chargement de l'archive...</p>
                    <p className="text-zinc-600 text-xs">{currentVolume.title}</p>
                </div>
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center z-[200]">
                <div className="max-w-md text-center p-8">
                    <p className="text-red-400 font-bold text-lg mb-4">Erreur de lecture</p>
                    <p className="text-zinc-400 text-sm mb-6">{loadError}</p>
                    <button onClick={handleClose} className="px-6 py-3 bg-zinc-800 text-white rounded-full hover:bg-zinc-700 transition-colors font-medium">
                        Retour à la bibliothèque
                    </button>
                </div>
            </div>
        );
    }

    const progressPercent = pages.length > 0 ? ((currentPage + 1) / pages.length) * 100 : 0;
    const dirLabel = readingDirection === 'rtl' ? 'RTL' : 'LTR';
    const isUIVisible = showUI && !isFullscreen;
    const currentBitmap = pages[currentPage]?.bitmap ?? null;

    return (
        <div ref={containerRef} className="fixed inset-0 bg-black z-[200] flex flex-col select-none" onMouseMove={resetHideTimer}>
            <AmbientRenderer
                mode={ambientMode}
                intensity={ambientIntensity}
                diffusion={ambientDiffusion}
                imgRef={imgRef}
                currentPage={currentPage}
                pageUrl={null}
                bitmap={currentBitmap}
            />

            {toast && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-black/80 backdrop-blur-md text-white px-6 py-3 rounded-2xl font-bold text-lg shadow-2xl border border-zinc-700/50 pointer-events-none">
                    {toast}
                </div>
            )}

            {showResumePopup && resumePage > 0 && (
                <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/50 text-white p-4 rounded-2xl shadow-2xl shadow-black/50 flex items-center gap-4 animate-in slide-in-from-bottom-8">
                    <div>
                        <p className="font-bold text-sm">Reprendre la lecture ?</p>
                        <p className="text-xs text-zinc-400">Continuer à la page {resumePage + 1}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => setShowResumePopup(false)} className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400 transition-colors">
                            <X className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => {
                                setCurrentPage(resumePage);
                                if (isWebtoon) canvasRef.current?.scrollToPage(resumePage);
                                setShowResumePopup(false);
                            }}
                            className="px-4 py-2 bg-accent hover:bg-accent/80 text-white font-bold text-sm rounded-xl transition-colors"
                        >
                            Oui
                        </button>
                    </div>
                </div>
            )}

            {/* TOP BAR */}
            <div className="absolute top-0 left-0 right-0 z-10 transition-all duration-300"
                style={{ opacity: isUIVisible ? 1 : 0, pointerEvents: isUIVisible ? 'auto' : 'none', transform: isUIVisible ? 'translateY(0)' : 'translateY(-100%)' }}>
                <div className="flex items-center justify-between p-4 bg-gradient-to-b from-black/80 to-transparent">
                    <button onClick={handleClose} className="flex items-center gap-2 text-white hover:text-accent transition-colors">
                        <ArrowLeft className="w-5 h-5" />
                        <div>
                            <p className="font-bold text-sm">{currentVolume.title}</p>
                            <p className="text-xs text-zinc-400">Page {currentPage + 1} / {pages.length}</p>
                        </div>
                    </button>
                    <div className="flex items-center gap-1">
                        <button onClick={() => { toggleDirection(); showToast(useReaderStore.getState().readingDirection === 'rtl' ? '← Manga (RTL)' : '→ Comic (LTR)'); }}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-zinc-800/80 hover:bg-zinc-700 text-white transition-all" title="Direction (M)">
                            <BookOpen className="w-4 h-4" />{dirLabel}
                        </button>
                        <div className="relative">
                            <button onClick={() => setShowAmbientPanel(!showAmbientPanel)}
                                className={`p-2 rounded-full transition-all ${ambientMode !== 'off' ? 'bg-accent/20 text-accent' : 'hover:bg-white/10 text-zinc-400'}`} title="Mode Ambiant">
                                <Sun className="w-4 h-4" />
                            </button>
                            <AmbientModePanel isOpen={showAmbientPanel} onClose={() => setShowAmbientPanel(false)} />
                        </div>
                        <button
                            onClick={() => {
                                const mStore = useMusicStore.getState();
                                if (mStore.playerState.analysisStatus === 'ready' || mStore.showMiniPlayer) {
                                    mStore.toggleMiniPlayer();
                                } else {
                                    setIsResettingMusic(false);
                                    setShowMusicConfirm(true);
                                }
                            }}
                            className={`p-2 rounded-full transition-all ${musicPlayerState.isActive ? 'bg-accent/20 text-accent' : 'hover:bg-white/10 text-zinc-400'}`}
                            title="Music Director (S)"
                        >
                            <Music className="w-4 h-4" />
                        </button>
                        <button onClick={() => setShowCharacters(!showCharacters)}
                            className={`p-2 rounded-full transition-all ${showCharacters ? 'bg-emerald-500/20 text-emerald-400' : 'hover:bg-white/10 text-zinc-400'}`} title="X-Ray Personnages (C)">
                            <Users className="w-4 h-4" />
                        </button>
                        <button onClick={toggleFullscreen} className="p-2 rounded-full hover:bg-white/10 text-white transition-colors" title="Plein écran (F)">
                            <Maximize2 className="w-4 h-4" />
                        </button>
                        <button onClick={handleClose} className="p-2 rounded-full hover:bg-white/10 text-white transition-colors">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* VIEWPORT */}
            <div className="flex-1 flex items-center justify-center relative overflow-hidden">
                {!isWebtoon && (
                    <>
                        <div className="absolute left-0 top-0 bottom-0 w-1/3 z-[5] cursor-pointer" onClick={handleLeftZoneClick} />
                        <div className="absolute right-0 top-0 bottom-0 w-1/3 z-[5] cursor-pointer" onClick={handleRightZoneClick} />
                    </>
                )}

                {isWebtoon ? (
                    <ReaderCanvas
                        ref={canvasRef}
                        pages={pages}
                        readingDirection={canvasDirection}
                        onPageVisible={handleCanvasPageVisible}
                        onPageHidden={handleCanvasPageHidden}
                        onCurrentPageChange={handleCanvasCurrentPageChange}
                    />
                ) : (
                    <PageBitmapView
                        bitmap={currentBitmap}
                        imgRef={imgRef}
                        alt={`Page ${currentPage + 1}`}
                    />
                )}
            </div>

            {/* BOTTOM BAR */}
            <div className="absolute bottom-0 left-0 right-0 z-10 transition-all duration-300"
                style={{ opacity: isUIVisible ? 1 : 0, pointerEvents: isUIVisible ? 'auto' : 'none', transform: isUIVisible ? 'translateY(0)' : 'translateY(100%)' }}>
                <div className="p-4 bg-gradient-to-t from-black/80 to-transparent">
                    <div className="w-full h-1.5 bg-zinc-800 rounded-full mb-4 cursor-pointer"
                        onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            let percent = (e.clientX - rect.left) / rect.width;
                            if (readingDirection === 'rtl') percent = 1 - percent;
                            const target = Math.max(0, Math.min(pages.length - 1, Math.floor(percent * pages.length)));
                            setCurrentPage(target);
                            if (isWebtoon) canvasRef.current?.scrollToPage(target);
                            resetHideTimer();
                        }}>
                        <div className="h-full bg-accent rounded-full transition-all duration-200 shadow-[0_0_8px_rgba(100,108,255,0.5)]"
                            style={{ width: `${progressPercent}%`, marginLeft: readingDirection === 'rtl' ? 'auto' : undefined }} />
                    </div>
                    <div className="flex items-center justify-center gap-6">
                        <button onClick={goToPrevPage} disabled={currentPage === 0}
                            className="p-2 rounded-full hover:bg-white/10 text-white transition-colors disabled:opacity-30">
                            <ChevronLeft className="w-6 h-6" />
                        </button>
                        <span className="text-white font-mono text-sm min-w-[80px] text-center">{currentPage + 1} / {pages.length}</span>
                        <button onClick={goToNextPage} disabled={currentPage >= pages.length - 1}
                            className="p-2 rounded-full hover:bg-white/10 text-white transition-colors disabled:opacity-30">
                            <ChevronRight className="w-6 h-6" />
                        </button>
                    </div>
                </div>
            </div>

            <CharacterPanel isOpen={showCharacters} onClose={() => setShowCharacters(false)} />

            {showMiniPlayer && <MusicMiniPlayer onResetRequest={() => { setIsResettingMusic(true); setShowMusicConfirm(true); }} />}
            <AnalysisConfirmDialog
                isOpen={showMusicConfirm}
                isReset={isResettingMusic}
                onConfirm={handleMusicAnalysisConfirm}
                onCancel={() => setShowMusicConfirm(false)}
                volumeTitle={currentVolume?.title || ''}
                pageCount={pages.length}
            />
        </div>
    );
};
