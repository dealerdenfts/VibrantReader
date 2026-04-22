import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Settings, Maximize, Play, Pause, SkipForward, SkipBack } from 'lucide-react';

interface ReaderOSDProps {
    title: string;
    chapter: string;
    currentPage: number;
    totalPages: number;
    onClose: () => void;
    onSeek: (page: number) => void;
    // The Canvas engine from Agent 3 sits underneath this overlay
    children?: React.ReactNode;
}

export const ReaderOSD: React.FC<ReaderOSDProps> = ({
    title,
    chapter,
    currentPage,
    totalPages,
    onClose,
    onSeek,
    children
}) => {
    const [isVisible, setIsVisible] = useState(true);
    const [isPlaying, setIsPlaying] = useState(false);

    // Auto-hide OSD after 3 seconds of inactivity
    useEffect(() => {
        let timeout: number;
        const resetTimer = () => {
            setIsVisible(true);
            clearTimeout(timeout);
            timeout = setTimeout(() => setIsVisible(false), 3000);
        };

        window.addEventListener('mousemove', resetTimer);
        window.addEventListener('touchstart', resetTimer);
        window.addEventListener('click', resetTimer);

        resetTimer();

        return () => {
            window.removeEventListener('mousemove', resetTimer);
            window.removeEventListener('touchstart', resetTimer);
            window.removeEventListener('click', resetTimer);
            clearTimeout(timeout);
        };
    }, []);

    const progress = totalPages > 0 ? (currentPage / totalPages) * 100 : 0;

    return (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black text-white">
            {/* 
        This is where the ReaderCanvas from Agent 3 is injected. 
        It sits at z-index 0 below the OSD.
      */}
            <div className="absolute inset-0 z-0 pointer-events-auto">
                {children}
            </div>

            <AnimatePresence>
                {isVisible && (
                    <>
                        {/* 
              CRITICAL EDGE CASE: Hardware-accelerated slide in using ONLY transform and opacity 
              Animating top, height, or padding drops Canvas frame rate to ~20FPS. 'y' uses transform translateY.
            */}
                        <motion.div
                            initial={{ opacity: 0, y: -100 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -100 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                            className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/95 via-black/80 to-transparent z-10 flex items-center justify-between px-6 pointer-events-auto"
                            style={{ willChange: 'transform, opacity' }}
                        >
                            <div className="flex items-center gap-6">
                                <button
                                    onClick={onClose}
                                    className="p-3 rounded-full hover:bg-white/15 text-white transition-colors border border-transparent hover:border-white/10"
                                >
                                    <ArrowLeft className="w-7 h-7" />
                                </button>
                                <div className="flex flex-col">
                                    <h2 className="text-white font-bold text-xl leading-tight drop-shadow-md">{title}</h2>
                                    <span className="text-zinc-400 font-medium text-sm mt-0.5">{chapter}</span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <button className="p-3 rounded-full hover:bg-white/15 text-white transition-colors border border-transparent hover:border-white/10">
                                    <Maximize className="w-6 h-6" />
                                </button>
                                <button className="p-3 rounded-full hover:bg-white/15 text-white transition-colors border border-transparent hover:border-white/10">
                                    <Settings className="w-6 h-6" />
                                </button>
                            </div>
                        </motion.div>

                        {/* Bottom Scrubber Bar - hardware-accelerated slide up */}
                        <motion.div
                            initial={{ opacity: 0, y: 150 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 150 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                            className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-black/95 via-black/80 to-transparent z-10 flex flex-col justify-end pb-8 px-8 pointer-events-auto"
                            style={{ willChange: 'transform, opacity' }}
                        >
                            {/* Controls */}
                            <div className="flex items-center justify-center gap-8 mb-5">
                                <button
                                    onClick={() => onSeek(Math.max(1, currentPage - 1))}
                                    className="p-2 text-zinc-300 hover:text-white transition-colors hover:scale-110 active:scale-95"
                                >
                                    <SkipBack className="w-7 h-7 fill-current" />
                                </button>
                                <button
                                    onClick={() => setIsPlaying(!isPlaying)}
                                    className="p-5 rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-all shadow-xl shadow-white/10"
                                >
                                    {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
                                </button>
                                <button
                                    onClick={() => onSeek(Math.min(totalPages, currentPage + 1))}
                                    className="p-2 text-zinc-300 hover:text-white transition-colors hover:scale-110 active:scale-95"
                                >
                                    <SkipForward className="w-7 h-7 fill-current" />
                                </button>
                            </div>

                            {/* Timeline Scrubber */}
                            <div className="flex items-center gap-6 w-full max-w-5xl mx-auto">
                                <span className="text-white font-mono font-medium text-sm w-12 text-right tracking-wider">{currentPage}</span>

                                <div
                                    className="flex-1 h-3 rounded-full bg-zinc-800/80 cursor-pointer relative group border border-zinc-700/50"
                                    onClick={(e) => {
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        const x = e.clientX - rect.left;
                                        const newPage = Math.max(1, Math.ceil((x / rect.width) * totalPages));
                                        onSeek(newPage);
                                    }}
                                >
                                    {/* Progress fill */}
                                    <div
                                        className="absolute top-0 left-0 bottom-0 bg-accent rounded-full transition-all duration-100 shadow-[0_0_15px_rgba(100,108,255,0.5)]"
                                        style={{ width: `${progress}%` }}
                                    ></div>

                                    {/* Playhead thumb indicator */}
                                    <div
                                        className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-[0_0_10px_rgba(255,255,255,0.8)] opacity-0 group-hover:opacity-100 transition-opacity transform -translate-x-1/2"
                                        style={{ left: `${progress}%` }}
                                    ></div>
                                </div>

                                <span className="text-zinc-500 font-mono font-medium text-sm w-12 tracking-wider">{totalPages}</span>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};
