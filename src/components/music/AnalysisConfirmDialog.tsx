import React, { useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, Sparkles, X, RefreshCw } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import * as PlayerController from '../../services/music/YouTubePlayerController';

interface AnalysisConfirmDialogProps {
    isOpen: boolean;
    isReset?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    volumeTitle: string;
    pageCount: number;
}

/**
 * Confirmation popup shown when user clicks the 🎵 toolbar button or Reset.
 * Asks the user to confirm before launching the AI analysis.
 */
export const AnalysisConfirmDialog: React.FC<AnalysisConfirmDialogProps> = ({
    isOpen,
    isReset = false,
    onConfirm,
    onCancel,
    volumeTitle,
    pageCount,
}) => {
    const { hasValidApiKey } = useMusicStore();
    const keyValid = hasValidApiKey();

    const handleConfirm = useCallback(() => {
        if (!keyValid) return;
        PlayerController.unlockPlayers();
        onConfirm();
    }, [keyValid, onConfirm]);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onCancel}
                        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
                    />

                    {/* Dialog */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[65] w-[380px] max-w-[90vw]"
                    >
                        <div className="bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/60 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden">
                            {/* Header */}
                            <div className="relative px-6 pt-6 pb-4">
                                <button
                                    onClick={onCancel}
                                    className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>

                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center shadow-lg shadow-accent/20">
                                        {isReset ? <RefreshCw className="w-5 h-5 text-white" /> : <Music className="w-5 h-5 text-white" />}
                                    </div>
                                    <div>
                                        <h3 className="text-base font-bold text-white">{isReset ? 'Réinitialiser la bande-son' : 'Music Director'}</h3>
                                        <p className="text-xs text-zinc-500">Bande-son IA</p>
                                    </div>
                                </div>

                                <p className="text-sm text-zinc-300 leading-relaxed">
                                    {isReset 
                                        ? <span>L'IA va <strong className="text-accent">ré-analyser</strong> les {pageCount} pages de ce volume. Êtes-vous sûr de vouloir relancer ce processus ?</span>
                                        : <span>L'IA va analyser les <span className="text-accent font-semibold">{pageCount} pages</span> de ce volume pour créer une bande-son personnalisée synchronisée avec votre lecture.</span>
                                    }
                                </p>

                                <p className="text-xs text-zinc-600 mt-2 truncate" title={volumeTitle}>
                                    📖 {volumeTitle}
                                </p>
                            </div>

                            {/* Info */}
                            <div className="px-6 pb-4">
                                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-zinc-800/50 border border-zinc-700/30">
                                    <Sparkles className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" />
                                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                                        {isReset
                                            ? "Attention : relancer l'analyse consommera à nouveau vos crédits API Google. Il est recommandé de ne pas le faire en boucle."
                                            : "L'analyse prend environ 20-60 secondes. La musique se lancera automatiquement et s'adaptera à chaque scène."
                                        }
                                    </p>
                                </div>
                            </div>

                            {/* No API Key Warning */}
                            {!keyValid && (
                                <div className="px-6 pb-3">
                                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-red-500/5 border border-red-500/20">
                                        <span className="text-red-400 text-xs mt-0.5">⚠️</span>
                                        <p className="text-[11px] text-red-400/80 leading-relaxed">
                                            Aucune clé API configurée. Ajoutez votre clé Google AI Studio dans Paramètres &gt; AI Music Director.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex gap-2 px-6 pb-6">
                                <button
                                    onClick={onCancel}
                                    className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 transition-all text-sm font-medium"
                                >
                                    Annuler
                                </button>
                                <button
                                    onClick={handleConfirm}
                                    disabled={!keyValid}
                                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-accent to-purple-600 text-white font-semibold text-sm shadow-lg shadow-accent/20 hover:shadow-accent/40 hover:brightness-110 transition-all disabled:opacity-40 disabled:pointer-events-none disabled:shadow-none"
                                >
                                    {isReset ? "🔄 Relancer l'analyse" : "🎬 Lancer l'analyse"}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
