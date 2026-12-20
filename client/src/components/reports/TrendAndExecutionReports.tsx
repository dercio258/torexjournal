import React, { useMemo, useState } from 'react';
import {
    Activity,
    AlertTriangle,
    Compass,
    Flame,
    ShieldCheck,
    Target,
    TrendingUp,
} from 'lucide-react';
import { Bar, Line } from 'react-chartjs-2';
import { useChartTheme } from '../../hooks/useChartTheme';

export interface TrendAlignmentRow {
    alignment: string;
    trades: number;
    wins: number;
    winRate: number;
    pnl: number;
    profitFactor: number;
    avgR: number | null;
}

export interface VolatilityRegimeRow {
    regime: string;
    trades: number;
    wins: number;
    winRate: number;
    pnl: number;
    avgSlToAtr: number | null;
}

export interface CloseReasonRow {
    reason: string;
    trades: number;
    wins: number;
    winRate: number;
    pnl: number;
}

export interface ExecutionAnalyticsSummary {
    tradesEvaluated: number;
    slDefinedCount: number;
    slDefinedPct: number;
    slRespectedCount: number;
    slRespectedPct: number;
    slWidenedCount: number;
    slRemovedCount: number;
    slViolationCostUsd: number;
    avgRMultiple: number | null;
    avgExitEfficiencyPct: number | null;
    avgPlannedRiskPct: number | null;
}

export interface WeeklyTrendRow {
    week: string;
    trades: number;
    winRate: number;
    pnl: number;
    avgR: number | null;
    slRespectedPct: number;
}

interface TrendAndExecutionReportsProps {
    byTrendAlignment?: TrendAlignmentRow[];
    byVolatilityRegime?: VolatilityRegimeRow[];
    byCloseReason?: CloseReasonRow[];
    executionAnalytics?: ExecutionAnalyticsSummary | null;
    weeklyTrend?: WeeklyTrendRow[];
    isEn?: boolean;
}

const ALIGN_LABELS: Record<string, { pt: string; en: string }> = {
    WITH_TREND: { pt: 'A Favor da Tendência', en: 'With Trend' },
    COUNTER_TREND: { pt: 'Contra-Tendência', en: 'Counter-Trend' },
    RANGE_MARKET: { pt: 'Mercado Lateral', en: 'Range / Sideways' },
    MIXED_HTF: { pt: 'Tendência Mista (HTF)', en: 'Mixed HTF' },
    UNCLASSIFIED: { pt: 'Sem Contexto MT5', en: 'Unclassified' },
};

const VOL_LABELS: Record<string, { pt: string; en: string }> = {
    LOW: { pt: 'Volatilidade Baixa', en: 'Low Volatility' },
    NORMAL: { pt: 'Volatilidade Normal', en: 'Normal Volatility' },
    HIGH: { pt: 'Volatilidade Alta', en: 'High Volatility' },
    EXTREME: { pt: 'Volatilidade Extrema', en: 'Extreme Volatility' },
    UNCLASSIFIED: { pt: 'Sem Dados ATR', en: 'No ATR Data' },
};

const REASON_LABELS: Record<string, { pt: string; en: string }> = {
    TP: { pt: 'Take Profit', en: 'Take Profit' },
    SL: { pt: 'Stop Loss', en: 'Stop Loss' },
    MANUAL: { pt: 'Fecho Manual', en: 'Manual Close' },
    STOP_OUT: { pt: 'Stop Out', en: 'Stop Out' },
    MOBILE: { pt: 'App Mobile', en: 'Mobile App' },
    EXPERT: { pt: 'Expert Advisor', en: 'Expert Advisor' },
    WEB: { pt: 'Web Terminal', en: 'Web Terminal' },
    OTHER: { pt: 'Outros / Legado', en: 'Other / Legacy' },
};

type SubTab = 'trend' | 'volatility' | 'execution' | 'weekly';

export const TrendAndExecutionReports: React.FC<TrendAndExecutionReportsProps> = ({
    byTrendAlignment = [],
    byVolatilityRegime = [],
    byCloseReason = [],
    executionAnalytics,
    weeklyTrend = [],
    isEn = false,
}) => {
    const ct = useChartTheme();
    const [tab, setTab] = useState<SubTab>('trend');

    const hasData =
        byTrendAlignment.length > 0 ||
        byCloseReason.length > 0 ||
        (executionAnalytics && executionAnalytics.tradesEvaluated > 0) ||
        weeklyTrend.length > 0;

    const trendChartData = useMemo(() => {
        const rows = byTrendAlignment.filter((r) => r.trades > 0);
        return {
            labels: rows.map((r) => (isEn ? ALIGN_LABELS[r.alignment]?.en : ALIGN_LABELS[r.alignment]?.pt) || r.alignment),
            datasets: [
                {
                    label: 'Win Rate (%)',
                    data: rows.map((r) => r.winRate),
                    backgroundColor: rows.map((r) =>
                        r.alignment === 'WITH_TREND'
                            ? 'rgba(16, 185, 129, 0.78)'
                            : r.alignment === 'COUNTER_TREND'
                              ? 'rgba(244, 63, 94, 0.75)'
                              : 'rgba(99, 102, 241, 0.7)',
                    ),
                    borderRadius: 6,
                    maxBarThickness: 42,
                },
            ],
        };
    }, [byTrendAlignment, isEn]);

    const volChartData = useMemo(() => {
        const rows = byVolatilityRegime.filter((r) => r.trades > 0);
        return {
            labels: rows.map((r) => (isEn ? VOL_LABELS[r.regime]?.en : VOL_LABELS[r.regime]?.pt) || r.regime),
            datasets: [
                {
                    label: isEn ? 'Net P&L ($)' : 'P&L Líquido ($)',
                    data: rows.map((r) => r.pnl),
                    backgroundColor: rows.map((r) => (r.pnl >= 0 ? 'rgba(16, 185, 129, 0.78)' : 'rgba(244, 63, 94, 0.78)')),
                    borderRadius: 6,
                    maxBarThickness: 42,
                },
            ],
        };
    }, [byVolatilityRegime, isEn]);

    const reasonChartData = useMemo(() => {
        const rows = byCloseReason.filter((r) => r.trades > 0);
        return {
            labels: rows.map((r) => (isEn ? REASON_LABELS[r.reason]?.en : REASON_LABELS[r.reason]?.pt) || r.reason),
            datasets: [
                {
                    label: isEn ? 'Trades' : 'Operações',
                    data: rows.map((r) => r.trades),
                    backgroundColor: rows.map((r) =>
                        r.reason === 'TP'
                            ? 'rgba(16, 185, 129, 0.78)'
                            : r.reason === 'SL' || r.reason === 'STOP_OUT'
                              ? 'rgba(244, 63, 94, 0.78)'
                              : 'rgba(245, 158, 11, 0.75)',
                    ),
                    borderRadius: 6,
                    maxBarThickness: 42,
                },
            ],
        };
    }, [byCloseReason, isEn]);

    const weeklyChartData = useMemo(() => {
        return {
            labels: weeklyTrend.map((w) => w.week.slice(5)),
            datasets: [
                {
                    label: 'Win Rate (%)',
                    data: weeklyTrend.map((w) => w.winRate),
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    fill: true,
                    tension: 0.3,
                },
                {
                    label: isEn ? 'SL Respected (%)' : 'SL Respeitado (%)',
                    data: weeklyTrend.map((w) => w.slRespectedPct),
                    borderColor: '#6366f1',
                    backgroundColor: 'transparent',
                    borderDash: [4, 4],
                    tension: 0.3,
                },
            ],
        };
    }, [weeklyTrend, isEn]);

    if (!hasData) return null;

    const commonChartOptions: any = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: tab === 'weekly',
                labels: { color: ct.tick, font: { size: 11 } },
            },
        },
        scales: {
            x: { ticks: { color: ct.tick, font: { size: 11 } }, grid: { display: false } },
            y: { ticks: { color: ct.tick, font: { size: 11 } }, grid: { color: ct.grid } },
        },
    };

    const tabs: Array<{ id: SubTab; label: string; Icon: any }> = [
        { id: 'trend', label: isEn ? 'Trend Alignment' : 'Tendência', Icon: Compass },
        { id: 'volatility', label: isEn ? 'Volatility' : 'Volatilidade', Icon: Flame },
        { id: 'execution', label: isEn ? 'SL & Close Reason' : 'Disciplina & Fecho', Icon: ShieldCheck },
        { id: 'weekly', label: isEn ? 'Weekly Evolution' : 'Evolução Semanal', Icon: TrendingUp },
    ];

    return (
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                        <Activity className="h-4 w-4" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-fg">
                            {isEn ? 'Market Trend, Regime & Execution Audit' : 'Análise de Tendência, Volatilidade & Execução'}
                        </h3>
                        <p className="text-[11px] text-fg-muted">
                            {isEn
                                ? 'Automatic MT5 multi-timeframe trend context, SL discipline, and weekly progression.'
                                : 'Contexto automático de tendência M15/H1/H4, disciplina de SL e evolução semanal.'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {tabs.map((item) => {
                        const Icon = item.Icon;
                        const active = tab === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setTab(item.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                                    active
                                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                                        : 'border-line bg-surface-2/40 text-fg-muted hover:text-fg'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Compact Execution KPI Strip */}
            {executionAnalytics && executionAnalytics.tradesEvaluated > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-line/70 bg-canvas-subtle p-3">
                        <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'SL Respected' : 'SL Respeitado'}
                        </div>
                        <div className="mt-1 text-base font-black font-mono text-fg">
                            {executionAnalytics.slRespectedPct}%
                            <span className="ml-1.5 text-[11px] font-normal text-fg-muted">
                                ({isEn ? 'used' : 'usado'} {executionAnalytics.slDefinedPct}%)
                            </span>
                        </div>
                    </div>

                    <div className="rounded-xl border border-line/70 bg-canvas-subtle p-3">
                        <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'Avg R-Multiple' : 'R-Múltiplo Médio'}
                        </div>
                        <div
                            className={`mt-1 text-base font-black font-mono ${
                                (executionAnalytics.avgRMultiple ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                        >
                            {executionAnalytics.avgRMultiple !== null
                                ? `${executionAnalytics.avgRMultiple >= 0 ? '+' : ''}${executionAnalytics.avgRMultiple}R`
                                : '—'}
                        </div>
                    </div>

                    <div className="rounded-xl border border-line/70 bg-canvas-subtle p-3">
                        <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'Exit Efficiency (PnL/MFE)' : 'Eficiência Saída (PnL/MFE)'}
                        </div>
                        <div className="mt-1 text-base font-black font-mono text-fg flex items-center gap-1">
                            <Target className="h-3.5 w-3.5 text-emerald-400" />
                            <span>
                                {executionAnalytics.avgExitEfficiencyPct !== null
                                    ? `${executionAnalytics.avgExitEfficiencyPct}%`
                                    : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="rounded-xl border border-line/70 bg-canvas-subtle p-3">
                        <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'SL Violation Cost' : 'Custo Violações SL'}
                        </div>
                        <div
                            className={`mt-1 text-base font-black font-mono flex items-center gap-1 ${
                                executionAnalytics.slViolationCostUsd < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                        >
                            {executionAnalytics.slViolationCostUsd < 0 && <AlertTriangle className="h-3.5 w-3.5" />}
                            <span>
                                {executionAnalytics.slViolationCostUsd < 0
                                    ? `-$${Math.abs(executionAnalytics.slViolationCostUsd).toFixed(2)}`
                                    : '$0.00'}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Active Tab Visualization */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-7 rounded-xl border border-line/70 bg-canvas-subtle p-3.5 h-60">
                    {tab === 'trend' && <Bar data={trendChartData} options={commonChartOptions} />}
                    {tab === 'volatility' && <Bar data={volChartData} options={commonChartOptions} />}
                    {tab === 'execution' && <Bar data={reasonChartData} options={commonChartOptions} />}
                    {tab === 'weekly' && <Line data={weeklyChartData} options={commonChartOptions} />}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-line/70 bg-canvas-subtle p-3.5 overflow-x-auto">
                    {tab === 'trend' && (
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-left text-[10px] uppercase text-fg-subtle border-b border-line/60">
                                    <th className="pb-2">{isEn ? 'Alignment' : 'Tendência'}</th>
                                    <th className="pb-2 text-right">Trades</th>
                                    <th className="pb-2 text-right">WR</th>
                                    <th className="pb-2 text-right">P&L</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/40">
                                {byTrendAlignment.map((r) => (
                                    <tr key={r.alignment}>
                                        <td className="py-2 font-semibold text-fg">
                                            {(isEn ? ALIGN_LABELS[r.alignment]?.en : ALIGN_LABELS[r.alignment]?.pt) || r.alignment}
                                        </td>
                                        <td className="py-2 text-right font-mono text-fg-muted">{r.trades}</td>
                                        <td className="py-2 text-right font-mono text-fg">{r.winRate}%</td>
                                        <td className={`py-2 text-right font-mono font-bold ${r.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {r.pnl >= 0 ? '+' : ''}${r.pnl.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'volatility' && (
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-left text-[10px] uppercase text-fg-subtle border-b border-line/60">
                                    <th className="pb-2">{isEn ? 'Regime' : 'Regime'}</th>
                                    <th className="pb-2 text-right">WR</th>
                                    <th className="pb-2 text-right">SL/ATR</th>
                                    <th className="pb-2 text-right">P&L</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/40">
                                {byVolatilityRegime.map((v) => (
                                    <tr key={v.regime}>
                                        <td className="py-2 font-semibold text-fg">
                                            {(isEn ? VOL_LABELS[v.regime]?.en : VOL_LABELS[v.regime]?.pt) || v.regime}
                                        </td>
                                        <td className="py-2 text-right font-mono text-fg">{v.winRate}%</td>
                                        <td className="py-2 text-right font-mono text-fg-muted">
                                            {v.avgSlToAtr !== null ? `${v.avgSlToAtr}x` : '—'}
                                        </td>
                                        <td className={`py-2 text-right font-mono font-bold ${v.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {v.pnl >= 0 ? '+' : ''}${v.pnl.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'execution' && (
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-left text-[10px] uppercase text-fg-subtle border-b border-line/60">
                                    <th className="pb-2">{isEn ? 'Close Reason' : 'Motivo Fecho'}</th>
                                    <th className="pb-2 text-right">Trades</th>
                                    <th className="pb-2 text-right">WR</th>
                                    <th className="pb-2 text-right">P&L</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/40">
                                {byCloseReason.map((c) => (
                                    <tr key={c.reason}>
                                        <td className="py-2 font-semibold text-fg">
                                            {(isEn ? REASON_LABELS[c.reason]?.en : REASON_LABELS[c.reason]?.pt) || c.reason}
                                        </td>
                                        <td className="py-2 text-right font-mono text-fg-muted">{c.trades}</td>
                                        <td className="py-2 text-right font-mono text-fg">{c.winRate}%</td>
                                        <td className={`py-2 text-right font-mono font-bold ${c.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {c.pnl >= 0 ? '+' : ''}${c.pnl.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'weekly' && (
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-left text-[10px] uppercase text-fg-subtle border-b border-line/60">
                                    <th className="pb-2">{isEn ? 'Week' : 'Semana'}</th>
                                    <th className="pb-2 text-right">WR</th>
                                    <th className="pb-2 text-right">SL OK</th>
                                    <th className="pb-2 text-right">P&L</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/40">
                                {weeklyTrend.slice(-6).reverse().map((w) => (
                                    <tr key={w.week}>
                                        <td className="py-2 font-mono text-fg">{w.week}</td>
                                        <td className="py-2 text-right font-mono text-fg">{w.winRate}%</td>
                                        <td className="py-2 text-right font-mono text-fg-muted">{w.slRespectedPct}%</td>
                                        <td className={`py-2 text-right font-mono font-bold ${w.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {w.pnl >= 0 ? '+' : ''}${w.pnl.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </section>
    );
};
