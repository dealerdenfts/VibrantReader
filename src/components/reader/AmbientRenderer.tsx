import React, { useEffect, useState } from 'react';
import type { AmbientMode, AmbientDiffusion } from '../../store/useReaderStore';

interface AmbientRendererProps {
    mode: AmbientMode;
    intensity: number; // 0–100
    diffusion: AmbientDiffusion;
    imgRef: React.RefObject<HTMLImageElement | null>;
    currentPage: number;
    pageUrl: string | null;
    bitmap?: ImageBitmap | null;
}
const toHex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

/** Draws a CanvasImageSource into a sampling canvas */
function drawSourceToCanvas(
    source: CanvasImageSource,
    width: number,
    height: number,
    targetW: number,
    targetH: number,
    edgeOnly: boolean,
): ImageData | null {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || width <= 0 || height <= 0) return null;

    canvas.width = targetW;
    canvas.height = targetH;

    if (edgeOnly) {
        ctx.drawImage(source, 0, 0, 15, height, 0, 0, 15, targetH);
        ctx.drawImage(source, width - 15, 0, 15, height, 15, 0, 15, targetH);
        ctx.drawImage(source, 0, 0, width, 15, 30, 0, 30, Math.min(15, targetH));
    } else {
        ctx.drawImage(source, 0, 0, targetW, targetH);
    }

    return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function sampleAverageColorFromSource(source: CanvasImageSource, width: number, height: number, edgeOnly = false): string {
    const h = Math.min(height, 200);
    const data = drawSourceToCanvas(source, width, height, 60, h, edgeOnly);
    if (!data) return '#1a1a2e';

    const pixels = data.data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < pixels.length; i += 16) {
        r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
    }
    if (count === 0) return '#1a1a2e';
    return `#${toHex(r / count)}${toHex(g / count)}${toHex(b / count)}`;
}

function analyzeEmotionFromSource(source: CanvasImageSource, width: number, height: number): { color: string; tempo: 'calm' | 'dynamic' | 'neutral' } {
    const h = Math.min(height, 120);
    const data = drawSourceToCanvas(source, width, height, 80, h, false);
    if (!data) return { color: '#6B5B95', tempo: 'neutral' };

    const pixels = data.data;
    let lumSum = 0, lumSqSum = 0, count = 0;

    for (let i = 0; i < pixels.length; i += 16) {
        const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        lumSum += lum;
        lumSqSum += lum * lum;
        count++;
    }

    if (count === 0) return { color: '#6B5B95', tempo: 'neutral' };

    const avgLum = lumSum / count;
    const variance = (lumSqSum / count) - (avgLum * avgLum);
    const stdDev = Math.sqrt(Math.max(0, variance));

    if (avgLum < 90 && stdDev > 50) return { color: '#8B0000', tempo: 'dynamic' };
    if (avgLum < 60) return { color: '#4A0E0E', tempo: 'dynamic' };
    if (avgLum > 170 && stdDev < 40) return { color: '#9370DB', tempo: 'calm' };
    if (avgLum > 140) return { color: '#7B68AE', tempo: 'calm' };

    return { color: '#6B5B95', tempo: 'neutral' };
}

/**
 * Samples the average color from the entire image (or edges depending on mode).
 */
function sampleAverageColor(img: HTMLImageElement, edgeOnly: boolean = false): string {
    if (!img.naturalWidth) return '#1a1a2e';
    return sampleAverageColorFromSource(img, img.naturalWidth, img.naturalHeight, edgeOnly);
}



/**
 * Analyzes page luminance to derive an "emotional" color.
 * Dark + high contrast → action (crimson). Light + low contrast → calm (lavender).
 */
function analyzeEmotion(img: HTMLImageElement): { color: string; tempo: 'calm' | 'dynamic' | 'neutral' } {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !img.naturalWidth) return { color: '#6B5B95', tempo: 'neutral' };

    const w = 80;
    const h = Math.min(img.naturalHeight, 120);
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h).data;
    let lumSum = 0, lumSqSum = 0, count = 0;

    for (let i = 0; i < data.length; i += 16) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        lumSum += lum;
        lumSqSum += lum * lum;
        count++;
    }

    if (count === 0) return { color: '#6B5B95', tempo: 'neutral' };

    const avgLum = lumSum / count;
    const variance = (lumSqSum / count) - (avgLum * avgLum);
    const stdDev = Math.sqrt(Math.max(0, variance));

    // High contrast + dark → action
    if (avgLum < 90 && stdDev > 50) return { color: '#8B0000', tempo: 'dynamic' };
    // Very dark → tension
    if (avgLum < 60) return { color: '#4A0E0E', tempo: 'dynamic' };
    // Light + low contrast → calm
    if (avgLum > 170 && stdDev < 40) return { color: '#9370DB', tempo: 'calm' };
    // Medium → neutral
    if (avgLum > 140) return { color: '#7B68AE', tempo: 'calm' };

    return { color: '#6B5B95', tempo: 'neutral' };
}

/**
 * Applies time-of-day warm tinting to a hex color.
 */
function applyTimeTint(hexColor: string): string {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 18) return hexColor; // Daytime: no tint

    // Parse hex
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);

    let warmth = 0;
    if (hour >= 18 && hour < 22) warmth = 0.3; // Evening
    else warmth = 0.5; // Night

    // Blend toward warm amber (#FFB347)
    const tr = 255, tg = 179, tb = 71;
    const mr = r + (tr - r) * warmth;
    const mg = g + (tg - g) * warmth;
    const mb = b + (tb - b) * warmth;

    return `#${toHex(mr)}${toHex(mg)}${toHex(mb)}`;
}

export const AmbientRenderer: React.FC<AmbientRendererProps> = ({
    mode, intensity, diffusion, imgRef, currentPage, pageUrl, bitmap,
}) => {
    const [avgColor, setAvgColor] = useState('#1a1a2e');
    const [emotionData, setEmotionData] = useState<{ color: string; tempo: 'calm' | 'dynamic' | 'neutral' }>({ color: '#6B5B95', tempo: 'neutral' });
    const [bleedUrl, setBleedUrl] = useState<string | null>(null);

    // Generate bleed background URL from bitmap
    useEffect(() => {
        if (mode !== 'bleed' || !bitmap) {
            setBleedUrl(null);
            return;
        }
        let cancelled = false;
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(bitmap, 0, 0);
        canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 }).then((blob) => {
            if (cancelled) return;
            const url = URL.createObjectURL(blob);
            setBleedUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return url;
            });
        });
        return () => {
            cancelled = true;
            setBleedUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
            });
        };
    }, [mode, bitmap, currentPage]);

    // Sample colors from current page (bitmap or img)
    useEffect(() => {
        if (mode === 'off') return;

        const sampleFromBitmap = () => {
            if (!bitmap) return;
            if (mode === 'aura' || mode === 'env') {
                setAvgColor(sampleAverageColorFromSource(bitmap, bitmap.width, bitmap.height, false));
            }
            if (mode === 'bleed') {
                setAvgColor(sampleAverageColorFromSource(bitmap, bitmap.width, bitmap.height, true));
            }
            if (mode === 'emotion') {
                setEmotionData(analyzeEmotionFromSource(bitmap, bitmap.width, bitmap.height));
            }
        };

        if (bitmap) {
            sampleFromBitmap();
            return;
        }

        if (!imgRef.current) return;
        const img = imgRef.current;

        const sample = () => {
            if (mode === 'aura' || mode === 'env') {
                setAvgColor(sampleAverageColor(img, false));
            }
            if (mode === 'bleed') {
                setAvgColor(sampleAverageColor(img, true));
            }
            if (mode === 'emotion') {
                setEmotionData(analyzeEmotion(img));
            }
        };

        if (img.complete && img.naturalWidth > 0) {
            sample();
        } else {
            const handler = () => sample();
            img.addEventListener('load', handler);
            return () => img.removeEventListener('load', handler);
        }
    }, [mode, currentPage, imgRef, pageUrl, bitmap]);

    const opacityScale = intensity / 100;
    const spread = diffusion === 'spread';
    const blurBase = spread ? 100 : 60;
    const coverWidth = spread ? '50%' : '35%';

    if (mode === 'off') return null;

    // ========================
    // CONCEPT 1: AURA FOCUS
    // ========================
    if (mode === 'aura') {
        return (
            <>
                {/* Uniform color halo */}
                <div
                    className="absolute inset-0 pointer-events-none z-[0] transition-all duration-700"
                    style={{
                        background: `radial-gradient(ellipse at center, ${avgColor}${toHex(Math.round(opacityScale * 180))} 0%, transparent 70%)`,
                        filter: `blur(${blurBase}px)`,
                    }}
                />
                {/* Dark vignette — edges fade to pure black */}
                <div
                    className="absolute inset-0 pointer-events-none z-[1]"
                    style={{
                        background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${0.6 + opacityScale * 0.3}) 100%)`,
                    }}
                />
            </>
        );
    }

    // ========================
    // CONCEPT 2: CINEMATIC BLEED
    // ========================
    if (mode === 'bleed') {
        const displayUrl = bleedUrl ?? pageUrl;
        return (
            <>
                {displayUrl && (
                    <div className="absolute inset-0 pointer-events-none z-[0] overflow-hidden">
                        <img
                            src={displayUrl}
                            alt=""
                            className="absolute transition-all duration-300"
                            style={{
                                top: '50%',
                                left: '50%',
                                transform: 'translate(-50%, -50%) scale(1.5)',
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                filter: `blur(${blurBase - 20}px) saturate(1.3)`,
                                opacity: opacityScale * 0.6,
                            }}
                            draggable={false}
                        />
                    </div>
                )}
                {/* Dark vignette to focus on center */}
                <div
                    className="absolute inset-0 pointer-events-none z-[1]"
                    style={{
                        background: `radial-gradient(ellipse at center, transparent 35%, rgba(0,0,0,0.85) 100%)`,
                    }}
                />
            </>
        );
    }

    // ========================
    // CONCEPT 3: ENVIRONMENTAL LIGHT
    // ========================
    if (mode === 'env') {
        const tintedColor = applyTimeTint(avgColor);
        return (
            <>
                {/* Time-tinted halo */}
                <div
                    className="absolute inset-0 pointer-events-none z-[0] transition-all duration-1000"
                    style={{
                        background: `radial-gradient(ellipse at center, ${tintedColor}${toHex(Math.round(opacityScale * 160))} 0%, transparent 65%)`,
                        filter: `blur(${blurBase + 20}px)`,
                    }}
                />
                {/* Warm vignette */}
                <div
                    className="absolute inset-0 pointer-events-none z-[1]"
                    style={{
                        background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${0.7 + opacityScale * 0.2}) 100%)`,
                    }}
                />
            </>
        );
    }

    // ========================
    // CONCEPT 4: EMOTIONAL AMBIANCE
    // ========================
    if (mode === 'emotion') {
        const breathDuration = emotionData.tempo === 'dynamic' ? '1.8s' : emotionData.tempo === 'calm' ? '4s' : '3s';
        return (
            <>
                {/* Emotion-driven color halo with breathing animation */}
                <div
                    className="absolute inset-0 pointer-events-none z-[0] transition-[background] duration-700"
                    style={{
                        background: `radial-gradient(ellipse at center, ${emotionData.color}${toHex(Math.round(opacityScale * 200))} 0%, transparent 65%)`,
                        filter: `blur(${blurBase + 10}px)`,
                        animation: `ambient-breathe ${breathDuration} ease-in-out infinite`,
                    }}
                />
                {/* Side accent glow */}
                <div
                    className="absolute left-0 top-0 bottom-0 pointer-events-none z-[0] transition-all duration-700"
                    style={{
                        width: coverWidth,
                        background: `radial-gradient(ellipse at left center, ${emotionData.color}${toHex(Math.round(opacityScale * 120))} 0%, transparent 70%)`,
                        filter: `blur(${blurBase}px)`,
                        animation: `ambient-breathe ${breathDuration} ease-in-out infinite reverse`,
                    }}
                />
                <div
                    className="absolute right-0 top-0 bottom-0 pointer-events-none z-[0] transition-all duration-700"
                    style={{
                        width: coverWidth,
                        background: `radial-gradient(ellipse at right center, ${emotionData.color}${toHex(Math.round(opacityScale * 120))} 0%, transparent 70%)`,
                        filter: `blur(${blurBase}px)`,
                        animation: `ambient-breathe ${breathDuration} ease-in-out infinite`,
                    }}
                />
                {/* Dark vignette */}
                <div
                    className="absolute inset-0 pointer-events-none z-[1]"
                    style={{
                        background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.75) 100%)`,
                    }}
                />
            </>
        );
    }

    return null;
};
