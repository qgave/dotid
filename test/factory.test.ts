import { describe, it, expect } from 'vitest';
import { etch, isSupported } from '../src/index';

describe('etch()', () => {
    describe('Strategy', () => {
        const testCases = [
            { mode: undefined, expectedType: 'trace', opts: { mid: 0 }, expectedLen: 14 },
            { mode: 'timestamp', expectedType: 'trace', opts: { mid: 0 }, expectedLen: 14 },
            { mode: 'secure', expectedType: 'entropy', opts: {}, expectedLen: 22 },
            { mode: 'high-entropy', expectedType: 'entropy', opts: {}, expectedLen: 32 },
            { mode: 'distributed', expectedType: 'trace', opts: { mid: 1 }, expectedLen: 14 }
        ] as const;

        for (const { mode, opts, expectedLen } of testCases) {
            it(`${mode ?? 'default'} -> ${expectedLen} chars`, () => {
                const generator = etch({ mode: mode as any, ...opts });
                const id = generator.create();
                expect(id.length).toBe(expectedLen);
            });
        }
    });

    describe('Validation', () => {
        it('defaults mid to 0 with warning (timestamp)', () => {
            expect(() => etch({ mode: 'timestamp' })).not.toThrow();
        });

        it('throw missing mid (distributed)', () => {
            expect(() => etch({ mode: 'distributed' })).toThrow(/mid/);
        });

        it('throw unknown mode', () => {
            expect(() => etch({ mode: 'invalid' as any, mid: 0 })).toThrow(/unknown/);
        });

        const invalidLengths = [5.5, 4, 100];
        for (const length of invalidLengths) {
            it(`throw length ${length}`, () => {
                expect(() => etch({ length, mid: 0 })).toThrow();
            });
        }
    });

    describe('Config Passthrough', () => {
        it('epoch', () => {
            const customEpoch = 999999;
            const generator = etch({ epoch: customEpoch, mid: 0 }) as any;
            expect(generator.EPOCH).toBe(customEpoch);
        });
    });

    describe('Base Functionality', () => {
        it('platform support', () => {
            expect(isSupported()).toBe(true);
        });

        it('gen + validate', () => {
            const generator = etch({ mid: 0 });
            const id = generator.create();
            expect(typeof id).toBe('string');
            expect(generator.isValid(id)).toBe(true);
            expect(generator.isValid('invalid-id-string')).toBe(false);
        });

        it('returns truthy', () => {
            const id = etch({ mid: 0 }).create();
            expect(id).toBeTruthy();
            expect(id.length).toBeGreaterThan(0);
        });
    });
});

describe('createBatch Validation', () => {
    const generator = etch({ mid: 0 });

    it('reject NaN', () => {
        expect(() => generator.createBatch(NaN)).toThrow();
    });

    it('reject Infinity', () => {
        expect(() => generator.createBatch(Infinity)).toThrow();
    });

    it('reject -Infinity', () => {
        expect(() => generator.createBatch(-Infinity)).toThrow();
    });

    it('reject float', () => {
        expect(() => generator.createBatch(1.5)).toThrow();
    });

    it('reject unsafe int', () => {
        expect(() => generator.createBatch(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    });

    it('accept valid batch sizes', () => {
        expect(() => generator.createBatch(0)).not.toThrow();
        expect(generator.createBatch(5)).toHaveLength(5);
    });

    it('reject negative batch size', () => {
        expect(() => generator.createBatch(-1)).toThrow();
    });

    it('reject limit (max 100,000)', () => {
        expect(() => generator.createBatch(100001)).toThrow();
    });
});
