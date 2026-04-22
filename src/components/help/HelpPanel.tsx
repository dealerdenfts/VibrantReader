import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, HelpCircle, BookOpen, Key, Music, FolderOpen, Keyboard, ExternalLink } from 'lucide-react';

interface HelpPanelProps {
    isOpen: boolean;
    onClose: () => void;
}

/**
 * Help panel — slide-out panel triggered from the sidebar.
 * Explains how the site works and how to activate a Google AI Studio API key.
 */
export const HelpPanel: React.FC<HelpPanelProps> = ({ isOpen, onClose }) => {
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

                    {/* Panel Container */}
                    <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-6">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                            className="h-[80vh] w-[50vw] min-w-[600px] max-w-[1000px] pointer-events-auto shadow-2xl rounded-2xl overflow-hidden"
                        >
                            <div className="h-full bg-zinc-950 border border-zinc-800 rounded-2xl overflow-y-auto scroll-smooth">
                            {/* Header */}
                            <div className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800 px-6 py-5 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center shadow-lg shadow-accent/20">
                                        <HelpCircle className="w-4 h-4 text-white" />
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-white">Guide</h2>
                                        <p className="text-[11px] text-zinc-500">Comment utiliser VibeReader</p>
                                    </div>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2 rounded-xl hover:bg-zinc-800 text-zinc-500 hover:text-white transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="px-6 py-6 space-y-8">

                                {/* Section 1: Getting Started */}
                                <section>
                                    <div className="flex items-center gap-2 mb-3">
                                        <BookOpen className="w-4 h-4 text-accent" />
                                        <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">Démarrage rapide</h3>
                                    </div>
                                    <div className="space-y-3">
                                        <Step number={1} title="Importez votre bibliothèque">
                                            Cliquez sur l'icône <span className="text-accent font-medium">📁 dossier</span> dans la barre latérale pour sélectionner un dossier contenant vos fichiers <code className="px-1.5 py-0.5 rounded bg-zinc-800 text-xs text-accent">.cbz</code> ou <code className="px-1.5 py-0.5 rounded bg-zinc-800 text-xs text-accent">.zip</code>.
                                        </Step>
                                        <Step number={2} title="Parcourez votre collection">
                                            Vos mangas sont automatiquement organisés par série et année. Utilisez la barre de recherche pour filtrer.
                                        </Step>
                                        <Step number={3} title="Lisez en immersion">
                                            Cliquez sur un volume pour l'ouvrir dans le lecteur plein écran. Naviguez avec les flèches ← → ou en cliquant sur les côtés.
                                        </Step>
                                    </div>
                                </section>

                                <hr className="border-zinc-800" />

                                {/* Section 2: Reader Features */}
                                <section>
                                    <div className="flex items-center gap-2 mb-3">
                                        <Keyboard className="w-4 h-4 text-accent" />
                                        <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">Raccourcis clavier (Lecteur)</h3>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <ShortcutRow keys="← →" label="Page précédente / suivante" />
                                        <ShortcutRow keys="F" label="Plein écran" />
                                        <ShortcutRow keys="M" label="Mode Manga ↔ Comic" />
                                        <ShortcutRow keys="L" label="Ambient Mode" />
                                        <ShortcutRow keys="B" label="Lasso (marque-page visuel)" />
                                        <ShortcutRow keys="C" label="X-Ray personnages" />
                                        <ShortcutRow keys="S" label="Music Director" />
                                        <ShortcutRow keys="Esc" label="Quitter le lecteur" />
                                    </div>
                                </section>

                                <hr className="border-zinc-800" />

                                {/* Section 3: Music Director */}
                                <section>
                                    <div className="flex items-center gap-2 mb-3">
                                        <Music className="w-4 h-4 text-accent" />
                                        <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">AI Music Director</h3>
                                    </div>
                                    <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                                        Le Music Director analyse vos pages manga avec l'IA pour créer une bande-son personnalisée qui s'adapte à chaque scène. Pour l'activer, vous avez besoin d'une clé API Google AI Studio <span className="text-zinc-500">(gratuite)</span>.
                                    </p>

                                    <div className="space-y-3">
                                        <Step number={1} title="Obtenez une clé API gratuite">
                                            <span>Rendez-vous sur </span>
                                            <a
                                                href="https://aistudio.google.com/apikey"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-accent hover:text-accent/80 font-medium underline underline-offset-2 transition-colors"
                                            >
                                                Google AI Studio
                                                <ExternalLink className="w-3 h-3" />
                                            </a>
                                            <span> et créez une clé API. C'est gratuit et ne nécessite qu'un compte Google.</span>
                                        </Step>
                                        <Step number={2} title="Configurez votre clé">
                                            Cliquez sur votre <span className="text-accent font-medium">avatar</span> en haut à droite → collez votre clé dans le champ "Clé API Google AI Studio" → cliquez "Tester" pour vérifier.
                                        </Step>
                                        <Step number={3} title="Personnalisez vos préférences">
                                            Ajoutez vos artistes, albums et genres favoris pour que l'IA choisisse des musiques qui vous correspondent.
                                        </Step>
                                        <Step number={4} title="Lancez l'analyse">
                                            Ouvrez un manga, cliquez sur le bouton <span className="text-accent font-medium">🎵</span> dans la barre d'outils (ou appuyez sur <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-mono text-zinc-300 border border-zinc-700">S</kbd>), puis confirmez. L'IA analyse les pages et la musique démarre automatiquement !
                                        </Step>
                                    </div>

                                    <div className="mt-4 px-3 py-3 rounded-xl bg-accent/5 border border-accent/15">
                                        <div className="flex items-start gap-2">
                                            <Key className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" />
                                            <p className="text-[11px] text-zinc-400 leading-relaxed">
                                                Votre clé API est stockée <strong className="text-zinc-300">uniquement sur votre appareil</strong> (localStorage). Elle n'est jamais envoyée à nos serveurs — les requêtes vont directement de votre navigateur vers l'API Google.
                                            </p>
                                        </div>
                                    </div>
                                </section>

                                <hr className="border-zinc-800" />

                                {/* Section 4: Library Management */}
                                <section>
                                    <div className="flex items-center gap-2 mb-3">
                                        <FolderOpen className="w-4 h-4 text-accent" />
                                        <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">Gestion de la bibliothèque</h3>
                                    </div>
                                    <div className="space-y-2 text-xs text-zinc-400 leading-relaxed">
                                        <p><span className="text-zinc-300 font-medium">Formats supportés :</span> .cbz, .zip contenant des images (JPEG, PNG, WebP)</p>
                                        <p><span className="text-zinc-300 font-medium">Organisation :</span> Les fichiers sont regroupés automatiquement par série et année grâce au parser intelligent.</p>
                                        <p><span className="text-zinc-300 font-medium">Stockage :</span> Toutes les données restent sur votre appareil. Rien n'est envoyé en ligne.</p>
                                    </div>
                                </section>

                                {/* Footer */}
                                <div className="pt-4 pb-8 text-center">
                                    <div className="flex items-center justify-center gap-2 mb-1">
                                        <div className="w-6 h-6 rounded-md bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center">
                                            <span className="text-white font-black text-[9px]">VR</span>
                                        </div>
                                        <span className="text-xs font-bold text-zinc-500">VibeReader</span>
                                    </div>
                                    <p className="text-[10px] text-zinc-700">Made with ♥ — Votre liseuse manga premium</p>
                                </div>
                            </div>
                        </div>
                        </motion.div>
                    </div>
                </>
            )}
        </AnimatePresence>
    );
};

/* ── Reusable sub-components ── */

const Step: React.FC<{ number: number; title: string; children: React.ReactNode }> = ({ number, title, children }) => (
    <div className="flex gap-3">
        <div className="shrink-0 w-6 h-6 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center">
            <span className="text-[10px] font-bold text-accent">{number}</span>
        </div>
        <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-200 mb-0.5">{title}</p>
            <p className="text-[11px] text-zinc-500 leading-relaxed">{children}</p>
        </div>
    </div>
);

const ShortcutRow: React.FC<{ keys: string; label: string }> = ({ keys, label }) => (
    <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-zinc-900/50">
        <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-mono text-zinc-300 border border-zinc-700 shrink-0 min-w-[28px] text-center">
            {keys}
        </kbd>
        <span className="text-[11px] text-zinc-500 truncate">{label}</span>
    </div>
);
