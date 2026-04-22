import { describe, it, expect } from 'vitest';
import { UnifiedTimelineParser } from './UnifiedTimelineParser';
import type { LibraryItem } from '../types/models';

describe('UnifiedTimelineParser', () => {

    const mockItem = (overrides: Partial<LibraryItem>): LibraryItem => ({
        id: 'uuid',
        seriesId: 'series1',
        type: 'manga',
        title: '',
        volumeNumber: null,
        chapterNumber: null,
        author: null,
        year: null,
        sortOrder: 0,
        tags: [],
        coverThumb: null,
        coverBlob: null,
        filePath: '',
        ...overrides
    });

    describe('Null Safety and Name resolution', () => {
        it('falls back to file path if title is completely absent', () => {
            const items = [
                mockItem({ filePath: '/mangas/AttackOnTitan/chapter_101.cbz' })
            ];
            const result = UnifiedTimelineParser.parseTimeline(items);

            expect(result[0].groups[0].chapters[0].displayTitle).toBe('chapter_101.cbz');
        });

        it('doesn\'t throw undefined is not an object if item lacks everything', () => {
            const items = [
                mockItem({ id: 'fallback123', filePath: undefined as any })
            ];
            const result = UnifiedTimelineParser.parseTimeline(items);
            expect(result[0].groups[0].chapters[0].displayTitle).toBe('Unknown Volume fallback123');
        });
    });

    describe('Grouping logic', () => {
        it('merges loose chapters cleanly into the prior volume group', () => {
            const items = [
                mockItem({ sortOrder: 1, title: 'Naruto - Tome 10', volumeNumber: 10 }),
                mockItem({ sortOrder: 2, title: 'Naruto - Chapitre 101' }),
                mockItem({ sortOrder: 3, title: 'Naruto - Chapitre 102' }),
                mockItem({ sortOrder: 4, title: 'Naruto - Tome 11', volumeNumber: 11 }),
            ];

            const parsed = UnifiedTimelineParser.parseTimeline(items);

            expect(parsed.length).toBe(1);
            expect(parsed[0].groups.length).toBe(2);

            const vol10Group = parsed[0].groups[0];
            expect(vol10Group.volumeNumber).toBe(10);
            expect(vol10Group.mainItem?.displayTitle).toBe('Naruto - Tome 10');
            expect(vol10Group.chapters.length).toBe(2); // Chapters 101 and 102
            expect(vol10Group.chapters[0].chapter).toBe(101);
            expect(vol10Group.chapters[1].chapter).toBe(102);

            const vol11Group = parsed[0].groups[1];
            expect(vol11Group.volumeNumber).toBe(11);
            expect(vol11Group.mainItem?.displayTitle).toBe('Naruto - Tome 11');
            expect(vol11Group.chapters.length).toBe(0);
        });

        it('creates a loose chapters group if chapters appear before any volume', () => {
            const items = [
                mockItem({ sortOrder: 1, title: 'Naruto - Chapitre 01' }),
                mockItem({ sortOrder: 2, title: 'Naruto - Chapitre 02' }),
                mockItem({ sortOrder: 3, title: 'Naruto - Tome 2', volumeNumber: 2 }),
            ];

            const parsed = UnifiedTimelineParser.parseTimeline(items);

            expect(parsed[0].groups.length).toBe(2);
            expect(parsed[0].groups[0].volumeNumber).toBe(null); // Loose group
            expect(parsed[0].groups[0].chapters.length).toBe(2);
            expect(parsed[0].groups[1].volumeNumber).toBe(2);
        });
    });
});
