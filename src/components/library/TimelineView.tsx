import React, { useMemo, useState, useEffect, memo } from 'react';
import type { LibraryItem } from '../../types/models';
import { UnifiedTimelineParser } from '../../utils/UnifiedTimelineParser';
import type { VolumeGroup, TimelineItem } from '../../utils/UnifiedTimelineParser';
import { ChevronDown, ChevronRight, BookOpen, FileText } from 'lucide-react';

interface TimelineViewProps {
    items: LibraryItem[];
    onItemClick: (item: LibraryItem) => void;
}

/**
 * Cover thumbnail for a timeline item.
 */
const CoverThumb = memo(({ item }: { item: LibraryItem }) => {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        if (item.coverBlob) {
            const u = URL.createObjectURL(item.coverBlob);
            Promise.resolve().then(() => setUrl(u));
            return () => URL.revokeObjectURL(u);
        }
    }, [item.coverBlob]);

    if (!url) {
        return (
            <div className="w-12 h-16 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5 text-zinc-600" />
            </div>
        );
    }

    return (
        <img src={url} alt={item.title} className="w-12 h-16 rounded-lg object-cover shrink-0" />
    );
});
CoverThumb.displayName = 'CoverThumb';

/**
 * A single clickable item card in the timeline.
 */
const TimelineItemCard: React.FC<{
    tItem: TimelineItem;
    onClick: (item: LibraryItem) => void;
    isChapter?: boolean;
}> = ({ tItem, onClick, isChapter }) => (
    <button
        onClick={() => onClick(tItem.libraryItem)}
        className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 hover:bg-zinc-800 border border-zinc-800/50 hover:border-accent/30 transition-all hover:scale-[1.01] active:scale-[0.99] text-left w-full group"
    >
        <CoverThumb item={tItem.libraryItem} />
        <div className="flex-1 min-w-0">
            <p className="text-white font-semibold text-sm truncate group-hover:text-accent transition-colors">
                {tItem.displayTitle}
            </p>
            <div className="flex items-center gap-2 mt-1">
                {tItem.volume !== null && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-accent/10 text-accent font-mono">
                        T.{tItem.volume}
                    </span>
                )}
                {tItem.chapter !== null && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono">
                        Ch.{tItem.chapter}
                    </span>
                )}
                {isChapter && (
                    <FileText className="w-3 h-3 text-zinc-500" />
                )}
            </div>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-accent transition-colors" />
    </button>
);

/**
 * A collapsible volume group showing the volume and its child chapters.
 */
const VolumeGroupCard: React.FC<{
    group: VolumeGroup;
    onClick: (item: LibraryItem) => void;
}> = ({ group, onClick }) => {
    const [expanded, setExpanded] = useState(true);
    const hasChapters = group.chapters.length > 0;

    return (
        <div className="mb-3">
            {/* Volume header */}
            {group.mainItem ? (
                <div className="flex items-center gap-2">
                    <TimelineItemCard tItem={group.mainItem} onClick={onClick} />
                    {hasChapters && (
                        <button
                            onClick={() => setExpanded(!expanded)}
                            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 transition-all shrink-0"
                            title={`${group.chapters.length} chapitres`}
                        >
                            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? '' : '-rotate-90'}`} />
                        </button>
                    )}
                </div>
            ) : (
                <div className="flex items-center gap-2 mb-2">
                    <span className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                        {group.displayTitle}
                    </span>
                    <div className="flex-1 h-px bg-zinc-800"></div>
                </div>
            )}

            {/* Child chapters — connected visually */}
            {hasChapters && expanded && (
                <div className="ml-6 mt-1 pl-4 border-l-2 border-accent/20 flex flex-col gap-1.5">
                    <span className="text-xs text-zinc-500 font-medium mb-0.5">
                        Suite → {group.chapters.length} chapitre{group.chapters.length > 1 ? 's' : ''}
                    </span>
                    {group.chapters.map((ch) => (
                        <TimelineItemCard key={ch.libraryItem.id} tItem={ch} onClick={onClick} isChapter />
                    ))}
                </div>
            )}
        </div>
    );
};

/**
 * TimelineView — Groups library items into a visual timeline using UnifiedTimelineParser.
 * Shows series as sections, volumes as cards, and loose chapters connected after volumes.
 */
export const TimelineView: React.FC<TimelineViewProps> = ({ items, onItemClick }) => {
    const timeline = useMemo(() => UnifiedTimelineParser.parseTimeline(items), [items]);

    if (timeline.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-zinc-500">
                <BookOpen className="w-12 h-12 mb-4 opacity-30" />
                <p className="font-medium">Aucune série détectée</p>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {timeline.map((series) => (
                <div key={series.seriesId}>
                    {/* Series header */}
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-1 h-8 rounded-full bg-accent"></div>
                        <div>
                            <h3 className="text-xl font-black text-white tracking-tight">{series.seriesTitle}</h3>
                            <p className="text-zinc-500 text-xs">
                                {series.groups.length} groupe{series.groups.length > 1 ? 's' : ''} • {
                                    series.groups.reduce((acc, g) => acc + (g.mainItem ? 1 : 0) + g.chapters.length, 0)
                                } éléments
                            </p>
                        </div>
                    </div>

                    {/* Volume groups */}
                    <div className="space-y-1">
                        {series.groups.map((group, idx) => (
                            <VolumeGroupCard key={`${series.seriesId}-g${idx}`} group={group} onClick={onItemClick} />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};
