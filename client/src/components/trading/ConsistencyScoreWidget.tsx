import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, BookOpen, Activity, Sparkles } from 'lucide-react';
import api from '../../api';

interface ConsistencyScoreData {
    score: number;
    grade: 'A+' | 'A' | 'B' | 'C' | 'D';
    pillars: {
        riskDiscipline: number;
        executionIntegrity: number;
        journalSync: number;
        behavioralStability: number;
    };
    metrics: {
        tradesEvaluated: number;
        slUsagePct: number;
        slRespectedPct: number;
        slWidenedTrades: number;
        slRemovedTrades: number;
        martingaleTrades: number;
        journalCompletionPct: number;
        avgRMultiple: number | null;
        avgExitEfficiencyPct: number | null;
        slViolationCostUsd: number;
    };
    details?: {
        totalAlerts: number;
        period: string;
    };
}

interface ConsistencyScoreWidgetProps {
    accountId?: string | null;
    isEn?: boolean;
}

export const ConsistencyScoreWidget: React.FC<ConsistencyScoreWidgetProps> = ({
    accountId,
    isEn = false,
}) => {
    const [data, setData] = useState<ConsistencyScoreData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = new URLSearchParams({ days: '14' });
        if (accountId && accountId !== 'all') params.set('accountId', accountId);

        api.get(`/alerts/score?${params.toString()}`)
            .then((res) => {
                if (!cancelled && res?.data && typeof res.data.score === 'number') {
                    setData(res.data);
                }
            })
            .catch(() => {
                if (!cancelled) setData(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [accountId]);

    if (loading || !data) return null;

    const scoreTone =
        data.score >= 80
            ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
            : data.score >= 60
              ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
              : 'text-rose-400 border-rose-500/30 bg-rose-500/10';

    const pillars = [
        {
            label: isEn ? 'Risk Discipline' : 'Disciplina de Risco',
            value: data.pillars?.riskDiscipline ?? 100,
            icon: ShieldCheck,
        },
        {
            label: isEn ? 'Execution Integrity' : 'Integridade de Execução',
            value: data.pillars?.executionIntegrity ?? 100,
            icon: Activity,
        },
        {
            label: isEn ? 'Journal Sync' : 'Sintonia do Diário',
            value: data.pillars?.journalSync ?? 100,
            icon: BookOpen,
        },
        {
            label: isEn ? 'Behavioral Stability' : 'Estabilidade Comportamental',
            value: data.pillars?.behavioralStability ?? 100,
            icon: Sparkles,
        },
    ];

    return (
        <div className="rounded-2xl border border-line/70 bg-surface-1 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-fg-subtle">
                        {isEn ? 'OPERATIONAL CONSISTENCY · 14D' : 'CONSISTÊNCIA OPERACIONAL · 14D'}
                    </div>
                    <h3 className="text-base font-bold text-fg mt-0.5">
                        {isEn ? 'Execution, Risk & Journal Alignment' : 'Sintonia de Execução, Risco e Diário'}
                    </h3>
                </div>
                <div className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 ${scoreTone}`}>
                    <span className="text-2xl font-black tabular-nums">{data.score}</span>
                    <div className="text-left leading-tight">
                        <div className="text-[10px] font-bold uppercase opacity-80">/ 100</div>
                        <div className="text-xs font-black">{data.grade}</div>
                    </div>
                </div>
            </div>

            <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                {pillars.map((p) => {
                    const Icon = p.icon;
                    const barColor =
                        p.value >= 80 ? 'bg-emerald-500' : p.value >= 60 ? 'bg-amber-400' : 'bg-rose-500';
                    return (
                        <div key={p.label} className="rounded-xl border border-line/60 bg-surface-2/30 p-3">
                            <div className="flex items-center justify-between text-xs text-fg-muted">
                                <span className="inline-flex items-center gap-1.5 truncate">
                                    <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                    <span className="truncate">{p.label}</span>
                                </span>
                                <span className="font-mono font-bold text-fg tabular-nums">{p.value}%</span>
                            </div>
                            <div className="mt-2 h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${p.value}%` }} />
                            </div>
                        </div>
                    );
                })}
            </div>

            {data.metrics && data.metrics.tradesEvaluated > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-fg-muted border-t border-line/50 pt-3">
                    <span>
                        SL: <strong className="text-fg">{data.metrics.slUsagePct}%</strong> ({isEn ? 'respected' : 'respeitado'}{' '}
                        <strong className="text-fg">{data.metrics.slRespectedPct}%</strong>)
                    </span>
                    {data.metrics.avgRMultiple !== null && (
                        <span>
                            {isEn ? 'Avg R' : 'R Médio'}:{' '}
                            <strong className={data.metrics.avgRMultiple >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {data.metrics.avgRMultiple >= 0 ? '+' : ''}
                                {data.metrics.avgRMultiple}R
                            </strong>
                        </span>
                    )}
                    {data.metrics.avgExitEfficiencyPct !== null && (
                        <span>
                            {isEn ? 'Exit Efficiency' : 'Eficiência Saída'}:{' '}
                            <strong className="text-fg">{data.metrics.avgExitEfficiencyPct}%</strong>
                        </span>
                    )}
                    {data.metrics.slViolationCostUsd < 0 && (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {isEn ? 'SL violation cost:' : 'Custo de violações SL:'} $
                            {Math.abs(data.metrics.slViolationCostUsd).toFixed(2)}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
};
