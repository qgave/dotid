import { describe, it, expect } from 'vitest';
import { createTraceGen, IdGen } from '../../src/lib';

type TGen = IdGen & { getMid(): number | undefined };
const mk = (opts: any = {}): TGen => createTraceGen({ mid: 0, ...opts }) as TGen;

describe('TraceGen', () => {
    describe('Timestamp Mode', () => {
        it('len=14', () => expect(mk().create()).toHaveLength(14));
        it('URL-safe chars', () => expect(mk().create()).toMatch(/^[A-Za-z0-9_-]+$/));
        it('returns string', () => expect(typeof mk().create()).toBe('string'));
        it('unique on seq call', () => { const g = mk(); expect(g.create()).not.toBe(g.create()); });
        it('chronological 95%', () => {
            const g = mk(), ids = g.createBatch(100), ts = ids.map(id => id.substring(0, 7));
            let inc = 0; for (let i = 0; i < ts.length - 1; i++) if (ts[i] <= ts[i + 1]) inc++;
            expect(inc / (ts.length - 1)).toBeGreaterThan(0.95);
        });
    });

    describe('createBatch', () => {
        it('n=1', () => expect(mk().createBatch(1)).toHaveLength(1));
        it('n=10', () => expect(mk().createBatch(10)).toHaveLength(10));
        it('1000 unique', () => expect(new Set(mk().createBatch(1000)).size).toBe(1000));
        it('zero', () => expect(mk().createBatch(0)).toHaveLength(0));
        it('throw 0.5', () => expect(() => mk().createBatch(0.5)).toThrow('bad n'));
        it('throw 10.9', () => expect(() => mk().createBatch(10.9)).toThrow('bad n'));
        it('throw -1', () => expect(() => mk().createBatch(-1)).toThrow());
        it('throw 100001', () => expect(() => mk().createBatch(100001)).toThrow());
    });

    describe('isValid', () => {
        it('pass valid', () => { const g = mk(); expect(g.isValid(g.create())).toBe(true); });
        it('fail len 5', () => expect(mk().isValid('abcde')).toBe(false));
        it('fail len 12', () => expect(mk().isValid('a'.repeat(12))).toBe(false));
        it('fail len 13', () => expect(mk().isValid('a'.repeat(13))).toBe(false));
        it('fail len 15', () => expect(mk().isValid('a'.repeat(15))).toBe(false));
        it('fail !', () => expect(mk().isValid('a'.repeat(13) + '!')).toBe(false));
        it('fail null', () => expect(mk().isValid(null as any)).toBe(false));
        it('fail undefined', () => expect(mk().isValid(undefined as any)).toBe(false));
        it('fail number', () => expect(mk().isValid(123 as any)).toBe(false));
    });

    describe('Clock Drift', () => {
        it('generate IDs successfully', () => {
            const g = mk();
            const id1 = g.create();
            const id2 = g.create();
            expect(id1).toHaveLength(14);
            expect(id2).toHaveLength(14);
            expect(id1).not.toBe(id2);
        });
        it('handle overflow async', async () => {
            const g = mk();
            // Generate many IDs quickly to potentially trigger overflow handling
            const ids = await Promise.all(
                Array(100).fill(0).map(() => g.createAsync())
            );
            expect(ids.length).toBe(100);
            expect(new Set(ids).size).toBe(100); // All unique
        });
    });

    describe('Epoch', () => {
        it('default 2024', () => expect((mk() as any).EPOCH).toBe(1704067200000));
        it('zero', () => expect((mk({ epoch: 0 }) as any).EPOCH).toBe(0));
        it('custom', () => {
            const f = Date.now() + 100000;
            expect((mk({ epoch: f }) as any).EPOCH).toBe(f);
        });
    });

    describe('Distributed Mode', () => {
        it('mid required', () => expect(() => createTraceGen({} as any)).toThrow(/mid/));
        it('mid 0', () => expect(mk({ mid: 0 }).getMid()).toBe(0));
        it('mid 63', () => expect(mk({ mid: 63 }).getMid()).toBe(63));
        it('throw -1', () => expect(() => mk({ mid: -1 })).toThrow());
        it('throw 64', () => expect(() => mk({ mid: 64 })).toThrow());
        it('throw 1.1', () => expect(() => mk({ mid: 1.1 })).toThrow());
        it('throw NaN', () => expect(() => mk({ mid: NaN })).toThrow());
        it('14 chars', () => expect(mk({ mid: 0 }).create()).toHaveLength(14));
        it('embed mid', () => expect(mk({ mid: 10 }).create()[7]).toBe('K'));
        it('no collision', () => {
            const g0 = mk({ mid: 0 }), g5 = mk({ mid: 5 });
            const set = new Set([...g0.createBatch(100), ...g5.createBatch(100)]);
            expect(set.size).toBe(200);
        });
    });

    describe('DoS Protection', () => {
        it('handle high throughput sync', () => {
            const g = mk();
            // Generate many IDs quickly
            const ids = g.createBatch(1000);
            expect(ids.length).toBe(1000);
            expect(new Set(ids).size).toBe(1000); // All unique
        });
        it('handle high throughput async', async () => {
            const g = mk();
            // Generate many IDs concurrently
            const ids = await Promise.all(
                Array(1000).fill(0).map(() => g.createAsync())
            );
            expect(ids.length).toBe(1000);
            expect(new Set(ids).size).toBe(1000); // All unique
        });
    });
});
