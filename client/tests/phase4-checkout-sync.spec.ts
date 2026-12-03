import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeDuplicateLocalePath,
    stripLocalePrefix,
} from '../src/lib/localePath.ts';
import { buildCheckoutFailureUrl } from '../src/lib/paymentPolling.ts';
import { flushAllOfflineQueues } from '../src/services/syncEngine.ts';

test('stripLocalePrefix and normalizeDuplicateLocalePath collapse /en/en/checkout and mixed locale prefixes cleanly', () => {
    assert.equal(stripLocalePrefix('/en/checkout'), '/checkout');
    assert.equal(stripLocalePrefix('/en/en/checkout'), '/checkout');
    assert.equal(stripLocalePrefix('/pt/pt/checkout'), '/checkout');
    assert.equal(stripLocalePrefix('/en/pt/checkout'), '/checkout');
    assert.equal(stripLocalePrefix('/en/en'), '/');
    assert.equal(stripLocalePrefix('/checkout'), '/checkout');

    const dupEn = normalizeDuplicateLocalePath('/en/en/checkout');
    assert.equal(dupEn.locale, 'en');
    assert.equal(dupEn.normalizedPathname, '/en/checkout');
    assert.equal(dupEn.wasDuplicate, true);

    const cleanEn = normalizeDuplicateLocalePath('/en/checkout');
    assert.equal(cleanEn.locale, 'en');
    assert.equal(cleanEn.normalizedPathname, '/en/checkout');
    assert.equal(cleanEn.wasDuplicate, false);
});

test('buildCheckoutFailureUrl without localizePath returns router-relative /checkout path safe under /en basename', () => {
    const url = buildCheckoutFailureUrl({
        subscriptionId: 'TOREX-99',
        method: 'card',
        tier: 'PRO',
        cycle: 'MONTHLY',
        reason: 'cancelled',
    });
    assert.equal(url.startsWith('/checkout?'), true);
    assert.equal(url.includes('/en/checkout'), false);
    assert.equal(url.includes('payment_status=failed'), true);
});

test('flushAllOfflineQueues never deadlocks when navigator.locks returns null or offline', async () => {
    const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const origStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

    const storageMap = new Map<string, string>();
    let lockCallCount = 0;

    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: (k: string) => (storageMap.has(k) ? storageMap.get(k)! : null),
            setItem: (k: string, v: string) => storageMap.set(k, String(v)),
            removeItem: (k: string) => storageMap.delete(k),
        },
    });

    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
            onLine: true,
            locks: {
                request: async (_name: string, _opts: any, cb: (lock: any) => Promise<void>) => {
                    lockCallCount += 1;
                    // Simulate another tab holding the lock on the first two attempts
                    await cb(null);
                },
            },
        },
    });

    try {
        await flushAllOfflineQueues();
        await flushAllOfflineQueues();
        assert.equal(lockCallCount, 2, 'flushPromise must clear in outer finally so subsequent flushes are not deadlocked');

        // Also test early return when unauthenticated without leaving flushPromise stuck
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            value: { onLine: true },
        });
        await flushAllOfflineQueues();
        await flushAllOfflineQueues();
    } finally {
        if (origNavDesc) {
            Object.defineProperty(globalThis, 'navigator', origNavDesc);
        } else {
            delete (globalThis as any).navigator;
        }
        if (origStorageDesc) {
            Object.defineProperty(globalThis, 'localStorage', origStorageDesc);
        } else {
            delete (globalThis as any).localStorage;
        }
    }
});
