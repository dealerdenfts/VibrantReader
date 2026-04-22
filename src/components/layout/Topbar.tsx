import React, { useState } from 'react';
import { Search, Bell } from 'lucide-react';
import { useReaderStore } from '../../store/useReaderStore';
import { AccountPanel } from '../account/AccountPanel';

export const Topbar: React.FC = () => {
    const searchQuery = useReaderStore((s) => s.searchQuery);
    const setSearchQuery = useReaderStore((s) => s.setSearchQuery);
    const [showAccount, setShowAccount] = useState(false);

    return (
        <>
            <header className="fixed top-0 left-20 right-0 h-20 bg-transparent flex items-center justify-between px-10 z-40 pointer-events-none">
                <div className="flex-1 max-w-xl pointer-events-auto">
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 group-focus-within:text-accent transition-colors" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Rechercher dans la bibliothèque..."
                            className="w-full bg-zinc-900/60 backdrop-blur-xl border border-zinc-800 text-sm rounded-full pl-11 pr-10 py-2.5 focus:outline-none focus:border-accent/50 focus:bg-zinc-900 focus:shadow-lg focus:shadow-accent/10 transition-all text-white placeholder-zinc-500"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-zinc-700 hover:bg-zinc-600 text-zinc-400 hover:text-white flex items-center justify-center text-xs transition-colors"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-5 pointer-events-auto">
                    <button className="relative p-2.5 rounded-full hover:bg-zinc-800/80 text-zinc-400 hover:text-white transition-all active:scale-95 border border-transparent hover:border-zinc-700">
                        <Bell className="w-5 h-5" />
                        <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-accent rounded-full border border-zinc-950"></span>
                    </button>
                    <div
                        onClick={() => setShowAccount(true)}
                        className="w-10 h-10 rounded-full bg-gradient-to-tr from-accent to-purple-600 border border-zinc-700 cursor-pointer hover:shadow-lg hover:shadow-accent/20 transition-all active:scale-95"
                        title="Mon compte"
                    ></div>
                </div>
            </header>

            <AccountPanel isOpen={showAccount} onClose={() => setShowAccount(false)} />
        </>
    );
};
