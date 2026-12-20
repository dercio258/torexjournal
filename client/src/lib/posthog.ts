import type { PostHog } from 'posthog-js';
import { hasAttributionOptOut } from './cookieConsent';

let posthogInitialized = false;
let posthogClient: PostHog | null = null;
let posthogLoading: Promise<PostHog | null> | null = null;
const pendingQueue: Array<() => void> = [];

function getPostHogEnv(): { key: string; host: string } {
    const env = (import.meta as any).env ?? {};
    const key = String(env.VITE_POSTHOG_KEY || '').trim();
    const host = String(env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com').trim();
    return { key, host: host || 'https://us.i.posthog.com' };
}

function flushQueue(): void {
    while (pendingQueue.length > 0) {
        const fn = pendingQueue.shift();
        try {
            fn?.();
        } catch {
            // Non-blocking
        }
    }
}

export function initPostHog(): boolean {
    if (typeof window === 'undefined' || hasAttributionOptOut()) return false;
    const { key, host } = getPostHogEnv();
    if (!key) return false;

    if (posthogInitialized && posthogClient) {
        if (posthogClient.has_opted_out_capturing?.()) {
            posthogClient.opt_in_capturing();
        }
        return true;
    }

    if (!posthogLoading) {
        posthogLoading = import('posthog-js')
            .then((mod) => {
                const ph = mod.default;
                if (!ph) return null;
                ph.init(key, {
                    api_host: host,
                    capture_pageview: false,
                    capture_pageleave: true,
                    autocapture: false,
                    person_profiles: 'identified_only',
                    respect_dnt: true,
                });
                posthogClient = ph;
                posthogInitialized = true;
                if (hasAttributionOptOut()) {
                    ph.opt_out_capturing();
                    pendingQueue.length = 0;
                } else {
                    flushQueue();
                }
                return ph;
            })
            .catch(() => {
                posthogLoading = null;
                return null;
            });
    }

    return true;
}

export function syncPostHogConsent(): void {
    if (!posthogClient || !posthogInitialized) {
        if (!hasAttributionOptOut()) {
            initPostHog();
        } else {
            pendingQueue.length = 0;
        }
        return;
    }
    if (hasAttributionOptOut()) {
        posthogClient.opt_out_capturing();
        pendingQueue.length = 0;
    } else {
        posthogClient.opt_in_capturing();
    }
}

export function capturePostHogEvent(
    eventName: string,
    properties?: Record<string, any>,
): void {
    if (hasAttributionOptOut() || !eventName) return;
    if (posthogClient && posthogInitialized) {
        try {
            posthogClient.capture(eventName, properties);
        } catch {
            // Non-blocking
        }
        return;
    }
    if (posthogLoading && pendingQueue.length < 40) {
        pendingQueue.push(() => posthogClient?.capture(eventName, properties));
    }
}

export function identifyPostHogUser(
    userId: string,
    properties?: Record<string, any>,
): void {
    if (hasAttributionOptOut() || !userId) return;
    if (posthogClient && posthogInitialized) {
        try {
            posthogClient.identify(String(userId), properties);
        } catch {
            // Non-blocking
        }
        return;
    }
    if (posthogLoading && pendingQueue.length < 40) {
        pendingQueue.push(() => posthogClient?.identify(String(userId), properties));
    }
}

export function resetPostHogUser(): void {
    pendingQueue.length = 0;
    if (!posthogClient || !posthogInitialized) return;
    try {
        posthogClient.reset();
    } catch {
        // Non-blocking
    }
}

export function isPostHogFlagEnabled(flagKey: string, defaultValue = false): boolean {
    if (!posthogClient || !posthogInitialized || hasAttributionOptOut() || !flagKey) {
        return defaultValue;
    }
    try {
        const res = posthogClient.isFeatureEnabled(flagKey);
        return typeof res === 'boolean' ? res : defaultValue;
    } catch {
        return defaultValue;
    }
}
