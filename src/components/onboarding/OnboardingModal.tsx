import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FolderOpen, Loader2, CheckCircle, AlertCircle, BookOpen } from 'lucide-react';
import { LibraryService } from '../../services/LibraryService';
import { useReaderStore } from '../../store/useReaderStore';

interface OnboardingModalProps {
    isOpen: boolean;
    onComplete: () => void;
}

type ScanState = 'idle' | 'scanning' | 'importing' | 'complete' | 'error';

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onComplete }) => {
    const [scanState, setScanState] = useState<ScanState>('idle');
    const [filesFound, setFilesFound] = useState(0);
    const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
    const [errorMessage, setErrorMessage] = useState('');

    const handleSelectFolder = async () => {
        try {
            setScanState('scanning');
            setFilesFound(0);
            setErrorMessage('');

            // Request directory access
            const { fileService } = await import('../../services/FileService');
            const rootHandle = await fileService.requestRootHandle();

            const items = await LibraryService.importLibrary(
                rootHandle,
                // onScanProgress
                (found) => {
                    setFilesFound(found);
                },
                // onImportProgress
                (imported, total) => {
                    setScanState('importing');
                    setImportProgress({ current: imported, total });
                }
            );

            if (items.length === 0) {
                setErrorMessage('Aucun fichier .cbz, .zip ou .epub trouvé dans ce dossier.');
                setScanState('error');
                return;
            }

            useReaderStore.getState().setLibraryItems(items);

            // Set the first item as hero if available
            if (items.length > 0) {
                useReaderStore.getState().setHeroItem(items[0]);
            }

            setScanState('complete');

            // Auto-dismiss after 1.5s
            setTimeout(() => {
                onComplete();
            }, 1500);

        } catch (err: any) {
            if (err.name === 'AbortError') {
                // User cancelled the directory picker
                setScanState('idle');
                return;
            }
            console.error('[OnboardingModal] Import failed:', err);
            setErrorMessage(err.message || 'Une erreur inattendue est survenue.');
            setScanState('error');
        }
    };

    const progressPercent = importProgress.total > 0
        ? Math.round((importProgress.current / importProgress.total) * 100)
        : 0;

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] flex items-center justify-center"
                >
                    {/* Backdrop */}
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-xl" style={{ transform: 'translateZ(0)' }}></div>

                    {/* Modal */}
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.9, opacity: 0 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                        className="relative z-10 w-full max-w-lg mx-4 bg-zinc-950 border border-zinc-800 rounded-3xl p-10 shadow-2xl shadow-accent/10"
                    >
                        {/* Logo */}
                        <div className="flex justify-center mb-8">
                            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center shadow-xl shadow-accent/30">
                                <BookOpen className="w-10 h-10 text-white" />
                            </div>
                        </div>

                        <h2 className="text-3xl font-black text-center text-white mb-3 tracking-tight">VibeReader</h2>
                        <p className="text-zinc-400 text-center text-sm mb-10">
                            Sélectionnez le dossier contenant votre bibliothèque de mangas, comics ou ebooks.
                        </p>

                        {/* State: Idle */}
                        {scanState === 'idle' && (
                            <button
                                onClick={handleSelectFolder}
                                className="w-full flex items-center justify-center gap-3 bg-accent hover:bg-accent/90 text-white font-bold py-4 px-8 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-accent/30"
                            >
                                <FolderOpen className="w-5 h-5" />
                                Ouvrir un dossier
                            </button>
                        )}

                        {/* State: Scanning */}
                        {scanState === 'scanning' && (
                            <div className="flex flex-col items-center gap-4">
                                <Loader2 className="w-8 h-8 text-accent animate-spin" />
                                <p className="text-zinc-300 font-medium">Scan en cours...</p>
                                <p className="text-accent font-mono text-2xl font-bold">{filesFound} fichiers trouvés</p>
                            </div>
                        )}

                        {/* State: Importing */}
                        {scanState === 'importing' && (
                            <div className="flex flex-col items-center gap-4">
                                <Loader2 className="w-8 h-8 text-accent animate-spin" />
                                <p className="text-zinc-300 font-medium">Import dans la base de données...</p>
                                <p className="text-accent font-mono text-lg font-bold">
                                    {importProgress.current} / {importProgress.total}
                                </p>
                                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-accent rounded-full transition-all duration-200 shadow-[0_0_10px_rgba(100,108,255,0.5)]"
                                        style={{ width: `${progressPercent}%` }}
                                    ></div>
                                </div>
                            </div>
                        )}

                        {/* State: Complete */}
                        {scanState === 'complete' && (
                            <div className="flex flex-col items-center gap-4">
                                <CheckCircle className="w-12 h-12 text-green-500" />
                                <p className="text-green-400 font-bold text-lg">
                                    {importProgress.total || filesFound} volumes importés !
                                </p>
                            </div>
                        )}

                        {/* State: Error */}
                        {scanState === 'error' && (
                            <div className="flex flex-col items-center gap-4">
                                <AlertCircle className="w-12 h-12 text-red-500" />
                                <p className="text-red-400 font-medium text-sm text-center">{errorMessage}</p>
                                <button
                                    onClick={() => setScanState('idle')}
                                    className="mt-2 px-6 py-2 rounded-full bg-zinc-800 text-white hover:bg-zinc-700 transition-colors text-sm font-medium"
                                >
                                    Réessayer
                                </button>
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
