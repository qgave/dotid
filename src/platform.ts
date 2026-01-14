export const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined';

export const isNode = typeof process !== 'undefined' && process.versions?.node != null;

export const hasWebCrypto = (): boolean =>
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function';
