import type * as SentryModule from '@sentry/node';
import { redactSensitiveMetadata } from './error-sanitizer.util';

export interface BackendSentryContext {
    errorRef?: string;
    domain?: string;
    severity?: 'critical' | 'error' | 'warning';
    statusCode?: number | null;
    method?: string | null;
    path?: string | null;
    userId?: string | null;
    correlationId?: string;
    meta?: Record<string, unknown>;
}

let sentryInitialized = false;
let sentryClient: typeof SentryModule | null = null;

function parseSampleRate(raw: string | undefined, fallback = 0.1): number {
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return fallback;
    return parsed;
}

export function initBackendSentry(): boolean {
    if (sentryInitialized) return true;
    const dsn = String(process.env.SENTRY_DSN || '').trim();
    if (!dsn) return false;

    const environment =
        String(process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development').trim() ||
        'development';
    const release = String(process.env.SENTRY_RELEASE || '').trim() || undefined;
    const tracesSampleRate = parseSampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE, 0.1);

    // Lazy-require only when SENTRY_DSN is configured so tests & unconfigured dev incur 0ms overhead
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const loadedSentry = require('@sentry/node') as typeof SentryModule;
    loadedSentry.init({
        dsn,
        environment,
        release,
        tracesSampleRate,
        sendDefaultPii: false,
        beforeSend(event) {
            if (event.request?.headers) {
                const headers = { ...event.request.headers };
                delete headers.authorization;
                delete headers.Authorization;
                delete headers.cookie;
                delete headers.Cookie;
                delete headers['x-worker-key'];
                event.request.headers = headers;
            }
            return event;
        },
    });

    sentryClient = loadedSentry;
    sentryInitialized = true;
    return true;
}

export function isSentryEnabled(): boolean {
    return sentryInitialized && sentryClient !== null;
}

export function resetSentryStateForTests(): void {
    sentryInitialized = false;
    sentryClient = null;
}

export function captureBackendException(
    error: unknown,
    context?: BackendSentryContext,
): string | null {
    if (!sentryInitialized || !sentryClient) return null;
    const activeSentry = sentryClient;

    const errObj =
        error instanceof Error
            ? error
            : new Error(typeof error === 'string' ? error : 'Unhandled backend exception');

    return activeSentry.withScope((scope) => {
        const level: SentryModule.SeverityLevel =
            context?.severity === 'critical'
                ? 'fatal'
                : context?.severity === 'warning'
                  ? 'warning'
                  : 'error';
        scope.setLevel(level);

        if (context?.errorRef) scope.setTag('errorRef', context.errorRef);
        if (context?.domain) scope.setTag('domain', context.domain);
        if (context?.correlationId) scope.setTag('correlationId', context.correlationId);
        if (typeof context?.statusCode === 'number') {
            scope.setTag('statusCode', String(context.statusCode));
        }
        if (context?.method) scope.setTag('method', String(context.method).toUpperCase());
        if (context?.path) scope.setExtra('path', String(context.path).slice(0, 255));
        if (context?.userId) scope.setUser({ id: String(context.userId).slice(0, 64) });

        if (context?.meta && typeof context.meta === 'object') {
            const safeMeta: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(context.meta)) {
                safeMeta[k] = typeof v === 'string' ? redactSensitiveMetadata(v, 500) : v;
            }
            scope.setExtras(safeMeta);
        }

        return activeSentry.captureException(errObj);
    });
}

export async function flushBackendSentry(timeoutMs = 2000): Promise<void> {
    if (!sentryInitialized || !sentryClient) return;
    try {
        await sentryClient.flush(timeoutMs);
    } catch {
        // Ignore flush failures on shutdown
    }
}
