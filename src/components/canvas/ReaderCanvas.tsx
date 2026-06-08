import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';

export interface PageData {
    id: string;
    index: number;
    bitmap: ImageBitmap | null;
    width?: number;
    height?: number;
}

export interface ReaderCanvasHandle {
    scrollToPage: (index: number) => void;
    getCurrentPageIndex: () => number;
}

export interface ReaderCanvasProps {
    pages: PageData[];
    onPageVisible?: (index: number) => void;
    onPageHidden?: (index: number) => void;
    onCurrentPageChange?: (index: number) => void;
    oledInversion?: boolean;
    contrast?: number;
    readingDirection?: 'RTL' | 'LTR';
}

function computePageOffset(
    pages: PageData[],
    index: number,
    viewportW: number,
    viewportH: number,
    isPortrait: boolean,
): number {
    let offset = 0;
    for (let i = 0; i < index && i < pages.length; i++) {
        const page = pages[i];
        const pWidth = page.width || page.bitmap?.width || viewportW;
        const pHeight = page.height || page.bitmap?.height || viewportH;
        const isSpread = pWidth / pHeight > 1.2 && isPortrait;
        if (!isSpread) {
            const scale = viewportW / pWidth;
            offset += Math.ceil(pHeight * scale);
        } else {
            const halfWidth = pWidth / 2;
            const scale = viewportW / halfWidth;
            offset += Math.ceil(pHeight * scale) * 2;
        }
    }
    return offset;
}

export const ReaderCanvas = forwardRef<ReaderCanvasHandle, ReaderCanvasProps>(({
    pages,
    onPageVisible,
    onPageHidden,
    onCurrentPageChange,
    oledInversion = false,
    contrast = 1,
    readingDirection = 'RTL',
}, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Mutable state for the 60FPS loop, completely detached from React
    const state = useRef({
        scrollY: 0,
        maxScrollY: 0,
        viewportW: 0,
        viewportH: 0,
        dpr: 1,
        isPortrait: false,
        destroyedBitmaps: new WeakSet<ImageBitmap>(), // Fixed edge case: track the object ref, not the ID, to allow re-fetching!
        visiblePages: new Set<number>(),
        pageOffsets: [] as number[],
        lastReportedPage: -1,
    });

    useImperativeHandle(ref, () => ({
        scrollToPage: (index: number) => {
            const { viewportW, viewportH, isPortrait } = state.current;
            const offset = computePageOffset(propsRef.current.pages, index, viewportW, viewportH, isPortrait);
            state.current.scrollY = Math.max(0, Math.min(state.current.maxScrollY, offset));
        },
        getCurrentPageIndex: () => state.current.lastReportedPage,
    }), []);

    const touchState = useRef({
        active: false,
        startY: 0,
        lastY: 0,
        velocityY: 0,
        lastTime: 0,
    });

    // Track props inside a ref to access them inside requestAnimationFrame
    const propsRef = useRef({ pages, oledInversion, contrast, readingDirection, onPageVisible, onPageHidden, onCurrentPageChange });
    useEffect(() => {
        propsRef.current = { pages, oledInversion, contrast, readingDirection, onPageVisible, onPageHidden, onCurrentPageChange };
    }, [pages, oledInversion, contrast, readingDirection, onPageVisible, onPageHidden, onCurrentPageChange]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        // --- 1. ResizeObserver for Layout & HiDPI ---
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                const dpr = window.devicePixelRatio || 1;

                state.current.viewportW = width;
                state.current.viewportH = height;
                state.current.isPortrait = height > width;
                state.current.dpr = dpr;

                if (canvasRef.current) {
                    const canvas = canvasRef.current;
                    canvas.width = width * dpr;
                    canvas.height = height * dpr;
                    canvas.style.width = `${width}px`;
                    canvas.style.height = `${height}px`;

                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.scale(dpr, dpr);
                    }
                }
            }
        });
        observer.observe(container);

        // --- 2. Event Listeners for Scrolling ---
        const handleWheel = (e: WheelEvent) => {
            e.preventDefault();
            state.current.scrollY = Math.max(0, Math.min(state.current.maxScrollY, state.current.scrollY + e.deltaY));
        };

        const handleTouchStart = (e: TouchEvent) => {
            touchState.current.active = true;
            touchState.current.startY = e.touches[0].clientY;
            touchState.current.lastY = e.touches[0].clientY;
            touchState.current.lastTime = performance.now();
            touchState.current.velocityY = 0;
        };

        const handleTouchMove = (e: TouchEvent) => {
            e.preventDefault(); // Prevent native scroll
            if (!touchState.current.active) return;

            const currentY = e.touches[0].clientY;
            const deltaY = touchState.current.lastY - currentY;
            const currentTime = performance.now();
            const deltaTime = currentTime - touchState.current.lastTime;

            if (deltaTime > 0) {
                touchState.current.velocityY = deltaY / deltaTime; // px per ms
            }

            state.current.scrollY = Math.max(0, Math.min(state.current.maxScrollY, state.current.scrollY + deltaY));

            touchState.current.lastY = currentY;
            touchState.current.lastTime = currentTime;
        };

        const handleTouchEnd = () => {
            touchState.current.active = false;
            // Kinetic scrolling could be added here by applying velocity over time
            // For simplicity in this iteration, we stop on release.
        };

        container.addEventListener('wheel', handleWheel, { passive: false });
        container.addEventListener('touchstart', handleTouchStart, { passive: false });
        container.addEventListener('touchmove', handleTouchMove, { passive: false });
        container.addEventListener('touchend', handleTouchEnd);

        // --- 3. Context Loss Recovery ---
        let rafId: number;

        const handleContextLost = (e: Event) => {
            e.preventDefault();
            console.warn('ReaderCanvas: WebGL/2D Context Lost. Halting render loop.');
            cancelAnimationFrame(rafId);
        };

        const handleContextRestored = () => {
            console.log('ReaderCanvas: Context Restored. Re-initializing.');
            const dpr = window.devicePixelRatio || 1;
            const canvas = canvasRef.current;
            if (canvas) {
                canvas.width = state.current.viewportW * dpr;
                canvas.height = state.current.viewportH * dpr;
                const ctx = canvas.getContext('2d');
                if (ctx) ctx.scale(dpr, dpr);
            }
            // Discard destroyed bitmaps cache so they can be re-rendered if needed?
            // Usually the parent should be notified. Here we simply restart the loop.
            rafId = requestAnimationFrame(render);
        };

        const canvasEl = canvasRef.current;
        if (canvasEl) {
            canvasEl.addEventListener('contextlost', handleContextLost);
            canvasEl.addEventListener('contextrestored', handleContextRestored);
            canvasEl.addEventListener('webglcontextlost', handleContextLost);
            canvasEl.addEventListener('webglcontextrestored', handleContextRestored);
        }

        // --- 4. 60FPS Render Loop ---
        const render = () => {
            const canvas = canvasRef.current;
            if (!canvas) {
                rafId = requestAnimationFrame(render);
                return;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                rafId = requestAnimationFrame(render);
                return;
            }

            const { viewportW, viewportH, scrollY, isPortrait } = state.current;
            const { pages, readingDirection } = propsRef.current;

            // Clear canvas
            ctx.clearRect(0, 0, viewportW, viewportH);

            let currentYOffset = 0;
            const currentlyVisible = new Set<number>();

            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                const bitmap = page.bitmap;
                // If bitmap is destroyed locally, treat as null.
                const isDestroyed = bitmap ? state.current.destroyedBitmaps.has(bitmap) : false;
                const actualBitmap = (bitmap && !isDestroyed) ? bitmap : null;

                const pWidth = page.width || (actualBitmap?.width) || viewportW;
                const pHeight = page.height || (actualBitmap?.height) || viewportH; // fallback

                // Smart spread calculation
                let isSpread = false;
                if (pWidth / pHeight > 1.2 && isPortrait) {
                    isSpread = true;
                }

                // Layout dimensions
                let stepHeight = 0;
                if (!isSpread) {
                    // Normal page: scales to viewport width
                    const scale = viewportW / pWidth;
                    // FIX EDGE CASE: round heights up to prevent 1px sub-pixel gaps in Webtoon mode!
                    const scaledHeight = Math.ceil(pHeight * scale);
                    stepHeight = scaledHeight;

                    // Render if visible
                    const drawY = Math.round(currentYOffset - scrollY);
                    const isVisible = (drawY + scaledHeight > 0) && (drawY < viewportH);

                    if (isVisible) {
                        currentlyVisible.add(i);
                        if (actualBitmap) {
                            // Draw
                            ctx.drawImage(actualBitmap, 0, drawY, viewportW, scaledHeight);
                        }
                    } else if (actualBitmap) {
                        // Aggressive RAM management: destroy off-screen bitmaps
                        // Add a buffer of e.g. 1 viewport height
                        const isWayOffscreen = (drawY + scaledHeight < -viewportH) || (drawY > viewportH * 2);
                        if (isWayOffscreen) {
                            actualBitmap.close();
                            state.current.destroyedBitmaps.add(actualBitmap);
                        }
                    }
                } else {
                    // Spread page (splits into two half-pages vertically)
                    const halfWidth = pWidth / 2;
                    const scale = viewportW / halfWidth;
                    const scaledHeight = Math.ceil(pHeight * scale);
                    stepHeight = scaledHeight * 2; // Two vertical blocks

                    const drawY1 = Math.round(currentYOffset - scrollY);
                    const drawY2 = Math.round(currentYOffset + scaledHeight - scrollY);

                    const isFirstHalfVisible = (drawY1 + scaledHeight > 0) && (drawY1 < viewportH);
                    const isSecondHalfVisible = (drawY2 + scaledHeight > 0) && (drawY2 < viewportH);

                    if (isFirstHalfVisible || isSecondHalfVisible) {
                        currentlyVisible.add(i);
                    } else if (actualBitmap) {
                        const isWayOffscreen = (drawY2 + scaledHeight < -viewportH) || (drawY1 > viewportH * 2);
                        if (isWayOffscreen) {
                            actualBitmap.close();
                            state.current.destroyedBitmaps.add(actualBitmap);
                        }
                    }

                    if (actualBitmap && (isFirstHalfVisible || isSecondHalfVisible)) {
                        // RTL manga: drawn Right half first, then Left half
                        // LTR comic: draw Left half first, then Right half
                        const firstSourceX = readingDirection === 'RTL' ? halfWidth : 0;
                        const secondSourceX = readingDirection === 'RTL' ? 0 : halfWidth;

                        // Draw first half (top)
                        if (isFirstHalfVisible) {
                            ctx.drawImage(
                                actualBitmap,
                                firstSourceX, 0, halfWidth, pHeight, // sx, sy, sWidth, sHeight
                                0, drawY1, viewportW, scaledHeight // dx, dy, dWidth, dHeight
                            );
                        }
                        // Draw second half (bottom)
                        if (isSecondHalfVisible) {
                            ctx.drawImage(
                                actualBitmap,
                                secondSourceX, 0, halfWidth, pHeight,
                                0, drawY2, viewportW, scaledHeight
                            );
                        }
                    }
                }

                currentYOffset += stepHeight;
            }

            state.current.maxScrollY = Math.max(0, currentYOffset - viewportH);
            state.current.pageOffsets = pages.map((_, i) =>
                computePageOffset(pages, i, viewportW, viewportH, isPortrait)
            );

            // Report current page (closest to viewport center)
            const centerY = scrollY + viewportH / 2;
            let currentPageIdx = 0;
            for (let i = 0; i < pages.length; i++) {
                const start = state.current.pageOffsets[i] ?? 0;
                const nextStart = i + 1 < pages.length ? (state.current.pageOffsets[i + 1] ?? currentYOffset) : currentYOffset;
                if (centerY >= start && centerY < nextStart) {
                    currentPageIdx = i;
                    break;
                }
                if (i === pages.length - 1) currentPageIdx = i;
            }
            if (currentPageIdx !== state.current.lastReportedPage) {
                state.current.lastReportedPage = currentPageIdx;
                propsRef.current.onCurrentPageChange?.(currentPageIdx);
            }

            // Compute visibility diffs outside React
            const { visiblePages } = state.current;
            const { onPageVisible, onPageHidden } = propsRef.current;

            if (onPageVisible || onPageHidden) {
                for (const idx of currentlyVisible) {
                    if (!visiblePages.has(idx)) {
                        visiblePages.add(idx);
                        onPageVisible?.(idx);
                    }
                }
                for (const idx of visiblePages) {
                    if (!currentlyVisible.has(idx)) {
                        visiblePages.delete(idx);
                        onPageHidden?.(idx);
                    }
                }
            }

            // Kinetic scroll decay (simple implementation)
            if (!touchState.current.active && Math.abs(touchState.current.velocityY) > 0.1) {
                state.current.scrollY = Math.max(0, Math.min(state.current.maxScrollY, state.current.scrollY + touchState.current.velocityY * 16));
                touchState.current.velocityY *= 0.95; // Friction
            }

            rafId = requestAnimationFrame(render);
        };

        rafId = requestAnimationFrame(render);

        return () => {
            observer.disconnect();
            container.removeEventListener('wheel', handleWheel);
            container.removeEventListener('touchstart', handleTouchStart);
            container.removeEventListener('touchmove', handleTouchMove);
            container.removeEventListener('touchend', handleTouchEnd);

            if (canvasEl) {
                canvasEl.removeEventListener('contextlost', handleContextLost);
                canvasEl.removeEventListener('contextrestored', handleContextRestored);
                canvasEl.removeEventListener('webglcontextlost', handleContextLost);
                canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
            }

            cancelAnimationFrame(rafId);
        };
    }, []); // Run once on mount

    // Calculate CSS Filter for OLED / Contrast
    const cssFilter = `
    ${oledInversion ? 'invert(1) hue-rotate(180deg)' : ''} 
    contrast(${contrast})
  `.trim();

    return (
        <div
            ref={containerRef}
            style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                overflow: 'hidden', // Hide native scrollbar, managed by canvas
                backgroundColor: '#000', // OLED specific
            }}
        >
            <canvas
                ref={canvasRef}
                style={{
                    display: 'block',
                    // width/height 100% managed by JS and ResizeObserver, but basic styles here:
                    filter: cssFilter,
                    transform: 'translateZ(0)', // Force hardware acceleration
                    willChange: 'transform',
                }}
            />
        </div>
    );
});

ReaderCanvas.displayName = 'ReaderCanvas';
