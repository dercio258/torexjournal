import { of } from 'rxjs';
import { AiService } from './ai.service';
import {
    buildDeterministicDashboardInsights,
    JournalBehaviorMetrics,
    normalizeInsightsPayload,
} from './prompts';
import { PlanTier } from '../payment/plan-permission.service';

describe('AI Dashboard Insights (prompts, triggers, journal behavior & notifications)', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('normalizes rich insight cards and strips unsafe CTA paths', () => {
        const normalized = normalizeInsightsPayload({
            headline: '  Edge forte em XAUUSD, mas Diário precisa de atenção  ',
            insights: [
                {
                    title: 'Lacuna no Diário',
                    category: 'JOURNAL',
                    severity: 'red',
                    text: 'Apenas 20% dos dias operados têm registo.',
                    evidence: 'Diário 20%',
                    ctaPath: '/journal',
                    ctaLabel: 'Preencher Diário',
                },
                {
                    title: 'Link Suspeito',
                    category: 'UNKNOWN_CAT',
                    severity: 'invalid',
                    text: 'Teste de sanitização de link externo.',
                    ctaPath: 'https://evil.example/phish',
                    ctaLabel: 'Click',
                },
            ],
            actions: ['Anotar setups no Diário após fechar a sessão.'],
            notify: true,
        });

        expect(normalized).not.toBeNull();
        expect(normalized!.insights).toHaveLength(2);
        expect(normalized!.insights[0]).toMatchObject({
            title: 'Lacuna no Diário',
            category: 'JOURNAL',
            severity: 'red',
            evidence: 'Diário 20%',
            ctaPath: '/journal',
            ctaLabel: 'Preencher Diário',
        });
        expect(normalized!.insights[1].category).toBeUndefined();
        expect(normalized!.insights[1].severity).toBe('yellow');
        expect(normalized!.insights[1].ctaPath).toBeUndefined();
        expect(normalized!.notify).toBe(true);
    });

    it('generates deterministic behavioral insights flagging neglected journal in PT and EN', () => {
        const snapshot = {
            currency: 'USD',
            totalTrades: 18,
            winRate: 61.1,
            profitFactor: 1.65,
            netPnl: 420,
            maxDrawdown: 180,
            slDisciplinePct: 88,
            currentStreak: { type: 'WIN', count: 2 },
            overtradingDays: [],
            bestSymbol: { symbol: 'XAUUSD', trades: 10, winRate: 70, netPnl: 520 },
            worstSymbol: { symbol: 'EURUSD', trades: 8, winRate: 50, netPnl: -100 },
        };
        const neglectedJournal: JournalBehaviorMetrics = {
            daysSinceLastJournal: 5,
            unjournaledRecentTradesCount: 7,
            journaledDaysWinRate: null,
            unjournaledDaysWinRate: null,
            journaledDaysNetPnl: null,
            unjournaledDaysNetPnl: null,
            journalCoveragePct: 18,
            dailyNotesCount: 1,
            tradeNotesCount: 0,
            activeDaysCount: 6,
            journalStatus: 'NEGLECTED',
        };

        const pt = buildDeterministicDashboardInsights(snapshot, neglectedJournal, 'pt', 'IMPORT');
        expect(pt.notify).toBe(true);
        expect(pt.insights.some((i) => i.category === 'JOURNAL' && i.severity === 'red')).toBe(true);
        expect(pt.insights.some((i) => i.category === 'EDGE' && i.evidence?.includes('XAUUSD') === false)).toBe(true);

        const en = buildDeterministicDashboardInsights(snapshot, neglectedJournal, 'en', 'SCHEDULED');
        expect(en.notify).toBe(true);
        expect(en.insights.some((i) => i.category === 'JOURNAL' && i.ctaPath === '/journal')).toBe(true);
    });

    function createAiServiceHarness(options?: { geminiPayload?: any }) {
        const savedRows: any[] = [];
        const createdNotifs: any[] = [];
        const pushedPayloads: any[] = [];

        const configService: any = {
            get: jest.fn((key: string) => {
                if (key === 'GEMINI_API_KEY') return options?.geminiPayload ? 'test-gemini-key' : '';
                if (key === 'GEMINI_MODEL') return 'gemini-2.5-flash';
                return undefined;
            }),
        };

        const httpService: any = {
            post: jest.fn(() =>
                of({
                    data: {
                        candidates: [
                            {
                                content: {
                                    parts: [
                                        {
                                            text: JSON.stringify(
                                                options?.geminiPayload || {
                                                    headline: 'Execução sólida pós-importação',
                                                    insights: [
                                                        {
                                                            title: 'Edge em XAUUSD',
                                                            category: 'EDGE',
                                                            severity: 'green',
                                                            text: 'XAUUSD mantém 71% de acerto nas últimas sessões.',
                                                            evidence: 'WR 71%',
                                                            ctaPath: '/analytics',
                                                            ctaLabel: 'Ver Analytics',
                                                        },
                                                    ],
                                                    actions: ['Manter disciplina no Diário.'],
                                                    notify: true,
                                                },
                                            ),
                                        },
                                    ],
                                },
                            },
                        ],
                    },
                }),
            ),
        };

        const aiInsightRepo: any = {
            create: jest.fn((data: any) => ({ id: `ins-${savedRows.length + 1}`, createdAt: new Date(), ...data })),
            save: jest.fn(async (entity: any) => {
                const row = { ...entity, id: entity.id || `ins-${savedRows.length + 1}`, createdAt: entity.createdAt || new Date() };
                savedRows.push(row);
                return row;
            }),
            find: jest.fn(async () => savedRows.slice().reverse()),
            findOne: jest.fn(async () => savedRows[savedRows.length - 1] || null),
            query: jest.fn(async () => undefined),
        };

        const notificationsService: any = {
            create: jest.fn(async (userId: string, payload: any) => {
                createdNotifs.push({ userId, payload });
                return payload;
            }),
        };

        const planPermissionService: any = {
            getUserPlan: jest.fn(async () => PlanTier.PRO),
            checkPermission: jest.fn(async () => true),
        };

        const aiTradeAnalyzer: any = {
            buildSnapshot: jest.fn(async () => ({
                accountLabel: 'Conta Pro',
                currency: 'USD',
                totalTrades: 22,
                wins: 14,
                losses: 8,
                winRate: 63.6,
                netPnl: 640,
                profitFactor: 1.85,
                expectancy: 29.09,
                payoffRatio: 1.45,
                maxDrawdown: 210,
                slDisciplinePct: 90,
                currentStreak: { type: 'WIN', count: 3 },
                maxLossStreak: 2,
                recent7d: { trades: 8, wins: 6, netPnl: 310, winRate: 75, profitFactor: 2.2 },
                recent14d: { trades: 15, wins: 10, netPnl: 480, winRate: 66.7, profitFactor: 1.9 },
                bestSymbol: { symbol: 'XAUUSD', trades: 12, wins: 9, winRate: 75, netPnl: 540 },
                worstSymbol: { symbol: 'GBPUSD', trades: 4, wins: 1, winRate: 25, netPnl: -95 },
                bestSession: { session: 'London', trades: 10, wins: 8, winRate: 80, netPnl: 420 },
                worstSession: null,
                topSetups: [{ setup: 'Breakout', trades: 7, netPnl: 390 }],
                topLessons: [],
                overtradingDays: [],
                activeDaysCount: 8,
                dailyNotesCount: 2,
                journalCoveragePct: 25,
                adversePsychSummary: null,
                tradeNotesCount: 3,
                torexScore: 76,
                healthScore: 81,
            })),
        };

        const accountRepo: any = {
            find: jest.fn(async () => [
                { id: 'acc-1', userId: 'user-1', name: 'Conta Pro', currency: 'USD', isArchived: false, isPrimary: true },
            ]),
        };

        const oldTradeClose = new Date(Date.now() - 2 * 86_400_000);
        const tradeRepo: any = {
            count: jest.fn(async () => 22),
            find: jest.fn(async () => [
                { id: 't-1', accountId: 'acc-1', status: 'CLOSED', closeTime: oldTradeClose, netPnl: 120, profit: 120 },
                { id: 't-2', accountId: 'acc-1', status: 'CLOSED', closeTime: oldTradeClose, netPnl: -40, profit: -40 },
            ]),
            createQueryBuilder: jest.fn(() => ({
                select: jest.fn().mockReturnThis(),
                addSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere: jest.fn().mockReturnThis(),
                groupBy: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                limit: jest.fn().mockReturnThis(),
                getRawMany: jest.fn(async () => [
                    { accountId: 'acc-1', latestTradeAt: new Date().toISOString() },
                ]),
            })),
        };

        const oldNoteDate = new Date(Date.now() - 6 * 86_400_000);
        const dailyNoteRepo: any = {
            find: jest.fn(async () => [
                {
                    id: 'dn-1',
                    userId: 'user-1',
                    accountKey: 'acc-1',
                    date: oldNoteDate.toISOString().slice(0, 10),
                    content: 'Plano do dia bem executado.',
                    updatedAt: oldNoteDate,
                },
            ]),
            findOne: jest.fn(async () => ({
                id: 'dn-1',
                userId: 'user-1',
                updatedAt: oldNoteDate,
            })),
        };

        const tradeNoteRepo: any = {
            find: jest.fn(async () => []),
        };

        const userRepo: any = {
            findOne: jest.fn(async () => ({ id: 'user-1', preferredLocale: 'pt' })),
        };

        const pushProducer: any = {
            reservePushQuota: jest.fn(async () => true),
            enqueueRawPush: jest.fn(async (payload: any) => {
                pushedPayloads.push(payload);
            }),
        };

        const service = new AiService(
            configService,
            httpService,
            aiInsightRepo,
            notificationsService,
            planPermissionService,
            aiTradeAnalyzer,
            accountRepo,
            tradeRepo,
            dailyNoteRepo,
            tradeNoteRepo,
            userRepo,
            pushProducer,
            undefined,
        );

        return {
            service,
            savedRows,
            createdNotifs,
            pushedPayloads,
            notificationsService,
            pushProducer,
            aiInsightRepo,
        };
    }

    it('coalesces trades.imported events, runs AI analysis, saves insight, and notifies user', async () => {
        jest.useFakeTimers();
        const { service, savedRows, createdNotifs, pushedPayloads } = createAiServiceHarness({
            geminiPayload: {
                headline: 'XAUUSD puxa performance pós-importação; preencha o Diário',
                insights: [
                    {
                        title: 'Edge Concentrado',
                        category: 'EDGE',
                        severity: 'green',
                        text: 'XAUUSD entregou 75% de acerto nas operações importadas.',
                        evidence: 'WR 75% · +$540',
                        ctaPath: '/analytics',
                        ctaLabel: 'Ver Edge',
                    },
                    {
                        title: 'Diário Atrasado',
                        category: 'JOURNAL',
                        severity: 'yellow',
                        text: 'Cobertura do diário em 25% — registe as novas operações.',
                        evidence: 'Diário 25%',
                        ctaPath: '/journal',
                        ctaLabel: 'Abrir Diário',
                    },
                ],
                actions: ['Registar contexto emocional dos trades importados no Diário.'],
                notify: true,
            },
        });

        service.handleTradesImportedEvent({
            userId: 'user-1',
            accountId: 'acc-1',
            trades: [{ symbol: 'XAUUSD' }, { symbol: 'EURUSD' }],
        });
        service.handleTradesImportedEvent({
            userId: 'user-1',
            accountId: 'acc-1',
            count: 2,
            symbols: ['GBPUSD'],
        });

        await jest.advanceTimersByTimeAsync(8500);

        expect(savedRows).toHaveLength(1);
        expect(savedRows[0].triggerType).toBe('IMPORT');
        expect(savedRows[0].metadata.importCount).toBe(4);
        expect(savedRows[0].metadata.generatedBy).toBe('llm');

        expect(createdNotifs).toHaveLength(1);
        expect(createdNotifs[0].payload.actionUrl).toBe('/dashboard#ai-insights');
        expect(createdNotifs[0].payload.title).toContain('4');

        expect(pushedPayloads).toHaveLength(1);
        expect(pushedPayloads[0].tag).toBe('ai-import-insight');

        service.onModuleDestroy();
    });

    it('processes journal.updated silently and enforces auto-trigger cooldown', async () => {
        jest.useFakeTimers();
        const { service, savedRows, createdNotifs } = createAiServiceHarness();

        service.handleJournalUpdatedEvent({ userId: 'user-1', accountId: 'acc-1', kind: 'daily_note' });
        await jest.advanceTimersByTimeAsync(26000);

        expect(savedRows).toHaveLength(1);
        expect(savedRows[0].triggerType).toBe('JOURNAL');
        expect(createdNotifs).toHaveLength(0);

        // Second journal edit within 2h cooldown should be skipped automatically
        service.handleJournalUpdatedEvent({ userId: 'user-1', accountId: 'acc-1', kind: 'trade_note' });
        await jest.advanceTimersByTimeAsync(26000);
        expect(savedRows).toHaveLength(1);

        service.onModuleDestroy();
    });

    it('runs periodic behavioral insights cron when previous insight is missing or stale and notifies on journal gap', async () => {
        const { service, savedRows, createdNotifs, pushedPayloads } = createAiServiceHarness();

        const generated = await service.runPeriodicBehavioralInsights();

        expect(generated).toBe(1);
        expect(savedRows).toHaveLength(1);
        expect(savedRows[0].triggerType).toBe('SCHEDULED');
        expect(savedRows[0].metadata.daysSinceLastJournal).toBeGreaterThanOrEqual(5);
        expect(createdNotifs).toHaveLength(1);
        expect(pushedPayloads).toHaveLength(1);
        expect(pushedPayloads[0].tag).toBe('ai-periodic-insight');
    });

    it('enforces manual refresh cooldown cleanly on getDashboardInsight / refreshDashboardInsight', async () => {
        const { service, savedRows } = createAiServiceHarness();

        const first = await service.refreshDashboardInsight('user-1', 'acc-1', 'pt');
        expect(first.insight).not.toBeNull();
        expect(first.cooldownRemainingSec).toBeGreaterThan(0);
        expect(savedRows).toHaveLength(1);

        // Second immediate manual refresh returns existing insight without generating another
        const second = await service.refreshDashboardInsight('user-1', 'acc-1', 'pt');
        expect(savedRows).toHaveLength(1);
        expect(second.canRefresh).toBe(false);
    });
});
