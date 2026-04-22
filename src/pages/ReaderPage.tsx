import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReaderStore } from '../store/useReaderStore';
import { ArchiveReader } from '../services/ArchiveReader';
import { dbService } from '../services/db/WorkerDatabase';
import { CharacterPanel } from '../components/reader/CharacterPanel';
import { AmbientRenderer } from '../components/reader/AmbientRenderer';
import { AmbientModePanel } from '../components/reader/AmbientModePanel';
import { MusicMiniPlayer } from '../components/music/MusicMiniPlayer';
import { AnalysisConfirmDialog } from '../components/music/AnalysisConfirmDialog';
import { useMusicStore } from '../store/useMusicStore';
import * as MusicDirector from '../services/music/MusicDirectorEngine';
import * as PlayerController from '../services/music/YouTubePlayerController';
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize2, X, BookOpen, Sun, Users, Music } from 'lucide-react';

interface ExtractedPage {
    url: string;
    name: string;
}



export const ReaderPage: React.FC = () => {
    const navigate = useNavigate();
    const { currentVolume, isReading, readingDirection, ambientMode, ambientIntensity, ambientDiffusion } = useReaderStore();
    const toggleDirection = useReaderStore((s) => s.toggleDirection);

    const [pages, setPages] = useState<ExtractedPage[]>([]);
    const [currentPage, setCurrentPage] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showUI, setShowUI] = useState(true);
    const [toast, setToast] = useState<string | null>(null);
    const [showAmbientPanel, setShowAmbientPanel] = useState(false);
    const [showCharacters, setShowCharacters] = useState(false);
    const [showMusicConfirm, setShowMusicConfirm] = useState(false);
    const [isResettingMusic, setIsResettingMusic] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // === MUSIC DIRECTOR STATE ===
    const musicPlayerState = useMusicStore((s) => s.playerState);
    const showMiniPlayer = useMusicStore((s) => s.showMiniPlayer);
    const musicProfile = useMusicStore((s) => s.profile);

    // === RESUME POPUP STATE ===
    const [showResumePopup, setShowResumePopup] = useState(false);
    const [resumePage, setResumePage] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const pageContainerRef = useRef<HTMLDivElement>(null);

    // Redirect if not reading
    useEffect(() => {
        if (!isReading || !currentVolume) navigate('/', { replace: true });
    }, [isReading, currentVolume, navigate]);

    // Load archive
    useEffect(() => {
        if (!currentVolume) return;
        let cancelled = false;
        const loadArchive = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const { fileService } = await import('../services/FileService');
                const fileHandle = await fileService.getFileHandle(currentVolume.filePath);
                const file = await fileHandle.getFile();
                const extracted = await ArchiveReader.extractAll(file);
                if (!cancelled) { 
                    setPages(extracted); 
                    setCurrentPage(0); 
                    setIsLoading(false); 
                    
                    // Check for saved progress
                    if (currentVolume.progressPage && currentVolume.progressPage > 0 && currentVolume.progressPage < extracted.length) {
                        setResumePage(currentVolume.progressPage);
                        setShowResumePopup(true);
                    }
                }
            } catch (err: any) {
                if (!cancelled) { setError(err.message || 'Failed to load archive'); setIsLoading(false); }
            }
        };
        loadArchive();
        return () => { cancelled = true; };
    }, [currentVolume]);

    // Cleanup URLs on unmount
    useEffect(() => { return () => { if (pages.length > 0) ArchiveReader.revokeAll(pages); }; }, [pages]);

    // Track fullscreen state
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Stop music on unmount
    useEffect(() => {
        return () => {
            MusicDirector.stop();
        };
    }, []);

    const isInitialLoad = useRef(true);

    // Save progress to DB on page turn
    useEffect(() => {
        if (!currentVolume || !pages.length || isLoading) return;
        
        // Skip first save to avoid overwriting progress with page 0 during initialization
        if (isInitialLoad.current) {
            isInitialLoad.current = false;
            // Initialize totalPages so it shows up in "Currently Reading" even if we stay on page 0
            dbService.updateProgress(currentVolume.id, currentVolume.progressPage || 0, pages.length).catch(err => {
                console.warn('[ReaderPage] Failed to init progress:', err);
            });
            return;
        }

        // Save to DB
        dbService.updateProgress(currentVolume.id, currentPage, pages.length).catch(err => {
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

    useEffect(() => { resetHideTimer(); return () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current); }; }, [resetHideTimer]);

    // Keyboard navigation
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            resetHideTimer();
            if (e.key === 'ArrowRight' || e.key === ' ') {
                e.preventDefault();
                if (readingDirection === 'ltr') {
                    setCurrentPage(p => Math.min(p + 1, pages.length - 1));
                } else {
                    setCurrentPage(p => Math.max(p - 1, 0));
                }
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (readingDirection === 'ltr') {
                    setCurrentPage(p => Math.max(p - 1, 0));
                } else {
                    setCurrentPage(p => Math.min(p + 1, pages.length - 1));
                }
            } else if (e.key === 'Escape') {
                if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); }
                else handleClose();
            } else if (e.key.toLowerCase() === 'm') {
                toggleDirection();
                showToast(useReaderStore.getState().readingDirection === 'rtl' ? '← Manga (RTL)' : '→ Comic (LTR)');
            } else if (e.key.toLowerCase() === 'l') {
                setShowAmbientPanel(prev => !prev);
            } else if (e.key.toLowerCase() === 'c') {
                setShowCharacters(prev => !prev);
                showToast(!showCharacters ? '👤 Personnages' : '👤 Panneau fermé');
            } else if (e.key.toLowerCase() === 'f') {
                toggleFullscreen();
            } else if (e.key.toLowerCase() === 's') {
                // Toggle music mini-player or trigger analysis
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
    }, [pages.length, readingDirection, resetHideTimer, toggleDirection, showToast]);

    const handleClose = () => {
        MusicDirector.stop();
        useReaderStore.getState().closeReader();
        navigate('/');
    };

    // === MUSIC DIRECTOR: page change listener ===
    useEffect(() => {
        if (musicPlayerState.isActive && musicPlayerState.analysisStatus === 'ready') {
            MusicDirector.onPageChange(currentPage);
        }
    }, [currentPage, musicPlayerState.isActive, musicPlayerState.analysisStatus]);

    const handleMusicAnalysisConfirm = useCallback(async () => {
        setShowMusicConfirm(false);
        if (!currentVolume || pages.length === 0) return;
        
        if (isResettingMusic) {
            await MusicDirector.clearVolumeCache(currentVolume.id);
            setIsResettingMusic(false);
        }
        
        MusicDirector.startAnalysis(pages, currentVolume.id, musicProfile);
    }, [currentVolume, pages, musicProfile, isResettingMusic]);
    const goToPrevPage = () => { setCurrentPage(p => Math.max(p - 1, 0)); resetHideTimer(); };
    const goToNextPage = () => { setCurrentPage(p => Math.min(p + 1, pages.length - 1)); resetHideTimer(); };

    const handleLeftZoneClick = () => {
        PlayerController.unlockPlayers();
        if (readingDirection === 'ltr') {
            goToPrevPage();
        } else {
            goToNextPage();
        }
    };
    const handleRightZoneClick = () => {
        PlayerController.unlockPlayers();
        if (readingDirection === 'ltr') {
            goToNextPage();
        } else {
            goToPrevPage();
        }
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
    };

    if (!currentVolume || !isReading) return null;

    if (isLoading) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center z-[200]">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-accent/30 border-t-accent rounded-full animate-spin"></div>
                    <p className="text-zinc-400 text-sm">Extraction de l'archive...</p>
                    <p className="text-zinc-600 text-xs">{currentVolume.title}</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="fixed inset-0 bg-black flex items-center justify-center z-[200]">
                <div className="max-w-md text-center p-8">
                    <p className="text-red-400 font-bold text-lg mb-4">Erreur de lecture</p>
                    <p className="text-zinc-400 text-sm mb-6">{error}</p>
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

    return (
        <div ref={containerRef} className="fixed inset-0 bg-black z-[200] flex flex-col select-none" onMouseMove={resetHideTimer}>
            {/* === AMBIENT RENDERER === */}
            <AmbientRenderer
                mode={ambientMode}
                intensity={ambientIntensity}
                diffusion={ambientDiffusion}
                imgRef={imgRef}
                currentPage={currentPage}
                pageUrl={pages[currentPage]?.url ?? null}
            />

            {/* === TOAST === */}
            {toast && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-black/80 backdrop-blur-md text-white px-6 py-3 rounded-2xl font-bold text-lg shadow-2xl border border-zinc-700/50 pointer-events-none">
                    {toast}
                </div>
            )}

            {/* === RESUME POPUP === */}
            {showResumePopup && resumePage > 0 && (
                <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/50 text-white p-4 rounded-2xl shadow-2xl shadow-black/50 flex items-center gap-4 animate-in slide-in-from-bottom-8">
                    <div>
                        <p className="font-bold text-sm">Reprendre la lecture ?</p>
                        <p className="text-xs text-zinc-400">Continuer à la page {resumePage + 1}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={() => setShowResumePopup(false)}
                            className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400 transition-colors"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <button 
                            onClick={() => {
                                setCurrentPage(resumePage);
                                setShowResumePopup(false);
                            }}
                            className="px-4 py-2 bg-accent hover:bg-accent/80 text-white font-bold text-sm rounded-xl transition-colors"
                        >
                            Oui
                        </button>
                    </div>
                </div>
            )}

            {/* === TOP BAR === */}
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

            {/* === MANGA PAGE === */}
            <div
                ref={pageContainerRef}
                className="flex-1 flex items-center justify-center relative overflow-hidden"
            >
                {/* Click zones */}
                <div className="absolute left-0 top-0 bottom-0 w-1/3 z-[5] cursor-pointer" onClick={handleLeftZoneClick} />
                <div className="absolute right-0 top-0 bottom-0 w-1/3 z-[5] cursor-pointer" onClick={handleRightZoneClick} />

                {pages[currentPage] && (
                    <img
                        ref={imgRef}
                        src={pages[currentPage].url}
                        alt={`Page ${currentPage + 1}`}
                        className="max-h-full max-w-full object-contain"
                        draggable={false}
                        key={currentPage}
                    />
                )}
            </div>

            {/* === BOTTOM BAR === */}
            <div className="absolute bottom-0 left-0 right-0 z-10 transition-all duration-300"
                style={{ opacity: isUIVisible ? 1 : 0, pointerEvents: isUIVisible ? 'auto' : 'none', transform: isUIVisible ? 'translateY(0)' : 'translateY(100%)' }}>
                <div className="p-4 bg-gradient-to-t from-black/80 to-transparent">
                    <div className="w-full h-1.5 bg-zinc-800 rounded-full mb-4 cursor-pointer"
                        onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            let percent = (e.clientX - rect.left) / rect.width;
                            if (readingDirection === 'rtl') percent = 1 - percent;
                            setCurrentPage(Math.max(0, Math.min(pages.length - 1, Math.floor(percent * pages.length))));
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

            {/* === CHARACTER X-RAY PANEL === */}
            <CharacterPanel isOpen={showCharacters} onClose={() => setShowCharacters(false)} />

            {/* === MUSIC DIRECTOR === */}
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
