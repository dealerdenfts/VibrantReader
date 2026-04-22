import { describe, it, expect } from 'vitest';
import { FuzzyMatcher } from './FuzzyMatcher';

describe('FuzzyMatcher', () => {
    describe('cleanTitle', () => {
        it('removes chaotic tags completely', () => {
            expect(FuzzyMatcher.cleanTitle('[ScanTrad] Naruto - Tome 10 (FR)')).toBe('Naruto - Tome 10');
            expect(FuzzyMatcher.cleanTitle('(Team-X) L\'Attaque des Titans Chapitre 101.5 [WebRip]')).toBe('L\'Attaque des Titans Chapitre 101.5');
        });

        it('works with extensions', () => {
            expect(FuzzyMatcher.cleanTitle('MyHeroAcademia-v05.cbz')).toBe('MyHeroAcademia-v05');
            expect(FuzzyMatcher.cleanTitle('Solo Leveling Volume 1.epub')).toBe('Solo Leveling Volume 1');
        });
    });

    describe('extractVolumeNumber', () => {
        it('extracts normal volumes', () => {
            expect(FuzzyMatcher.extractVolumeNumber('Tome 10')).toBe(10);
            expect(FuzzyMatcher.extractVolumeNumber('Vol 1')).toBe(1);
            expect(FuzzyMatcher.extractVolumeNumber('Volume 12')).toBe(12);
            expect(FuzzyMatcher.extractVolumeNumber('v05')).toBe(5);
            expect(FuzzyMatcher.extractVolumeNumber('T01')).toBe(1);
        });

        it('extracts decimal volumes correctly using \\d+(\\.\\d+)?', () => {
            expect(FuzzyMatcher.extractVolumeNumber('Tome 10.5')).toBe(10.5);
            expect(FuzzyMatcher.extractVolumeNumber('Vol 1.25')).toBe(1.25);
        });
    });

    describe('extractChapterNumber', () => {
        it('extracts standard chapters', () => {
            expect(FuzzyMatcher.extractChapterNumber('Chapitre 101')).toBe(101);
            expect(FuzzyMatcher.extractChapterNumber('Ch 02')).toBe(2);
            expect(FuzzyMatcher.extractChapterNumber('c10')).toBe(10);
        });

        it('extracts decimal chapters safely', () => {
            expect(FuzzyMatcher.extractChapterNumber('Chapitre 101.5')).toBe(101.5);
            expect(FuzzyMatcher.extractChapterNumber('Ch. 12.1')).toBe(12.1);
        });

        it('falls back if no explicit "chapter" word is presented', () => {
            expect(FuzzyMatcher.extractChapterNumber('Naruto 105')).toBe(105);
            expect(FuzzyMatcher.extractChapterNumber('Naruto 105.5')).toBe(105.5);
        });
    });

    describe('guessMetadata', () => {
        it('correctly guesses all info from ScanTrad formatted string', () => {
            const result = FuzzyMatcher.guessMetadata('[ScanTrad] Naruto - Tome 10 Chapitre 105.5 (FR).cbz');
            expect(result.series).toBe('Naruto');
            expect(result.volume).toBe(10);
            expect(result.chapter).toBe(105.5);
        });

        it('extracts series without confusing chapters when string has dashes', () => {
            const result = FuzzyMatcher.guessMetadata('L\'attaque des titans - Ch. 12.5');
            expect(result.series).toBe('L\'attaque des titans');
            expect(result.chapter).toBe(12.5);
            expect(result.volume).toBe(null);
        });
    });

    describe('Similarity Match (Levenshtein)', () => {
        it('matches correctly despite typo', () => {
            const matchResult = FuzzyMatcher.getBestMatch('L\'attaque des titans', ['Shingeki no Kyojin', 'L\'Attaque des Titans', 'Attack on Titan']);
            expect(matchResult?.match).toBe('L\'Attaque des Titans');
        });

        it('returns closest hit even if everything is bad', () => {
            const matchResult = FuzzyMatcher.getBestMatch('MyHeroAcaddemia', ['Boku no hero academia', 'My Hero Academia', 'Naruto'], 0);
            expect(matchResult?.match).toBe('My Hero Academia');
        });
    });
});
