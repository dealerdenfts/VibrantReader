import React, { useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Music, Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, Loader2, AlertCircle, X, RefreshCw, FastForward } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import * as MusicDirector from '../../services/music/MusicDirectorEngine';
import * as PlayerController from '../../services/music/YouTubePlayerController';

interface MusicMiniPlayerProps {
    onResetRequest?: () => void;
}

/**
 * Draggable floating mini-player for the Music Director.
 * Appears in the reader view after analysis starts.
 * Supports dragging via framer-motion.
 */
export const MusicMiniPlayer: React.FC<MusicMiniPlayerProps> = ({ onResetRequest }) => {
    const constraintsRef = useRef<HTMLDivElement>(null);
    const {
        playerState,
        currentAnalysis,
        showMiniPlayer,
        setShowMiniPlayer,
    } = useMusicStore();

    const handlePlayPause = useCallback(() => {
        PlayerController.unlockPlayers();
        MusicDirector.togglePlayPause();
    }, []);

    const handleSkipNext = useCallback(() => {
        PlayerController.unlockPlayers();
        MusicDirector.skipToNextScene();
    }, []);

    const handleSkipPrev = useCallback(() => {
        PlayerController.unlockPlayers();
        MusicDirector.skipToPreviousScene();
    }, []);

    const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        MusicDirector.setVolume(Number(e.target.value));
    }, []);

    const handleClose = useCallback(() => {
        setShowMiniPlayer(false);
    }, [setShowMiniPlayer]);

    if (!showMiniPlayer) return null;

    const { analysisStatus, analysisProgress, error, currentScene, isPlaying, volume, isTransitioning } = playerState;
    const isAnalyzing = analysisStatus === 'analyzing' || analysisStatus === 'resolving';
    const isReady = analysisStatus === 'ready';
    const isError = analysisStatus === 'error';
    const totalScenes = currentAnalysis?.scenes.length ?? 0;
    const currentSceneIdx = currentAnalysis?.scenes.findIndex((s) => s.id === currentScene?.id) ?? -1;
    const isMuted = volume === 0;

    return (
        <>
            {/* Drag constraints container (full viewport) */}
            <div
                ref={constraintsRef}
                className="fixed inset-0 pointer-events-none z-[45]"
                aria-hidden="true"
            />

            <motion.div
                drag
                dragMomentum={false}
                dragConstraints={constraintsRef}
                dragElastic={0.05}
                initial={{ x: 16, y: 80, opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="fixed z-[50] pointer-events-auto select-none cursor-grab active:cursor-grabbing"
                style={{ touchAction: 'none' }}
            >
                <div className="bg-zinc-900/85 backdrop-blur-xl border border-zinc-700/50 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden min-w-[280px] max-w-[340px]">
                    {/* ── Header ── */}
                    <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-800/50">
                        <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${isReady ? 'bg-accent/20' : isError ? 'bg-red-500/20' : 'bg-zinc-800'}`}>
                                {isAnalyzing ? (
                                    <Loader2 className="w-3.5 h-3.5 text-accent animate-spin" />
                                ) : isError ? (
                                    <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                                ) : (
                                    <Music className="w-3.5 h-3.5 text-accent" />
                                )}
                            </div>
                            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                                Music Director
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            {onResetRequest && !isAnalyzing && (
                                <button
                                    onClick={onResetRequest}
                                    className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
                                    title="Réinitialiser l'analyse"
                                >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                            )}
                            <button
                                onClick={handleClose}
                                className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* ── Analyzing State ── */}
                    {isAnalyzing && (
                        <div className="px-3 py-3">
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-xs text-zinc-300 font-medium">
                                    {analysisStatus === 'analyzing' ? 'Analyse en cours...' : 'Résolution YouTube...'}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-mono">{Math.round(analysisProgress)}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-gradient-to-r from-accent to-purple-500 rounded-full transition-all duration-300 ease-out"
                                    style={{ width: `${analysisProgress}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {/* ── Error State ── */}
                    {isError && (
                        <div className="px-3 py-3">
                            <p className="text-xs text-red-400 font-medium mb-1">Erreur d'analyse</p>
                            <p className="text-[10px] text-zinc-500 leading-tight">{error || 'Erreur inconnue'}</p>
                        </div>
                    )}

                    {/* ── Ready / Playing State ── */}
                    {isReady && (
                        <div className="px-3 py-2.5">
                            {/* Current track info */}
                            <div className="mb-2.5">
                                <p className="text-xs font-semibold text-white truncate leading-tight">
                                    {currentScene?.tracks?.[playerState.currentTrackIndex]?.title || 'En attente...'}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[10px] text-zinc-500">
                                        {currentScene?.mood || '—'}
                                    </span>
                                    {isTransitioning && (
                                        <span className="text-[9px] text-accent font-medium animate-pulse">
                                            ↔ transition
                                        </span>
                                    )}
                                    {totalScenes > 0 && currentSceneIdx >= 0 && (
                                        <span className="text-[10px] text-zinc-600 ml-auto">
                                            Scène {currentSceneIdx + 1}/{totalScenes}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Scene timeline bar */}
                            {currentAnalysis && currentAnalysis.scenes.length > 0 && (
                                <div className="flex gap-0.5 mb-2.5 h-1 rounded-full overflow-hidden">
                                    {currentAnalysis.scenes.map((scene, idx) => {
                                        const isActive = scene.id === currentScene?.id;
                                        const widthPercent = ((scene.endPage - scene.startPage + 1) / currentAnalysis.totalPages) * 100;
                                        return (
                                            <div
                                                key={scene.id}
                                                className={`h-full rounded-sm transition-all duration-300 ${isActive
                                                        ? 'bg-accent shadow-[0_0_4px_rgba(100,108,255,0.5)]'
                                                        : idx < currentSceneIdx
                                                            ? 'bg-zinc-600'
                                                            : 'bg-zinc-800'
                                                    }`}
                                                style={{ width: `${Math.max(widthPercent, 2)}%` }}
                                                title={`${scene.mood}: ${scene.tracks?.[0]?.title || 'Unknown'}`}
                                            />
                                        );
                                    })}
                                </div>
                            )}

                            {/* Controls */}
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={handleSkipPrev}
                                    disabled={currentSceneIdx <= 0}
                                    className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none"
                                    title="Scène précédente"
                                >
                                    <SkipBack className="w-3.5 h-3.5" />
                                </button>

                                <button
                                    onClick={handlePlayPause}
                                    className="p-2 rounded-xl bg-accent/15 hover:bg-accent/25 text-accent transition-all"
                                    title={isPlaying ? 'Pause' : 'Play'}
                                >
                                    {isPlaying ? (
                                        <Pause className="w-4 h-4" />
                                    ) : (
                                        <Play className="w-4 h-4 ml-0.5" />
                                    )}
                                </button>

                                <button
                                    onClick={handleSkipNext}
                                    disabled={currentSceneIdx >= totalScenes - 1}
                                    className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none"
                                    title="Scène suivante"
                                >
                                    <SkipForward className="w-3.5 h-3.5" />
                                </button>

                                {currentScene?.tracks && currentScene.tracks.length > 1 && (
                                    <button
                                        onClick={() => MusicDirector.skipToNextTrack()}
                                        className="p-1.5 ml-1 rounded-lg hover:bg-zinc-800 text-accent hover:text-white transition-colors"
                                        title="Changer la piste de cette scène"
                                    >
                                        <FastForward className="w-3 h-3" />
                                    </button>
                                )}

                                <div className="flex items-center gap-1.5 ml-auto flex-1 max-w-[100px]">
                                    <button
                                        onClick={() => MusicDirector.setVolume(isMuted ? 70 : 0)}
                                        className="p-1 rounded-md hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
                                    >
                                        {isMuted ? (
                                            <VolumeX className="w-3 h-3" />
                                        ) : (
                                            <Volume2 className="w-3 h-3" />
                                        )}
                                    </button>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={volume}
                                        onChange={handleVolumeChange}
                                        className="flex-1 h-1 bg-zinc-700 rounded-full appearance-none cursor-pointer accent-accent [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:shadow-[0_0_4px_rgba(100,108,255,0.5)]"
                                        title={`Volume: ${volume}%`}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── Idle State (waiting for first play) ── */}
                    {analysisStatus === 'idle' && (
                        <div className="px-3 py-3 text-center">
                            <p className="text-xs text-zinc-500">Prêt à analyser</p>
                        </div>
                    )}
                </div>
            </motion.div>
        </>
    );
};
