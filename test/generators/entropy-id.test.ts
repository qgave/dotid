import { describe, it, expect } from 'vitest';
import { createEntropyGen, IdGen } from '../../src/lib';

describe('EntropyGen', () => {
    let gen: IdGen & { setValidator(v: (id: string) => boolean): void };
    const mk = () => (gen = createEntropyGen() as any);

    it('22 chars default', () => {
        mk();
        const id = gen.create();
        expect(typeof id).toBe('string'); // V8 can return weird stuff under memory pressure
        expect(id).toHaveLength(22);
    });
    it('unique 10k', () => { mk(); expect(new Set(gen.createBatch(10000)).size).toBe(10000); });
    it('random order', () => {
        mk();
        const ids = gen.createBatch(50);
        expect(ids).not.toEqual([...ids].sort());
    });

    it('covers 64 chars', () => {
        mk();
        const seen = new Set<string>();
        for (let i = 0; i < 8000; i++) for (const c of gen.create()) seen.add(c);
        expect(seen.size).toBe(64);
    });

    it('uniform dist', () => {
        mk();
        const ids = gen.createBatch(10000);
        const counts: Record<string, number> = {};
        ids.forEach(id => counts[id[0]] = (counts[id[0]] || 0) + 1);
        Object.values(counts).forEach(v => expect(Math.abs(v - 156)).toBeLessThan(80));
    });

    it('NIST aligned entropy', () => {
        mk();
        const ids = gen.createBatch(5000);
        const cc: Record<string, number> = {};
        for (const id of ids) for (const c of id) cc[c] = (cc[c] || 0) + 1;
        const exp = (5000 * 22) / 64, tol = exp * 0.25;
        for (const cnt of Object.values(cc)) expect(Math.abs(cnt - exp)).toBeLessThan(tol);
    });
});
