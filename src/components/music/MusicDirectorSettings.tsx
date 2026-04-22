import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Key, Eye, EyeOff, CheckCircle, XCircle, Loader2, Plus, X, Trash2, Sparkles } from 'lucide-react';
import { useMusicStore } from '../../store/useMusicStore';
import { testGeminiConnection, getModelName } from '../../services/music/GeminiService';
import { clearAllCaches } from '../../services/music/MusicDirectorEngine';
import { AVAILABLE_GENRES } from '../../types/music';

/**
 * Music Director settings section for the main SettingsPanel.
 * Handles: API key, custom prompt, favorite artists, genres, albums, cache management.
 */
export const MusicDirectorSettings: React.FC = () => {
    const { profile, updateProfile } = useMusicStore();

    const [showKey, setShowKey] = useState(false);
    const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
    const [testError, setTestError] = useState<string | null>(null);
    const [artistInput, setArtistInput] = useState('');
    const [albumInput, setAlbumInput] = useState('');
    const [cacheCleared, setCacheCleared] = useState(false);

    const artistInputRef = useRef<HTMLInputElement>(null);
    const albumInputRef = useRef<HTMLInputElement>(null);

    // Auto-test on mount if key exists
    useEffect(() => {
        if (profile.geminiApiKey.length >= 10 && testStatus === 'idle') {
            handleTestConnection();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleTestConnection = useCallback(async () => {
        if (!profile.geminiApiKey || profile.geminiApiKey.trim().length < 10) {
            setTestStatus('error');
            setTestError('Clé API trop courte');
            return;
        }

        setTestStatus('testing');
        setTestError(null);

        const result = await testGeminiConnection(profile.geminiApiKey);
        if (result.ok) {
            setTestStatus('ok');
            setTestError(null);
        } else {
            setTestStatus('error');
            setTestError(result.error);
        }
    }, [profile.geminiApiKey]);

    const handleApiKeyChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        updateProfile({ geminiApiKey: e.target.value });
        setTestStatus('idle');
        setTestError(null);
    }, [updateProfile]);

    const handlePromptChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        updateProfile({ customPrompt: e.target.value });
    }, [updateProfile]);

    const addArtist = useCallback(() => {
        const value = artistInput.trim();
        if (!value) return;
        if (profile.favoriteArtists.includes(value)) { setArtistInput(''); return; }
        updateProfile({ favoriteArtists: [...profile.favoriteArtists, value] });
        setArtistInput('');
        artistInputRef.current?.focus();
    }, [artistInput, profile.favoriteArtists, updateProfile]);

    const removeArtist = useCallback((artist: string) => {
        updateProfile({ favoriteArtists: profile.favoriteArtists.filter((a) => a !== artist) });
    }, [profile.favoriteArtists, updateProfile]);

    const addAlbum = useCallback(() => {
        const value = albumInput.trim();
        if (!value) return;
        if (profile.favoriteAlbums.includes(value)) { setAlbumInput(''); return; }
        updateProfile({ favoriteAlbums: [...profile.favoriteAlbums, value] });
        setAlbumInput('');
        albumInputRef.current?.focus();
    }, [albumInput, profile.favoriteAlbums, updateProfile]);

    const removeAlbum = useCallback((album: string) => {
        updateProfile({ favoriteAlbums: profile.favoriteAlbums.filter((a) => a !== album) });
    }, [profile.favoriteAlbums, updateProfile]);

    const toggleGenre = useCallback((genre: string) => {
        const current = profile.favoriteGenres;
        if (current.includes(genre)) {
            updateProfile({ favoriteGenres: current.filter((g) => g !== genre) });
        } else {
            updateProfile({ favoriteGenres: [...current, genre] });
        }
    }, [profile.favoriteGenres, updateProfile]);

    const handleClearCache = useCallback(async () => {
        const count = await clearAllCaches();
        setCacheCleared(true);
        setTimeout(() => setCacheCleared(false), 2000);
        console.log(`[Settings] Cleared ${count} cached analyses`);
    }, []);

    const handleArtistKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') { e.preventDefault(); addArtist(); }
    }, [addArtist]);

    const handleAlbumKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') { e.preventDefault(); addAlbum(); }
    }, [addAlbum]);

    return (
        <div>
            {/* Section Header */}
            <div className="flex items-center gap-2 mb-6">
                <Sparkles className="w-5 h-5 text-accent" />
                <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest">AI Music Director</h3>
            </div>

            {/* ── API Key ── */}
            <div className="mb-6">
                <label className="block text-xs text-zinc-500 font-medium mb-2">
                    Clé API Google AI Studio
                    <span className="text-zinc-700 ml-1">({getModelName()})</span>
                </label>
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" />
                        <input
                            type={showKey ? 'text' : 'password'}
                            value={profile.geminiApiKey}
                            onChange={handleApiKeyChange}
                            placeholder="AIza..."
                            className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-sm focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 placeholder:text-zinc-700 transition-all"
                            autoComplete="off"
                            spellCheck={false}
                        />
                        <button
                            onClick={() => setShowKey(!showKey)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-zinc-800 text-zinc-600 hover:text-zinc-400 transition-colors"
                            type="button"
                        >
                            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                    </div>
                    <button
                        onClick={handleTestConnection}
                        disabled={testStatus === 'testing' || profile.geminiApiKey.length < 5}
                        className="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 transition-all text-xs font-medium whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5"
                    >
                        {testStatus === 'testing' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : testStatus === 'ok' ? (
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                        ) : testStatus === 'error' ? (
                            <XCircle className="w-3.5 h-3.5 text-red-400" />
                        ) : null}
                        Tester
                    </button>
                </div>
                {testStatus === 'ok' && (
                    <p className="text-[10px] text-emerald-400 mt-1.5 font-medium">✓ Connecté — {getModelName()}</p>
                )}
                {testStatus === 'error' && testError && (
                    <p className="text-[10px] text-red-400 mt-1.5">{testError}</p>
                )}
            </div>

            {/* ── Custom Prompt ── */}
            <div className="mb-6">
                <label className="block text-xs text-zinc-500 font-medium mb-2">
                    Instructions personnalisées
                </label>
                <textarea
                    value={profile.customPrompt}
                    onChange={handlePromptChange}
                    placeholder="Ex: Utilise des OST de jeux vidéo, préfère du lo-fi pour les scènes calmes..."
                    rows={3}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-sm resize-none focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 placeholder:text-zinc-700 transition-all leading-relaxed"
                    spellCheck={false}
                />
            </div>

            {/* ── Favorite Artists ── */}
            <div className="mb-6">
                <label className="block text-xs text-zinc-500 font-medium mb-2">
                    Artistes favoris
                </label>
                <div className="flex gap-2 mb-2">
                    <input
                        ref={artistInputRef}
                        type="text"
                        value={artistInput}
                        onChange={(e) => setArtistInput(e.target.value)}
                        onKeyDown={handleArtistKeyDown}
                        placeholder="Nom de l'artiste..."
                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-sm focus:outline-none focus:border-accent placeholder:text-zinc-700 transition-all"
                    />
                    <button
                        onClick={addArtist}
                        disabled={!artistInput.trim()}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-accent hover:border-accent/50 transition-all disabled:opacity-30 disabled:pointer-events-none"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>
                {profile.favoriteArtists.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {profile.favoriteArtists.map((artist) => (
                            <span
                                key={artist}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/10 border border-accent/20 text-accent text-xs font-medium"
                            >
                                {artist}
                                <button
                                    onClick={() => removeArtist(artist)}
                                    className="p-0.5 rounded hover:bg-accent/20 transition-colors"
                                >
                                    <X className="w-2.5 h-2.5" />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Favorite Albums/OST ── */}
            <div className="mb-6">
                <label className="block text-xs text-zinc-500 font-medium mb-2">
                    Albums / OST favoris
                </label>
                <div className="flex gap-2 mb-2">
                    <input
                        ref={albumInputRef}
                        type="text"
                        value={albumInput}
                        onChange={(e) => setAlbumInput(e.target.value)}
                        onKeyDown={handleAlbumKeyDown}
                        placeholder="Ex: Expedition 33 OST..."
                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-sm focus:outline-none focus:border-accent placeholder:text-zinc-700 transition-all"
                    />
                    <button
                        onClick={addAlbum}
                        disabled={!albumInput.trim()}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-accent hover:border-accent/50 transition-all disabled:opacity-30 disabled:pointer-events-none"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>
                {profile.favoriteAlbums.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {profile.favoriteAlbums.map((album) => (
                            <span
                                key={album}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 text-xs font-medium"
                            >
                                {album}
                                <button
                                    onClick={() => removeAlbum(album)}
                                    className="p-0.5 rounded hover:bg-purple-500/20 transition-colors"
                                >
                                    <X className="w-2.5 h-2.5" />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Genre Chips ── */}
            <div className="mb-6">
                <label className="block text-xs text-zinc-500 font-medium mb-2">
                    Genres préférés
                </label>
                <div className="flex flex-wrap gap-1.5">
                    {AVAILABLE_GENRES.map((genre) => {
                        const isSelected = profile.favoriteGenres.includes(genre);
                        return (
                            <button
                                key={genre}
                                onClick={() => toggleGenre(genre)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${isSelected
                                        ? 'bg-accent/15 border-accent/40 text-accent'
                                        : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-600 hover:text-zinc-400'
                                    }`}
                            >
                                {genre}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ── Cache Management ── */}
            <div>
                <button
                    onClick={handleClearCache}
                    className="flex items-center gap-2 w-full py-2.5 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:border-red-500/30 transition-all text-xs font-medium"
                >
                    <Trash2 className="w-3.5 h-3.5" />
                    {cacheCleared ? '✓ Cache vidée !' : 'Vider le cache des analyses'}
                </button>
            </div>
        </div>
    );
};
