import React from 'react';
import {
    Bot,
    Compass,
    Layers,
    Newspaper,
    ShieldCheck,
    Target,
    TrendingUp,
} from 'lucide-react';

export interface TradeAutoStrategyInfo {
    version?: number;
    classifiedAt?: string;
    signatureKey: string;
    labelPt: string;
    labelEn: string;
    style: 'SCALP' | 'INTRADAY' | 'SWING';
    executionSource: 'MANUAL' | 'EA';
    magic?: number | null;
    entryMechanic?: 'BREAKOUT_ORDER' | 'LIMIT_PULLBACK' | 'MARKET_EXECUTION' | null;
    trendContext?: string | null;
    structurePattern?:
        | 'LIQUIDITY_SWEEP'
        | 'BREAKOUT'
        | 'PULLBACK'
        | 'MEAN_REVERSION'
        | 'RANGE_BOUNCE'
        | 'IMPULSE'
        | null;
    asianRangeBreak?: boolean | null;
    volatilityRegime?: string | null;
    riskProfile?: 'TIGHT_STOP' | 'STANDARD_STOP' | 'WIDE_STOP' | 'NO_SL' | null;
    multiOrderPattern?: 'MARTINGALE' | 'GRID_SCALING' | 'HEDGING' | null;
    session?: string | null;
    isNewsTrade?: boolean;
    newsEvent?: {
        title: string;
        currency: string;
        impact: string;
        minutesDelta: number;
        eventDate: string;
    } | null;
    evidence?: string[];
    confidence: 'HIGH' | 'MEDIUM' | 'BASIC';
}

export function extractTradeAutoStrategy(rawTrade: any): TradeAutoStrategyInfo | null {
    const qf = rawTrade?.qualityFlags;
    if (!qf || typeof qf !== 'object') return null;
    const auto = qf.autoStrategy;
    if (!auto || typeof auto !== 'object' || !auto.signatureKey) return null;
    return auto as TradeAutoStrategyInfo;
}

function resolveBadgeStyle(strategy: TradeAutoStrategyInfo) {
    if (strategy.multiOrderPattern === 'MARTINGALE') {
        return {
            cls: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
            Icon: Layers,
        };
    }
    if (strategy.multiOrderPattern) {
        return {
            cls: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
            Icon: Layers,
        };
    }
    if (strategy.isNewsTrade) {
        return {
            cls: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
            Icon: Newspaper,
        };
    }
    if (strategy.executionSource === 'EA') {
        return {
            cls: 'bg-violet-500/12 text-violet-300 border-violet-500/30',
            Icon: Bot,
        };
    }
    if (strategy.structurePattern === 'LIQUIDITY_SWEEP' || strategy.structurePattern === 'BREAKOUT') {
        return {
            cls: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
            Icon: Target,
        };
    }
    if (strategy.structurePattern === 'PULLBACK' || strategy.structurePattern === 'IMPULSE') {
        return {
            cls: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
            Icon: TrendingUp,
        };
    }
    return {
        cls: 'bg-surface-2 text-fg-muted border-line-subtle',
        Icon: Compass,
    };
}

interface AutoStrategyBadgeProps {
    strategy?: TradeAutoStrategyInfo | null;
    isEn?: boolean;
    compact?: boolean;
}

export const AutoStrategyBadge: React.FC<AutoStrategyBadgeProps> = ({
    strategy,
    isEn = false,
    compact = false,
}) => {
    if (!strategy) {
        return <span className="text-[10px] text-fg-subtle">—</span>;
    }

    const { cls, Icon } = resolveBadgeStyle(strategy);
    const label = isEn ? strategy.labelEn : strategy.labelPt;
    const evidenceHint = (strategy.evidence || []).join(' · ');
    const newsHint = strategy.newsEvent
        ? ` | ${strategy.newsEvent.currency}: ${strategy.newsEvent.title} (${
              strategy.newsEvent.minutesDelta >= 0 ? '+' : ''
          }${strategy.newsEvent.minutesDelta}m)`
        : '';

    return (
        <span
            title={`${label}${newsHint}${evidenceHint ? ` [${evidenceHint}]` : ''}`}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-medium whitespace-nowrap ${
                compact ? 'text-[10px] max-w-[190px] truncate' : 'text-[11px]'
            } ${cls}`}
        >
            <Icon size={compact ? 11 : 12} className="shrink-0" />
            <span className="truncate">{label}</span>
        </span>
    );
};

interface AutoStrategyCardProps {
    strategy?: TradeAutoStrategyInfo | null;
    isEn?: boolean;
}

const CONFIDENCE_META: Record<
    TradeAutoStrategyInfo['confidence'],
    { pt: string; en: string; cls: string }
> = {
    HIGH: {
        pt: 'Alta precisão',
        en: 'High confidence',
        cls: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    },
    MEDIUM: {
        pt: 'Média precisão',
        en: 'Medium confidence',
        cls: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
    },
    BASIC: {
        pt: 'Sinais básicos',
        en: 'Basic telemetry',
        cls: 'bg-surface-2 text-fg-muted border-line-subtle',
    },
};

export const AutoStrategyCard: React.FC<AutoStrategyCardProps> = ({
    strategy,
    isEn = false,
}) => {
    if (!strategy) return null;

    const conf = CONFIDENCE_META[strategy.confidence] || CONFIDENCE_META.BASIC;
    const { Icon } = resolveBadgeStyle(strategy);
    const label = isEn ? strategy.labelEn : strategy.labelPt;

    const pills: Array<{ key: string; value: string }> = [
        { key: isEn ? 'Style' : 'Estilo', value: strategy.style },
        {
            key: isEn ? 'Execution' : 'Execução',
            value:
                strategy.executionSource === 'EA'
                    ? strategy.magic
                        ? `EA #${strategy.magic}`
                        : 'EA'
                    : 'Manual',
        },
    ];
    if (strategy.entryMechanic) {
        pills.push({
            key: isEn ? 'Order' : 'Ordem',
            value:
                strategy.entryMechanic === 'LIMIT_PULLBACK'
                    ? 'Limit'
                    : strategy.entryMechanic === 'BREAKOUT_ORDER'
                    ? 'Stop Order'
                    : 'Market',
        });
    }
    if (strategy.structurePattern) {
        pills.push({
            key: isEn ? 'Structure' : 'Estrutura',
            value: strategy.structurePattern.replace(/_/g, ' '),
        });
    }
    if (strategy.trendContext) {
        pills.push({
            key: isEn ? 'Trend' : 'Tendência',
            value: strategy.trendContext.replace(/_/g, ' '),
        });
    }
    if (strategy.volatilityRegime) {
        pills.push({
            key: isEn ? 'Volatility' : 'Volatilidade',
            value: strategy.volatilityRegime,
        });
    }
    if (strategy.riskProfile) {
        pills.push({
            key: isEn ? 'Risk' : 'Risco',
            value: strategy.riskProfile.replace(/_/g, ' '),
        });
    }
    if (strategy.multiOrderPattern) {
        pills.push({
            key: isEn ? 'Multi-order' : 'Multi-ordem',
            value: strategy.multiOrderPattern.replace(/_/g, ' '),
        });
    }

    return (
        <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="h-8 w-8 rounded-lg border border-accent/25 bg-accent/10 flex items-center justify-center text-accent-fg shrink-0">
                        <Icon size={16} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                            {isEn ? 'Auto Strategy (MT5 Factual)' : 'Estratégia Automática (MT5 Factual)'}
                        </div>
                        <div className="text-sm font-bold text-fg truncate">{label}</div>
                    </div>
                </div>
                <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${conf.cls}`}
                >
                    <ShieldCheck size={11} />
                    {isEn ? conf.en : conf.pt}
                </span>
            </div>

            {strategy.isNewsTrade && strategy.newsEvent && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <Newspaper size={14} className="shrink-0 text-amber-400" />
                    <span className="truncate">
                        <strong>{strategy.newsEvent.currency}</strong> · {strategy.newsEvent.title} (
                        {strategy.newsEvent.minutesDelta >= 0 ? '+' : ''}
                        {strategy.newsEvent.minutesDelta} min)
                    </span>
                </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {pills.map((p) => (
                    <div
                        key={p.key}
                        className="rounded-lg border border-line-subtle bg-canvas-subtle px-2.5 py-1.5"
                    >
                        <div className="text-[9.5px] uppercase tracking-wider font-semibold text-fg-subtle">
                            {p.key}
                        </div>
                        <div className="text-[11px] font-semibold text-fg font-mono truncate">
                            {p.value}
                        </div>
                    </div>
                ))}
            </div>

            {Array.isArray(strategy.evidence) && strategy.evidence.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-line-subtle">
                    {strategy.evidence.map((ev) => (
                        <span
                            key={ev}
                            className="rounded px-1.5 py-0.5 bg-surface-2 text-[10px] font-mono text-fg-subtle border border-line-subtle"
                        >
                            {ev}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
};
