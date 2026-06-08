import React, { useEffect, useRef } from 'react';

interface PageBitmapViewProps {
    bitmap: ImageBitmap | null;
    className?: string;
    imgRef?: React.RefObject<HTMLImageElement | null>;
    alt?: string;
}

/**
 * Renders an ImageBitmap on a canvas (scaled to fit) and optionally
 * mirrors it to a hidden <img> for AmbientRenderer color sampling.
 */
export const PageBitmapView: React.FC<PageBitmapViewProps> = ({
    bitmap,
    className = 'max-h-full max-w-full object-contain',
    imgRef,
    alt = 'Page',
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const hiddenImgRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !bitmap) return;

        const maxW = canvas.parentElement?.clientWidth ?? bitmap.width;
        const maxH = canvas.parentElement?.clientHeight ?? bitmap.height;
        const scale = Math.min(maxW / bitmap.width, maxH / bitmap.height, 1);
        const w = Math.round(bitmap.width * scale);
        const h = Math.round(bitmap.height * scale);

        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(bitmap, 0, 0, w, h);
        }

        const hiddenImg = imgRef?.current ?? hiddenImgRef.current;
        if (hiddenImg) {
            const offscreen = new OffscreenCanvas(bitmap.width, bitmap.height);
            const offCtx = offscreen.getContext('2d');
            if (offCtx) {
                offCtx.drawImage(bitmap, 0, 0);
                offscreen.convertToBlob({ type: 'image/jpeg', quality: 0.8 }).then((blob) => {
                    const url = URL.createObjectURL(blob);
                    hiddenImg.src = url;
                    hiddenImg.onload = () => URL.revokeObjectURL(url);
                });
            }
        }
    }, [bitmap, imgRef]);

    if (!bitmap) {
        return (
            <div className="flex items-center justify-center w-full h-full">
                <div className="w-10 h-10 border-4 border-accent/30 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <>
            <canvas
                ref={canvasRef}
                className={className}
                aria-label={alt}
            />
            <img ref={imgRef ?? hiddenImgRef} alt="" className="hidden" aria-hidden="true" />
        </>
    );
};
