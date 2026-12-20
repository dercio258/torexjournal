import {
    classifySlChange,
    classifyTpChange,
    classifyVolumeChange,
    computePlannedRiskUsd,
    TradeLifecycleTrackerService,
    updateAccountDayAnchorsAndPeak,
} from './trade-lifecycle-tracker.service';
import { RiskGuardrailsService } from '../alerts/risk-guardrails.service';
import { ScoringService } from '../alerts/scoring.service';
import { AlertSeverity } from '../alerts/alert.entity';

describe('TradeLifecycleTrackerService, RiskGuardrailsService & Consistency Scoring', () => {
    it('classifies SL, TP and volume changes accurately for BUY and SELL', () => {
        expect(classifySlChange('BUY', 2000, 1990, 1980)).toBe('SL_WIDENED');
        expect(classifySlChange('BUY', 2000, 1990, null)).toBe('SL_REMOVED');
        expect(classifySlChange('BUY', 2000, 1990, 2000)).toBe('SL_MOVED_TO_BE');
        expect(classifySlChange('BUY', 2000, 2000, 2005)).toBe('SL_TRAILED_PROFIT');

        expect(classifySlChange('SELL', 2000, 2010, 2020)).toBe('SL_WIDENED');
        expect(classifySlChange('SELL', 2000, 2010, 2000)).toBe('SL_MOVED_TO_BE');
        expect(classifySlChange('SELL', 2000, 2000, 1995)).toBe('SL_TRAILED_PROFIT');

        expect(classifyTpChange('BUY', 2020, 2040)).toBe('TP_EXTENDED');
        expect(classifyTpChange('SELL', 1980, 1960)).toBe('TP_EXTENDED');

        expect(classifyVolumeChange(1.0, 0.5, 120)).toBe('PARTIAL_CLOSE');
        expect(classifyVolumeChange(1.0, 2.0, -85)).toBe('SCALE_IN_LOSS');
        expect(classifyVolumeChange(1.0, 2.0, 85)).toBe('SCALE_IN_PROFIT');
    });

    it('computes exact plannedRiskUsd from symbolSpecs and asset-class fallback', () => {
        // Exact tickValue / tickSize
        expect(
            computePlannedRiskUsd({
                openPrice: 2300,
                initialSl: 2290,
                volume: 0.5,
                symbol: 'XAUUSD',
                specs: { tickValue: 1, tickSize: 0.01 },
            }),
        ).toBe(500);

        // Fallback Gold: 10 USD move * 100 oz * 0.2 lots = $200
        expect(
            computePlannedRiskUsd({
                openPrice: 2300,
                initialSl: 2290,
                volume: 0.2,
                symbol: 'XAUUSDm',
            }),
        ).toBe(200);

        // Fallback EURUSD: 0.0020 (20 pips) * 100_000 * 1.0 lot = $200
        expect(
            computePlannedRiskUsd({
                openPrice: 1.1,
                initialSl: 1.098,
                volume: 1.0,
                symbol: 'EURUSD',
            }),
        ).toBe(200);
    });

    it('tracks live position diffs, MFE/MAE, stashes lifecycle, and enriches closed trade with R-Multiple', async () => {
        const tracker = new TradeLifecycleTrackerService();
        const openTime = new Date('2026-12-18T08:00:00Z');

        const first = tracker.applyLivePositionDiff(
            undefined,
            {
                ticket: '55001',
                symbol: 'XAUUSD',
                type: 'BUY',
                volume: 0.2,
                openPrice: 2300,
                currentPrice: 2302,
                profit: 40,
                sl: 2290,
                tp: 2330,
                openTime,
            },
            { balance: 10000, equity: 10040 },
        );
        expect(first.isNew).toBe(true);
        expect(first.entityPatch.initialSl).toBe(2290);
        expect(first.entityPatch.mfe).toBe(40);

        const existingPos: any = { accountId: 'acc-1', ...first.entityPatch };
        const second = tracker.applyLivePositionDiff(
            existingPos,
            {
                ticket: '55001',
                symbol: 'XAUUSD',
                type: 'BUY',
                volume: 0.2,
                openPrice: 2300,
                currentPrice: 2292,
                profit: -160,
                sl: 2280, // widened!
                tp: 2330,
                openTime,
            },
            { balance: 10000, equity: 9840 },
        );
        expect(second.newEvents).toHaveLength(1);
        expect(second.newEvents[0].classification).toBe('SL_WIDENED');
        expect(second.entityPatch.mae).toBe(-160);
        expect(second.entityPatch.mfe).toBe(40);

        await tracker.stashClosedPosition('acc-1', { ...existingPos, ...second.entityPatch });
        const stashed = await tracker.getStashedPosition('acc-1', '55001');
        expect(stashed?.initialSl).toBe(2290);

        const { fields, summary } = tracker.enrichTradeWithLifecycle(
            {
                symbol: 'XAUUSD',
                openPrice: 2300,
                volume: 0.2,
                netPnl: -300,
                closeReason: 'SL',
            },
            stashed,
            { balance: 10000, propFirmRules: { maxRiskPerTradePct: 1 } } as any,
        );

        expect(fields.initialSl).toBe(2290);
        expect(fields.sl).toBe(2280);
        expect(fields.plannedRiskUsd).toBe(200);
        expect(fields.plannedRiskPct).toBe(2);
        expect(fields.rMultiple).toBe(-1.5);
        expect(summary.slWidenedCount).toBe(1);
        expect(summary.disciplineChecks.respectedSl).toBe(false);
        expect(summary.disciplineChecks.withinRiskLimit).toBe(false);
    });

    it('fires deterministic real-time guardrails for SL widened, no-SL after grace, daily loss & trailing equity DD', async () => {
        const createdAlerts: any[] = [];
        const alertsService: any = {
            create: jest.fn(async (_uid: string, dto: any) => {
                createdAlerts.push(dto);
                return dto;
            }),
        };
        const guardrails = new RiskGuardrailsService(alertsService);

        const account: any = {
            id: 'acc-live',
            userId: 'user-1',
            name: 'FTMO 100k',
            balance: 100000,
            equity: 95400, // -$4600 daily loss (92% of $5000 limit)
            initialBalance: 100000,
            dayStartBalance: 100000,
            dayStartEquity: 100000,
            dayResetTimezone: 'UTC',
            highWaterMarkEquity: 104500, // -$9100 trailing DD (91% of $10000 limit)
            drawdownMode: 'TRAILING_EQUITY',
            propFirmRules: {
                dailyLossLimit: 5000,
                maxDrawdown: 10000,
                maxRiskPerTradePct: 1,
                requireStopLoss: true,
                noSlGraceSec: 60,
            },
        };

        const now = new Date('2026-12-18T10:05:00Z');
        const positions: any[] = [
            {
                ticket: '9001',
                symbol: 'XAUUSD',
                type: 'BUY',
                volume: 1.0,
                openPrice: 2300,
                currentPrice: 2295,
                profit: -500,
                sl: 0, // no SL!
                openTime: new Date('2026-12-18T10:00:00Z'), // 5 min old > 60s grace
            },
        ];

        const eventsByTicket = new Map<string, any[]>([
            [
                '9001',
                [
                    {
                        at: now.toISOString(),
                        field: 'sl',
                        from: 2290,
                        to: null,
                        classification: 'SL_REMOVED',
                    },
                ],
            ],
        ]);

        const count = await guardrails.evaluateLiveGuardrails({
            account,
            positions,
            eventsByTicket,
            newlyOpenedTickets: [],
            now,
        });

        expect(count).toBe(4);
        const codes = createdAlerts.map((a) => a.metadata?.patternCode);
        expect(codes).toContain('sl_removed');
        expect(codes).toContain('open_position_no_sl');
        expect(codes).toContain('daily_loss_threshold');
        expect(codes).toContain('max_drawdown_threshold');
    });

    it('updates account day anchors and highWaterMarkEquity safely', () => {
        const acc: any = {
            initialBalance: 10000,
            dayResetTimezone: 'UTC',
            dayStartDate: null,
            dayStartBalance: null,
            dayStartEquity: null,
            highWaterMarkEquity: 10000,
        };
        const changed = updateAccountDayAnchorsAndPeak(acc, 10200, 10450, new Date('2026-12-18T12:00:00Z'));
        expect(changed).toBe(true);
        expect(acc.dayStartDate).toBe('2026-12-18');
        expect(acc.dayStartEquity).toBe(10450);
        expect(acc.highWaterMarkEquity).toBe(10450);
    });

    it('computes 4-pillar Consistency Score reflecting SL discipline, journal sync & alerts', async () => {
        const alertRepo: any = {
            find: jest.fn(async () => [{ severity: AlertSeverity.WARNING, metadata: {} }]),
        };
        const accountRepo: any = {
            find: jest.fn(async () => [{ id: 'acc-1' }]),
        };
        const tradeRepo: any = {
            find: jest.fn(async () => [
                {
                    id: 't1',
                    ticket: '1',
                    initialSl: 2290,
                    sl: 2290,
                    netPnl: 400,
                    rMultiple: 2.0,
                    setup: 'Breakout',
                    qualityFlags: { lifecycle: { slWidenedCount: 0, slRemoved: false, exitEfficiencyPct: 85, disciplineChecks: { usedSl: true, withinRiskLimit: true } } },
                },
                {
                    id: 't2',
                    ticket: '2',
                    initialSl: 2290,
                    sl: 2270,
                    netPnl: -350,
                    rMultiple: -1.75,
                    setup: null,
                    qualityFlags: { lifecycle: { slWidenedCount: 1, slRemoved: false, exitEfficiencyPct: 0, disciplineChecks: { usedSl: true, withinRiskLimit: false } } },
                },
            ]),
        };
        const tradeNoteRepo: any = {
            find: jest.fn(async () => []),
        };

        const scoring = new ScoringService(alertRepo, tradeRepo, accountRepo, tradeNoteRepo);
        const res = await scoring.calculateHealthScore('user-1', { days: 14 });

        expect(res.metrics.tradesEvaluated).toBe(2);
        expect(res.metrics.slUsagePct).toBe(100);
        expect(res.metrics.slWidenedTrades).toBe(1);
        expect(res.metrics.slViolationCostUsd).toBe(-350);
        expect(res.metrics.journalCompletionPct).toBe(50);
        expect(res.pillars.journalSync).toBe(50);
        expect(res.pillars.behavioralStability).toBe(95);
        expect(res.score).toBeGreaterThan(50);
        expect(res.score).toBeLessThan(95);
    });
});
