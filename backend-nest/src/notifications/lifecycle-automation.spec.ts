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
        const subscriptionRepo: any = {
            find: jest.fn().mockResolvedValue([]),
        };
        const journalRepo: any = {
            count: jest.fn().mockResolvedValue(0),
        };
        const valueCache = new Map<string, string>();
        redisSecurity.setValue = jest.fn(async (key: string, val: string) => {
            valueCache.set(key, val);
        });
        redisSecurity.getValue = jest.fn(async (key: string) => valueCache.get(key) ?? null);
        redisSecurity.consumeOnce = jest.fn(async (key: string) => {
            const v = valueCache.get(key) ?? null;
            valueCache.delete(key);
            return v;
        });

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
            subscriptionRepo,
            journalRepo,
        );

        return {
            service,
            storedTemplates,
            userRepo,
            accountRepo,
            tradeRepo,
            subscriptionRepo,
            journalRepo,
            emailProducer,
            alertsService,
            notificationsService,
            pushProducer,
        };
    }

    it('seeds all 29 CRM system templates cleanly without raw placeholders or technical terms', async () => {
        const h = createHarness();
        const telemetry = await h.service.listTemplatesWithTelemetry();
        expect(telemetry.templates).toHaveLength(29);
        expect(telemetry.summary.activePushUsers).toBe(2);
        expect(telemetry.summary.pushClickRate).toBe(50);

        for (const tpl of telemetry.templates) {
            const combined = `${tpl.name} ${tpl.subject} ${tpl.headline} ${tpl.body} ${tpl.pushTitle} ${tpl.pushBody}`.toLowerCase();
            expect(combined).not.toContain('campanha');
            expect(combined).not.toContain('dia(s)');
            expect(combined).not.toContain('script');
            expect(combined).not.toContain('guardrail');
        }

        const preview = await h.service.previewTemplate('INACTIVE_NO_LOGIN_D7');
        expect(preview.subject).not.toContain('{{');
        expect(preview.html).toContain('<!DOCTYPE html>');
        expect(preview.html).toContain('7 dias');
        expect(preview.pushTitle.length).toBeGreaterThan(5);
    });

    it('triggers highest 7-day inactivity milestone (D7) + stale sync with strict 1-message/day cap and cooldown', async () => {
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
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-stale-sync',
                name: 'Joao Sync',
                email: 'joao@example.com',
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
                createdAt: eightDaysAgo,
                hasUsedTrial: true,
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
        // u-inactive-7d já recebeu 1 mensagem hoje (D7), não deve receber a segunda no mesmo dia
        expect(sweep1.dispatchedByTrigger.REGISTERED_NO_ACCOUNT_48H).toBeUndefined();
        expect(sweep1.dispatchedByTrigger.SYNC_STALE_72H).toBe(1);
        expect(sweep1.dispatchedByTrigger.INACTIVE_NO_LOGIN_D1).toBeUndefined();
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(2);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(2);

        // Second sweep immediately after should be deduplicated by cooldown / daily cap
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

    it('invites eligible no-plan/no-trial users cleanly and obeys expired-plan cadence (D1-D3, 5d pause, D8, D14, D30)', async () => {
        const h = createHarness();
        const now = Date.now();
        const makeDaysAgo = (d: number) => new Date(now - d * 86_400_000 - 3600_000);

        const users = [
            {
                id: 'u-trial-invite',
                name: 'Sofia Novo',
                email: 'sofia@example.com',
                createdAt: makeDaysAgo(10),
                lastLoginAt: makeDaysAgo(10),
                hasUsedTrial: false,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-d1',
                name: 'Bruno D1',
                email: 'd1@example.com',
                createdAt: makeDaysAgo(40),
                lastLoginAt: makeDaysAgo(2),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-d3',
                name: 'Clara D3',
                email: 'd3@example.com',
                createdAt: makeDaysAgo(45),
                lastLoginAt: makeDaysAgo(4),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-pause-d5',
                name: 'Daniel Pausa',
                email: 'd5@example.com',
                createdAt: makeDaysAgo(50),
                lastLoginAt: makeDaysAgo(6),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-d8',
                name: 'Eva D8',
                email: 'd8@example.com',
                createdAt: makeDaysAgo(60),
                lastLoginAt: makeDaysAgo(9),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-d14',
                name: 'Filipe D14',
                email: 'd14@example.com',
                createdAt: makeDaysAgo(70),
                lastLoginAt: makeDaysAgo(15),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
            {
                id: 'u-exp-d30',
                name: 'Gabi D30',
                email: 'd30@example.com',
                createdAt: makeDaysAgo(90),
                lastLoginAt: makeDaysAgo(31),
                hasUsedTrial: true,
                notificationPreferences: {},
            },
        ];

        h.userRepo.find.mockResolvedValue(users);
        h.accountRepo.find.mockResolvedValue([]);
        h.subscriptionRepo.find.mockImplementation(async ({ where }: any) => {
            const uid = where?.userId;
            const daysByUid: Record<string, number> = {
                'u-exp-d1': 1,
                'u-exp-d3': 3,
                'u-exp-pause-d5': 5,
                'u-exp-d8': 8,
                'u-exp-d14': 14,
                'u-exp-d30': 30,
            };
            const d = daysByUid[uid];
            if (!d) return [];
            return [
                {
                    id: `sub-${uid}`,
                    userId: uid,
                    status: 'EXPIRED',
                    paymentMethod: 'STRIPE',
                    paymentReference: `PAY_${uid}`,
                    currentPeriodEnd: makeDaysAgo(d),
                    planConfig: { tier: 'PRO' },
                },
            ];
        });

        const res = await h.service.runDailyRetentionAndSyncSweep();

        expect(res.dispatchedByTrigger.FREE_TRIAL_INVITE_ELIGIBLE).toBe(1);
        expect(res.dispatchedByTrigger.EXPIRED_WINBACK_D1).toBe(1);
        expect(res.dispatchedByTrigger.EXPIRED_WINBACK_D3).toBe(1);
        expect(res.dispatchedByTrigger.EXPIRED_WINBACK_D8).toBe(1);
        expect(res.dispatchedByTrigger.EXPIRED_WINBACK_D14).toBe(1);
        expect(res.dispatchedByTrigger.EXPIRED_WINBACK_D30).toBe(1);
        // u-exp-pause-d5 (dia 5 após expirar) permanece na pausa de 5 dias (total = 6 envios)
        expect(res.totalDispatched).toBe(6);

        // Sofia (sem plano e sem trial) recebe o e-mail dedicado FREE_TRIAL_INVITATION
        expect(h.emailProducer.enqueue).toHaveBeenCalledWith(
            'sofia@example.com',
            'FREE_TRIAL_INVITATION',
            expect.objectContaining({
                userName: 'Sofia Novo',
                pricingUrl: '/dashboard?plans=1',
            }),
            expect.any(Object),
        );
    });

    it('personalizes payment methods by country (MZ M-Pesa/e-Mola, BR PIX, PT MB WAY) and triggers exit calendar reminder when unfilled', async () => {
        const h = createHarness();

        await h.service.dispatchTriggerForUser(
            'EXPIRED_WINBACK_D3',
            {
                id: 'u-mz',
                email: 'mz@example.com',
                name: 'Edson Maputo',
                whatsapp: '+258841234567',
                timezone: 'Africa/Maputo',
                preferredLocale: 'pt',
                notificationPreferences: {},
            },
            { expiredPlan: 'Pro', discountPercent: '15%', daysExpired: 3, symbol: 'XAUUSD' },
            { bypassCooldown: true },
        );

        expect(h.emailProducer.enqueue).toHaveBeenLastCalledWith(
            'mz@example.com',
            'LIFECYCLE_REENGAGEMENT',
            expect.objectContaining({
                message: expect.stringContaining('M-Pesa, e-Mola ou Cartão Visa'),
                ctaUrl: '/dashboard?plans=1&country=MZ&method=mpesa',
            }),
            expect.any(Object),
        );

        await h.service.dispatchTriggerForUser(
            'EXPIRED_WINBACK_D3',
            {
                id: 'u-br',
                email: 'br@example.com',
                name: 'Lucas Brasil',
                whatsapp: '+5511999990000',
                timezone: 'America/Sao_Paulo',
                preferredLocale: 'pt',
                notificationPreferences: {},
            },
            { expiredPlan: 'Pro', discountPercent: '15%', daysExpired: 3, symbol: 'WDO' },
            { bypassCooldown: true },
        );

        expect(h.emailProducer.enqueue).toHaveBeenLastCalledWith(
            'br@example.com',
            'LIFECYCLE_REENGAGEMENT',
            expect.objectContaining({
                message: expect.stringContaining('PIX instantâneo ou Cartão de Crédito'),
                ctaUrl: '/dashboard?plans=1&country=BR&method=pix',
            }),
            expect.any(Object),
        );

        // Calendário após importação ao sair: dispara quando não há registo no diário do dia
        await h.service.handleTradesImportedForCalendar({ userId: 'u-cal', count: 3 });
        h.userRepo.findOne.mockResolvedValueOnce({
            id: 'u-cal',
            email: 'cal@example.com',
            name: 'Marta Trade',
            preferredLocale: 'pt',
            notificationPreferences: {},
        });
        h.accountRepo.find.mockResolvedValueOnce([{ id: 'acc-cal', name: 'Deriv Real', broker: 'Deriv' }]);
        h.journalRepo.count.mockResolvedValueOnce(0);

        await h.service.handleUserSessionExited({ userId: 'u-cal' });

        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'u-cal',
                url: '/calendar',
                tag: 'crm-trade_calendar_reminder',
            }),
        );
    });
});
