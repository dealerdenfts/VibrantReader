import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Monitor, Moon, BookOpen, ArrowRight, ArrowLeft, RefreshCw, FolderOpen } from 'lucide-react';
import { LibraryService } from '../../services/LibraryService';
import { useReaderStore } from '../../store/useReaderStore';
import { fileService } from '../../services/FileService';

interface SettingsPanelProps {
    isOpen: boolean;
    onClose: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ isOpen, onClose }) => {
    const [readingDirection, setReadingDirection] = useState<'RTL' | 'LTR'>('RTL');
    const [contrast, setContrast] = useState(100);
    const [oledInversion, setOledInversion] = useState(false);
    const [isRescanning, setIsRescanning] = useState(false);
    const [rescanCount, setRescanCount] = useState(0);

    const handleRescan = async () => {
        setIsRescanning(true);
        setRescanCount(0);
        try {
            const rootHandle = await fileService.getRootHandle(true);
            if (!rootHandle || rootHandle === 'needs_permission') throw new Error("Aucun dossier sélectionné ou permission manquante");
            
            const items = await LibraryService.importLibrary(
                rootHandle,
                (found) => setRescanCount(found),
                undefined
            );
            useReaderStore.getState().setLibraryItems(items);
            if (items.length > 0) {
                useReaderStore.getState().setHeroItem(items[0]);
            }
        } catch (err) {
            console.error('[SettingsPanel] Rescan failed:', err);
        } finally {
            setIsRescanning(false);
        }
    };

    const ToggleSwitch = ({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) => (
        <button
            onClick={onToggle}
            className={`w-12 h-7 rounded-full transition-all ${enabled ? 'bg-accent' : 'bg-zinc-700'} relative`}
        >
            <div className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow-md transition-transform ${enabled ? 'left-6' : 'left-1'}`}></div>
        </button>
    );

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 z-[90] bg-black/60"
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ x: 400, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: 400, opacity: 0 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                        style={{ willChange: 'transform, opacity' }}
                        className="fixed top-0 right-0 bottom-0 w-[400px] z-[95] bg-zinc-950 border-l border-zinc-800 shadow-2xl shadow-black/50 overflow-y-auto no-scrollbar"
                    >
                        <div className="p-8">
                            {/* Header */}
                            <div className="flex items-center justify-between mb-10">
                                <h2 className="text-2xl font-black text-white tracking-tight">Paramètres</h2>
                                <button
                                    onClick={onClose}
                                    className="p-2 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Reading Direction */}
                            <div className="mb-8">
                                <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Direction de lecture</h3>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => setReadingDirection('RTL')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border transition-all font-medium text-sm ${readingDirection === 'RTL'
                                            ? 'bg-accent/15 border-accent text-accent'
                                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600'
                                            }`}
                                    >
                                        <ArrowLeft className="w-4 h-4" />
                                        Manga (RTL)
                                    </button>
                                    <button
                                        onClick={() => setReadingDirection('LTR')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border transition-all font-medium text-sm ${readingDirection === 'LTR'
                                            ? 'bg-accent/15 border-accent text-accent'
                                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600'
                                            }`}
                                    >
                                        Comic (LTR)
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {/* Contrast Slider */}
                            <div className="mb-8">
                                <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Contraste</h3>
                                <div className="flex items-center gap-4">
                                    <Moon className="w-4 h-4 text-zinc-500" />
                                    <input
                                        type="range"
                                        min={50}
                                        max={150}
                                        value={contrast}
                                        onChange={(e) => setContrast(Number(e.target.value))}
                                        className="flex-1 h-2 bg-zinc-800 rounded-full appearance-none cursor-pointer accent-accent"
                                    />
                                    <Monitor className="w-4 h-4 text-zinc-500" />
                                    <span className="text-zinc-400 font-mono text-sm w-12 text-right">{contrast}%</span>
                                </div>
                            </div>

                            {/* OLED Inversion */}
                            <div className="mb-8">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-1">Inversion OLED</h3>
                                        <p className="text-xs text-zinc-600">Inverse les noirs et blancs pour la lecture nocturne</p>
                                    </div>
                                    <ToggleSwitch enabled={oledInversion} onToggle={() => setOledInversion(!oledInversion)} />
                                </div>
                            </div>

                            <hr className="border-zinc-800 my-8" />

                            {/* Library Management */}
                            <div className="mb-8">
                                <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Bibliothèque</h3>
                                <div className="flex flex-col gap-3">
                                    <button
                                        onClick={handleRescan}
                                        disabled={isRescanning}
                                        className="flex items-center gap-3 w-full py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 transition-all text-sm font-medium disabled:opacity-50"
                                    >
                                        <RefreshCw className={`w-4 h-4 ${isRescanning ? 'animate-spin' : ''}`} />
                                        {isRescanning ? `Scan en cours... (${rescanCount})` : 'Re-scanner le dossier'}
                                    </button>
                                    <button
                                        onClick={async () => {
                                            try {
                                                const rootHandle = await fileService.requestRootHandle();
                                                const items = await LibraryService.importLibrary(rootHandle);
                                                useReaderStore.getState().setLibraryItems(items);
                                            } catch (err) {
                                                console.error('[SettingsPanel] Change folder failed:', err);
                                            }
                                        }}
                                        className="flex items-center gap-3 w-full py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 transition-all text-sm font-medium"
                                    >
                                        <FolderOpen className="w-4 h-4" />
                                        Changer de dossier
                                    </button>
                                </div>
                            </div>

                            {/* About */}
                            <div className="mt-12 pt-6 border-t border-zinc-800">
                                <div className="flex items-center gap-3">
                                    <BookOpen className="w-5 h-5 text-accent" />
                                    <div>
                                        <p className="text-sm font-bold text-white">VibeReader</p>
                                        <p className="text-xs text-zinc-600">v1.0.0 — OLED Canvas PWA</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
