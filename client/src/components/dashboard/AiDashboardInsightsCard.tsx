import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Sparkles,
    RefreshCw,
    ArrowUpRight,
    BookOpen,
    AlertTriangle,
    CheckCircle2,
    TrendingUp,
    ShieldAlert,
    Brain,
    ChevronDown,
    ChevronUp,
    Clock,
} from 'lucide-react';
import { Skeleton } from '../ui/Skeleton';
import {
    DashboardAiCategory,
    DashboardAiInsightItem,
    DashboardAiSeverity,
    useDashboardAiInsights,
    useRefreshDashboardAiInsights,
} from '../../hooks/useDashboard';

interface AiDashboardInsightsCardProps {
    accountId?: string;
    locale?: 'pt' | 'en';
    totalTrades?: number;
}

function formatRelativeTime(isoDate?: string, locale: 'pt' | 'en' = 'pt'): string {
    if (!isoDate) return '';
    const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return locale === 'en' ? 'just now' : 'agora';
    if (mins < 60) return locale === 'en' ? `${mins}m ago` : `há ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return locale === 'en' ? `${hours}h ago` : `há ${hours}h`;
    const days = Math.floor(hours / 24);
    return locale === 'en' ? `${days}d ago` : `há ${days}d`;
}

function getCategoryMeta(category: DashboardAiCategory | undefined, locale: 'pt' | 'en') {
    const isEn = locale === 'en';
    switch (category) {
        case 'RISK':
            return {
                label: isEn ? 'Risk' : 'Risco',
                Icon: ShieldAlert,
            };
        case 'EDGE':
            return {
                label: 'Edge',
                Icon: TrendingUp,
            };
        case 'JOURNAL':
            return {
                label: isEn ? 'Journal' : 'Diário',
                Icon: BookOpen,
            };
        case 'PSYCHOLOGY':
            return {
                label: isEn ? 'Mindset' : 'Psicologia',
                Icon: Brain,
            };
        case 'DISCIPLINE':
        default:
            return {
                label: isEn ? 'Discipline' : 'Disciplina',
                Icon: CheckCircle2,
            };
    }
}

function getTriggerLabel(triggerType: string | null | undefined, locale: 'pt' | 'en'): string {
    const isEn = locale === 'en';
    switch (String(triggerType || '').toUpperCase()) {
        case 'IMPORT':
            return isEn ? 'Post-Import AI' : 'Pós-Importação';
        case 'JOURNAL':
            return isEn ? 'Journal Sync' : 'Análise do Diário';
        case 'SCHEDULED':
            return isEn ? 'Behavioral Check' : 'Revisão Periódica';
        case 'MANUAL':
            return isEn ? 'On-Demand' : 'Sob Demanda';
        default:
            return 'Torex AI';
    }
}

function getSeverityStyles(severity: DashboardAiSeverity) {
    if (severity === 'red') {
        return {
            border: 'border-danger/35 bg-danger/[0.04]',
            dot: 'bg-danger-fg',
            badge: 'bg-danger/10 text-danger-fg border-danger/25',
            accentText: 'text-danger-fg',
        };
    }
    if (severity === 'green') {
        return {
            border: 'border-emerald-500/30 bg-emerald-500/[0.04]',
            dot: 'bg-emerald-500',
            badge: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25',
            accentText: 'text-emerald-500',
        };
    }
    return {
        border: 'border-amber-500/30 bg-amber-500/[0.04]',
        dot: 'bg-amber-500',
        badge: 'bg-amber-500/10 text-amber-500 border-amber-500/25',
        accentText: 'text-amber-500',
    };
}

export const AiDashboardInsightsCard: React.FC<AiDashboardInsightsCardProps> = ({
    accountId,
    locale = 'pt',
    totalTrades,
}) => {
    const navigate = useNavigate();
    const isEn = locale === 'en';
    const [collapsed, setCollapsed] = useState(false);

    const { data, isLoading, isError } = useDashboardAiInsights(accountId, locale);
    const refreshMutation = useRefreshDashboardAiInsights(accountId, locale);

    // Hide cleanly if access is restricted (e.g., trial/free user without AI feature)
    if (isError) {
        return null;
    }

    const insight = data?.insight || null;
    const effectiveTotalTrades = data?.totalTrades ?? totalTrades ?? 0;

    if (isLoading) {
        return (
            <section
                id="ai-insights"
                aria-label="Torex AI Insights"
                className="bg-surface border border-line rounded-xl p-3.5 sm:p-4 space-y-3"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Skeleton className="h-6 w-6 rounded-lg" />
                        <Skeleton className="h-4 w-36 rounded" />
                        <Skeleton className="h-4 w-24 rounded-full" />
                    </div>
                    <Skeleton className="h-7 w-24 rounded-lg" />
                </div>
                <Skeleton className="h-5 w-3/4 rounded" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                </div>
            </section>
        );
    }

    if (!insight && effectiveTotalTrades === 0 && !data?.isGenerating) {
        return null;
    }

    const meta = insight?.metadata;
    const coveragePct =
        meta?.journalCoveragePct !== undefined && meta?.journalCoveragePct !== null
            ? Number(meta.journalCoveragePct)
            : null;
    const daysSinceJournal = meta?.daysSinceLastJournal ?? null;
    const isGeneratingNow = Boolean(data?.isGenerating || refreshMutation.isPending);
    const canRefresh = Boolean(data?.canRefresh) && !isGeneratingNow;

    const handleCardAction = (item: DashboardAiInsightItem) => {
        const target = item.ctaPath || '/torex-ai';
        if (target === '/torex-ai') {
            navigate('/torex-ai', {
                state: {
                    prefillPrompt: item.title
                        ? `${item.title}: ${item.text}`
                        : item.text,
                },
            });
            return;
        }
        navigate(target);
    };

    const journalPillClass =
        coveragePct === null
            ? 'bg-surface-2 text-fg-muted border-line'
            : coveragePct >= 65
              ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
              : coveragePct >= 35
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/25'
                : 'bg-danger/10 text-danger-fg border-danger/25';

    return (
        <section
            id="ai-insights"
            aria-label="Torex AI Insights"
            className="bg-surface border border-line hover:border-line-strong rounded-xl p-3.5 sm:p-4 transition-colors"
        >
            {/* Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <div className="w-7 h-7 rounded-lg bg-accent/10 border border-accent/25 flex items-center justify-center text-accent-fg shrink-0">
                        <Sparkles size={14} />
                    </div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-fg">
                        Torex AI Insights
                    </h2>

                    {insight?.triggerType && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-2 border border-line text-fg-muted">
                            {getTriggerLabel(insight.triggerType, locale)}
                        </span>
                    )}

                    {coveragePct !== null && (
                        <button
                            type="button"
                            onClick={() => navigate('/journal')}
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 cursor-pointer hover:opacity-85 transition-opacity ${journalPillClass}`}
                            title={
                                daysSinceJournal !== null
                                    ? isEn
                                        ? `Last journal entry: ${daysSinceJournal}d ago`
                                        : `Último registo no diário: há ${daysSinceJournal}d`
                                    : undefined
                            }
                        >
                            <BookOpen size={10} />
                            <span>
                                {isEn ? `Journal ${coveragePct}%` : `Diário ${coveragePct}%`}
                            </span>
                        </button>
                    )}

                    {insight?.createdAt && (
                        <span className="text-[10.5px] text-fg-subtle inline-flex items-center gap-1 tabular-nums">
                            <Clock size={10} />
                            {formatRelativeTime(insight.createdAt, locale)}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => refreshMutation.mutate()}
                        disabled={!canRefresh && !isGeneratingNow}
                        title={
                            !canRefresh && (data?.cooldownRemainingSec || 0) > 0
                                ? isEn
                                    ? `Available in ${Math.ceil((data?.cooldownRemainingSec || 0) / 60)}m`
                                    : `Disponível em ${Math.ceil((data?.cooldownRemainingSec || 0) / 60)} min`
                                : isEn
                                  ? 'Refresh AI Analysis'
                                  : 'Atualizar análise IA'
                        }
                        className="h-7 px-2.5 rounded-lg bg-surface-2 hover:bg-surface-3 disabled:opacity-50 border border-line text-[11px] font-semibold text-fg inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                        <RefreshCw size={12} className={isGeneratingNow ? 'animate-spin text-accent-fg' : ''} />
                        <span className="hidden sm:inline">
                            {isGeneratingNow
                                ? isEn
                                    ? 'Analyzing...'
                                    : 'Analisando...'
                                : isEn
                                  ? 'Refresh'
                                  : 'Atualizar'}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/torex-ai')}
                        className="h-7 px-2.5 rounded-lg bg-accent/10 hover:bg-accent/20 border border-accent/25 text-[11px] font-semibold text-accent-fg inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                        <span>{isEn ? 'Ask AI' : 'Torex AI'}</span>
                        <ArrowUpRight size={12} />
                    </button>

                    <button
                        type="button"
                        onClick={() => setCollapsed((prev) => !prev)}
                        aria-label={collapsed ? 'Expand insights' : 'Collapse insights'}
                        className="h-7 w-7 rounded-lg bg-surface-2 hover:bg-surface-3 border border-line text-fg-muted flex items-center justify-center transition-colors cursor-pointer"
                    >
                        {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                    </button>
                </div>
            </div>

            {!collapsed && (
                <div className="mt-3 space-y-3">
                    {isGeneratingNow && !insight ? (
                        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-accent/[0.06] border border-accent/20 text-xs text-fg">
                            <Sparkles size={14} className="text-accent-fg animate-pulse shrink-0" />
                            <span>
                                {isEn
                                    ? 'Torex AI is auditing your executions and journal consistency...'
                                    : 'A Torex AI está analisando suas operações e o preenchimento do Diário...'}
                            </span>
                        </div>
                    ) : null}

                    {insight && (
                        <>
                            {/* Executive Headline */}
                            <div className="text-sm font-semibold text-fg leading-snug">
                                {insight.headline}
                            </div>

                            {/* Structured Insight Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                                {(insight.insights || []).slice(0, 3).map((item, idx) => {
                                    const sev = getSeverityStyles(item.severity || 'yellow');
                                    const { label: catLabel, Icon: CatIcon } = getCategoryMeta(
                                        item.category,
                                        locale,
                                    );

                                    return (
                                        <div
                                            key={`${idx}-${item.title || item.text.slice(0, 16)}`}
                                            className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${sev.border}`}
                                        >
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span
                                                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${sev.badge}`}
                                                    >
                                                        <CatIcon size={10} />
                                                        {catLabel}
                                                    </span>

                                                    {item.evidence && (
                                                        <span className="text-[10.5px] font-mono font-semibold text-fg-muted tabular-nums truncate">
                                                            {item.evidence}
                                                        </span>
                                                    )}
                                                </div>

                                                {item.title && (
                                                    <div className="text-xs font-bold text-fg leading-snug">
                                                        {item.title}
                                                    </div>
                                                )}

                                                <p className="text-[11.5px] text-fg-muted leading-relaxed">
                                                    {item.text}
                                                </p>
                                            </div>

                                            <div className="pt-1 flex items-center justify-between gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCardAction(item)}
                                                    className={`text-[11px] font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer ${sev.accentText}`}
                                                >
                                                    <span>
                                                        {item.ctaLabel ||
                                                            (isEn ? 'Inspect' : 'Analisar')}
                                                    </span>
                                                    <ArrowUpRight size={11} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Practical Action Strip */}
                            {Array.isArray(insight.actions) && insight.actions.length > 0 && (
                                <div className="pt-2 border-t border-line-subtle flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-fg-muted">
                                    <span className="font-bold uppercase tracking-wider text-[10px] text-fg-subtle inline-flex items-center gap-1">
                                        <AlertTriangle size={11} className="text-accent-fg" />
                                        {isEn ? 'Next steps:' : 'Próximos passos:'}
                                    </span>
                                    {insight.actions.slice(0, 2).map((act, i) => (
                                        <span key={i} className="inline-flex items-center gap-1.5">
                                            <span className="w-1 h-1 rounded-full bg-accent-fg shrink-0" />
                                            <span>{act}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </section>
    );
};

export default AiDashboardInsightsCard;
