import React, { useEffect, useState } from 'react';
import { CharacterService } from '../../services/CharacterService';
import { useReaderStore } from '../../store/useReaderStore';
import { X, Shield, User, Star } from 'lucide-react';

interface CharacterPanelProps {
    isOpen: boolean;
    onClose: () => void;
}

/**
 * CharacterPanel — X-Ray Anti-Spoiler character panel.
 * Fetches characters from Anilist and filters descriptions based on current reading position.
 */
export const CharacterPanel: React.FC<CharacterPanelProps> = ({ isOpen, onClose }) => {
    const currentVolume = useReaderStore((s) => s.currentVolume);
    const [characters, setCharacters] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || !currentVolume) return;

        const fetchCharacters = async () => {
            setIsLoading(true);
            setError(null);

            // Extract series name from the title
            const seriesTitle = currentVolume.title
                .replace(/\s*-?\s*\d+\s*$/, '') // Remove trailing volume number
                .replace(/\s*tome\s*\d+/i, '')
                .replace(/\s*vol\.?\s*\d+/i, '')
                .trim();

            try {
                const chars = await CharacterService.getCharacters(
                    seriesTitle,
                    currentVolume.volumeNumber
                );
                setCharacters(chars);
            } catch (err: any) {
                setError(err.message || 'Impossible de charger les personnages');
            }

            setIsLoading(false);
        };

        fetchCharacters();
    }, [isOpen, currentVolume]);

    const roleLabel = (role: string): string => {
        switch (role) {
            case 'MAIN': return 'Principal';
            case 'SUPPORTING': return 'Secondaire';
            case 'BACKGROUND': return 'Figurant';
            default: return role;
        }
    };

    const roleColor = (role: string): string => {
        switch (role) {
            case 'MAIN': return 'text-amber-400 bg-amber-500/10';
            case 'SUPPORTING': return 'text-blue-400 bg-blue-500/10';
            default: return 'text-zinc-400 bg-zinc-800';
        }
    };

    return (
        <>
            {/* Backdrop */}
            {isOpen && <div className="fixed inset-0 bg-black/50 z-[90] backdrop-blur-sm" onClick={onClose} />}

            {/* Panel */}
            <div
                className="fixed top-0 right-0 bottom-0 w-[420px] bg-zinc-950 border-l border-zinc-800 z-[95] transition-transform duration-300 overflow-y-auto"
                style={{ transform: isOpen ? 'translateX(0)' : 'translateX(100%)' }}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-zinc-800 sticky top-0 bg-zinc-950/95 backdrop-blur-md z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                            <Shield className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-white">X-Ray Personnages</h2>
                            <p className="text-xs text-zinc-500">
                                Anti-spoiler — limité au Tome {currentVolume?.volumeNumber || '?'}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-zinc-800 text-zinc-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 space-y-3">
                    {isLoading && (
                        <div className="flex flex-col items-center justify-center py-16">
                            <div className="w-8 h-8 border-3 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin mb-4"></div>
                            <p className="text-zinc-500 text-sm">Recherche sur Anilist...</p>
                        </div>
                    )}

                    {error && (
                        <div className="text-center py-12">
                            <p className="text-red-400 text-sm">{error}</p>
                        </div>
                    )}

                    {!isLoading && !error && characters.length === 0 && (
                        <div className="text-center py-16">
                            <User className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
                            <p className="text-zinc-500 text-sm font-medium">Aucun personnage trouvé</p>
                            <p className="text-zinc-600 text-xs mt-1">Essayez avec un titre de série différent</p>
                        </div>
                    )}

                    {characters.map((char) => (
                        <div
                            key={char.id}
                            className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 hover:border-zinc-700 transition-all"
                        >
                            <div className="flex gap-3">
                                {/* Character image */}
                                {char.image && (
                                    <img
                                        src={char.image}
                                        alt={char.name}
                                        className="w-16 h-20 rounded-xl object-cover shrink-0 bg-zinc-800"
                                        crossOrigin="anonymous"
                                    />
                                )}
                                <div className="flex-1 min-w-0">
                                    <h3 className="text-white font-bold text-sm">{char.name}</h3>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${roleColor(char.role)}`}>
                                            {roleLabel(char.role)}
                                        </span>
                                        {char.favourites > 0 && (
                                            <span className="text-xs text-zinc-500 flex items-center gap-1">
                                                <Star className="w-3 h-3" /> {char.favourites.toLocaleString()}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Description — filtered for anti-spoiler */}
                            {char.description && (
                                <div className="mt-3 text-zinc-400 text-xs leading-relaxed">
                                    {char.description.length > 300
                                        ? char.description.slice(0, 300) + '...'
                                        : char.description}
                                    {char.description.includes('[Suite masquée') && (
                                        <span className="inline-flex items-center gap-1 text-emerald-400 mt-1">
                                            <Shield className="w-3 h-3" /> Anti-spoiler actif
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
};
