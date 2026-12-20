import { ReplayStats } from './engine';
import { ReplayOrder } from './types';
import { computeDisciplineStreak, DisciplineStreakStats } from './checklistDiscipline';

export type TradeDiagnosticTone = 'positive' | 'negative' | 'neutral';

export interface TradeCloseDiagnostic {
    orderId: string;
    exitReason: 'TP' | 'SL' | 'MANUAL' | 'LIQUIDATION' | 'PARTIAL';
    badgeLabel: string;
    tone: TradeDiagnosticTone;
    headline: string;
    strategyExplanation: string;
    nextCue: string;
    notificationTitle: string;
    notificationMessage: string;
}

export type SessionVerdictCode =
    | 'STRONG_EDGE'
    | 'PROMISING'
    | 'NEEDS_TUNING'
    | 'HIGH_RISK'
    | 'INSUFFICIENT_DATA';

export interface StrategyInsightItem {
    kind: 'strength' | 'warning' | 'action';
    title: string;
    detail: string;
}

export interface DirectionBreakdown {
    count: number;
    wins: number;
    losses: number;
    winRate: number;
    pnl: number;
}

export interface SessionStrategyReport {
    sessionName: string;
    strategyName: string;
    symbol: string;
    timeframe: string;
    initialBalance: number;
    currentBalance: number;
    returnPct: number;
    totalTrades: number;
    wins: number;
    losses: number;
    winRate: number;
    profitFactor: number | null;
    expectancy: number;
    avgR: number | null;
    netProfit: number;
    maxDrawdown: number;
    maxDrawdownPct: number;
    tpCount: number;
    slCount: number;
    manualCount: number;
    partialCount: number;
    longStats: DirectionBreakdown;
    shortStats: DirectionBreakdown;
    avgWin: number;
    avgLoss: number;
    payoffRatio: number | null;
    bestTrade: ReplayOrder | null;
    worstTrade: ReplayOrder | null;
    discipline: DisciplineStreakStats;
    verdictCode: SessionVerdictCode;
    verdictLabel: string;
    verdictSummary: string;
    insights: StrategyInsightItem[];
    notificationTitle: string;
    notificationMessage: string;
}

function fmtSignedUsd(val: number): string {
    const abs = Math.abs(val).toFixed(2);
    return val >= 0 ? `+$${abs}` : `-$${abs}`;
}

function fmtSignedR(val: number | undefined | null): string {
    if (typeof val !== 'number' || !Number.isFinite(val)) return '0.00R';
    return `${val >= 0 ? '+' : ''}${val.toFixed(2)}R`;
}

export function buildTradeCloseDiagnostic(params: {
    trade: ReplayOrder;
    stats: ReplayStats;
    strategyName?: string;
    rrTarget: number;
    isEn: boolean;
}): TradeCloseDiagnostic {
    const { trade, stats, rrTarget, isEn } = params;
    const strategy = (params.strategyName || '').trim() || (isEn ? 'Active Strategy' : 'Estratégia Ativa');
    const isWin = trade.pnl >= 0;
    const rVal = typeof trade.rMultiple === 'number' && Number.isFinite(trade.rMultiple) ? trade.rMultiple : 0;
    const rawReason = String(trade.exitReason || '').toUpperCase();
    const effectiveReason: TradeCloseDiagnostic['exitReason'] = trade.isPartialClose
        ? 'PARTIAL'
        : rawReason === 'TP'
          ? 'TP'
          : rawReason === 'SL'
            ? 'SL'
            : rawReason === 'LIQUIDATION'
              ? 'LIQUIDATION'
              : 'MANUAL';

    const badgeLabel =
        effectiveReason === 'TP'
            ? 'Take Profit (TP)'
            : effectiveReason === 'SL'
              ? 'Stop Loss (SL)'
              : effectiveReason === 'PARTIAL'
                ? isEn
                    ? 'Partial Close'
                    : 'Parcial Realizada'
                : effectiveReason === 'LIQUIDATION'
                  ? isEn
                      ? 'Liquidation'
                      : 'Liquidação'
                  : isEn
                    ? 'Manual Exit'
                    : 'Fecho Manual';

    const tone: TradeDiagnosticTone =
        effectiveReason === 'TP' || (effectiveReason === 'PARTIAL' && isWin)
            ? 'positive'
            : effectiveReason === 'SL' || effectiveReason === 'LIQUIDATION' || !isWin
              ? 'negative'
              : 'neutral';

    const pnlStr = fmtSignedUsd(trade.pnl);
    const rStr = fmtSignedR(rVal);
    const wrStr = `${stats.winRate.toFixed(0)}%`;
    const pfStr = stats.profitFactor !== null ? stats.profitFactor.toFixed(2) : isWin ? '∞' : '0.00';

    let headline = '';
    let strategyExplanation = '';
    let nextCue = '';

    if (effectiveReason === 'TP') {
        headline = isEn
            ? `Target Hit (${pnlStr} · ${rStr})`
            : `Take Profit atingido (${pnlStr} · ${rStr})`;
        strategyExplanation = isEn
            ? `${strategy} delivered full target discipline on ${trade.symbol}. Session now stands at ${wrStr} win rate (PF ${pfStr}) across ${stats.trades} trade${stats.trades === 1 ? '' : 's'}.`
            : `A estratégia ${strategy} respeitou o alvo integral em ${trade.symbol}. A sessão segue com ${wrStr} de acerto (PF ${pfStr}) em ${stats.trades} trade${stats.trades === 1 ? '' : 's'}.`;
        nextCue = isEn
            ? 'Tag the setup confluence now to reinforce your highest-edge pattern.'
            : 'Marque o setup agora para registar o padrão vencedor da estratégia.';
    } else if (effectiveReason === 'SL') {
        headline = isEn
            ? `Stop Loss Triggered (${pnlStr} · ${rStr})`
            : `Stop Loss acionado (${pnlStr} · ${rStr})`;
        strategyExplanation = isEn
            ? `Risk capped cleanly inside ${strategy}'s planned invalidation on ${trade.symbol}. Session win rate: ${wrStr} | Net: ${fmtSignedUsd(stats.netProfit)}.`
            : `Risco contido no limite da estratégia ${strategy} em ${trade.symbol}. Acerto da sessão: ${wrStr} | Líquido: ${fmtSignedUsd(stats.netProfit)}.`;
        nextCue = isEn
            ? 'Check if entry was early or counter-trend before taking the next signal.'
            : 'Verifique se a entrada foi antecipada ou contra a tendência antes do próximo gatilho.';
    } else if (effectiveReason === 'PARTIAL') {
        headline = isEn
            ? `Partial Locked (${pnlStr} · ${rStr})`
            : `Parcial garantida (${pnlStr} · ${rStr})`;
        strategyExplanation = isEn
            ? `You banked 50% on ${trade.symbol} under ${strategy}, reducing live exposure while keeping upside open.`
            : `Você garantiu 50% em ${trade.symbol} na estratégia ${strategy}, reduzindo risco e mantendo potencial de continuação.`;
        nextCue = isEn
            ? 'Consider moving SL to Break-Even if structure confirms.'
            : 'Avalie mover o SL para Break-Even se a estrutura confirmar.';
    } else {
        headline = isEn
            ? `Manual Exit (${pnlStr} · ${rStr})`
            : `Fecho Manual (${pnlStr} · ${rStr})`;
        const cutShort = isWin && rrTarget > 0 && rVal < rrTarget * 0.75;
        strategyExplanation = cutShort
            ? isEn
                ? `Closed early at ${rStr} vs ${strategy}'s 1:${rrTarget.toFixed(1)} target. Frequent early exits compress long-term expectancy.`
                : `Encerrado antes do alvo (${rStr} vs 1:${rrTarget.toFixed(1)} de ${strategy}). Sair cedo reduz a expectativa positiva da estratégia.`
            : isWin
              ? isEn
                  ? `Discretionary profit locked on ${trade.symbol}. Session win rate is ${wrStr} across ${stats.trades} trades.`
                  : `Lucro protegido manualmente em ${trade.symbol}. Sessão com ${wrStr} de acerto em ${stats.trades} operações.`
              : isEn
                ? `Position cut manually before full SL on ${trade.symbol}. Verify whether invalidation happened or hesitation crept in.`
                : `Posição encerrada manualmente antes do SL em ${trade.symbol}. Confirme se houve invalidação real ou hesitação.`;
        nextCue = isEn
            ? 'Record why you exited manually so your backtest reflects real rules.'
            : 'Registe o motivo da saída manual para manter o backtest fiel às regras.';
    }

    if (trade.planFollowed === false) {
        nextCue = isEn
            ? '⚠️ Entered off-plan (pre-entry checklist incomplete). Wait for all 3 rules next time.'
            : '⚠️ Entrada fora do plano (checklist incompleto). Aguarde as 3 regras na próxima operação.';
    }

    const notificationTitle = isEn
        ? `[Replay ${badgeLabel}] ${trade.symbol} ${trade.side} ${pnlStr} (${rStr})`
        : `[Replay ${badgeLabel}] ${trade.symbol} ${trade.side} ${pnlStr} (${rStr})`;

    const notificationMessage = `${strategyExplanation} ${nextCue}`;

    return {
        orderId: trade.id,
        exitReason: effectiveReason,
        badgeLabel,
        tone,
        headline,
        strategyExplanation,
        nextCue,
        notificationTitle,
        notificationMessage,
    };
}

function buildDirectionStats(orders: ReplayOrder[], side: 'BUY' | 'SELL'): DirectionBreakdown {
    const list = orders.filter((o) => o.side === side);
    const wins = list.filter((o) => o.status === 'WIN').length;
    const losses = list.filter((o) => o.status === 'LOSS').length;
    const pnl = Number(list.reduce((s, o) => s + o.pnl, 0).toFixed(2));
    return {
        count: list.length,
        wins,
        losses,
        winRate: list.length > 0 ? Number(((wins / list.length) * 100).toFixed(1)) : 0,
        pnl,
    };
}

export function buildSessionStrategyReport(params: {
    sessionName?: string;
    strategyName?: string;
    symbol: string;
    timeframe: string;
    initialBalance: number;
    currentBalance: number;
    orders: ReplayOrder[];
    stats: ReplayStats;
    rrTarget: number;
    isEn: boolean;
}): SessionStrategyReport {
    const {
        symbol,
        timeframe,
        initialBalance,
        currentBalance,
        orders,
        stats,
        rrTarget,
        isEn,
    } = params;

    const sessionName = (params.sessionName || '').trim() || `Replay ${symbol} (${timeframe})`;
    const strategyName = (params.strategyName || '').trim() || (isEn ? 'Backtest Strategy' : 'Estratégia de Backtest');
    const closed = orders.filter((o) => o.status === 'WIN' || o.status === 'LOSS');

    const tpCount = closed.filter((o) => !o.isPartialClose && o.exitReason === 'TP').length;
    const slCount = closed.filter((o) => !o.isPartialClose && o.exitReason === 'SL').length;
    const partialCount = closed.filter((o) => Boolean(o.isPartialClose)).length;
    const manualCount = closed.length - tpCount - slCount - partialCount;

    const longStats = buildDirectionStats(closed, 'BUY');
    const shortStats = buildDirectionStats(closed, 'SELL');

    const winOrders = closed.filter((o) => o.pnl >= 0);
    const lossOrders = closed.filter((o) => o.pnl < 0);
    const avgWin =
        winOrders.length > 0
            ? Number((winOrders.reduce((s, o) => s + o.pnl, 0) / winOrders.length).toFixed(2))
            : 0;
    const avgLoss =
        lossOrders.length > 0
            ? Number((Math.abs(lossOrders.reduce((s, o) => s + o.pnl, 0)) / lossOrders.length).toFixed(2))
            : 0;
    const payoffRatio = avgLoss > 0 ? Number((avgWin / avgLoss).toFixed(2)) : avgWin > 0 ? 9.99 : null;

    const sortedByPnl = [...closed].sort((a, b) => b.pnl - a.pnl);
    const bestTrade = sortedByPnl[0] || null;
    const worstTrade = sortedByPnl.length > 0 ? sortedByPnl[sortedByPnl.length - 1] : null;
    const discipline = computeDisciplineStreak(orders);
    const returnPct =
        initialBalance > 0 ? Number((((currentBalance - initialBalance) / initialBalance) * 100).toFixed(2)) : 0;

    let verdictCode: SessionVerdictCode = 'INSUFFICIENT_DATA';
    let verdictLabel = isEn ? 'Early Sample' : 'Amostra Inicial';
    let verdictSummary = isEn
        ? 'Execute at least 3 closed trades in replay to evaluate the strategy edge reliably.'
        : 'Execute pelo menos 3 operações fechadas no replay para validar o edge da estratégia.';

    if (closed.length >= 3) {
        const pf = stats.profitFactor ?? (stats.netProfit > 0 ? 3 : 0);
        if (stats.netProfit > 0 && pf >= 1.5 && stats.maxDrawdownPct <= 8) {
            verdictCode = 'STRONG_EDGE';
            verdictLabel = isEn ? 'Strong Statistical Edge' : 'Edge Positivo Confirmado';
            verdictSummary = isEn
                ? `${strategyName} generated ${fmtSignedUsd(stats.netProfit)} (${returnPct >= 0 ? '+' : ''}${returnPct}%) with Profit Factor ${pf.toFixed(2)} and controlled drawdown (${stats.maxDrawdownPct.toFixed(1)}%).`
                : `A estratégia ${strategyName} gerou ${fmtSignedUsd(stats.netProfit)} (${returnPct >= 0 ? '+' : ''}${returnPct}%) com Profit Factor ${pf.toFixed(2)} e drawdown controlado (${stats.maxDrawdownPct.toFixed(1)}%).`;
        } else if (stats.netProfit >= 0 && pf >= 1.05) {
            verdictCode = 'PROMISING';
            verdictLabel = isEn ? 'Positive — Refine Execution' : 'Positiva — Pode Otimizar';
            verdictSummary = isEn
                ? `${strategyName} finished green (${fmtSignedUsd(stats.netProfit)}), but tighter exit discipline or filtering weak setups can lift expectancy.`
                : `${strategyName} fechou positiva (${fmtSignedUsd(stats.netProfit)}), mas maior disciplina nos alvos e filtro de entradas pode elevar a expectativa.`;
        } else if (stats.maxDrawdownPct > 10 || (stats.avgR !== null && stats.avgR < -0.4)) {
            verdictCode = 'HIGH_RISK';
            verdictLabel = isEn ? 'High Drawdown Risk' : 'Risco de Drawdown Elevado';
            verdictSummary = isEn
                ? `${strategyName} lost ${fmtSignedUsd(stats.netProfit)} with ${stats.maxDrawdownPct.toFixed(1)}% max drawdown. Review entry timing and stop placement before scaling.`
                : `${strategyName} recuou ${fmtSignedUsd(stats.netProfit)} com ${stats.maxDrawdownPct.toFixed(1)}% de drawdown. Reveja o ponto de entrada e o tamanho do Stop Loss.`;
        } else {
            verdictCode = 'NEEDS_TUNING';
            verdictLabel = isEn ? 'Needs Parameter Tuning' : 'Precisa de Ajuste na Estratégia';
            verdictSummary = isEn
                ? `${strategyName} ended at ${fmtSignedUsd(stats.netProfit)} (${stats.winRate.toFixed(0)}% WR). Adjust R:R target or directional filter and re-test.`
                : `${strategyName} fechou em ${fmtSignedUsd(stats.netProfit)} (${stats.winRate.toFixed(0)}% de acerto). Ajuste o R:R ou filtro direcional e teste novamente.`;
        }
    } else if (closed.length > 0) {
        verdictSummary = isEn
            ? `${closed.length} trade${closed.length === 1 ? '' : 's'} completed on ${symbol} (${fmtSignedUsd(stats.netProfit)}). Run more candles to build statistical confidence.`
            : `${closed.length} operação${closed.length === 1 ? '' : 'ões'} fechada${closed.length === 1 ? '' : 's'} em ${symbol} (${fmtSignedUsd(stats.netProfit)}). Continue o replay para ampliar a amostra.`;
    }

    const insights: StrategyInsightItem[] = [];

    // 1) Exit discipline insight (TP vs SL vs Manual)
    if (closed.length > 0) {
        const manualPct = Math.round((manualCount / closed.length) * 100);
        if (manualPct >= 45 && closed.length >= 2) {
            insights.push({
                kind: 'warning',
                title: isEn ? 'High Manual Intervention' : 'Alta Intervenção Manual',
                detail: isEn
                    ? `${manualPct}% of exits were manual (${manualCount}/${closed.length}) instead of TP (${tpCount}) or SL (${slCount}). Letting orders reach TP/SL keeps backtest results objective.`
                    : `${manualPct}% dos fechos foram manuais (${manualCount}/${closed.length}) em vez de TP (${tpCount}) ou SL (${slCount}). Deixar o preço atingir TP/SL torna o backtest mais fiel.`,
            });
        } else if (tpCount >= slCount && tpCount > 0) {
            insights.push({
                kind: 'strength',
                title: isEn ? 'Clean TP/SL Adherence' : 'Disciplina de TP/SL Respeitada',
                detail: isEn
                    ? `${tpCount} full Take Profit hit${tpCount === 1 ? '' : 's'} vs ${slCount} Stop Loss hit${slCount === 1 ? '' : 's'} — the strategy's target structure held up well.`
                    : `${tpCount} Take Profit${tpCount === 1 ? '' : 's'} integral${tpCount === 1 ? '' : 'is'} contra ${slCount} Stop Loss — a estrutura de alvos da estratégia funcionou bem.`,
            });
        } else if (slCount > tpCount) {
            insights.push({
                kind: 'warning',
                title: isEn ? 'Stop Loss Pressure' : 'Pressão de Stop Loss',
                detail: isEn
                    ? `${slCount} trades stopped out vs ${tpCount} TP hits. Check if stops are placed too tight inside normal volatility noise.`
                    : `${slCount} operações saíram no SL contra ${tpCount} no TP. Avalie se o stop está curto demais para a volatilidade do ${symbol}.`,
            });
        }
    }

    // 2) Directional bias insight (Long vs Short)
    if (longStats.count > 0 && shortStats.count > 0) {
        if (longStats.pnl > 0 && shortStats.pnl < 0) {
            insights.push({
                kind: 'strength',
                title: isEn ? 'Long Bias Outperformed' : 'Compras (Long) Dominaram o Edge',
                detail: isEn
                    ? `BUY trades made ${fmtSignedUsd(longStats.pnl)} (${longStats.winRate}% WR), while SELL trades lost ${fmtSignedUsd(shortStats.pnl)} (${shortStats.winRate}% WR).`
                    : `Compras renderam ${fmtSignedUsd(longStats.pnl)} (${longStats.winRate}% WR), enquanto vendas perderam ${fmtSignedUsd(shortStats.pnl)} (${shortStats.winRate}% WR).`,
            });
        } else if (shortStats.pnl > 0 && longStats.pnl < 0) {
            insights.push({
                kind: 'strength',
                title: isEn ? 'Short Bias Outperformed' : 'Vendas (Short) Dominaram o Edge',
                detail: isEn
                    ? `SELL trades made ${fmtSignedUsd(shortStats.pnl)} (${shortStats.winRate}% WR), while BUY trades lost ${fmtSignedUsd(longStats.pnl)} (${longStats.winRate}% WR).`
                    : `Vendas renderam ${fmtSignedUsd(shortStats.pnl)} (${shortStats.winRate}% WR), enquanto compras perderam ${fmtSignedUsd(longStats.pnl)} (${longStats.winRate}% WR).`,
            });
        }
    }

    // 3) Discipline / Checklist compliance insight
    if (discipline.trackedCount > 0) {
        if (discipline.offPlanCount > 0) {
            insights.push({
                kind: 'warning',
                title: isEn ? 'Off-Plan Entries Detected' : 'Entradas Fora do Plano Detetadas',
                detail: isEn
                    ? `${discipline.offPlanCount} of ${discipline.trackedCount} trade(s) ignored the pre-entry checklist (${discipline.disciplineRatePct}% compliance, best streak: ${discipline.bestStreak}x).`
                    : `${discipline.offPlanCount} de ${discipline.trackedCount} operação(ões) ignoraram o checklist pré-entrada (${discipline.disciplineRatePct}% disciplina, melhor sequência: ${discipline.bestStreak}x).`,
            });
        } else if (discipline.inPlanCount >= 2) {
            insights.push({
                kind: 'strength',
                title: isEn ? '100% Plan Discipline' : '100% de Disciplina no Plano',
                detail: isEn
                    ? `All ${discipline.inPlanCount} tracked entries respected your checklist (streak: ${discipline.bestStreak}x in-plan).`
                    : `Todas as ${discipline.inPlanCount} entradas respeitaram o checklist da estratégia (sequência: ${discipline.bestStreak}x no plano).`,
            });
        }
    }

    // 4) Payoff / Next Action recommendation
    if (closed.length > 0) {
        const avgRVal = stats.avgR ?? 0;
        const targetGap = payoffRatio !== null && payoffRatio < rrTarget * 0.7;
        insights.push({
            kind: 'action',
            title: isEn ? 'Next Strategy Action' : 'Próximo Passo na Estratégia',
            detail: targetGap
                ? isEn
                    ? `Realized payoff (${payoffRatio?.toFixed(2)}x) sits below your planned 1:${rrTarget.toFixed(1)} R:R. Hold winners closer to target or reduce early partials.`
                    : `O payoff realizado (${payoffRatio?.toFixed(2)}x) ficou abaixo do alvo 1:${rrTarget.toFixed(1)}. Segure os ganhos até o TP planeado ou reduza saídas antecipadas.`
                : avgRVal > 0.25
                  ? isEn
                      ? `Positive average ${fmtSignedR(avgRVal)} per trade. Replicate this exact session on another date window to confirm robustness.`
                      : `Média positiva de ${fmtSignedR(avgRVal)} por trade. Replique esta estratégia noutra janela histórica para confirmar consistência.`
                  : isEn
                      ? `Review your worst trade (${worstTrade ? `${worstTrade.side} ${fmtSignedUsd(worstTrade.pnl)}` : '—'}) and add a pre-entry confirmation rule before the next session.`
                      : `Revise o pior trade (${worstTrade ? `${worstTrade.side} ${fmtSignedUsd(worstTrade.pnl)}` : '—'}) e adicione um filtro de confirmação antes da próxima sessão.`,
        });
    }

    const pfText = stats.profitFactor !== null ? stats.profitFactor.toFixed(2) : stats.netProfit > 0 ? '∞' : '0.00';
    const notificationTitle = isEn
        ? `Replay Report · ${strategyName} (${symbol} ${timeframe})`
        : `Relatório de Replay · ${strategyName} (${symbol} ${timeframe})`;
    const notificationMessage = isEn
        ? `${verdictLabel}: ${closed.length} trades · Win Rate ${stats.winRate.toFixed(0)}% · PF ${pfText} · Net ${fmtSignedUsd(stats.netProfit)} (${returnPct >= 0 ? '+' : ''}${returnPct}%) · TP ${tpCount} / SL ${slCount} / Manual ${manualCount}. ${verdictSummary}`
        : `${verdictLabel}: ${closed.length} trades · Acerto ${stats.winRate.toFixed(0)}% · PF ${pfText} · Líquido ${fmtSignedUsd(stats.netProfit)} (${returnPct >= 0 ? '+' : ''}${returnPct}%) · TP ${tpCount} / SL ${slCount} / Manual ${manualCount}. ${verdictSummary}`;

    return {
        sessionName,
        strategyName,
        symbol,
        timeframe,
        initialBalance,
        currentBalance,
        returnPct,
        totalTrades: closed.length,
        wins: stats.wins,
        losses: stats.losses,
        winRate: stats.winRate,
        profitFactor: stats.profitFactor,
        expectancy: stats.expectancy,
        avgR: stats.avgR,
        netProfit: stats.netProfit,
        maxDrawdown: stats.maxDrawdown,
        maxDrawdownPct: stats.maxDrawdownPct,
        tpCount,
        slCount,
        manualCount,
        partialCount,
        longStats,
        shortStats,
        avgWin,
        avgLoss,
        payoffRatio,
        bestTrade,
        worstTrade,
        discipline,
        verdictCode,
        verdictLabel,
        verdictSummary,
        insights,
        notificationTitle,
        notificationMessage,
    };
}
