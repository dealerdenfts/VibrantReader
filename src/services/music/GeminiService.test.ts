import { describe, it, expect } from 'vitest';
import { selectPagesForAnalysis } from './GeminiService';

describe('selectPagesForAnalysis', () => {
    it('returns all indices when under the limit', () => {
        expect(selectPagesForAnalysis(10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    it('always includes first and last page when sampling', () => {
        const indices = selectPagesForAnalysis(200);
        expect(indices[0]).toBe(0);
        expect(indices[indices.length - 1]).toBe(199);
        expect(indices.length).toBeLessThanOrEqual(80);
    });

    it('returns sorted unique indices', () => {
        const indices = selectPagesForAnalysis(500);
        const sorted = [...indices].sort((a, b) => a - b);
        expect(indices).toEqual(sorted);
        expect(new Set(indices).size).toBe(indices.length);
    });
});
