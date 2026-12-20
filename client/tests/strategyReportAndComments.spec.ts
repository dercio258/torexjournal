import test from 'node:test';
import assert from 'node:assert/strict';
import {
    packDrawingsV2,
    unpackDrawingsV2,
    DEFAULT_DRAWING_STYLE_V2,
} from '../src/services/backtestSessionSnapshot';
import {
    buildSessionStrategyReport,
    buildTradeCloseDiagnostic,
} from '../src/components/kline-replay/strategyReportEngine';
import {
    computeDisciplineStreak,
    evaluatePreEntryChecklist,
} from '../src/components/kline-replay/checklistDiscipline';
import {
    buildQuickReplaySessionFromTrade,
    buildRealTradeReplayOverlays,
} from '../src/services/tradeReplayLauncher';
import { computeStats } from '../src/components/kline-replay/engine';
import type { ReplayOrder } from '../src/components/kline-replay/types';

function makeOrder(overrides: Partial<ReplayOrder>): ReplayOrder {
    return {
        id: '#100001',
        symbol: 'XAUUSD',
        side: 'BUY',
        orderType: 'MARKET',
        entryPrice: 2350,
        stopLoss: 2345,
        takeProfit: 2360,
        lots: 1,
        riskAmount: 500,
        status: 'WIN',
        exitReason: 'TP',
        pnl: 1000,
        rMultiple: 2,
        openedAt: 1700000000000,
        closedAt: 1700003600000,
        ...overrides,
    };
}

test('packDrawingsV2 and unpackDrawingsV2 preserve chart comments, opaque styling, and anchor points', () => {
    const drawnItems = [
        {
            id: 'ov_comment_1',
            name: 'tvTextAnnotation',
            label: 'Comentário: Sweep de liquidez H4',
            visible: true,
            locked: false,
            color: '#2563eb',
            extendData: 'Sweep de liquidez H4',
        },
        {
            id: 'ov_callout_1',
            name: 'tvPriceCallout',
            label: 'Callout: OB Demanda',
            visible: true,
            locked: false,
            color: '#0284c7',
            extendData: 'OB Demanda',
        },
    ];
    const styles = {
        ov_comment_1: {
            ...DEFAULT_DRAWING_STYLE_V2,
            lineColor: '#2563eb',
            fillColor: '#2563eb',
            fillOpacity: 94,
            extendData: 'Sweep de liquidez H4',
        },
        ov_callout_1: {
            ...DEFAULT_DRAWING_STYLE_V2,
            lineColor: '#0284c7',
            fillColor: '#0284c7',
            fillOpacity: 94,
            extendData: 'OB Demanda',
        },
    };
    const geoms = {
        ov_comment_1: [{ timestamp: 1700000000000, dataIndex: 120, value: 2352.4 }],
        ov_callout_1: [
            { timestamp: 1700000000000, dataIndex: 120, value: 2348.0 },
            { timestamp: 1700003600000, dataIndex: 124, value: 2358.0 },
        ],
    };

    const packed = packDrawingsV2(drawnItems, styles, geoms, '15m');
    const unpacked = unpackDrawingsV2({ drawings: packed });

    assert.equal(unpacked.drawnItems.length, 2);
    assert.equal(unpacked.drawingStylesById.ov_comment_1.extendData, 'Sweep de liquidez H4');
    assert.equal(unpacked.drawingStylesById.ov_comment_1.fillOpacity, 94);
    assert.equal(unpacked.overlayGeometries.ov_comment_1.length, 1);
    assert.equal(unpacked.overlayGeometries.ov_comment_1[0].value, 2352.4);
    assert.equal(unpacked.drawingStylesById.ov_callout_1.extendData, 'OB Demanda');
    assert.equal(unpacked.overlayGeometries.ov_callout_1.length, 2);
});

test('buildTradeCloseDiagnostic produces clear TP, SL, and early manual exit diagnostics', () => {
    const tpOrder = makeOrder({ id: '#1', exitReason: 'TP', pnl: 1000, rMultiple: 2 });
    const slOrder = makeOrder({ id: '#2', status: 'LOSS', exitReason: 'SL', pnl: -500, rMultiple: -1 });
    const earlyManual = makeOrder({ id: '#3', status: 'WIN', exitReason: 'MANUAL', pnl: 250, rMultiple: 0.5 });

    const stats = computeStats([tpOrder, slOrder, earlyManual], 100000);

    const tpDiag = buildTradeCloseDiagnostic({
        trade: tpOrder,
        stats,
        strategyName: 'SMC London Sweep',
        rrTarget: 2,
        isEn: false,
    });
    assert.equal(tpDiag.exitReason, 'TP');
    assert.equal(tpDiag.tone, 'positive');
    assert.match(tpDiag.strategyExplanation, /SMC London Sweep/);

    const slDiag = buildTradeCloseDiagnostic({
        trade: slOrder,
        stats,
        strategyName: 'SMC London Sweep',
        rrTarget: 2,
        isEn: false,
    });
    assert.equal(slDiag.exitReason, 'SL');
    assert.equal(slDiag.tone, 'negative');
    assert.match(slDiag.notificationTitle, /Stop Loss/);

    const manualDiag = buildTradeCloseDiagnostic({
        trade: earlyManual,
        stats,
        strategyName: 'SMC London Sweep',
        rrTarget: 2,
        isEn: false,
    });
    assert.equal(manualDiag.exitReason, 'MANUAL');
    assert.match(manualDiag.strategyExplanation, /antes do alvo/i);
});

test('buildSessionStrategyReport classifies strong edge, exit breakdown, and directional bias', () => {
    const orders: ReplayOrder[] = [
        makeOrder({ id: '#1', side: 'BUY', exitReason: 'TP', pnl: 1000, rMultiple: 2 }),
        makeOrder({ id: '#2', side: 'BUY', exitReason: 'TP', pnl: 1000, rMultiple: 2 }),
        makeOrder({ id: '#3', side: 'SELL', status: 'LOSS', exitReason: 'SL', pnl: -500, rMultiple: -1 }),
        makeOrder({ id: '#4', side: 'BUY', exitReason: 'TP', pnl: 1000, rMultiple: 2 }),
    ];
    const stats = computeStats(orders, 100000);
    const report = buildSessionStrategyReport({
        sessionName: 'London XAU M15',
        strategyName: 'SMC Sweep v2',
        symbol: 'XAUUSD',
        timeframe: '15m',
        initialBalance: 100000,
        currentBalance: 102500,
        orders,
        stats,
        rrTarget: 2,
        isEn: false,
    });

    assert.equal(report.verdictCode, 'STRONG_EDGE');
    assert.equal(report.tpCount, 3);
    assert.equal(report.slCount, 1);
    assert.equal(report.longStats.count, 3);
    assert.equal(report.shortStats.count, 1);
    assert.ok(report.insights.length >= 2);
    assert.match(report.notificationTitle, /SMC Sweep v2/);
    assert.match(report.notificationMessage, /TP 3 \/ SL 1/);
});

test('buildQuickReplaySessionFromTrade positions Replay 20 candles before MT5 entry with Entry, Initial SL, Moved SL, TP & Exit overlays', () => {
    const openMs = Date.parse('2026-10-12T10:00:00.000Z');
    const closeMs = Date.parse('2026-10-12T11:30:00.000Z'); // 90 min -> 15m timeframe (900_000ms)
    const trade = {
        id: 'mt5-trade-1',
        ticket: '884210',
        symbol: 'XAUUSDm',
        type: 'BUY',
        volume: 0.5,
        openPrice: 2650.0,
        closePrice: 2662.0,
        openTime: new Date(openMs).toISOString(),
        closeTime: new Date(closeMs).toISOString(),
        profit: 600,
        initialSl: 2642.0,
        sl: 2650.5, // Moved SL to Break-Even+
        initialTp: 2665.0,
        tp: 2665.0,
        closeReason: 'MANUAL',
        lesson: 'Protected BE too early',
    };

    const overlays = buildRealTradeReplayOverlays({
        trade,
        openMs,
        closeMs,
        timeframe: '15m',
        isEn: false,
    });
    const ids = overlays.map((o) => o.id);
    assert.ok(ids.includes('mt5_ref_entry_line'));
    assert.ok(ids.includes('mt5_ref_init_sl_line'));
    assert.ok(ids.includes('mt5_ref_moved_sl_line'));
    assert.ok(ids.includes('mt5_ref_tp_line'));
    assert.ok(ids.includes('mt5_ref_exit_badge'));

    const session = buildQuickReplaySessionFromTrade({
        trade,
        strategy: {
            id: 'strat-1',
            name: 'SMC London',
            tradingMethod: 'SMC',
            description: '',
            sessionTag: 'London',
            status: 'ACTIVE',
            currency: 'USD',
            startingCapital: 50000,
            riskMode: 'FIXED_RISK',
            defaultTimeframe: '15m',
            riskPerTrade: 1,
            rrTarget: 2,
            primarySymbol: 'XAUUSD',
            symbols: ['XAUUSD'],
            rules: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        },
        accountInitialBalance: 50000,
        isEn: false,
    });

    assert.equal(session.timeframe, '15m');
    assert.equal(session.replayTimestamp, openMs - 20 * 900_000);
    assert.equal(session.orders.length, 0);
    assert.ok((session.drawings?.length || 0) >= 8);
});

test('pre-entry checklist & discipline streak track in-plan streaks and flag off-plan entries in session reports', () => {
    assert.deepEqual(evaluatePreEntryChecklist(true, ['htf_trend', 'zone_confluence', 'risk_rr'], 3), {
        planFollowed: true,
        checklistScore: 100,
    });
    assert.deepEqual(evaluatePreEntryChecklist(true, ['htf_trend'], 3), {
        planFollowed: false,
        checklistScore: 33,
    });

    const orders: ReplayOrder[] = [
        makeOrder({ id: '#1', openedAt: 1000, planFollowed: true, checklistScore: 100 }),
        makeOrder({ id: '#2', openedAt: 2000, planFollowed: true, checklistScore: 100 }),
        makeOrder({ id: '#3', openedAt: 3000, status: 'LOSS', exitReason: 'SL', pnl: -500, rMultiple: -1, planFollowed: false, checklistScore: 33 }),
        makeOrder({ id: '#4', openedAt: 4000, planFollowed: true, checklistScore: 100 }),
    ];

    const streak = computeDisciplineStreak(orders);
    assert.equal(streak.bestStreak, 2);
    assert.equal(streak.currentStreak, 1);
    assert.equal(streak.inPlanCount, 3);
    assert.equal(streak.offPlanCount, 1);
    assert.equal(streak.disciplineRatePct, 75);

    const stats = computeStats(orders, 100000);
    const report = buildSessionStrategyReport({
        sessionName: 'Discipline Session',
        strategyName: 'SMC',
        symbol: 'XAUUSD',
        timeframe: '15m',
        initialBalance: 100000,
        currentBalance: 102500,
        orders,
        stats,
        rrTarget: 2,
        isEn: false,
    });
    assert.equal(report.discipline.disciplineRatePct, 75);
    assert.ok(report.insights.some((i) => /Fora do Plano/i.test(i.title)));
});
