import {
    DEFAULT_CRM_SYSTEM_TEMPLATES,
    LifecycleAutomationService,
} from './lifecycle-automation.service';

describe('LifecycleAutomationService', () => {
    function createHarness() {
        const storedTemplates = new Map<string, any>(
            DEFAULT_CRM_SYSTEM_TEMPLATES.map((seed, idx) => [
                seed.key,
                {
                    id: `tpl-${idx + 1}`,
                    ...seed,
                    sentCount: 0,
                    lastTriggeredAt: null,
                    updatedBy: null,
                },
            ]),
        );

        const templateRepo: any = {
            manager: { query: jest.fn().mockResolvedValue([]) },
            find: jest.fn(async () => Array.from(storedTemplates.values())),
            findOne: jest.fn(async ({ where }: any) => storedTemplates.get(where.key) || null),
            create: jest.fn((data: any) => ({ ...data })),
            save: jest.fn(async (row: any) => {
                storedTemplates.set(row.key, row);
                return row;
            }),
        };

        const userRepo: any = {
            find: jest.fn(async () => []),
            findOne: jest.fn(async () => null),
        };
        const accountRepo: any = {
            find: jest.fn(async () => []),
            findOne: jest.fn(async () => null),
        };
        const tradeRepo: any = {
            findOne: jest.fn(async () => null),
        };

        const emailProducer: any = {
            enqueue: jest.fn().mockResolvedValue(true),
        };
        const alertsService: any = {
            create: jest.fn().mockResolvedValue({ id: 'alert-1' }),
        };
        const notificationsService: any = {
            create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
        };

        const cooldownCache = new Set<string>();
        const redisSecurity: any = {
            setIfAbsent: jest.fn(async (key: string) => {
                if (cooldownCache.has(key)) return false;
                cooldownCache.add(key);
                return true;
            }),
        };

        const pushProducer: any = {
            enqueueSystemTriggerPush: jest.fn().mockResolvedValue(true),
        };
        const pushSubRepo: any = {
            find: jest.fn().mockResolvedValue([{ userId: 'u-1' }, { userId: 'u-2' }]),
        };
        const pushLogRepo: any = {
            find: jest.fn().mockResolvedValue([{ status: 'CLICKED' }, { status: 'SENT' }]),
        };

        const service = new LifecycleAutomationService(
            templateRepo,
            userRepo,
            accountRepo,
            tradeRepo,
            emailProducer,
            alertsService,
            notificationsService,
            redisSecurity,
            pushProducer,
            pushSubRepo,
            pushLogRepo,
        );

        return {
            service,
            storedTemplates,
            userRepo,
            accountRepo,
            tradeRepo,
            emailProducer,
            alertsService,
            notificationsService,
            pushProducer,
        };
    }

    it('seeds all 10 CRM system templates and renders clean preview HTML without raw placeholders', async () => {
        const h = createHarness();
        const telemetry = await h.service.listTemplatesWithTelemetry();
        expect(telemetry.templates).toHaveLength(10);
        expect(telemetry.summary.activePushUsers).toBe(2);
        expect(telemetry.summary.pushClickRate).toBe(50);

        const preview = await h.service.previewTemplate('INACTIVE_NO_LOGIN_D7');
        expect(preview.subject).not.toContain('{{');
        expect(preview.html).toContain('<!DOCTYPE html>');
        expect(preview.html).toContain('7');
        expect(preview.pushTitle.length).toBeGreaterThan(5);
    });

    it('triggers highest 7-day inactivity milestone (D7) + no-account onboarding + stale sync and respects cooldown', async () => {
        const h = createHarness();
        const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000);
        const fourDaysAgo = new Date(Date.now() - 4 * 86_400_000);

        h.userRepo.find.mockResolvedValue([
            {
                id: 'u-inactive-7d',
                name: 'Maria Trader',
                email: 'maria@example.com',
                lastLoginAt: eightDaysAgo,
                lastActiveAt: eightDaysAgo,
                createdAt: eightDaysAgo,
                notificationPreferences: {},
            },
            {
                id: 'u-stale-sync',
                name: 'Joao Sync',
                email: 'joao@example.com',
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
                createdAt: eightDaysAgo,
                notificationPreferences: {},
            },
        ]);

        h.accountRepo.find
            .mockResolvedValueOnce([]) // u-inactive-7d has no trading account
            .mockResolvedValueOnce([
                {
                    id: 'acc-joao',
                    userId: 'u-stale-sync',
                    name: 'Exness Real',
                    broker: 'Exness',
                    updatedAt: fourDaysAgo,
                },
            ]);
        h.tradeRepo.findOne.mockResolvedValue({
            id: 't-1',
            closeTime: fourDaysAgo,
            symbol: 'XAUUSD',
        });

        const sweep1 = await h.service.runDailyRetentionAndSyncSweep();
        expect(sweep1.evaluatedUsers).toBe(2);
        expect(sweep1.dispatchedByTrigger.INACTIVE_NO_LOGIN_D7).toBe(1);
        expect(sweep1.dispatchedByTrigger.REGISTERED_NO_ACCOUNT_48H).toBe(1);
        expect(sweep1.dispatchedByTrigger.SYNC_STALE_72H).toBe(1);
        expect(sweep1.dispatchedByTrigger.INACTIVE_NO_LOGIN_D1).toBeUndefined();
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(3);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(3);

        // Second sweep immediately after should be deduplicated by cooldown
        h.accountRepo.find
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([
                {
                    id: 'acc-joao',
                    userId: 'u-stale-sync',
                    name: 'Exness Real',
                    broker: 'Exness',
                    updatedAt: fourDaysAgo,
                },
            ]);
        const sweep2 = await h.service.runDailyRetentionAndSyncSweep();
        expect(sweep2.totalDispatched).toBe(0);
    });

    it('maps behavioral pattern events cleanly to loss-streak and win-discipline triggers', async () => {
        const h = createHarness();
        h.userRepo.findOne.mockResolvedValue({
            id: 'u-behav',
            name: 'Paulo FX',
            email: 'paulo@example.com',
            notificationPreferences: {},
        });
        h.accountRepo.findOne.mockResolvedValue({
            id: 'acc-1',
            name: 'FTMO Challenge',
            broker: 'FTMO',
        });

        await h.service.handleBehaviorPatternDetected({
            userId: 'u-behav',
            accountId: 'acc-1',
            patternCode: 'tilt_risk_escalation',
            severity: 'CRITICAL',
            streakCount: 3,
            symbol: 'XAUUSD',
        });

        expect(h.emailProducer.enqueue).toHaveBeenCalledWith(
            'paulo@example.com',
            'BEHAVIORAL_TRIGGER_EMAIL',
            expect.objectContaining({
                ctaUrl: '/trades',
            }),
            expect.any(Object),
        );

        await h.service.handleBehaviorPatternDetected({
            userId: 'u-behav',
            accountId: 'acc-1',
            patternCode: 'overconfidence_euphoria',
            severity: 'WARNING',
            streakCount: 5,
            symbol: 'EURUSD',
        });

        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'u-behav',
                tag: 'crm-behavior_win_discipline',
                category: 'behavior-alert',
            }),
        );
    });

    it('renders English CRM templates for preferredLocale=en and suppresses non-essential emails on opt-out', async () => {
        const h = createHarness();

        await h.service.dispatchTriggerForUser(
            'INACTIVE_NO_LOGIN_D7',
            {
                id: 'u-en-1',
                email: 'english@example.com',
                name: 'Alex Morgan',
                username: 'alexm',
                preferredLocale: 'en',
                notificationPreferences: {},
            },
            { daysInactive: 7 },
            { bypassCooldown: true },
        );

        expect(h.emailProducer.enqueue).toHaveBeenCalledWith(
            'english@example.com',
            'LIFECYCLE_REENGAGEMENT',
            expect.objectContaining({
                locale: 'en',
                headline: 'Your journal history is safe and ready',
                ctaLabel: 'Back to dashboard',
            }),
            expect.objectContaining({
                locale: 'en',
            }),
        );

        h.emailProducer.enqueue.mockClear();

        await h.service.dispatchTriggerForUser(
            'INACTIVE_NO_LOGIN_D7',
            {
                id: 'u-optout',
                email: 'optout@example.com',
                name: 'Opt Out',
                username: 'optout',
                preferredLocale: 'en',
                notificationPreferences: { allNonEssentialEmails: false },
            },
            { daysInactive: 7 },
            { bypassCooldown: true },
        );

        expect(h.emailProducer.enqueue).not.toHaveBeenCalled();
    });
});
