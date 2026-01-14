import {
    createTraceGen,
    createEntropyGen,
    IdGen,
    IdString,
    TraceOpts,
    isSupported,
    sift,
    constantTimeCompare
} from './lib';

export {
    IdString,
    IdGen,
    createEntropyGen,
    createTraceGen,
    TraceOpts,
    isSupported,
    sift,
    constantTimeCompare
};

export type EtchMode = 'timestamp' | 'secure' | 'distributed' | 'high-entropy';

export interface EtchOpts {
    mode?: EtchMode;
    length?: number;
    epoch?: number;
    mid?: number;
}

export const etch = (opts: EtchOpts = {}): IdGen => {
    if (opts.length !== undefined) {
        if (!Number.isInteger(opts.length) || opts.length < 6 || opts.length > 64) {
            throw new Error('bad length');
        }
    }

    const mode = opts.mode ?? 'timestamp';

    if (mode === 'timestamp') {
        let mid = opts.mid;
        if (mid === undefined) {
            console.warn('[dotid] Warning: No `mid` (Machine ID) specified. Defaulting to 0.');
            mid = 0;
        }
        return createTraceGen({ epoch: opts.epoch, mid });
    }
    if (mode === 'secure') {
        return createEntropyGen(opts.length ?? 22);
    }
    if (mode === 'high-entropy') {
        return createEntropyGen(opts.length ?? 32);
    }
    if (mode === 'distributed') {
        if (opts.mid === undefined) throw new Error('distributed mode requires `mid` (0-63)');
        return createTraceGen({ mid: opts.mid, epoch: opts.epoch });
    }
    throw new Error(`unknown mode: ${mode}`);
};
