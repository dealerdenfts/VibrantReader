import React, { useEffect, useState, useRef, useCallback, memo } from 'react';
import type { LibraryItem } from '../../types/models';

interface VirtualizedGridProps {
    items: LibraryItem[];
    onItemClick: (item: LibraryItem) => void;
}

const ITEM_WIDTH = 180;
const ITEM_HEIGHT = 270;
const GAP = 16;
const OVERSCAN = 5; // Extra rows to render above/below the viewport

/**
 * GridCell — A single manga card with skeleton loading and cover URL lifecycle.
 */
const GridCell = memo(({ item, onClick }: { item: LibraryItem; onClick: (i: LibraryItem) => void }) => {
    const [objectUrl, setObjectUrl] = useState<string | null>(null);

    useEffect(() => {
        if (item.coverBlob) {
            const url = URL.createObjectURL(item.coverBlob);
            Promise.resolve().then(() => setObjectUrl(url));
            return () => URL.revokeObjectURL(url);
        } else {
            Promise.resolve().then(() => setObjectUrl(null));
        }
    }, [item.coverBlob]);

    return (
        <div
            onClick={() => onClick(item)}
            className="relative rounded-2xl overflow-hidden cursor-pointer group bg-zinc-900 border border-zinc-800 hover:border-accent transition-all hover:scale-[1.02] active:scale-[0.98] hover:shadow-xl hover:shadow-accent/20"
            style={{ width: ITEM_WIDTH, height: ITEM_HEIGHT }}
        >
            {/* Skeleton or Cover */}
            {!item.coverBlob ? (
                <div className="absolute inset-0 bg-zinc-800/50 animate-pulse flex flex-col justify-end p-4">
                    <div className="w-8 h-8 rounded-full bg-zinc-700 mb-auto"></div>
                    <div className="h-4 bg-zinc-700 rounded w-3/4 mb-2"></div>
                    <div className="h-3 bg-zinc-700 rounded w-1/2"></div>
                </div>
            ) : (
                <>
                    <img
                        src={objectUrl || ''}
                        alt={item.title}
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-oled via-oled/40 to-transparent"></div>
                </>
            )}

            {/* Title overlay — always visible */}
            <div className="absolute bottom-0 left-0 right-0 p-3 transform translate-y-1 group-hover:translate-y-0 transition-transform">
                <h3 className="text-white font-bold text-xs truncate drop-shadow-md pb-1">{item.title}</h3>
                <div className="h-1 w-6 bg-accent rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
            </div>
        </div>
    );
});

GridCell.displayName = 'GridCell';

/**
 * VirtualizedGrid — Custom windowed grid using raw DOM measurement.
 * Replaces the broken react-window import with a simple intersection-based approach.
 */
export const VirtualizedGrid: React.FC<VirtualizedGridProps> = ({ items, onItemClick }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [visibleRange, setVisibleRange] = useState({ start: 0, end: 50 });
    const [columnCount, setColumnCount] = useState(5);

    // Calculate column count from container width
    const updateColumns = useCallback(() => {
        if (!containerRef.current) return;
        const width = containerRef.current.clientWidth;
        const cols = Math.max(1, Math.floor(width / (ITEM_WIDTH + GAP)));
        setColumnCount(cols);
    }, []);

    // Measure on mount + resize
    useEffect(() => {
        updateColumns();
        const observer = new ResizeObserver(updateColumns);
        if (containerRef.current) observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, [updateColumns]);

    // Handle scroll — calculate which rows are visible
    const handleScroll = useCallback(() => {
        if (!containerRef.current) return;
        const { scrollTop, clientHeight } = containerRef.current;
        const rowHeight = ITEM_HEIGHT + GAP;
        const firstVisibleRow = Math.floor(scrollTop / rowHeight);
        const visibleRows = Math.ceil(clientHeight / rowHeight);

        const startRow = Math.max(0, firstVisibleRow - OVERSCAN);
        const endRow = firstVisibleRow + visibleRows + OVERSCAN;

        setVisibleRange({
            start: startRow * columnCount,
            end: Math.min(items.length, endRow * columnCount),
        });
    }, [columnCount, items.length]);

    // Re-calculate visible range when items change
    useEffect(() => {
        handleScroll();
    }, [handleScroll, items.length]);

    const totalRows = Math.ceil(items.length / columnCount);
    const totalHeight = totalRows * (ITEM_HEIGHT + GAP);

    // Build visible items
    const visibleItems = [];
    for (let i = visibleRange.start; i < visibleRange.end && i < items.length; i++) {
        const row = Math.floor(i / columnCount);
        const col = i % columnCount;

        visibleItems.push(
            <div
                key={items[i].id}
                style={{
                    position: 'absolute',
                    top: row * (ITEM_HEIGHT + GAP),
                    left: col * (ITEM_WIDTH + GAP),
                    width: ITEM_WIDTH,
                    height: ITEM_HEIGHT,
                }}
            >
                <GridCell item={items[i]} onClick={onItemClick} />
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            onScroll={handleScroll}
            className="w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar"
            style={{ position: 'relative' }}
        >
            <div style={{ height: totalHeight, position: 'relative', width: '100%' }}>
                {visibleItems}
            </div>
        </div>
    );
};
