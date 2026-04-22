import React, { useRef, useState } from 'react';
import { useLayoutStore, defaultPositions } from '../../store/useLayoutStore';
import type { ElementPosition } from '../../store/useLayoutStore';

interface Props {
    id: string;
    children: React.ReactNode;
    defaultPos?: ElementPosition;
    keepAspect?: boolean;
    className?: string;
}

export const DraggableElement: React.FC<Props> = ({ id, children, defaultPos, keepAspect, className = '' }) => {
    const isEditMode = useLayoutStore((state) => state.isEditMode);
    const rawPos = useLayoutStore((state) => state.positions[id]);
    
    const storeDefault = defaultPositions[id];
    const fallback = defaultPos || storeDefault || { top: 0, left: 0, width: 10, height: 10 };
    // Merge safely so we never miss properties if state had a partial update
    const pos = { ...fallback, ...(rawPos || {}) };
    const updatePosition = useLayoutStore((state) => state.updatePosition);
    
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    
    const startRef = useRef({ x: 0, y: 0, top: 0, left: 0, width: 0, height: 0 });

    // If a default element is missing from state but doesn't have '_copy_', it's a newly added feature, not a deleted one.
    const isDeleted = rawPos?.hidden || (id.includes('_copy_') && defaultPositions[id] && !rawPos);
    if (isDeleted) return null;

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, type: 'drag' | 'resize') => {
        if (!isEditMode) return;
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        
        if (type === 'drag') setIsDragging(true);
        if (type === 'resize') setIsResizing(true);
        
        startRef.current = {
            x: e.clientX,
            y: e.clientY,
            top: pos.top,
            left: pos.left,
            width: pos.width,
            height: pos.height
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isEditMode || (!isDragging && !isResizing)) return;
        
        const container = document.getElementById('pixel-art-container');
        if (!container) return;
        const rect = container.getBoundingClientRect();
        
        const deltaX = e.clientX - startRef.current.x;
        const deltaY = e.clientY - startRef.current.y;
        
        const deltaPctX = (deltaX / rect.width) * 100;
        const deltaPctY = (deltaY / rect.height) * 100;

        if (isDragging) {
            updatePosition(id, {
                left: startRef.current.left + deltaPctX,
                top: startRef.current.top + deltaPctY
            });
        } else if (isResizing) {
            updatePosition(id, {
                width: Math.max(1, startRef.current.width + deltaPctX),
                height: keepAspect ? pos.height : Math.max(1, startRef.current.height + deltaPctY)
            });
        }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isEditMode) return;
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        setIsDragging(false);
        setIsResizing(false);
    };

    return (
        <div 
            className={`absolute pointer-events-auto ${className} ${isEditMode ? 'ring-2 ring-red-500 bg-red-500/10 z-[100]' : ''} ${isDragging ? 'cursor-grabbing' : isEditMode ? 'cursor-grab' : ''}`}
            style={{ 
                top: `${pos.top}%`, 
                left: `${pos.left}%`, 
                width: `${pos.width}%`, 
                height: keepAspect ? 'auto' : `${pos.height}%`,
                touchAction: isEditMode ? 'none' : 'auto'
            }}
            onPointerDown={(e) => handlePointerDown(e, 'drag')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
        >
            {isEditMode && (
                <div className="absolute -top-6 left-0 bg-red-500 text-white text-[10px] px-1 rounded font-sans whitespace-nowrap z-50 flex items-center gap-2">
                    <span>{id} ({pos.left.toFixed(2)}%, {pos.top.toFixed(2)}% | w:{pos.width.toFixed(2)}% h:{pos.height.toFixed(2)}%)</span>
                    <button 
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            useLayoutStore.getState().duplicateAsset(id);
                        }}
                        className="bg-black/20 hover:bg-black/40 px-1 rounded cursor-pointer pointer-events-auto"
                        title="Dupliquer"
                    >
                        +
                    </button>
                    <button 
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            useLayoutStore.getState().removeAsset(id);
                        }}
                        className="bg-red-500/80 hover:bg-red-500 px-1 rounded cursor-pointer pointer-events-auto"
                        title="Supprimer"
                    >
                        ×
                    </button>
                </div>
            )}
            
            {/* Capture clicks to avoid triggering children actions while editing */}
            {isEditMode && <div className="absolute inset-0 z-40" />}
            
            <div className={`w-full h-full ${isEditMode ? 'pointer-events-none' : ''}`}>
                {children}
            </div>
            
            {isEditMode && (
                <div 
                    className="absolute bottom-0 right-0 w-6 h-6 bg-red-500 cursor-nwse-resize rounded-tl-full z-50 shadow-lg"
                    onPointerDown={(e) => { e.stopPropagation(); handlePointerDown(e, 'resize'); }}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                />
            )}
        </div>
    );
};
