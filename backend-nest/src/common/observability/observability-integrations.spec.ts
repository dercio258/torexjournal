import {
    captureBackendException,
    initBackendSentry,
    isSentryEnabled,
    resetSentryStateForTests,
} from './sentry.bootstrap';
import { ProductAnalyticsService } from './product-analytics.service';

describe('Backend Sentry & PostHog Observability Integrations', () => {
    const origSentryDsn = process.env.SENTRY_DSN;
    const origPosthogKey = process.env.POSTHOG_API_KEY;

    afterEach(() => {
        resetSentryStateForTests();
        jest.dontMock('@sentry/node');
        if (origSentryDsn === undefined) delete process.env.SENTRY_DSN;
        else process.env.SENTRY_DSN = origSentryDsn;
        if (origPosthogKey === undefined) delete process.env.POSTHOG_API_KEY;
        else process.env.POSTHOG_API_KEY = origPosthogKey;
    });

    it('safely no-ops Sentry init and capture when SENTRY_DSN is unset', () => {
        delete process.env.SENTRY_DSN;
        resetSentryStateForTests();

        expect(initBackendSentry()).toBe(false);
        expect(isSentryEnabled()).toBe(false);
        expect(
            captureBackendException(new Error('DB failure'), {
                errorRef: 'TRX-SYS-12345678',
                domain: 'SYS',
                severity: 'critical',
            }),
        ).toBeNull();
    });

    it('initializes Sentry lazily when SENTRY_DSN is set and tags errorRef without leaking sensitive extras', () => {
        const setLevel = jest.fn();
        const setTag = jest.fn();
        const setExtra = jest.fn();
        const setExtras = jest.fn();
        const setUser = jest.fn();
        const initMock = jest.fn();
        const captureMock = jest.fn().mockReturnValue('evt-sentry-1');

        jest.doMock('@sentry/node', () => ({
            init: initMock,
            withScope: (cb: any) =>
                cb({
                    setLevel,
                    setTag,
                    setExtra,
                    setExtras,
                    setUser,
                }),
            captureException: captureMock,
            flush: jest.fn().mockResolvedValue(true),
        }));

        process.env.SENTRY_DSN = 'https://public@sentry.example.com/1';
        expect(initBackendSentry()).toBe(true);
        expect(isSentryEnabled()).toBe(true);
        expect(initMock).toHaveBeenCalledTimes(1);

        const eventId = captureBackendException(new Error('Gateway timeout'), {
            errorRef: 'TRX-PAY-99887766',
            domain: 'PAY',
            severity: 'critical',
            statusCode: 502,
            method: 'post',
            path: '/api/subscriptions/epay',
            userId: 'user-7',
            meta: { rawHeader: 'password=supersecret' },
        });

        expect(eventId).toBe('evt-sentry-1');
        expect(setLevel).toHaveBeenCalledWith('fatal');
        expect(setTag).toHaveBeenCalledWith('errorRef', 'TRX-PAY-99887766');
        expect(setTag).toHaveBeenCalledWith('domain', 'PAY');
        expect(setTag).toHaveBeenCalledWith('statusCode', '502');
        expect(setUser).toHaveBeenCalledWith({ id: 'user-7' });
        expect(setExtras).toHaveBeenCalledWith({
            rawHeader: 'password=[REDACTED]',
        });
    });

    it('safely no-ops ProductAnalyticsService when POSTHOG_API_KEY is unset', async () => {
        delete process.env.POSTHOG_API_KEY;
        const service = new ProductAnalyticsService();

        expect(service.isEnabled()).toBe(false);
        expect(() =>
            service.capture({
                distinctId: 'user-1',
                event: 'payment_succeeded',
                properties: { amount_usd: 29 },
            }),
        ).not.toThrow();
        expect(() => service.identify('user-1', { tier: 'PRO' })).not.toThrow();
        await expect(service.onModuleDestroy()).resolves.toBeUndefined();
    });

    it('forwards capture, identify, and shutdown cleanly when PostHog client is active', async () => {
        delete process.env.POSTHOG_API_KEY;
        const service = new ProductAnalyticsService();
        const captureMock = jest.fn();
        const identifyMock = jest.fn();
        const shutdownMock = jest.fn().mockResolvedValue(undefined);
        (service as any).client = {
            capture: captureMock,
            identify: identifyMock,
            shutdown: shutdownMock,
        };

        expect(service.isEnabled()).toBe(true);
        service.identify('user-42', { tier: 'PREMIUM' });
        service.capture({
            distinctId: 'user-42',
            event: 'payment_succeeded',
            properties: { amount_usd: 59, payment_gateway: 'stripe' },
        });
        await service.onModuleDestroy();

        expect(identifyMock).toHaveBeenCalledWith({
            distinctId: 'user-42',
            properties: { tier: 'PREMIUM' },
        });
        expect(captureMock).toHaveBeenCalledWith({
            distinctId: 'user-42',
            event: 'payment_succeeded',
            properties: { amount_usd: 59, payment_gateway: 'stripe' },
        });
        expect(shutdownMock).toHaveBeenCalledTimes(1);
    });
});
