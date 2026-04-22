import React, { useRef, useEffect } from 'react';
import { Sun, Sparkles, Film, Moon, Heart, X } from 'lucide-react';
import { useReaderStore } from '../../store/useReaderStore';
import type { AmbientMode } from '../../store/useReaderStore';

interface AmbientModePanelProps {
    isOpen: boolean;
    onClose: () => void;
}

const MODE_OPTIONS: { id: AmbientMode; label: string; desc: string; icon: React.ReactNode; color: string }[] = [
    { id: 'off', label: 'Off', desc: 'Désactivé', icon: <X className="w-4 h-4" />, color: 'text-zinc-500' },
    { id: 'aura', label: 'Aura', desc: 'Halo doux & uniforme', icon: <Sparkles className="w-4 h-4" />, color: 'text-cyan-400' },
    { id: 'bleed', label: 'Cinematic', desc: 'Page en fond flouté', icon: <Film className="w-4 h-4" />, color: 'text-amber-400' },
    { id: 'env', label: 'Ambiance', desc: 'Adapté jour/nuit', icon: <Moon className="w-4 h-4" />, color: 'text-orange-400' },
    { id: 'emotion', label: 'Émotion', desc: 'Couleur émotionnelle', icon: <Heart className="w-4 h-4" />, color: 'text-purple-400' },
];

export const AmbientModePanel: React.FC<AmbientModePanelProps> = ({ isOpen, onClose }) => {
    const ambientMode = useReaderStore((s) => s.ambientMode);
    const ambientIntensity = useReaderStore((s) => s.ambientIntensity);
    const ambientDiffusion = useReaderStore((s) => s.ambientDiffusion);
    const setAmbientMode = useReaderStore((s) => s.setAmbientMode);
    const setAmbientIntensity = useReaderStore((s) => s.setAmbientIntensity);
    const setAmbientDiffusion = useReaderStore((s) => s.setAmbientDiffusion);

    const panelRef = useRef<HTMLDivElement>(null);

    // Close on click outside
    useEffect(() => {
        if (!isOpen) return;
        const handleClick = (e: MouseEvent) => {
            if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
                onClose();
            }
        };
        const timer = setTimeout(() => document.addEventListener('mousedown', handleClick), 100);
        return () => { clearTimeout(timer); document.removeEventListener('mousedown', handleClick); };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            ref={panelRef}
            className="absolute right-0 top-full mt-2 w-72 bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 rounded-2xl shadow-2xl shadow-black/60 p-4 z-50"
            style={{ animation: 'fade-in-down 150ms ease-out' }}
        >
            {/* Header */}
            <div className="flex items-center gap-2 mb-4">
                <Sun className="w-4 h-4 text-accent" />
                <span className="text-sm font-bold text-white">Mode Ambiant</span>
            </div>

            {/* Mode Cards */}
            <div className="grid grid-cols-5 gap-1.5 mb-5">
                {MODE_OPTIONS.map((opt) => (
                    <button
                        key={opt.id}
                        onClick={() => setAmbientMode(opt.id)}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl text-center transition-all duration-200 ${ambientMode === opt.id
                            ? 'bg-accent/20 border border-accent/50 shadow-lg shadow-accent/10'
                            : 'bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700'
                            }`}
                        title={opt.desc}
                    >
                        <span className={ambientMode === opt.id ? 'text-accent' : opt.color}>
                            {opt.icon}
                        </span>
                        <span className={`text-[10px] font-semibold leading-tight ${ambientMode === opt.id ? 'text-accent' : 'text-zinc-400'
                            }`}>
                            {opt.label}
                        </span>
                    </button>
                ))}
            </div>

            {/* Active mode description */}
            {ambientMode !== 'off' && (
                <p className="text-xs text-zinc-500 mb-4 px-1">
                    {MODE_OPTIONS.find(o => o.id === ambientMode)?.desc}
                </p>
            )}

            {/* Intensity Slider */}
            <div className={`mb-4 transition-opacity ${ambientMode === 'off' ? 'opacity-30 pointer-events-none' : ''}`}>
                <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-zinc-400">Intensité</span>
                    <span className="text-xs font-mono text-accent">{ambientIntensity}%</span>
                </div>
                <input
                    type="range"
                    min="0"
                    max="100"
                    value={ambientIntensity}
                    onChange={(e) => setAmbientIntensity(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-zinc-800 rounded-full appearance-none cursor-pointer accent-accent
                        [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
                        [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:shadow-lg
                        [&::-webkit-slider-thumb]:shadow-accent/40 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-zinc-950
                        [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-transform
                        [&::-webkit-slider-thumb]:hover:scale-125"
                />
            </div>

            {/* Diffusion Toggle */}
            <div className={`transition-opacity ${ambientMode === 'off' ? 'opacity-30 pointer-events-none' : ''}`}>
                <span className="text-xs font-medium text-zinc-400 mb-2 block">Diffusion</span>
                <div className="flex rounded-xl overflow-hidden border border-zinc-800">
                    <button
                        onClick={() => setAmbientDiffusion('focused')}
                        className={`flex-1 px-3 py-2 text-xs font-semibold transition-all ${ambientDiffusion === 'focused'
                            ? 'bg-accent/20 text-accent border-r border-accent/30'
                            : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300 border-r border-zinc-800'
                            }`}
                    >
                        Focalisé
                    </button>
                    <button
                        onClick={() => setAmbientDiffusion('spread')}
                        className={`flex-1 px-3 py-2 text-xs font-semibold transition-all ${ambientDiffusion === 'spread'
                            ? 'bg-accent/20 text-accent'
                            : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
                            }`}
                    >
                        Étalé
                    </button>
                </div>
            </div>
        </div>
    );
};
