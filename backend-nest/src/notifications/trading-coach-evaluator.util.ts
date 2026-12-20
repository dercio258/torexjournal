import { TradeEntity } from '../mt5/trade.entity';

export interface TradingCoachScoreSnapshot {
    score: number;
    grade: 'A+' | 'A' | 'B' | 'C' | 'D';
    tradesEvaluated: number;
    journalCompletionPct?: number;
    avgRMultiple?: number | null;
    avgExitEfficiencyPct?: number | null;
    slViolationCostUsd?: number;
    slWidenedTrades?: number;
    slRemovedTrades?: number;
}

export type TradingCoachTriggerKey =
    | 'SL_VIOLATION_COST_ALERT'
    | 'FATIGUE_CONSISTENCY_DROP_ALERT'
    | 'COUNTER_TREND_LEAK_ALERT'
    | 'TIGHT_SL_ATR_STOPOUT_ALERT'
    | 'FOMO_EXTENDED_ENTRY_ALERT'
    | 'EARLY_MANUAL_EXIT_PROFIT_LEAK'
    | 'CONSISTENCY_MILESTONE_CONGRATS'
    | 'WITH_TREND_EDGE_REINFORCEMENT';

export interface TradingCoachSignals {
    slViolationCost: boolean;
    fatigueDrop: boolean;
    counterTrendLeak: boolean;
    tightSlAtrStopouts: boolean;
    fomoExtendedEntries: boolean;
    earlyManualExit: boolean;
    consistencyMilestone: boolean;
    withTrendEdge: boolean;
}

export interface TradingCoachEvaluationResult {
    topSymbol: string;
    tradesCount: number;
    winRatePct: number;
    withTrendCount: number;
    withTrendWinRatePct: number;
    withTrendPnlUsd: number;
    counterTrendCount: number;
    counterTrendWinRatePct: number;
    counterTrendPnlUsd: number;
    consecutiveCounterTrend: number;
    highVolCount: number;
    tightSlStopoutsCount: number;
    avgTightSlToAtr: number | null;
    tightSlSymbol: string;
    fomoLossCount: number;
    avgFomoExtensionAtr: number | null;
    fomoSymbol: string;
    slViolationCount: number;
    slViolationCostUsd: number;
    earlyManualExitCount: number;
    avgEarlyExitEfficiencyPct: number | null;
    cleanSlStreak: number;
    signals: TradingCoachSignals;
    primaryFocusNote: string;
    topPriorityTriggerKey: TradingCoachTriggerKey | null;
}

export interface PostImportBatchSummary {
    tradesCount: number;
    withTrendCount: number;
    highVolCount: number;
    topSymbol: string;
    unjournaledCount: number;
}

const GRADE_RANK: Record<string, number> = {
    D: 1,
    C: 2,
    B: 3,
    A: 4,
    'A+': 5,
};

function getGradeRank(grade?: string | null): number {
    return GRADE_RANK[String(grade || '').toUpperCase()] || 0;
}

function getTradePnl(t: Partial<TradeEntity>): number {
    const val = t.netPnl ?? t.profit ?? 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
}

function getTopSymbolFromCounts(counts: Map<string, number>, fallback = 'seus ativos'): string {
    const best = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    return best || fallback;
}

function isTradeSlViolated(t: Partial<TradeEntity>): boolean {
    const lc = t.qualityFlags?.lifecycle;
    return Number(lc?.slWidenedCount || 0) > 0 || Boolean(lc?.slRemoved);
}

function isTradeUnjournaled(t: Partial<TradeEntity>): boolean {
    const hasSetup = Boolean(t.setup && String(t.setup).trim().length > 0);
    const hasLesson = Boolean(t.lesson && String(t.lesson).trim().length > 0);
    const hasMood = Boolean(t.mood && String(t.mood).trim().length > 0);
    const hasTags = Array.isArray(t.tags) && t.tags.length > 0;
    return !hasSetup && !hasLesson && !hasMood && !hasTags;
}

export function formatSignedUsd(value: number): string {
    const num = Number(value);
    if (!Number.isFinite(num) || Math.abs(num) < 0.005) {
        return '$0.00';
    }
    const absStr = Math.abs(num).toFixed(2);
    return num < 0 ? `-$${absStr}` : `+$${absStr}`;
}

export function formatScoreDelta(delta: number): string {
    const rounded = Math.round(Number(delta) || 0);
    if (rounded === 0) return '0 pts';
    return rounded > 0 ? `+${rounded} pts` : `${rounded} pts`;
}

export function summarizePostImportBatch(
    trades: Array<Partial<TradeEntity>>,
    locale: 'pt' | 'en' = 'pt',
): PostImportBatchSummary {
    const symbolCounts = new Map<string, number>();
    let withTrendCount = 0;
    let highVolCount = 0;
    let unjournaledCount = 0;

    for (const t of trades) {
        const sym = String(t.symbol || '').trim();
        if (sym) {
            symbolCounts.set(sym, (symbolCounts.get(sym) || 0) + 1);
        }
        const align = String(t.trendAlignment || '').toUpperCase();
        if (align === 'WITH_TREND') {
            withTrendCount++;
        }
        const vol = String(t.volatilityRegime || '').toUpperCase();
        if (vol === 'HIGH' || vol === 'EXTREME') {
            highVolCount++;
        }
        if (isTradeUnjournaled(t)) {
            unjournaledCount++;
        }
    }

    const fallback = locale === 'en' ? 'your symbols' : 'seus ativos';
    return {
        tradesCount: trades.length,
        withTrendCount,
        highVolCount,
        topSymbol: getTopSymbolFromCounts(symbolCounts, fallback),
        unjournaledCount,
    };
}

export function evaluateTradingCoachSignals(params: {
    recentTrades7d: Array<Partial<TradeEntity>>;
    recentTrades30d?: Array<Partial<TradeEntity>>;
    score7d?: TradingCoachScoreSnapshot | null;
    score30d?: TradingCoachScoreSnapshot | null;
    locale?: 'pt' | 'en';
}): TradingCoachEvaluationResult {
    const locale = params.locale === 'en' ? 'en' : 'pt';
    const isEn = locale === 'en';
    const fallbackSym = isEn ? 'your symbols' : 'seus ativos';

    const sortDesc = (list: Array<Partial<TradeEntity>>) =>
        [...list].sort((a, b) => {
            const ta = a.closeTime ? new Date(a.closeTime).getTime() : 0;
            const tb = b.closeTime ? new Date(b.closeTime).getTime() : 0;
            return tb - ta;
        });

    const trades7d = sortDesc(params.recentTrades7d || []);
    const trades30d = sortDesc(
        params.recentTrades30d && params.recentTrades30d.length > 0
            ? params.recentTrades30d
            : trades7d,
    );

    const symbolCounts = new Map<string, number>();
    const tightSlSymbolCounts = new Map<string, number>();
    const fomoSymbolCounts = new Map<string, number>();

    let wins = 0;
    let withTrendCount = 0;
    let withTrendWins = 0;
    let withTrendPnlUsd = 0;
    let counterTrendCount = 0;
    let counterTrendWins = 0;
    let counterTrendPnlUsd = 0;
    let highVolCount = 0;

    let tightSlStopoutsCount = 0;
    const tightSlRatios: number[] = [];

    let fomoLossCount = 0;
    const fomoExtensions: number[] = [];

    let slViolationCount = 0;
    let slViolationCostUsd = 0;

    let earlyManualExitCount = 0;
    const earlyExitEffValues: number[] = [];

    for (const t of trades7d) {
        const sym = String(t.symbol || '').trim();
        if (sym) {
            symbolCounts.set(sym, (symbolCounts.get(sym) || 0) + 1);
        }

        const pnl = getTradePnl(t);
        if (pnl > 0) wins++;

        const align = String(t.trendAlignment || '').toUpperCase();
        if (align === 'WITH_TREND') {
            withTrendCount++;
            if (pnl > 0) withTrendWins++;
            withTrendPnlUsd += pnl;
        } else if (align === 'COUNTER_TREND') {
            counterTrendCount++;
            if (pnl > 0) counterTrendWins++;
            counterTrendPnlUsd += pnl;
        }

        const vol = String(t.volatilityRegime || '').toUpperCase();
        const isHighVol = vol === 'HIGH' || vol === 'EXTREME';
        if (isHighVol) {
            highVolCount++;
        }

        const closeReason = String(t.closeReason || '').toUpperCase();
        const slToAtr =
            t.slToAtrRatio !== null &&
            t.slToAtrRatio !== undefined &&
            Number.isFinite(Number(t.slToAtrRatio))
                ? Number(t.slToAtrRatio)
                : null;
        if (closeReason === 'SL' && isHighVol && slToAtr !== null && slToAtr < 0.7) {
            tightSlStopoutsCount++;
            tightSlRatios.push(slToAtr);
            if (sym) {
                tightSlSymbolCounts.set(sym, (tightSlSymbolCounts.get(sym) || 0) + 1);
            }
        }

        const rawExtAtr = t.qualityFlags?.marketContext?.extensionAtr;
        const extAtr =
            rawExtAtr !== null && rawExtAtr !== undefined && Number.isFinite(Number(rawExtAtr))
                ? Number(rawExtAtr)
                : null;
        if (pnl < 0 && extAtr !== null && extAtr > 2.0) {
            fomoLossCount++;
            fomoExtensions.push(extAtr);
            if (sym) {
                fomoSymbolCounts.set(sym, (fomoSymbolCounts.get(sym) || 0) + 1);
            }
        }

        if (isTradeSlViolated(t)) {
            slViolationCount++;
            if (pnl < 0) {
                slViolationCostUsd += pnl;
            }
        }

        const rawEff = t.qualityFlags?.lifecycle?.exitEfficiencyPct;
        const exitEff =
            typeof rawEff === 'number' && Number.isFinite(rawEff) ? rawEff : null;
        if (
            pnl > 0 &&
            (closeReason === 'MANUAL' || closeReason === 'MOBILE') &&
            exitEff !== null &&
            exitEff < 40
        ) {
            earlyManualExitCount++;
            earlyExitEffValues.push(exitEff);
        }
    }

    // Consecutive COUNTER_TREND trades from most recent
    let consecutiveCounterTrend = 0;
    for (const t of trades7d) {
        const align = String(t.trendAlignment || '').toUpperCase();
        if (align === 'COUNTER_TREND') {
            consecutiveCounterTrend++;
        } else {
            break;
        }
    }

    // Consecutive clean SL streak from most recent across 30d window
    let cleanSlStreak = 0;
    for (const t of trades30d) {
        if (isTradeSlViolated(t)) {
            break;
        }
        const hasSl =
            Boolean(t.initialSl && Number(t.initialSl) > 0) ||
            Boolean(t.sl && Number(t.sl) > 0) ||
            Boolean(t.qualityFlags?.lifecycle?.disciplineChecks?.usedSl);
        if (hasSl) {
            cleanSlStreak++;
        }
    }

    const tradesCount = trades7d.length;
    const winRatePct = tradesCount > 0 ? Math.round((wins / tradesCount) * 100) : 0;
    const withTrendWinRatePct =
        withTrendCount > 0 ? Math.round((withTrendWins / withTrendCount) * 100) : 0;
    const counterTrendWinRatePct =
        counterTrendCount > 0 ? Math.round((counterTrendWins / counterTrendCount) * 100) : 0;
    const trendTaggedCount = withTrendCount + counterTrendCount;

    const topSymbol = getTopSymbolFromCounts(symbolCounts, fallbackSym);
    const tightSlSymbol = getTopSymbolFromCounts(tightSlSymbolCounts, topSymbol);
    const fomoSymbol = getTopSymbolFromCounts(fomoSymbolCounts, topSymbol);

    const avgTightSlToAtr =
        tightSlRatios.length > 0
            ? Number(
                  (tightSlRatios.reduce((a, b) => a + b, 0) / tightSlRatios.length).toFixed(2),
              )
            : null;
    const avgFomoExtensionAtr =
        fomoExtensions.length > 0
            ? Number(
                  (fomoExtensions.reduce((a, b) => a + b, 0) / fomoExtensions.length).toFixed(2),
              )
            : null;
    const avgEarlyExitEfficiencyPct =
        earlyExitEffValues.length > 0
            ? Number(
                  (
                      earlyExitEffValues.reduce((a, b) => a + b, 0) / earlyExitEffValues.length
                  ).toFixed(1),
              )
            : null;

    const roundedWithTrendPnl = Number(withTrendPnlUsd.toFixed(2));
    const roundedCounterTrendPnl = Number(counterTrendPnlUsd.toFixed(2));
    const roundedSlViolationCost = Number(slViolationCostUsd.toFixed(2));

    const score7d = params.score7d || null;
    const score30d = params.score30d || null;

    const signals: TradingCoachSignals = {
        slViolationCost: slViolationCount >= 2,
        fatigueDrop: Boolean(
            score7d &&
                score30d &&
                score7d.tradesEvaluated >= 3 &&
                score30d.tradesEvaluated >= 3 &&
                score30d.score - score7d.score >= 12,
        ),
        counterTrendLeak:
            consecutiveCounterTrend >= 3 ||
            (counterTrendCount >= 3 &&
                trendTaggedCount > 0 &&
                counterTrendCount / trendTaggedCount >= 0.4 &&
                roundedCounterTrendPnl < 0 &&
                (withTrendCount === 0 || counterTrendWinRatePct < withTrendWinRatePct)),
        tightSlAtrStopouts: tightSlStopoutsCount >= 2,
        fomoExtendedEntries: fomoLossCount >= 2,
        earlyManualExit: earlyManualExitCount >= 3,
        consistencyMilestone: Boolean(
            (score7d &&
                score30d &&
                score7d.tradesEvaluated >= 5 &&
                score30d.tradesEvaluated >= 5 &&
                getGradeRank(score7d.grade) > getGradeRank(score30d.grade)) ||
                cleanSlStreak >= 10,
        ),
        withTrendEdge:
            withTrendCount >= 5 && withTrendWinRatePct >= 60 && roundedWithTrendPnl > 0,
    };

    const priorityOrder: Array<{ flag: boolean; key: TradingCoachTriggerKey }> = [
        { flag: signals.slViolationCost, key: 'SL_VIOLATION_COST_ALERT' },
        { flag: signals.fatigueDrop, key: 'FATIGUE_CONSISTENCY_DROP_ALERT' },
        { flag: signals.counterTrendLeak, key: 'COUNTER_TREND_LEAK_ALERT' },
        { flag: signals.tightSlAtrStopouts, key: 'TIGHT_SL_ATR_STOPOUT_ALERT' },
        { flag: signals.fomoExtendedEntries, key: 'FOMO_EXTENDED_ENTRY_ALERT' },
        { flag: signals.earlyManualExit, key: 'EARLY_MANUAL_EXIT_PROFIT_LEAK' },
        { flag: signals.consistencyMilestone, key: 'CONSISTENCY_MILESTONE_CONGRATS' },
        { flag: signals.withTrendEdge, key: 'WITH_TREND_EDGE_REINFORCEMENT' },
    ];
    const topPriorityTriggerKey = priorityOrder.find((p) => p.flag)?.key || null;

    let primaryFocusNote: string;
    if (signals.slViolationCost) {
        primaryFocusNote = isEn
            ? `Keep your initial Stop Loss untouched (${slViolationCount} changes cost ${formatSignedUsd(roundedSlViolationCost)})`
            : `Manter o Stop Loss inicial intacto (${slViolationCount} alterações custaram ${formatSignedUsd(roundedSlViolationCost)})`;
    } else if (signals.fatigueDrop) {
        const drop = score30d && score7d ? Math.round(score30d.score - score7d.score) : 12;
        primaryFocusNote = isEn
            ? `Reset your rhythm after a ${drop}-point drop in consistency — reduce size temporarily`
            : `Recuperar o ritmo após queda de ${drop} pts na consistência — reduza o lote temporariamente`;
    } else if (signals.counterTrendLeak) {
        primaryFocusNote = isEn
            ? `Filter out counter-trend entries on ${topSymbol} (${formatSignedUsd(roundedCounterTrendPnl)} against H1/H4)`
            : `Evitar entradas contra a tendência de H1/H4 em ${topSymbol} (${formatSignedUsd(roundedCounterTrendPnl)})`;
    } else if (signals.tightSlAtrStopouts) {
        primaryFocusNote = isEn
            ? `Adjust Stop Loss sizing for high volatility (${avgTightSlToAtr ?? '0.5'}x ATR on ${tightSlSymbol})`
            : `Ajustar o tamanho do Stop Loss à volatilidade (${avgTightSlToAtr ?? '0.5'}x ATR em ${tightSlSymbol})`;
    } else if (signals.fomoExtendedEntries) {
        primaryFocusNote = isEn
            ? `Wait for pullbacks instead of chasing extended moves (${avgFomoExtensionAtr ?? '2.2'}x ATR)`
            : `Esperar por pullback em vez de entrar esticado (${avgFomoExtensionAtr ?? '2.2'}x ATR)`;
    } else if (signals.earlyManualExit) {
        primaryFocusNote = isEn
            ? `Let winning trades reach planned targets (avg exit efficiency: ${avgEarlyExitEfficiencyPct ?? 35}%)`
            : `Deixar trades vencedores respirarem até ao alvo (eficiência média: ${avgEarlyExitEfficiencyPct ?? 35}%)`;
    } else if (signals.consistencyMilestone) {
        primaryFocusNote = isEn
            ? `Protect your new discipline streak (${cleanSlStreak} clean SL trades)`
            : `Proteger a sua sequência de disciplina (${cleanSlStreak} trades respeitando o SL)`;
    } else if (signals.withTrendEdge) {
        primaryFocusNote = isEn
            ? `Keep prioritizing with-trend setups on ${topSymbol} (${withTrendWinRatePct}% win rate)`
            : `Continuar a priorizar setups a favor da tendência em ${topSymbol} (${withTrendWinRatePct}% acerto)`;
    } else {
        primaryFocusNote = isEn
            ? 'Review your journal notes and keep risk per trade consistent'
            : 'Manter o diário atualizado e o risco por operação constante';
    }

    return {
        topSymbol,
        tradesCount,
        winRatePct,
        withTrendCount,
        withTrendWinRatePct,
        withTrendPnlUsd: roundedWithTrendPnl,
        counterTrendCount,
        counterTrendWinRatePct,
        counterTrendPnlUsd: roundedCounterTrendPnl,
        consecutiveCounterTrend,
        highVolCount,
        tightSlStopoutsCount,
        avgTightSlToAtr,
        tightSlSymbol,
        fomoLossCount,
        avgFomoExtensionAtr,
        fomoSymbol,
        slViolationCount,
        slViolationCostUsd: roundedSlViolationCost,
        earlyManualExitCount,
        avgEarlyExitEfficiencyPct,
        cleanSlStreak,
        signals,
        primaryFocusNote,
        topPriorityTriggerKey,
    };
}
