import type { LibraryItem } from '../types/models';
import { FuzzyMatcher } from './FuzzyMatcher';

export interface TimelineItem {
    libraryItem: LibraryItem;
    displayTitle: string;
    volume: number | null;
    chapter: number | null;
}

export interface VolumeGroup {
    volumeNumber: number | null; // null means 'Loose Chapters' or unknown
    mainItem?: TimelineItem; // The actual volume file if it exists
    displayTitle: string;
    chapters: TimelineItem[]; // The loose chapters that follow it
}

export interface TimelineSeries {
    seriesId: string;
    seriesTitle: string;
    groups: VolumeGroup[];
}

export class UnifiedTimelineParser {
    /**
     * Safely extracts a display name from the item, falling back to the filename 
     * to ensure null safety and prevent UI crashes (`undefined is not an object`).
     */
    private static getSafeDisplayName(item: LibraryItem): string {
        if (item.title && item.title.trim().length > 0) {
            return item.title;
        }

        if (item.filePath) {
            const parts = item.filePath.split(/[\\/]/);
            return parts[parts.length - 1] || 'Unknown File';
        }

        return 'Unknown Volume ' + (item.id || '');
    }

    /**
     * Parses the raw flat library items from SQLite into a visual Timeline.
     * Merges loose chapters following a volume into that volume's group.
     */
    public static parseTimeline(items: LibraryItem[]): TimelineSeries[] {
        // 1. Group items by seriesId
        const seriesMap = new Map<string, TimelineItem[]>();

        for (const item of items) {
            const displayTitle = this.getSafeDisplayName(item);
            const guessed = FuzzyMatcher.guessMetadata(displayTitle);

            const tItem: TimelineItem = {
                libraryItem: item,
                displayTitle: displayTitle,
                volume: item.volumeNumber ?? guessed.volume,
                chapter: guessed.chapter,
            };

            if (!seriesMap.has(item.seriesId)) {
                seriesMap.set(item.seriesId, []);
            }
            seriesMap.get(item.seriesId)!.push(tItem);
        }

        const result: TimelineSeries[] = [];

        // 2. For each series, sort and logically group volumes and loosely coupled chapters
        for (const [seriesId, rawItems] of seriesMap.entries()) {
            // Items arrive pre-sorted from the Dashboard.
            // We preserve that order and only group by series — no re-sorting.

            const groups: VolumeGroup[] = [];
            let currentGroup: VolumeGroup | null = null;
            let seriesTitle = 'Unknown Series';

            for (const tItem of rawItems) {
                // Try to guess a series title if not yet correctly set
                if (seriesTitle === 'Unknown Series' && tItem.displayTitle) {
                    const guessedSeries = FuzzyMatcher.guessMetadata(tItem.displayTitle).series;
                    if (guessedSeries && guessedSeries.length > 2) {
                        seriesTitle = guessedSeries;
                    }
                }

                const isVolumeFile = tItem.volume !== null && tItem.chapter === null; // Often strict volumes don't have chapter numbers
                // const isChapterFile = tItem.chapter !== null || (tItem.volume === null && tItem.chapter === null); // Implicitly a chapter if no volume

                if (tItem.volume !== null && (!currentGroup || currentGroup.volumeNumber !== tItem.volume)) {
                    // New volume boundary detected
                    currentGroup = {
                        volumeNumber: tItem.volume,
                        mainItem: isVolumeFile ? tItem : undefined,
                        displayTitle: isVolumeFile ? tItem.displayTitle : `Tome ${tItem.volume}`,
                        chapters: []
                    };
                    groups.push(currentGroup);

                    // If it was actually a chapter file that just happens to have a volume number associated (e.g. Vol 10 Ch 101)
                    if (!isVolumeFile) {
                        currentGroup.chapters.push(tItem);
                    }
                } else {
                    // No explicit volume change
                    if (!currentGroup) {
                        // No volume started yet, create a "Loose" or "Extras" group
                        currentGroup = {
                            volumeNumber: null,
                            displayTitle: 'Chapitres Isolés',
                            chapters: []
                        };
                        groups.push(currentGroup);
                    }

                    if (isVolumeFile && !currentGroup.mainItem) {
                        currentGroup.mainItem = tItem;
                        currentGroup.displayTitle = tItem.displayTitle;
                    } else {
                        currentGroup.chapters.push(tItem);
                    }
                }
            }

            result.push({
                seriesId,
                seriesTitle: seriesTitle || seriesId,
                groups
            });
        }

        return result;
    }
}
