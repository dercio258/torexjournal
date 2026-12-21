import {
    DEFAULT_CRM_SYSTEM_TEMPLATES,
    LifecycleAutomationService,
} from './lifecycle-automation.service';
import { evaluateTradingCoachSignals } from './trading-coach-evaluator.util';
import {
    getChannelCooldownKey,
    markAutomatedChannelSent,
} from './channel-cadence.util';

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
            find: jest.fn(async () => []),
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

        const valueCache = new Map<string, string>();
        const redisSecurity: any = {
            setIfAbsent: jest.fn(async (key: string, val: string) => {
                if (valueCache.has(key)) return false;
                valueCache.set(key, val);
                return true;
            }),
            setValue: jest.fn(async (key: string, val: string) => {
                valueCache.set(key, val);
            }),
            getValue: jest.fn(async (key: string) => valueCache.get(key) ?? null),
            consumeOnce: jest.fn(async (key: string) => {
                const v = valueCache.get(key) ?? null;
                valueCache.delete(key);
                return v;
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
        const scoringService: any = {
            calculateHealthScore: jest.fn().mockResolvedValue({
                score: 82,
                grade: 'A',
                pillars: {
                    riskDiscipline: 85,
                    executionIntegrity: 80,
                    journalSync: 80,
                    behavioralStability: 85,
                },
                metrics: {
                    tradesEvaluated: 6,
                    slUsagePct: 100,
                    slRespectedPct: 83,
                    slWidenedTrades: 1,
                    slRemovedTrades: 0,
                    martingaleTrades: 0,
                    journalCompletionPct: 80,
                    avgRMultiple: 1.4,
                    avgExitEfficiencyPct: 68,
                    slViolationCostUsd: -120,
                },
                details: {
                    totalAlerts: 1,
                    penalties: { critical: 0, warning: 1, info: 0 },
                    period: 'últimos 7 dias',
                },
            }),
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
            subscriptionRepo,
            journalRepo,
            scoringService,
        );

        return {
            service,
            storedTemplates,
            userRepo,
            accountRepo,
            tradeRepo,
            subscriptionRepo,
            journalRepo,
            scoringService,
            emailProducer,
            alertsService,
            notificationsService,
            pushProducer,
            pushSubRepo,
            redisSecurity,
            valueCache,
        };
    }

    it('seeds all 44 CRM system templates cleanly without raw placeholders or technical terms', async () => {
        const h = createHarness();
        const telemetry = await h.service.listTemplatesWithTelemetry();
        expect(telemetry.templates).toHaveLength(44);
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

        const coachKeys = DEFAULT_CRM_SYSTEM_TEMPLATES.filter(
            (t) => t.category === 'TRADING_COACH',
        ).map((t) => t.key);
        expect(coachKeys).toHaveLength(11);
        for (const key of [
            ...coachKeys,
            'PERSONAL_WELCOME_FOLLOWUP',
            'PERSONAL_NO_PLAN_CONCIERGE',
            'PERSONAL_INACTIVE_CHECKIN',
            'SALES_PROPOSAL_OFFER',
        ]) {
            for (const loc of ['pt', 'en'] as const) {
                const tplPreview = await h.service.previewTemplate(key, undefined, loc);
                expect(tplPreview.subject).not.toContain('{{');
                expect(tplPreview.headline).not.toContain('{{');
                expect(tplPreview.message).not.toContain('{{');
                expect(tplPreview.pushTitle).not.toContain('{{');
                expect(tplPreview.pushBody).not.toContain('{{');
            }
        }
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
        // Cross-channel staggering: non-urgent triggers emit at most 1 external channel (Email first, NOT simultaneous Push blast)
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(0);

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

        // Distinct user with email already in cooldown so non-urgent win-discipline routes to Push (staggered cross-channel)
        h.userRepo.findOne.mockResolvedValue({
            id: 'u-behav-win',
            name: 'Paulo FX',
            email: 'paulo-win@example.com',
            notificationPreferences: {},
        });
        await h.redisSecurity.setValue(
            getChannelCooldownKey('u-behav-win', 'email'),
            'PRIOR_EMAIL',
            48 * 3600_000,
        );
        await h.service.handleBehaviorPatternDetected({
            userId: 'u-behav-win',
            accountId: 'acc-1',
            patternCode: 'overconfidence_euphoria',
            severity: 'WARNING',
            streakCount: 5,
            symbol: 'EURUSD',
        });

        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'u-behav-win',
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

    it('evaluates all 8 Trading Coach signals and orders top priority correctly', () => {
        const now = Date.now();
        const mkTrade = (idx: number, patch: any) => ({
            id: `t-${idx}`,
            symbol: 'XAUUSD',
            profit: 0,
            netPnl: 0,
            sl: 2000,
            initialSl: 2000,
            closeTime: new Date(now - idx * 3600_000),
            ...patch,
        });

        // 1. SL violation takes top priority over fatigue, counter-trend, tight SL, FOMO
        const multi = evaluateTradingCoachSignals({
            recentTrades7d: [
                mkTrade(1, {
                    trendAlignment: 'COUNTER_TREND',
                    volatilityRegime: 'HIGH',
                    closeReason: 'SL',
                    slToAtrRatio: 0.45,
                    netPnl: -250,
                    qualityFlags: {
                        lifecycle: { slWidenedCount: 1 },
                        marketContext: { extensionAtr: 2.5 },
                    },
                }),
                mkTrade(2, {
                    trendAlignment: 'COUNTER_TREND',
                    volatilityRegime: 'EXTREME',
                    closeReason: 'SL',
                    slToAtrRatio: 0.55,
                    netPnl: -150,
                    qualityFlags: {
                        lifecycle: { slRemoved: true },
                        marketContext: { extensionAtr: 2.2 },
                    },
                }),
                mkTrade(3, {
                    trendAlignment: 'COUNTER_TREND',
                    netPnl: -50,
                }),
            ],
            score7d: { score: 58, grade: 'C', tradesEvaluated: 5 },
            score30d: { score: 80, grade: 'A', tradesEvaluated: 12 },
        });
        expect(multi.signals.slViolationCost).toBe(true);
        expect(multi.signals.fatigueDrop).toBe(true);
        expect(multi.signals.counterTrendLeak).toBe(true);
        expect(multi.signals.tightSlAtrStopouts).toBe(true);
        expect(multi.signals.fomoExtendedEntries).toBe(true);
        expect(multi.slViolationCount).toBe(2);
        expect(multi.slViolationCostUsd).toBe(-400);
        expect(multi.topPriorityTriggerKey).toBe('SL_VIOLATION_COST_ALERT');

        // 2. Fatigue drop without SL violations
        const fatigue = evaluateTradingCoachSignals({
            recentTrades7d: [mkTrade(1, { netPnl: -40 })],
            score7d: { score: 62, grade: 'C', tradesEvaluated: 4 },
            score30d: { score: 78, grade: 'B', tradesEvaluated: 10 },
        });
        expect(fatigue.topPriorityTriggerKey).toBe('FATIGUE_CONSISTENCY_DROP_ALERT');

        // 3. Early manual exits
        const earlyExits = evaluateTradingCoachSignals({
            recentTrades7d: [
                mkTrade(1, { closeReason: 'MANUAL', netPnl: 30, qualityFlags: { lifecycle: { exitEfficiencyPct: 25 } } }),
                mkTrade(2, { closeReason: 'MOBILE', netPnl: 20, qualityFlags: { lifecycle: { exitEfficiencyPct: 30 } } }),
                mkTrade(3, { closeReason: 'MANUAL', netPnl: 40, qualityFlags: { lifecycle: { exitEfficiencyPct: 35 } } }),
            ],
        });
        expect(earlyExits.signals.earlyManualExit).toBe(true);
        expect(earlyExits.avgEarlyExitEfficiencyPct).toBe(30);
        expect(earlyExits.topPriorityTriggerKey).toBe('EARLY_MANUAL_EXIT_PROFIT_LEAK');

        // 4. Consistency milestone (10 clean SL trades) beats with-trend edge
        const milestone = evaluateTradingCoachSignals({
            recentTrades7d: Array.from({ length: 10 }, (_, i) =>
                mkTrade(i, { trendAlignment: 'WITH_TREND', netPnl: 50 }),
            ),
        });
        expect(milestone.signals.consistencyMilestone).toBe(true);
        expect(milestone.signals.withTrendEdge).toBe(true);
        expect(milestone.cleanSlStreak).toBe(10);
        expect(milestone.topPriorityTriggerKey).toBe('CONSISTENCY_MILESTONE_CONGRATS');

        // 5. With-trend edge alone
        const edge = evaluateTradingCoachSignals({
            recentTrades7d: Array.from({ length: 5 }, (_, i) =>
                mkTrade(i, { trendAlignment: 'WITH_TREND', netPnl: 60 }),
            ),
        });
        expect(edge.signals.withTrendEdge).toBe(true);
        expect(edge.signals.consistencyMilestone).toBe(false);
        expect(edge.topPriorityTriggerKey).toBe('WITH_TREND_EDGE_REINFORCEMENT');
    });

    it('handles live guardrail events (sl_widened, sl_removed, news_blackout_violation) with appropriate email gating', async () => {
        const h = createHarness();
        h.userRepo.findOne.mockResolvedValue({
            id: 'u-gr',
            name: 'Rui Risk',
            email: 'rui@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        });
        h.accountRepo.find.mockResolvedValue([{ id: 'acc-gr', name: 'IC Markets' }]);
        h.tradeRepo.find.mockResolvedValue([]);

        // 1st sl_widened -> Push + In-App only (no email)
        await h.service.handleGuardrailTriggered({
            userId: 'u-gr',
            accountId: 'acc-gr',
            symbol: 'XAUUSD',
            patternCode: 'sl_widened',
            unrealizedPnl: -85,
        });
        expect(h.emailProducer.enqueue).not.toHaveBeenCalled();
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'u-gr',
                tag: 'crm-sl_violation_cost_alert',
                category: 'trading-coach',
            }),
        );

        // sl_removed -> Email + Push + In-App (use bypass via a fresh user to avoid 48h trigger cooldown)
        h.userRepo.findOne.mockResolvedValue({
            id: 'u-gr2',
            name: 'Ana Risk',
            email: 'ana@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        });
        await h.service.handleGuardrailTriggered({
            userId: 'u-gr2',
            accountId: 'acc-gr',
            symbol: 'EURUSD',
            patternCode: 'sl_removed',
            unrealizedPnl: -190,
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledWith(
            'ana@example.com',
            'BEHAVIORAL_TRIGGER_EMAIL',
            expect.objectContaining({ ctaUrl: '/reports' }),
            expect.any(Object),
        );

        // news_blackout_violation -> NEWS_BLACKOUT_GUARDRAIL_DIGEST (fresh user so 48h coaching email cap allows email)
        h.emailProducer.enqueue.mockClear();
        h.userRepo.findOne.mockResolvedValue({
            id: 'u-gr3',
            name: 'Luis News',
            email: 'news@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        });
        await h.service.handleGuardrailTriggered({
            userId: 'u-gr3',
            accountId: 'acc-gr',
            symbol: 'NAS100',
            patternCode: 'news_blackout_violation',
            eventTitle: 'CPI Release',
            eventCurrency: 'USD',
            eventTime: '13:30 UTC',
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledWith(
            'news@example.com',
            'BEHAVIORAL_TRIGGER_EMAIL',
            expect.objectContaining({ ctaUrl: '/configuration' }),
            expect.any(Object),
        );
    });

    it('enforces the 48h coaching email cap while still sending Push and routing WEEKLY_PERFORMANCE_PULSE to Push after WEEKLY_SUMMARY', async () => {
        const h = createHarness();
        const user = {
            id: 'u-cap',
            name: 'Tiago Cap',
            email: 'tiago@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };

        // First non-urgent coach alert -> Email only (staggered, no simultaneous Push)
        await h.service.dispatchTriggerForUser('COUNTER_TREND_LEAK_ALERT', user, {
            topSymbol: 'XAUUSD',
            withTrendWinRate: '70%',
            counterTrendWinRate: '25%',
            counterTrendPnlUsd: '-$300.00',
            primaryFocusNote: 'evitar contra-tendência',
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(0);

        // Second different coach alert inside 48h -> Email in cooldown, alternates to Push only
        await h.service.dispatchTriggerForUser('TIGHT_SL_ATR_STOPOUT_ALERT', user, {
            symbol: 'XAUUSD',
            volatilityRegime: 'HIGH',
            avgSlToAtr: '0.48',
            highVolCount: 3,
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(1);

        // PREMIUM user who already received Sunday 09:00 WEEKLY_SUMMARY Email gets WEEKLY_PERFORMANCE_PULSE via Push only
        h.emailProducer.enqueue.mockClear();
        h.pushProducer.enqueueSystemTriggerPush.mockClear();
        const premUser = {
            id: 'u-prem',
            name: 'Sofia Premium',
            email: 'sofia-prem@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };
        await markAutomatedChannelSent(h.redisSecurity, premUser.id, 'email', 'WEEKLY_SUMMARY');
        await h.service.dispatchTriggerForUser(
            'WEEKLY_PERFORMANCE_PULSE',
            premUser,
            {
                topSymbol: 'XAUUSD',
                tradesCount: 7,
                winRate: '57%',
                consistencyScore: 80,
                consistencyGrade: 'A',
                consistencyDelta: '+4 pts',
                withTrendWinRate: '70%',
                counterTrendWinRate: '25%',
                counterTrendPnlUsd: '-$300.00',
                slViolationCount: 0,
                slViolationCostUsd: '$0.00',
                primaryFocusNote: 'manter o plano',
            },
            {
                enforceDailyCap: false,
                enforceCoachEmailCap: false,
                enforceChannelCooldown: true,
                allowMultiChannel: false,
            },
        );
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(0);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(1);

        // Non-PREMIUM user without recent Email receives WEEKLY_PERFORMANCE_PULSE via Email
        h.emailProducer.enqueue.mockClear();
        h.pushProducer.enqueueSystemTriggerPush.mockClear();
        const freeUser = {
            id: 'u-basic',
            name: 'Lucas Basic',
            email: 'lucas-basic@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };
        await h.service.dispatchTriggerForUser(
            'WEEKLY_PERFORMANCE_PULSE',
            freeUser,
            {
                topSymbol: 'EURUSD',
                tradesCount: 5,
                winRate: '60%',
                consistencyScore: 84,
                consistencyGrade: 'A',
                consistencyDelta: '+6 pts',
                withTrendWinRate: '75%',
                counterTrendWinRate: '33%',
                counterTrendPnlUsd: '-$120.00',
                slViolationCount: 0,
                slViolationCostUsd: '$0.00',
                primaryFocusNote: 'manter o plano',
            },
            {
                enforceDailyCap: false,
                enforceCoachEmailCap: false,
                enforceChannelCooldown: true,
                allowMultiChannel: false,
            },
        );
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(0);
    });

    it('alternates Email -> Push -> Email across triggers and blocks duplicate sends on active channel cooldowns', async () => {
        const h = createHarness();
        const user = {
            id: 'u-alt',
            name: 'Carla Alt',
            email: 'carla@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };
        const clearDailyCap = () => {
            const todayKey = new Date().toISOString().slice(0, 10);
            h.valueCache.delete(`crm:daily_cap:${user.id}:${todayKey}`);
        };

        // Trigger 1 -> Email only
        await h.service.dispatchTriggerForUser('INACTIVE_NO_LOGIN_D1', user, {
            accountAgeDays: 1,
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(0);

        // Trigger 2 (next logical step while Email 48h cooldown is active) -> alternates to Push only
        clearDailyCap();
        await h.service.dispatchTriggerForUser('INACTIVE_NO_LOGIN_D7', user, {
            daysInactive: 7,
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(1);

        // Trigger 3 immediately while BOTH Email (48h) and Push (24h) cooldowns are active -> 0 external sends
        clearDailyCap();
        await h.service.dispatchTriggerForUser('SOLUTION_TOREX_AI_COACH', user, {
            symbol: 'XAUUSD',
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(1);

        // Expire Email cooldown while lastExternalChannel is still 'push' -> Trigger 4 alternates back to Email
        clearDailyCap();
        h.valueCache.delete(getChannelCooldownKey(user.id, 'email'));
        await h.service.dispatchTriggerForUser('INACTIVE_NO_LOGIN_D5', user, {
            daysInactive: 5,
        });
        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(2);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(1);
    });

    it('falls back to Email for Push-first templates when user has 0 active Push devices', async () => {
        const h = createHarness();
        h.pushSubRepo.count = jest.fn().mockResolvedValue(0);
        const user = {
            id: 'u-nopush',
            name: 'Pedro NoPush',
            email: 'pedro@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };

        await h.service.dispatchTriggerForUser('PRE_WEEKEND_ENTRY_REVIEW', user, {
            tradesCount: 6,
            winRate: '67%',
            symbol: 'XAUUSD',
            entryBehaviorNote: 'ritmo equilibrado',
        });

        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(h.pushProducer.enqueueSystemTriggerPush).toHaveBeenCalledTimes(0);
    });

    it('runs daily trading coach sweep, weekly pulse sweep, and post-import context review sweep', async () => {
        const h = createHarness();
        const now = Date.now();
        const user = {
            id: 'u-sweep',
            name: 'Beatriz Coach',
            email: 'beatriz@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };

        const sweepTrades = [
            {
                id: 'st-1',
                accountId: 'acc-sw',
                symbol: 'XAUUSD',
                profit: -120,
                netPnl: -120,
                trendAlignment: 'COUNTER_TREND',
                volatilityRegime: 'HIGH',
                closeTime: new Date(now - 3600_000),
                created_at: new Date(now - 3 * 3600_000),
                qualityFlags: { lifecycle: { slWidenedCount: 1 } },
            },
            {
                id: 'st-2',
                accountId: 'acc-sw',
                symbol: 'XAUUSD',
                profit: -80,
                netPnl: -80,
                trendAlignment: 'COUNTER_TREND',
                volatilityRegime: 'HIGH',
                closeTime: new Date(now - 7200_000),
                created_at: new Date(now - 3 * 3600_000),
                qualityFlags: { lifecycle: { slRemoved: true } },
            },
        ];

        h.tradeRepo.find.mockResolvedValue(sweepTrades);
        h.accountRepo.find.mockResolvedValue([
            { id: 'acc-sw', userId: 'u-sweep', name: 'Exness Pro', mt5Id: '12345', broker: 'Exness' },
        ]);
        h.userRepo.findOne.mockResolvedValue(user);

        const dailyRes = await h.service.runTradingCoachDailySweep();
        expect(dailyRes.evaluatedUsers).toBe(1);
        expect(dailyRes.dispatchedByTrigger.SL_VIOLATION_COST_ALERT).toBe(1);

        // Clear shared channel cooldowns between independent sweep assertions
        h.valueCache.delete(getChannelCooldownKey(user.id, 'email'));
        h.valueCache.delete(getChannelCooldownKey(user.id, 'push'));
        h.valueCache.delete(getChannelCooldownKey(user.id, 'inapp'));

        const pulseRes = await h.service.runWeeklyPerformancePulseSweep();
        expect(pulseRes.evaluatedUsers).toBe(1);
        expect(pulseRes.sent).toBe(1);

        h.valueCache.delete(getChannelCooldownKey(user.id, 'email'));
        h.valueCache.delete(getChannelCooldownKey(user.id, 'push'));
        h.valueCache.delete(getChannelCooldownKey(user.id, 'inapp'));

        h.journalRepo.count.mockResolvedValue(0);
        const postImportRes = await h.service.runPostImportContextReviewSweep();
        expect(postImportRes.reviewed).toBe(1);
        expect(postImportRes.sent).toBe(1);
    });

    it('sends personal 1-to-1 outreach from Dércio/Helidio with subtle onboarding context (30m-5h window) and sales@ for proposals', async () => {
        const h = createHarness();
        const now = Date.now();
        const newUser = {
            id: 'u-welcome-1h',
            name: 'Marta New',
            email: 'marta@example.com',
            preferredLocale: 'pt',
            createdAt: new Date(now - 90 * 60_000), // 1.5h ago
            onboardingCompleted: true,
            surveyAnswers: {
                market: 'forex',
                discipline: 'struggling',
                preferredBroker: 'mt5',
            },
            notificationPreferences: {},
        };
        const tooFreshUser = {
            id: 'u-fresh-5m',
            name: 'Too Fresh',
            email: 'fresh@example.com',
            preferredLocale: 'pt',
            createdAt: new Date(now - 5 * 60_000),
            notificationPreferences: {},
        };
        const tooOldUser = {
            id: 'u-old-9h',
            name: 'Too Old',
            email: 'old@example.com',
            preferredLocale: 'pt',
            createdAt: new Date(now - 9 * 3600_000),
            notificationPreferences: {},
        };

        const allUsers = [newUser, tooFreshUser, tooOldUser];
        h.userRepo.find.mockImplementation(async ({ where }: any = {}) =>
            allUsers.filter((u: any) =>
                where?.onboardingCompleted === false ? u.onboardingCompleted === false : true,
            ),
        );
        await h.service.runConversionSweep();

        expect(h.emailProducer.enqueue).toHaveBeenCalledTimes(1);
        const [to, template, payload, opts] = h.emailProducer.enqueue.mock.calls[0];
        expect(to).toBe('marta@example.com');
        expect(template).toBe('PERSONAL_OUTREACH_EMAIL');
        expect(['Dércio Matsope', 'Helidio Cossa']).toContain(payload.senderName);
        expect(['dercio', 'helidio']).toContain(opts.senderRole);
        expect(payload.senderEmail).toBe('info@torexjournal.com');
        expect(payload.message).toContain('Forex e Ouro');
        expect(payload.message.toLowerCase()).not.toContain('vi que não');

        const salesPreview = await h.service.previewTemplate('SALES_PROPOSAL_OFFER', undefined, 'pt');
        expect(salesPreview.senderRole).toBe('sales');
        expect(salesPreview.fromAddress).toContain('info@torexjournal.com');
        expect(salesPreview.replyTo).toBe('info@torexjournal.com');
    });
});
