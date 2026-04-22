import React from 'react';

interface HeroBannerProps {
    coverUrl?: string;
    title: string;
    subtitle?: string;
    onContinueReading?: () => void;
    onViewDetails?: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
    coverUrl,
    title,
    subtitle,
    onContinueReading,
    onViewDetails,
}) => {
    return (
        <div className="relative w-full h-[480px] rounded-[2rem] overflow-hidden mb-12 group">
            {/* Background Image Layer */}
            {coverUrl ? (
                <img
                    src={coverUrl}
                    alt="Hero Background"
                    className="absolute inset-0 w-full h-full object-cover opacity-70 scale-105 group-hover:scale-100 transition-transform duration-[1.5s] ease-out will-change-transform"
                />
            ) : (
                <div className="absolute inset-0 w-full h-full bg-zinc-900"></div>
            )}

            {/* 
        CRITICAL EDGE CASE FIX: Hardware-Isolated Glassmorphism Backdrop Filter 
        This prevents massive GPU overdraw on mobile devices by moving the blur to its own composite layer.
      */}
            <div
                className="absolute inset-0 bg-zinc-950/30 backdrop-blur-3xl"
                style={{
                    transform: 'translateZ(0)',
                    willChange: 'transform'
                }}
            ></div>

            {/* Gradient Overlay for blending into pure black bottom (OLED integration) */}
            <div className="absolute inset-0 bg-gradient-to-t from-oled via-oled/40 to-transparent"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-oled/80 via-transparent to-transparent"></div>

            {/* Content */}
            <div className="absolute inset-0 p-12 flex flex-col justify-end">
                {subtitle && (
                    <span className="text-accent font-bold tracking-widest text-xs mb-3 uppercase flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-accent animate-pulse"></span>
                        {subtitle}
                    </span>
                )}
                <h1 className="text-6xl font-black text-white drop-shadow-2xl tracking-tight mb-6 max-w-3xl leading-tight">
                    {title}
                </h1>
                <div className="flex gap-4 items-center mt-2">
                    <button
                        onClick={onContinueReading}
                        className="bg-white text-black px-8 py-3.5 rounded-full font-bold hover:bg-zinc-200 transition-all hover:scale-105 active:scale-95 shadow-xl shadow-white/10"
                    >
                        Continue Reading
                    </button>
                    <button
                        onClick={onViewDetails}
                        className="bg-zinc-800/50 backdrop-blur-md text-white px-8 py-3.5 rounded-full font-bold hover:bg-zinc-700/80 transition-all border border-zinc-600/50 hover:border-zinc-500 hover:scale-105 active:scale-95"
                    >
                        View Details
                    </button>
                </div>
            </div>
        </div>
    );
};
