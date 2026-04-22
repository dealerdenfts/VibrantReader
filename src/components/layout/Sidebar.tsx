import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Library, HelpCircle, FolderOpen, Bookmark } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AccountPanel } from '../account/AccountPanel';
import { HelpPanel } from '../help/HelpPanel';
import { DraggableElement } from './DraggableElement';

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

const IconButton = ({
    icon,
    active,
    onClick,
    tooltip,
}: {
    icon: React.ReactNode;
    active?: boolean;
    onClick?: () => void;
    tooltip?: string;
}) => (
    <button
        onClick={onClick}
        title={tooltip}
        className={cn(
            'p-3 rounded-xl transition-all duration-200 hover:bg-zinc-800 hover:scale-105 active:scale-95',
            active
                ? 'text-accent bg-zinc-900 shadow-lg shadow-accent/10'
                : 'text-zinc-500 hover:text-zinc-300'
        )}
    >
        {icon}
    </button>
);

export const Sidebar: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [showAccount, setShowAccount] = useState(false);
    const [showHelp, setShowHelp] = useState(false);

    const handleRescan = async () => {
        try {
            const { fileService } = await import('../../services/FileService');
            await fileService.requestRootHandle();
            window.location.reload();
        } catch (err) {
            console.warn('[Sidebar] Rescan cancelled:', err);
        }
    };

    const isPixelLayout = location.pathname === '/' || location.pathname === '/library';

    if (isPixelLayout) {
        // Pixel Art Navigation
        return (
            <>
                {/* Pixel Art Navigation */}
                <div className="absolute inset-0 z-50 pointer-events-none">
                    {/* Home Banner */}
                    <DraggableElement id="banner-home" keepAspect={true}>
                        <button 
                            onClick={() => navigate('/')} 
                            className="w-full h-full hover:scale-105 hover:brightness-110 active:scale-95 transition-all group pointer-events-auto relative"
                            title="Accueil"
                        >
                            <img src="./assets/ui/banner-home.png" className="w-full h-full object-contain pointer-events-none" alt="Accueil" />
                            <span className="absolute -right-8 top-1/2 -translate-y-1/2 bg-black/80 px-2 py-1 rounded text-white text-xs opacity-0 group-hover:opacity-100 whitespace-nowrap z-10">Accueil</span>
                        </button>
                    </DraggableElement>

                    {/* Library Banner */}
                    <DraggableElement id="banner-library" keepAspect={true}>
                        <button 
                            onClick={() => {
                                navigate('/library');
                            }} 
                            className="w-full h-full hover:scale-105 hover:brightness-110 active:scale-95 transition-all group pointer-events-auto relative"
                            title="Bibliothèque"
                        >
                            <img src="./assets/ui/banner-library.png" className="w-full h-full object-contain pointer-events-none" alt="Bibliothèque" />
                            <span className="absolute -right-8 top-1/2 -translate-y-1/2 bg-black/80 px-2 py-1 rounded text-white text-xs opacity-0 group-hover:opacity-100 whitespace-nowrap z-10">Bibliothèque</span>
                        </button>
                    </DraggableElement>

                    {/* Bookmarks Banner */}
                    <DraggableElement id="banner-bookmarks" keepAspect={true}>
                        <button 
                            onClick={() => setShowAccount(true)} 
                            className="w-full h-full hover:scale-105 hover:brightness-110 active:scale-95 transition-all group pointer-events-auto relative"
                            title="Configuration IA"
                        >
                            <img src="./assets/ui/banner-screenshot.png" className="w-full h-full object-contain pointer-events-none" alt="Configuration IA" />
                            <span className="absolute -right-8 top-1/2 -translate-y-1/2 bg-black/80 px-2 py-1 rounded text-white text-xs opacity-0 group-hover:opacity-100 whitespace-nowrap z-10">IA & Paramètres</span>
                        </button>
                    </DraggableElement>

                    {/* Folder Banner */}
                    <DraggableElement id="banner-folder" keepAspect={true}>
                        <button 
                            onClick={handleRescan} 
                            className="w-full h-full hover:scale-105 hover:brightness-110 active:scale-95 transition-all group pointer-events-auto relative"
                            title="Changer de dossier"
                        >
                            <img src="./assets/ui/banner-empty.png" className="w-full h-full object-contain pointer-events-none" alt="Recharger" />
                            <span className="absolute -right-8 top-1/2 -translate-y-1/2 bg-black/80 px-2 py-1 rounded text-white text-xs opacity-0 group-hover:opacity-100 whitespace-nowrap z-10">Recharger</span>
                        </button>
                    </DraggableElement>

                    {/* Help Banner */}
                    <DraggableElement id="banner-help" keepAspect={true}>
                        <button 
                            onClick={() => setShowHelp(true)} 
                            className="w-full h-full hover:scale-105 hover:brightness-110 active:scale-95 transition-all group pointer-events-auto relative"
                            title="Aide"
                        >
                            <img src="./assets/ui/scroll-help.png" className="w-full h-full object-contain pointer-events-none" alt="Aide" />
                        </button>
                    </DraggableElement>
                </div>

                <AccountPanel isOpen={showAccount} onClose={() => setShowAccount(false)} />
                <HelpPanel isOpen={showHelp} onClose={() => setShowHelp(false)} />
            </>
        );
    }

    return (
        <>
            <aside className="fixed left-0 top-0 h-screen w-20 bg-zinc-950 border-r border-zinc-900 flex flex-col items-center py-8 gap-8 z-50">
                <div
                    className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center shadow-lg shadow-accent/20 cursor-pointer hover:scale-110 transition-transform"
                    onClick={() => navigate('/')}
                >
                    <span className="text-white font-black text-lg tracking-tighter">VR</span>
                </div>
                <nav className="flex flex-col gap-6 mt-8">
                    <IconButton
                        icon={<Home size={22} />}
                        active={location.pathname === '/'}
                        onClick={() => navigate('/')}
                        tooltip="Accueil"
                    />
                    <IconButton
                        icon={<Library size={22} />}
                        onClick={() => navigate('/library')}
                        tooltip="Bibliothèque"
                    />
                    <IconButton
                        icon={<Bookmark size={22} />}
                        active={showAccount}
                        onClick={() => setShowAccount(true)}
                        tooltip="IA Music Director"
                    />
                    <IconButton
                        icon={<FolderOpen size={22} />}
                        onClick={handleRescan}
                        tooltip="Changer de dossier"
                    />
                </nav>
                <div className="mt-auto">
                    <IconButton
                        icon={<HelpCircle size={22} />}
                        active={showHelp}
                        onClick={() => setShowHelp(true)}
                        tooltip="Aide"
                    />
                </div>
            </aside>

            {/* Account / Music Director panel */}
            <AccountPanel isOpen={showAccount} onClose={() => setShowAccount(false)} />

            {/* Help panel */}
            <HelpPanel isOpen={showHelp} onClose={() => setShowHelp(false)} />
        </>
    );
};
