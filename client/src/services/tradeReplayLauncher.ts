import api from '../api';
import {
    BACKTEST_SNAPSHOT_SCHEMA_VERSION,
    DEFAULT_DRAWING_STYLE_V2,
    DrawingEntityV2,
    normalizeSnapshotToV2,
    unpackDrawingsV2,
    writeLocalReplaySnapshot,
} from './backtestSessionSnapshot';
import {
    AccountCurrencyCode,
    BacktestReplaySession,
    BacktestStrategy,
    createBacktestStrategy,
    generateUuid,
    loadBacktestSessions,
    loadBacktestStrategies,
    pushSessionToBackend,
    saveBacktestSessions,
} from './backtestWorkspaceStore';
import { saveEncryptedSessionToIDB, SessionVaultData } from './historicalBatchCache';
import { normalizeReplaySymbol } from '../components/backtesting/TradeReplaySetupModal';

export interface RealTradeReplayInput {
    id: string | number;
    ticket?: string | number;
    symbol: string;
    type: string;
    volume: number;
    openPrice: number;
    closePrice: number;
    openTime: string;
    closeTime?: string;
    profit: number;
    commission?: number;
    swap?: number;
    sl?: number | null;
    tp?: number | null;
    initialSl?: number | null;
    initialTp?: number | null;
    closeReason?: string | null;
    setup?: string | null;
    lesson?: string | null;
    accountId?: string;
    currency?: string;
}

export function pickReplayTimeframeForTrade(openMs: number, closeMs: number): {
    timeframe: '5m' | '15m' | '1h';
    secondaryTimeframe: '15m' | '1h' | '4h';
    stepMs: number;
} {
    const durationMs = Math.max(0, closeMs - openMs);
    if (durationMs > 0 && durationMs <= 45 * 60_000) {
        return { timeframe: '5m', secondaryTimeframe: '15m', stepMs: 300_000 };
    }
    if (durationMs > 12 * 3_600_000) {
        return { timeframe: '1h', secondaryTimeframe: '4h', stepMs: 3_600_000 };
    }
    return { timeframe: '15m', secondaryTimeframe: '1h', stepMs: 900_000 };
}

function fmtPrice(val: number): string {
    if (!Number.isFinite(val)) return '0';
    return val.toFixed(Math.abs(val) < 10 ? 5 : 2);
}

/**
 * Builds locked reference overlays for a real MT5 execution:
 * Entry, Initial SL, Moved/Final SL (if modified), TP, and Real Exit marker.
 */
export function buildRealTradeReplayOverlays(params: {
    trade: RealTradeReplayInput;
    openMs: number;
    closeMs: number;
    timeframe: string;
    isEn: boolean;
}): DrawingEntityV2[] {
    const { trade, openMs, closeMs, timeframe, isEn } = params;
    const drawings: DrawingEntityV2[] = [];
    const side = String(trade.type || '').toUpperCase().includes('SELL') ? 'SELL' : 'BUY';
    const openPrice = Number(trade.openPrice) || 0;
    const closePrice = Number(trade.closePrice) || 0;
    const initialSl = Number(trade.initialSl || 0);
    const finalSl = Number(trade.sl || 0);
    const initialTp = Number(trade.initialTp || 0);
    const finalTp = Number(trade.tp || 0);
    const effectiveTp = finalTp > 0 ? finalTp : initialTp;
    const netProfit = Number(trade.profit || 0) + Number(trade.commission || 0) + Number(trade.swap || 0);
    const closeReason = (trade.closeReason || '').trim().toUpperCase();
    const midMs = closeMs > openMs ? Math.round((openMs + closeMs) / 2) : openMs;

    const makeLine = (
        id: string,
        label: string,
        price: number,
        color: string,
        lineStyle: 'solid' | 'dashed' | 'dotted',
        ts: number
    ): DrawingEntityV2 => ({
        id,
        toolName: 'horizontalStraightLine',
        label,
        visible: true,
        locked: true,
        createdOnTimeframe: timeframe,
        points: [{ timestamp: ts, value: price }],
        style: {
            ...DEFAULT_DRAWING_STYLE_V2,
            lineColor: color,
            fillColor: color,
            lineSize: 1.5,
            lineStyle,
            extendData: label,
        },
    });

    const makeBadge = (
        id: string,
        text: string,
        price: number,
        ts: number,
        color: string
    ): DrawingEntityV2 => ({
        id,
        toolName: 'tvTextAnnotation',
        label: text,
        visible: true,
        locked: true,
        createdOnTimeframe: timeframe,
        points: [{ timestamp: ts, value: price }],
        style: {
            ...DEFAULT_DRAWING_STYLE_V2,
            lineColor: color,
            fillColor: color,
            fillOpacity: 94,
            textColor: '#ffffff',
            textSize: 11,
            extendData: text,
        },
    });

    if (openPrice > 0) {
        const entryText = isEn
            ? `MT5 Entry (${side} @ ${fmtPrice(openPrice)})`
            : `Entrada MT5 (${side} @ ${fmtPrice(openPrice)})`;
        drawings.push(makeLine('mt5_ref_entry_line', entryText, openPrice, '#0ea5e9', 'solid', openMs));
        drawings.push(makeBadge('mt5_ref_entry_badge', entryText, openPrice, openMs, '#0ea5e9'));
    }

    if (initialSl > 0) {
        const initSlText = isEn
            ? `Initial SL @ ${fmtPrice(initialSl)}`
            : `SL Inicial @ ${fmtPrice(initialSl)}`;
        drawings.push(makeLine('mt5_ref_init_sl_line', initSlText, initialSl, '#ef4444', 'dashed', openMs));
        drawings.push(makeBadge('mt5_ref_init_sl_badge', initSlText, initialSl, openMs, '#ef4444'));
    }

    const slWasMoved =
        finalSl > 0 && (initialSl <= 0 || Math.abs(finalSl - initialSl) > Math.max(1e-6, openPrice * 0.00002));
    if (slWasMoved) {
        const movedLabel =
            initialSl > 0
                ? isEn
                    ? `Moved SL @ ${fmtPrice(finalSl)}`
                    : `SL Movido @ ${fmtPrice(finalSl)}`
                : isEn
                  ? `MT5 SL @ ${fmtPrice(finalSl)}`
                  : `SL MT5 @ ${fmtPrice(finalSl)}`;
        drawings.push(makeLine('mt5_ref_moved_sl_line', movedLabel, finalSl, '#f59e0b', 'dashed', midMs));
        drawings.push(makeBadge('mt5_ref_moved_sl_badge', movedLabel, finalSl, midMs, '#f59e0b'));
    }

    if (effectiveTp > 0) {
        const tpText = isEn ? `MT5 TP @ ${fmtPrice(effectiveTp)}` : `TP MT5 @ ${fmtPrice(effectiveTp)}`;
        drawings.push(makeLine('mt5_ref_tp_line', tpText, effectiveTp, '#10b981', 'dashed', openMs));
        drawings.push(makeBadge('mt5_ref_tp_badge', tpText, effectiveTp, openMs, '#10b981'));
    }

    if (closePrice > 0) {
        const pnlStr = `${netProfit >= 0 ? '+' : '-'}$${Math.abs(netProfit).toFixed(2)}`;
        const reasonTag = closeReason ? ` ${closeReason}` : '';
        const exitText = isEn
            ? `Real Exit${reasonTag} @ ${fmtPrice(closePrice)} (${pnlStr})`
            : `Saída Real${reasonTag} @ ${fmtPrice(closePrice)} (${pnlStr})`;
        const exitColor = netProfit >= 0 ? '#10b981' : '#e11d48';
        drawings.push(makeBadge('mt5_ref_exit_badge', exitText, closePrice, closeMs, exitColor));
    }

    return drawings;
}

export function buildQuickReplaySessionFromTrade(params: {
    trade: RealTradeReplayInput;
    strategy: BacktestStrategy;
    accountInitialBalance?: number;
    isEn: boolean;
}): BacktestReplaySession {
    const { trade, strategy, accountInitialBalance, isEn } = params;
    const normSymbol = normalizeReplaySymbol(trade.symbol);
    const parsedOpen = new Date(trade.openTime || Date.now()).getTime();
    const openMs = Number.isFinite(parsedOpen) ? parsedOpen : Date.now() - 3_600_000;
    const parsedClose = new Date(trade.closeTime || trade.openTime || Date.now()).getTime();
    const closeMs = Number.isFinite(parsedClose) && parsedClose >= openMs ? parsedClose : openMs + 3_600_000;

    const { timeframe, secondaryTimeframe, stepMs } = pickReplayTimeframeForTrade(openMs, closeMs);
    // Position Replay exactly 20 candles BEFORE the real MT5 entry so the trader can practice what they would do differently
    const preEntryReplayTimestamp = openMs - 20 * stepMs;

    const drawings = buildRealTradeReplayOverlays({
        trade,
        openMs,
        closeMs,
        timeframe,
        isEn,
    });
    const unpacked = unpackDrawingsV2({ drawings });

    const startCap = Number(accountInitialBalance || strategy.startingCapital || 100000);
    const ticketLabel = String(trade.ticket || trade.id).slice(0, 12);
    const side = String(trade.type || '').toUpperCase().includes('SELL') ? 'SELL' : 'BUY';
    const netProfit = Number(trade.profit || 0) + Number(trade.commission || 0) + Number(trade.swap || 0);
    const nowIso = new Date().toISOString();

    const fromDate = new Date(openMs - 3 * 86_400_000).toISOString().slice(0, 10);
    const toDate = new Date(Math.min(Date.now(), closeMs + 2 * 86_400_000)).toISOString().slice(0, 10);

    const summaryLines = [
        isEn
            ? `[MT5 Re-Play #${ticketLabel}] ${normSymbol} ${side} · Real Entry @ ${fmtPrice(trade.openPrice)} → Exit @ ${fmtPrice(trade.closePrice)} (${netProfit >= 0 ? '+' : '-'}$${Math.abs(netProfit).toFixed(2)})`
            : `[Rejogar Trade MT5 #${ticketLabel}] ${normSymbol} ${side} · Entrada Real @ ${fmtPrice(trade.openPrice)} → Saída @ ${fmtPrice(trade.closePrice)} (${netProfit >= 0 ? '+' : '-'}$${Math.abs(netProfit).toFixed(2)})`,
        trade.initialSl ? `SL Inicial: ${fmtPrice(trade.initialSl)}` : null,
        trade.sl && (!trade.initialSl || Math.abs(trade.sl - trade.initialSl) > 1e-6)
            ? `SL Movido/Final: ${fmtPrice(trade.sl)}`
            : null,
        trade.tp || trade.initialTp ? `TP: ${fmtPrice(Number(trade.tp || trade.initialTp))}` : null,
        trade.closeReason ? `${isEn ? 'Close Reason' : 'Motivo do Fecho'}: ${trade.closeReason}` : null,
        trade.lesson ? `${isEn ? 'Lesson' : 'Lição'}: ${trade.lesson}` : null,
        isEn
            ? 'Goal: Replay from 20 candles before entry and test a cleaner entry, stop placement, or exit.'
            : 'Objetivo: Rejogar 20 velas antes da entrada real e treinar uma entrada, gestão de SL ou saída melhor.',
    ].filter(Boolean);

    return {
        id: generateUuid(),
        schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
        revision: 1,
        strategyId: strategy.id,
        strategyName: strategy.name,
        status: 'ACTIVE',
        name: isEn
            ? `Re-Play #${ticketLabel} · ${normSymbol} (${side})`
            : `Rejogar #${ticketLabel} · ${normSymbol} (${side})`,
        primarySymbol: normSymbol,
        pairs: Array.from(new Set([normSymbol, ...(strategy.symbols || [])])),
        timeframe,
        secondaryTimeframe,
        fromDate,
        toDate,
        keepEndFollowingToday: false,
        randomStartDate: false,
        startingCapital: startCap,
        riskPerTrade: Number(strategy.riskPerTrade) || 1.0,
        rrTarget: Number(strategy.rrTarget) || 2.0,
        fundedMode: {
            enabled: false,
            profitTargetPct: 10,
            maxDailyLossPct: 5,
            maxTotalLossPct: 10,
        },
        currentBalance: startCap,
        netPnl: 0,
        closedTradesCount: 0,
        winsCount: 0,
        lossesCount: 0,
        winRate: 0,
        profitFactor: 0,
        expectancy: 0,
        avgR: 0,
        maxDrawdown: 0,
        maxDrawdownPct: 0,
        timeInvestedSeconds: 0,
        orders: [],
        drawings: unpacked.drawings,
        drawnItems: unpacked.drawnItems,
        drawingStylesById: unpacked.drawingStylesById,
        overlayGeometries: unpacked.overlayGeometries,
        replayActive: true,
        syncEnabled: true,
        journalNotes: summaryLines.join('\n'),
        replayTimestamp: preEntryReplayTimestamp,
        spread: 0,
        commission: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
    };
}

export async function launchQuickReplayForRealTrade(params: {
    trade: RealTradeReplayInput;
    technicalStrategyUsed?: string;
    accountCurrency?: string;
    accountInitialBalance?: number;
    isEn: boolean;
}): Promise<{ session: BacktestReplaySession; strategy: BacktestStrategy; replayPath: string }> {
    const { trade, technicalStrategyUsed, accountCurrency, accountInitialBalance, isEn } = params;
    const strategies = loadBacktestStrategies();
    const hint = (trade.setup || technicalStrategyUsed || '').trim().toLowerCase();
    const normSymbol = normalizeReplaySymbol(trade.symbol);

    let strategy =
        (hint
            ? strategies.find((s) => s.name.toLowerCase().includes(hint) || hint.includes(s.name.toLowerCase()))
            : undefined) ||
        strategies.find((s) => s.primarySymbol === normSymbol) ||
        strategies[0];

    if (!strategy) {
        const currency = (['USD', 'EUR', 'GBP', 'MZN'].includes(String(accountCurrency || '').toUpperCase())
            ? String(accountCurrency).toUpperCase()
            : 'USD') as AccountCurrencyCode;
        strategy = createBacktestStrategy({
            name: trade.setup?.trim() || technicalStrategyUsed?.trim() || (isEn ? 'MT5 Trade Review' : 'Revisão de Trades MT5'),
            tradingMethod: 'Price Action Institucional',
            description: isEn
                ? 'Strategy created automatically for 1-click MT5 trade re-plays.'
                : 'Estratégia criada automaticamente para rejogar trades reais do MT5 em 1 clique.',
            currency,
            startingCapital: Number(accountInitialBalance) || 100000,
            primarySymbol: normSymbol,
            symbols: Array.from(new Set([normSymbol, 'XAUUSD', 'EURUSD'])),
        });
    }

    const session = buildQuickReplaySessionFromTrade({
        trade,
        strategy,
        accountInitialBalance,
        isEn,
    });

    const existingSessions = loadBacktestSessions();
    saveBacktestSessions([session, ...existingSessions]);

    const snap = normalizeSnapshotToV2(session, session.id);
    if (snap) {
        writeLocalReplaySnapshot(session.id, snap);
    }

    // Fire-and-forget IDB vault + backend cloud sync so navigation is instantaneous
    const vaultPayload: SessionVaultData = {
        schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
        revision: session.revision ?? 1,
        sessionId: session.id,
        name: session.name,
        strategyName: session.strategyName,
        primarySymbol: session.primarySymbol,
        timeframe: session.timeframe,
        secondaryTimeframe: session.secondaryTimeframe,
        pairs: session.pairs,
        fromDate: session.fromDate,
        toDate: session.toDate,
        orders: session.orders,
        drawings: session.drawings,
        drawnItems: session.drawnItems,
        drawingStylesById: session.drawingStylesById,
        overlayGeometries: session.overlayGeometries,
        replayActive: true,
        syncEnabled: true,
        journalNotes: session.journalNotes,
        replayTimestamp: session.replayTimestamp,
        currentBalance: session.currentBalance,
        netPnl: 0,
        closedTradesCount: 0,
        winsCount: 0,
        lossesCount: 0,
        winRate: 0,
        profitFactor: 0,
        expectancy: 0,
        avgR: 0,
        maxDrawdown: 0,
        maxDrawdownPct: 0,
        timeInvestedSeconds: 0,
        spread: 0,
        commission: 0,
        updatedAt: session.updatedAt,
    };

    void saveEncryptedSessionToIDB(session.id, vaultPayload).catch(() => {});
    void pushSessionToBackend(session, api, trade.accountId).catch(() => {});

    return {
        session,
        strategy,
        replayPath: `/backtesting/replay/${session.id}?ts=${session.replayTimestamp}&symbol=${encodeURIComponent(
            session.primarySymbol
        )}&tf=${encodeURIComponent(session.timeframe)}`,
    };
}
