import { isNode, hasWebCrypto } from './platform.js';

declare const __brand: unique symbol;
export type IdString = string & { readonly [__brand]: 'Id' };

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export const rndInt = (max: number): number => {
    if (!Number.isInteger(max) || max <= 0) throw new Error('bad max');
    if (max === 1) return 0;

    if (isNode) {
        try {
            const crypto = require('crypto');
            if (crypto?.randomInt) return crypto.randomInt(0, max);
        } catch { }
    }

    if (!hasWebCrypto()) throw new Error('no crypto');

    const range = max;
    const bits = Math.ceil(Math.log2(range));
    const bytes = Math.ceil(bits / 8);
    if (bytes > 65536) throw new Error('range too large');

    const maxVal = Math.pow(256, bytes);
    const limit = maxVal - (maxVal % range);
    const buf = new Uint8Array(bytes);
    let val: number;

    do {
        globalThis.crypto.getRandomValues(buf);
        val = 0;
        for (let i = 0; i < bytes; i++) val = (val * 256) + buf[i];
    } while (val >= limit);

    return val % range;
};

const defer = (): Promise<void> => {
    if (typeof setImmediate === 'function') return new Promise(r => setImmediate(r));
    if (typeof MessageChannel === 'function') {
        return new Promise(r => {
            const ch = new MessageChannel();
            ch.port1.onmessage = () => r();
            ch.port2.postMessage(null);
        });
    }
    return new Promise(r => setTimeout(r, 0));
};

export const enc64 = (num: number, len: number): string => {
    let s = '';
    let n = num;
    for (let i = 0; i < len; i++) {
        s = ABC[n & 63] + s;
        n = Math.floor(n / 64);
    }
    return s;
};

export const valid64 = (id: string): boolean => {
    if (typeof id !== 'string' || !id.length) return false;
    for (let i = 0; i < id.length; i++) {
        const c = id.charCodeAt(i);
        const ok = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95;
        if (!ok) return false;
    }
    return true;
};

export const isSupported = (): boolean =>
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function';

export const constantTimeCompare = (a: string, b: string): boolean => {
    const MAX = 32768;
    if (a.length > MAX || b.length > MAX) return false;

    const enc = new TextEncoder();
    const aBuf = enc.encode(a);
    const bBuf = enc.encode(b);
    const maxLen = Math.max(aBuf.length, bBuf.length);

    if (
        typeof globalThis.crypto !== 'undefined' &&
        'timingSafeEqual' in globalThis.crypto &&
        typeof (globalThis.crypto as any).timingSafeEqual === 'function'
    ) {
        const pA = new Uint8Array(maxLen);
        const pB = new Uint8Array(maxLen);
        pA.set(aBuf);
        pB.set(bBuf);
        const lenMatch = aBuf.length === bBuf.length ? 1 : 0;
        const cntMatch = (globalThis.crypto as any).timingSafeEqual(pA, pB) ? 1 : 0;
        return (lenMatch & cntMatch) === 1;
    }

    let diff = aBuf.length ^ bBuf.length;
    for (let i = 0; i < maxLen; i++) diff |= (aBuf[i] ?? 0) ^ (bBuf[i] ?? 0);
    return diff === 0;
};

export const sift = (blacklist: string[]): ((id: string) => boolean) => {
    if (!blacklist?.length) return () => true;
    const norm = blacklist.filter(w => w?.length).map(w => w.toLowerCase());
    if (!norm.length) return () => true;
    return (id: string) => {
        const target = id.replace(/[-_]/g, '').toLowerCase();
        for (const bad of norm) if (target.includes(bad)) return false;
        return true;
    };
}


export interface IdGen {
    create(): IdString;
    createAsync(): Promise<IdString>;
    isValid(id: string): boolean;
    createBatch(n: number): IdString[];
}

const MAX_VAL_TRIES = 100;

export const createEntropyGen = (len = 22): IdGen & { setValidator(v: (id: string) => boolean): void } => {
    if (!Number.isInteger(len) || len < 6 || len > 64) throw new Error('bad len');

    let validator: ((id: string) => boolean) | null = null;

    const gen = () => {
        let s = '';
        for (let i = 0; i < len; i++) s += ABC[rndInt(64)];
        return s;
    };

    return {
        setValidator(v: (id: string) => boolean) {
            validator = v;
        },

        create(): IdString {
            for (let i = 0; i < MAX_VAL_TRIES; i++) {
                const id = gen();
                if (!validator || validator(id)) return id as IdString;
            }
            throw new Error('val fail');
        },

        async createAsync(): Promise<IdString> {
            return this.create();
        },

        createBatch(n: number): IdString[] {
            if (!Number.isSafeInteger(n) || n < 0 || n > 100000) throw new Error('bad n');
            return Array.from({ length: n }, () => this.create());
        },

        isValid(id: string): boolean {
            return typeof id === 'string' && id.length === len && valid64(id);
        }
    };
};

export interface TraceOpts {
    epoch?: number;
    mid: number;
}

export const createTraceGen = (opts: TraceOpts): IdGen & { EPOCH: number; getMid(): number | undefined } => {
    const EPOCH = opts.epoch ?? 1704067200000;
    const mid = opts.mid;

    if (!Number.isInteger(mid) || mid < 0 || mid > 63) {
        throw new Error('mid (0-63) required');
    }

    const MAX_SQ = 4095;
    let lastTime = -1;
    let sequence = rndInt(256);

    const build = (ts: number, sq: number): IdString => {
        const tsPart = enc64(ts, 7);
        const midPart = enc64(mid, 1);
        const seqPart = enc64(sq, 2);
        const rndPart = enc64(rndInt(16777216), 4);
        return (tsPart + midPart + seqPart + rndPart) as IdString;
    };

    const tickSync = (): { ts: number; sq: number } => {
        let ts = Date.now() - EPOCH;

        if (ts < lastTime) {
            const drift = lastTime - ts;
            if (drift <= 10) {
                const waitUntil = Date.now() + drift;
                while (Date.now() < waitUntil) { }
                ts = Date.now() - EPOCH;
            } else if (drift > 1000) {
                throw new Error(`clock rollback: ${drift}ms`);
            } else {
                ts = lastTime;
            }
        }

        if (ts === lastTime) {
            if (sequence >= MAX_SQ) throw new Error('seq overflow, use createAsync()');
            sequence++;
        } else {
            sequence = 0;
            lastTime = ts;
        }

        return { ts, sq: sequence };
    };

    const tickAsync = async (): Promise<{ ts: number; sq: number }> => {
        let ts = Date.now() - EPOCH;

        if (ts < lastTime) {
            const drift = lastTime - ts;
            if (drift > 1000) throw new Error(`clock rollback: ${drift}ms`);
            ts = lastTime;
        }

        while (ts === lastTime && sequence >= MAX_SQ) {
            await defer();
            ts = Date.now() - EPOCH;
        }

        if (ts === lastTime) {
            sequence++;
        } else {
            sequence = 0;
            lastTime = ts;
        }

        return { ts, sq: sequence };
    };

    return {
        EPOCH,
        getMid: () => mid,

        create() {
            const { ts, sq: s } = tickSync();
            return build(ts, s);
        },

        async createAsync() {
            const { ts, sq: s } = await tickAsync();
            return build(ts, s);
        },

        createBatch(n: number) {
            if (!Number.isSafeInteger(n) || n < 0 || n > 100000) throw new Error('bad n');
            return Array.from({ length: n }, () => this.create());
        },

        isValid(id: string) {
            return typeof id === 'string' && id.length === 14 && valid64(id);
        }
    };
};
