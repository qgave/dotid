import { describe, it, expect } from 'vitest';
import { constantTimeCompare, isSupported, sift } from '../src/lib';

describe('Security Utils', () => {
    describe('constantTimeCompare', () => {
        it('true for identical strings', () => {
            expect(constantTimeCompare('secret-token', 'secret-token')).toBe(true);
        });

        it('false for different strings of same length', () => {
            expect(constantTimeCompare('secret-token', 'searet-token')).toBe(false);
        });

        it('false for strings of different length', () => {
            expect(constantTimeCompare('secret', 'secret-long')).toBe(false);
        });

        it('handles empty strings', () => {
            expect(constantTimeCompare('', '')).toBe(true);
            expect(constantTimeCompare('', 'a')).toBe(false);
        });

        it('handles large length differences', () => {
            expect(constantTimeCompare('short', 'muchlongerstring')).toBe(false);
            expect(constantTimeCompare('muchlongerstring', 'short')).toBe(false);
        });

        it('handles unicode and emojis', () => {
            expect(constantTimeCompare('héllo', 'héllo')).toBe(true);
            expect(constantTimeCompare('héllo', 'hello')).toBe(false);
            expect(constantTimeCompare('🔐secret', '🔐secret')).toBe(true);
            expect(constantTimeCompare('🔐secret', '🔑secret')).toBe(false);
        });

        it('handles very long strings', () => {
            const a = 'a'.repeat(10000);
            const b = 'a'.repeat(10000);
            const c = 'a'.repeat(9999) + 'b';
            expect(constantTimeCompare(a, b)).toBe(true);
            expect(constantTimeCompare(a, c)).toBe(false);
        });

        it('handles one empty string', () => {
            expect(constantTimeCompare('nonempty', '')).toBe(false);
            expect(constantTimeCompare('', 'nonempty')).toBe(false);
        });
    });

    describe('isSupported', () => {
        it('returns true in the current environment', () => {
            expect(isSupported()).toBe(true);
        });
    });
});

describe('sift', () => {
    it('accepts all if blacklist is empty', () => {
        const validator = sift([]);
        expect(validator('anyID123')).toBe(true);
        expect(validator('test-id_here')).toBe(true);
    });

    it('rejects blacklisted words', () => {
        const validator = sift(['bad']);
        expect(validator('bad')).toBe(false);
        expect(validator('badword')).toBe(false);
        expect(validator('notbad')).toBe(false);
        expect(validator('good')).toBe(true);
    });

    it('handles multiple blacklisted words', () => {
        const validator = sift(['bad', 'evil', 'wrong']);
        expect(validator('bad')).toBe(false);
        expect(validator('evil')).toBe(false);
        expect(validator('good')).toBe(true);
    });

    it('is case insensitive', () => {
        const validator = sift(['test']);
        expect(validator('TEST')).toBe(false);
        expect(validator('TeSt')).toBe(false);
    });

    it('normalizes hyphens and underscores', () => {
        const validator = sift(['bad']);
        expect(validator('b-a-d')).toBe(false);
        expect(validator('b-ad')).toBe(false);
        expect(validator('b_a_d')).toBe(false);
    });

    it('handles special characters literally', () => {
        const validator = sift(['a.b', 'c*d']);
        expect(validator('a.b')).toBe(false);
        expect(validator('axb')).toBe(true);
    });

    it('ignores empty strings in blacklist', () => {
        const validator = sift(['']);
        expect(validator('anything')).toBe(true);
    });

    it('handles single character blacklist', () => {
        const validator = sift(['a']);
        expect(validator('a')).toBe(false);
        expect(validator('abc')).toBe(false);
        expect(validator('bcd')).toBe(true);
    });
});
