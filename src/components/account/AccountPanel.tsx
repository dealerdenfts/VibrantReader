import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User } from 'lucide-react';
import { MusicDirectorSettings } from '../music/MusicDirectorSettings';

interface AccountPanelProps {
    isOpen: boolean;
    onClose: () => void;
}

/**
 * Account panel — slide-out panel triggered from the avatar circle in the Topbar.
 * Contains: user profile info + Music Director settings (API key, preferences).
 */
export const AccountPanel: React.FC<AccountPanelProps> = ({ isOpen, onClose }) => {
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
                        className="fixed inset-0 z-[55] bg-black/50 backdrop-blur-sm"
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                        className="fixed top-0 right-0 h-screen w-[420px] max-w-[90vw] z-[60] overflow-hidden"
                    >
                        <div className="h-full bg-zinc-950 border-l border-zinc-800 overflow-y-auto scroll-smooth">
                            {/* Header */}
                            <div className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800 px-6 py-5 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-accent to-purple-600 flex items-center justify-center shadow-lg shadow-accent/20">
                                        <User className="w-4 h-4 text-white" />
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-white">Mon Compte</h2>
                                        <p className="text-[11px] text-zinc-500">Configuration & préférences</p>
                                    </div>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2 rounded-xl hover:bg-zinc-800 text-zinc-500 hover:text-white transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="px-6 py-6">
                                {/* Profile Avatar Section */}
                                <div className="flex flex-col items-center mb-8">
                                    <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-accent to-purple-600 flex items-center justify-center shadow-xl shadow-accent/20 mb-3">
                                        <User className="w-8 h-8 text-white" />
                                    </div>
                                    <h3 className="text-sm font-semibold text-white">Lecteur Local</h3>
                                    <p className="text-[11px] text-zinc-500 mt-0.5">Données stockées localement</p>
                                </div>

                                <hr className="border-zinc-800 mb-6" />

                                {/* Music Director Settings */}
                                <MusicDirectorSettings />
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
