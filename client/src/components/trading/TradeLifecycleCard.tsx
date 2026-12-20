import React from 'react';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Edit3,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Target,
    TrendingUp,
} from 'lucide-react';

export interface TradeModificationItem {
    at: string;
    field: 'sl' | 'tp' | 'volume';
    from: number | null;
    to: number | null;
    marketPrice?: number | null;
    unrealizedPnl?: number | null;
    classification?: string;
}

export interface TradeLifecyclePayload {
    initialSl?: number | null;
    initialTp?: number | null;
    finalSl?: number | null;
    finalTp?: number | null;
    slMovedCount?: number;
    slWidenedCount?: number;
    slRemoved?: boolean;
    movedToBreakevenAt?: string | null;
    tpExtendedCount?: number;
    partialClosesCount?: number;
    scaledInAgainstLoss?: boolean;
    exitEfficiencyPct?: number | null;
    modifications?: TradeModificationItem[];
    disciplineChecks?: {
        usedSl?: boolean;
        respectedSl?: boolean;
        withinRiskLimit?: boolean | null;
        noMartingale?: boolean;
    };
}

interface TradeLifecycleCardProps {
    trade: {
        sl?: number | null;
        tp?: number | null;
        initialSl?: number | null;
        initialTp?: number | null;
        closeReason?: string | null;
        orderType?: string | null;
        plannedRiskUsd?: number | null;
        plannedRiskPct?: number | null;
        rMultiple?: number | null;
        mfe?: number | null;
        mae?: number | null;
        slippagePips?: number | null;
        qualityFlags?: {
            lifecycle?: TradeLifecyclePayload;
            [key: string]: any;
        } | null;
    };
    isEn?: boolean;
    onEditMetadata?: () => void;
    onQuickReplay?: () => void;
}

const CLOSE_REASON_LABELS: Record<string, { pt: string; en: string; tone: string }> = {
    TP: { pt: 'Take Profit', en: 'Take Profit', tone: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
    SL: { pt: 'Stop Loss', en: 'Stop Loss', tone: 'text-rose-400 bg-rose-500/10 border-rose-500/30' },
    MANUAL: { pt: 'Fecho Manual', en: 'Manual Close', tone: 'text-amber-300 bg-amber-500/10 border-amber-500/30' },
    STOP_OUT: { pt: 'Stop Out', en: 'Stop Out', tone: 'text-rose-300 bg-rose-600/20 border-rose-500/50' },
    MOBILE: { pt: 'App Mobile', en: 'Mobile App', tone: 'text-sky-300 bg-sky-500/10 border-sky-500/30' },
    EXPERT: { pt: 'Expert Advisor', en: 'Expert Advisor', tone: 'text-violet-300 bg-violet-500/10 border-violet-500/30' },
    WEB: { pt: 'Web Terminal', en: 'Web Terminal', tone: 'text-slate-300 bg-slate-500/10 border-slate-500/30' },
};

const MOD_LABELS: Record<string, { pt: string; en: string; severity: 'bad' | 'good' | 'neutral' }> = {
    SL_WIDENED: { pt: 'Stop Loss alargado', en: 'Stop Loss widened', severity: 'bad' },
    SL_REMOVED: { pt: 'Stop Loss removido', en: 'Stop Loss removed', severity: 'bad' },
    SCALE_IN_LOSS: { pt: 'Lote aumentado em prejuízo', en: 'Scaled in against loss', severity: 'bad' },
    SL_MOVED_TO_BE: { pt: 'Movido para Breakeven', en: 'Moved to Breakeven', severity: 'good' },
    SL_TRAILED_PROFIT: { pt: 'Trailing Stop em lucro', en: 'Trailed stop in profit', severity: 'good' },
    SL_SET: { pt: 'Stop Loss definido', en: 'Stop Loss set', severity: 'good' },
    SL_TIGHTENED: { pt: 'Stop Loss encurtado', en: 'Stop Loss tightened', severity: 'good' },
    TP_SET: { pt: 'Take Profit definido', en: 'Take Profit set', severity: 'neutral' },
    TP_EXTENDED: { pt: 'Take Profit alargado', en: 'Take Profit extended', severity: 'neutral' },
    TP_REDUCED: { pt: 'Take Profit reduzido', en: 'Take Profit reduced', severity: 'neutral' },
    TP_REMOVED: { pt: 'Take Profit removido', en: 'Take Profit removed', severity: 'neutral' },
    PARTIAL_CLOSE: { pt: 'Fecho parcial', en: 'Partial close', severity: 'good' },
    SCALE_IN_PROFIT: { pt: 'Lote adicionado em lucro', en: 'Scaled in profit', severity: 'neutral' },
};

const fmtPrice = (v?: number | null) =>
    v !== null && v !== undefined && Number(v) > 0 ? Number(v).toFixed(5).replace(/\.?0+$/, '') : '—';

export const TradeLifecycleCard: React.FC<TradeLifecycleCardProps> = ({
    trade,
    isEn = false,
    onEditMetadata,
    onQuickReplay,
}) => {
    const lifecycle = trade.qualityFlags?.lifecycle;
    const initialSl = trade.initialSl ?? lifecycle?.initialSl ?? null;
    const finalSl = trade.sl ?? lifecycle?.finalSl ?? null;
    const initialTp = trade.initialTp ?? lifecycle?.initialTp ?? null;
    const finalTp = trade.tp ?? lifecycle?.finalTp ?? null;
    const mods = Array.isArray(lifecycle?.modifications) ? lifecycle!.modifications : [];
    const checks = lifecycle?.disciplineChecks;

    const hasAnyData =
        (initialSl !== null && Number(initialSl) > 0) ||
        (finalSl !== null && Number(finalSl) > 0) ||
        (initialTp !== null && Number(initialTp) > 0) ||
        (finalTp !== null && Number(finalTp) > 0) ||
        Boolean(trade.closeReason) ||
        (trade.plannedRiskUsd !== null && trade.plannedRiskUsd !== undefined) ||
        (trade.rMultiple !== null && trade.rMultiple !== undefined) ||
        (trade.mfe !== null && trade.mfe !== undefined) ||
        mods.length > 0;

    if (!hasAnyData) {
        if (!onEditMetadata && !onQuickReplay) return null;
        return (
            <div className="rounded-xl border border-dashed border-line bg-surface/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-fg-muted min-w-0">
                    <Activity className="h-4 w-4 text-fg-subtle shrink-0" />
                    <span>
                        {isEn
                            ? 'No SL/TP telemetry imported (manual/CSV upload). Add SL/TP to compute R-Multiple or practice in Replay.'
                            : 'Sem SL/TP importado (upload manual/CSV). Adicione SL/TP no editor para calcular o R-Múltiplo ou treine no Replay.'}
                    </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    {onEditMetadata && (
                        <button
                            type="button"
                            onClick={onEditMetadata}
                            className="h-7 px-2.5 rounded-lg border border-line bg-surface-2 hover:bg-surface-3 text-[11px] font-semibold text-fg flex items-center gap-1 cursor-pointer transition-colors"
                        >
                            <Edit3 size={12} />
                            <span>{isEn ? 'Add SL/TP' : 'Adicionar SL/TP'}</span>
                        </button>
                    )}
                    {onQuickReplay && (
                        <button
                            type="button"
                            onClick={onQuickReplay}
                            className="h-7 px-2.5 rounded-lg bg-accent/15 hover:bg-accent/25 border border-accent/30 text-[11px] font-bold text-accent-fg flex items-center gap-1 cursor-pointer transition-colors"
                        >
                            <RotateCcw size={12} />
                            <span>{isEn ? 'Re-Play' : 'Rejogar'}</span>
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const reasonInfo = trade.closeReason
        ? CLOSE_REASON_LABELS[String(trade.closeReason).toUpperCase()] || {
              pt: trade.closeReason,
              en: trade.closeReason,
              tone: 'text-slate-300 bg-slate-500/10 border-slate-500/30',
          }
        : null;

    const slBreached = Boolean((lifecycle?.slWidenedCount || 0) > 0 || lifecycle?.slRemoved);

    return (
        <div className="rounded-2xl border border-line/70 bg-surface-1 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-sm font-bold text-fg">
                        {isEn ? 'MT5 Execution & Lifecycle Audit' : 'Auditoria de Execução & Ciclo de Vida MT5'}
                    </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {trade.orderType && (
                        <span className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-mono text-fg-muted">
                            {trade.orderType}
                        </span>
                    )}
                    {reasonInfo && (
                        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${reasonInfo.tone}`}>
                            {isEn ? reasonInfo.en : reasonInfo.pt}
                        </span>
                    )}
                </div>
            </div>

            {/* Core risk & excursion metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-line/60 bg-surface-2/40 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                        {isEn ? 'Stop Loss (Init → Final)' : 'Stop Loss (Inic. → Final)'}
                    </div>
                    <div className={`mt-1 font-mono text-xs font-bold ${slBreached ? 'text-rose-400' : 'text-fg'}`}>
                        {fmtPrice(initialSl)} {finalSl !== initialSl ? `→ ${fmtPrice(finalSl)}` : ''}
                    </div>
                </div>

                <div className="rounded-xl border border-line/60 bg-surface-2/40 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                        {isEn ? 'Take Profit (Init → Final)' : 'Take Profit (Inic. → Final)'}
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-fg">
                        {fmtPrice(initialTp)} {finalTp !== initialTp ? `→ ${fmtPrice(finalTp)}` : ''}
                    </div>
                </div>

                <div className="rounded-xl border border-line/60 bg-surface-2/40 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                        {isEn ? 'Planned Risk · R-Multiple' : 'Risco Real · R-Múltiplo'}
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-fg flex items-center gap-1.5">
                        <span>
                            {trade.plannedRiskUsd != null ? `$${Number(trade.plannedRiskUsd).toFixed(2)}` : '—'}
                            {trade.plannedRiskPct != null ? ` (${Number(trade.plannedRiskPct).toFixed(2)}%)` : ''}
                        </span>
                        {trade.rMultiple != null && (
                            <span className={Number(trade.rMultiple) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {Number(trade.rMultiple) >= 0 ? '+' : ''}
                                {Number(trade.rMultiple).toFixed(2)}R
                            </span>
                        )}
                    </div>
                </div>

                <div className="rounded-xl border border-line/60 bg-surface-2/40 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-fg-subtle">
                        {isEn ? 'MFE / MAE · Efficiency' : 'MFE / MAE · Eficiência'}
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-fg">
                        <span className="text-emerald-400">
                            {trade.mfe != null ? `+$${Number(trade.mfe).toFixed(2)}` : '—'}
                        </span>
                        <span className="mx-1 text-fg-subtle">/</span>
                        <span className="text-rose-400">
                            {trade.mae != null ? `$${Number(trade.mae).toFixed(2)}` : '—'}
                        </span>
                        {typeof lifecycle?.exitEfficiencyPct === 'number' && (
                            <span className="ml-1.5 text-[11px] text-fg-muted">
                                ({lifecycle.exitEfficiencyPct}%)
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Auto-synced Discipline Checks for the Journal */}
            {checks && (
                <div className="flex flex-wrap gap-2">
                    <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            checks.usedSl
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                        }`}
                    >
                        {checks.usedSl ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                        {checks.usedSl ? (isEn ? 'SL Defined' : 'SL Definido') : isEn ? 'No SL' : 'Sem Stop Loss'}
                    </span>

                    <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            checks.respectedSl
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                        }`}
                    >
                        {checks.respectedSl ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                        {checks.respectedSl
                            ? isEn
                                ? 'SL Respected'
                                : 'SL Respeitado'
                            : isEn
                              ? 'SL Widened/Removed'
                              : 'SL Alargado/Removido'}
                    </span>

                    {checks.withinRiskLimit !== null && checks.withinRiskLimit !== undefined && (
                        <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                checks.withinRiskLimit
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            }`}
                        >
                            <Target className="h-3.5 w-3.5" />
                            {checks.withinRiskLimit
                                ? isEn
                                    ? 'Within Risk Limit'
                                    : 'Dentro do Risco'
                                : isEn
                                  ? 'Exceeded Risk Plan'
                                  : 'Acima do Limite de Risco'}
                        </span>
                    )}

                    {checks.noMartingale === false && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {isEn ? 'Averaging Down Detected' : 'Aumento de Lote em Perda'}
                        </span>
                    )}

                    {lifecycle?.movedToBreakevenAt && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300">
                            <TrendingUp className="h-3.5 w-3.5" />
                            {isEn ? 'Protected at Breakeven' : 'Protegido em Breakeven'}
                        </span>
                    )}
                </div>
            )}

            {/* In-trade modification timeline */}
            {mods.length > 0 && (
                <div className="border-t border-line/60 pt-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fg-subtle mb-2">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                            {isEn
                                ? `In-Trade Modifications (${mods.length})`
                                : `Alterações Durante a Operação (${mods.length})`}
                        </span>
                    </div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {mods.map((m, idx) => {
                            const meta = m.classification ? MOD_LABELS[m.classification] : null;
                            const dotColor =
                                meta?.severity === 'bad'
                                    ? 'bg-rose-400'
                                    : meta?.severity === 'good'
                                      ? 'bg-emerald-400'
                                      : 'bg-slate-400';
                            const timeStr = (() => {
                                const d = new Date(m.at);
                                return Number.isNaN(d.getTime())
                                    ? ''
                                    : d.toLocaleTimeString(isEn ? 'en-US' : 'pt-PT', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                          second: '2-digit',
                                      });
                            })();
                            return (
                                <div
                                    key={`${m.at}-${idx}`}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2/40 px-3 py-1.5 text-xs"
                                >
                                    <div className="flex items-center gap-2">
                                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                                        <span className="font-semibold text-fg">
                                            {meta ? (isEn ? meta.en : meta.pt) : m.field.toUpperCase()}
                                        </span>
                                        <span className="font-mono text-[11px] text-fg-muted">
                                            {m.from ?? '—'} → {m.to ?? '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px] font-mono text-fg-subtle">
                                        {typeof m.unrealizedPnl === 'number' && (
                                            <span className={m.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                                PnL {m.unrealizedPnl >= 0 ? '+' : ''}${m.unrealizedPnl.toFixed(2)}
                                            </span>
                                        )}
                                        <span>{timeStr}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};
