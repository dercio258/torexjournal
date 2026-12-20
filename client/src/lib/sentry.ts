import type * as SentryModule from '@sentry/react';

let clientSentryInitialized = false;
let sentryPromise: Promise<typeof SentryModule> | null = null;
let sentryMod: typeof SentryModule | null = null;
let pendingUser: { id: string; tier?: string } | null | undefined = undefined;

function parseSampleRate(raw: unknown, fallback = 0.1): number {
    if (typeof raw !== 'string' || !raw.trim()) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 1) return fallback;
    return n;
}

export function initClientSentry(): boolean {
    if (typeof window === 'undefined') return false;
    if (clientSentryInitialized || sentryPromise) return true;

    const env = (import.meta as any).env ?? {};
    const dsn = String(env.VITE_SENTRY_DSN || '').trim();
    if (!dsn) return false;

    const environment =
        String(env.VITE_SENTRY_ENVIRONMENT || env.MODE || 'production').trim() || 'production';
    const release = String(env.VITE_SENTRY_RELEASE || '').trim() || undefined;
    const tracesSampleRate = parseSampleRate(env.VITE_SENTRY_TRACES_SAMPLE_RATE, 0.1);

    sentryPromise = import('@sentry/react')
        .then((mod) => {
            mod.init({
                dsn,
                environment,
                release,
                tracesSampleRate,
                sendDefaultPii: false,
            });
            sentryMod = mod;
            clientSentryInitialized = true;
            if (pendingUser !== undefined) {
                applySentryUser(mod, pendingUser);
                pendingUser = undefined;
            }
            return mod;
        })
        .catch(() => {
            sentryPromise = null;
            return null as any;
        });

    return true;
}

function applySentryUser(
    mod: typeof SentryModule,
    user: { id: string; tier?: string } | null,
): void {
    if (!user?.id) {
        mod.setUser(null);
        return;
    }
    mod.setUser({ id: String(user.id) });
    if (user.tier) {
        mod.setTag('plan_tier', String(user.tier));
    }
}

export function setClientSentryUser(user: { id: string; tier?: string } | null): void {
    if (sentryMod && clientSentryInitialized) {
        applySentryUser(sentryMod, user);
        return;
    }
    if (sentryPromise) {
        pendingUser = user;
    }
}

export function captureClientException(
    error: unknown,
    context?: Record<string, unknown>,
): string | null {
    if (sentryMod && clientSentryInitialized) {
        return sentryMod.withScope((scope) => {
            if (context && typeof context === 'object') {
                for (const [k, v] of Object.entries(context)) {
                    scope.setExtra(k, v);
                }
            }
            return sentryMod!.captureException(error);
        });
    }
    if (sentryPromise) {
        void sentryPromise.then((mod) => {
            if (!mod) return;
            mod.withScope((scope) => {
                if (context && typeof context === 'object') {
                    for (const [k, v] of Object.entries(context)) {
                        scope.setExtra(k, v);
                    }
                }
                mod.captureException(error);
            });
        });
    }
    return null;
}
