import React, { useState } from 'react';
import { Bell, CheckCircle2, Copy, ArrowLeft, Mail, X, Flame, ShieldCheck } from 'lucide-react';
import { SessionStrategyReport, SessionVerdictCode } from '../strategyReportEngine';
import { useLocale } from '../../../context/LocaleContext';

interface ReplaySessionReportModalProps {
    open: boolean;
    report: SessionStrategyReport | null;
    reachedEndOfData?: boolean;
    notifySending: boolean;
    notifySent: boolean;
    onClose: () => void;
    onSendNotification: (sendEmail: boolean) => Promise<void> | void;
    onBackToHub?: () => void;
}

/** Custom glossy 3D SVG emblem for strategy verdicts (clean, communicative, zero charts) */
const StrategyVerdict3DIcon: React.FC<{ code: SessionVerdictCode }> = ({ code }) => {
    const palette =
        code === 'STRONG_EDGE'
            ? { a: '#34d399', b: '#059669', ring: 'rgba(16,185,129,0.28)' }
            : code === 'PROMISING'
              ? { a: '#60a5fa', b: '#2563eb', ring: 'rgba(37,99,235,0.28)' }
              : code === 'HIGH_RISK'
                ? { a: '#fb7185', b: '#e11d48', ring: 'rgba(225,29,72,0.28)' }
                : { a: '#fbbf24', b: '#d97706', ring: 'rgba(217,119,6,0.28)' };

    return (
        <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-lg"
            style={{
                background: `radial-gradient(circle at 30% 25%, ${palette.a}, ${palette.b})`,
                boxShadow: `0 8px 22px -6px ${palette.ring}, inset 0 1px 1px rgba(255,255,255,0.45)`,
            }}
        >
            <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden>
                <defs>
                    <linearGradient id={`shine_${code}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
                        <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.72" />
                    </linearGradient>
                </defs>
                {code === 'STRONG_EDGE' && (
                    <>
                        <path
                            d="M10 7h12v5a6 6 0 0 1-12 0V7Z"
                            fill={`url(#shine_${code})`}
                        />
                        <path
                            d="M7 9h3v4a3 3 0 0 1-3-3V9Zm15 0h3v1a3 3 0 0 1-3 3V9Z"
                            stroke="#fff"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        />
                        <path d="M16 18v5m-4 2h8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                    </>
                )}
                {code === 'PROMISING' && (
                    <>
                        <circle cx="16" cy="16" r="9.5" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.8" />
                        <path
                            d="M11.5 18.5 15 15l2.5 2.5L22 12.5"
                            stroke="#fff"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        <path d="M18.5 12.5H22V16" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </>
                )}
                {code === 'HIGH_RISK' && (
                    <>
                        <path
                            d="M16 6 26 24H6L16 6Z"
                            fill={`url(#shine_${code})`}
                            fillOpacity="0.92"
                        />
                        <path d="M16 12v5.5" stroke={palette.b} strokeWidth="2.4" strokeLinecap="round" />
                        <circle cx="16" cy="21" r="1.4" fill={palette.b} />
                    </>
                )}
                {(code === 'NEEDS_TUNING' || code === 'INSUFFICIENT_DATA') && (
                    <>
                        <circle cx="16" cy="16" r="9" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.8" />
                        <path
                            d="M16 9.5 19 16l-3 6.5L13 16l3-6.5Z"
                            fill={`url(#shine_${code})`}
                        />
                        <circle cx="16" cy="16" r="1.6" fill={palette.b} />
                    </>
                )}
            </svg>
        </div>
    );
};

export const ReplaySessionReportModal: React.FC<ReplaySessionReportModalProps> = ({
    open,
    report,
    reachedEndOfData = false,
    notifySending,
    notifySent,
    onClose,
    onSendNotification,
    onBackToHub,
}) => {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const [sendEmail, setSendEmail] = useState<boolean>(false);
    const [copied, setCopied] = useState<boolean>(false);

    if (!open || !report) return null;

    const totalExits = Math.max(1, report.totalTrades);
    const tpPct = Math.round((report.tpCount / totalExits) * 100);
    const slPct = Math.round((report.slCount / totalExits) * 100);
    const manualPct = Math.max(0, 100 - tpPct - slPct);

    const handleCopy = async () => {
        const lines = [
            report.notificationTitle,
            report.notificationMessage,
            ...report.insights.map((i) => `• ${i.title}: ${i.detail}`),
        ].join('\n');
        try {
            await navigator.clipboard.writeText(lines);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (_) {}
    };

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-surface text-fg shadow-2xl"
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3 bg-surface-2/60">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <StrategyVerdict3DIcon code={report.verdictCode} />
                        <div className="min-w-0">
                            <div className="flex items-center flex-wrap gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/15 text-accent-fg border border-accent/25">
                                    {reachedEndOfData
                                        ? isEn
                                            ? 'Replay Finished'
                                            : 'Fim do Replay'
                                        : isEn
                                          ? 'Session Strategy Report'
                                          : 'Relatório da Sessão'}
                                </span>
                                <span className="text-[11px] font-mono text-fg-muted">
                                    {report.symbol} · {report.timeframe.toUpperCase()}
                                </span>
                            </div>
                            <h2 className="text-base font-bold text-fg truncate mt-1">
                                {report.strategyName}
                            </h2>
                            <p className="text-xs text-fg-muted truncate">{report.sessionName}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-3 cursor-pointer"
                        title={isEn ? 'Close' : 'Fechar'}
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="p-5 space-y-4">
                    {/* Verdict Banner */}
                    <div className="rounded-xl border border-line bg-surface-2/70 p-3.5 space-y-1">
                        <div className="text-xs font-bold uppercase tracking-wider text-fg">
                            {report.verdictLabel}
                        </div>
                        <p className="text-xs text-fg-muted leading-relaxed">{report.verdictSummary}</p>
                    </div>

                    {/* 4 Core KPI Tiles */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-fg-muted">
                                {isEn ? 'Net P&L' : 'Resultado Líquido'}
                            </div>
                            <div
                                className={`text-base font-bold font-mono mt-1 ${
                                    report.netProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                            >
                                {report.netProfit >= 0 ? '+' : '-'}${Math.abs(report.netProfit).toFixed(2)}
                            </div>
                            <div className="text-[10px] font-mono text-fg-subtle">
                                {report.returnPct >= 0 ? '+' : ''}
                                {report.returnPct.toFixed(2)}%
                            </div>
                        </div>

                        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-fg-muted">
                                {isEn ? 'Win Rate' : 'Taxa de Acerto'}
                            </div>
                            <div className="text-base font-bold font-mono mt-1 text-fg">
                                {report.winRate.toFixed(1)}%
                            </div>
                            <div className="text-[10px] font-mono text-fg-subtle">
                                {report.wins}W / {report.losses}L ({report.totalTrades})
                            </div>
                        </div>

                        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-fg-muted">Profit Factor</div>
                            <div className="text-base font-bold font-mono mt-1 text-fg">
                                {report.profitFactor !== null
                                    ? report.profitFactor.toFixed(2)
                                    : report.wins > 0
                                      ? '∞'
                                      : '0.00'}
                            </div>
                            <div className="text-[10px] font-mono text-fg-subtle">
                                DD: {report.maxDrawdownPct.toFixed(1)}%
                            </div>
                        </div>

                        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-fg-muted">
                                {isEn ? 'Expectancy / R' : 'Expectativa / R'}
                            </div>
                            <div
                                className={`text-base font-bold font-mono mt-1 ${
                                    report.expectancy >= 0 ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                            >
                                {report.expectancy >= 0 ? '+' : '-'}${Math.abs(report.expectancy).toFixed(2)}
                            </div>
                            <div className="text-[10px] font-mono text-fg-subtle">
                                Avg R: {report.avgR !== null ? `${report.avgR >= 0 ? '+' : ''}${report.avgR.toFixed(2)}R` : '—'}
                            </div>
                        </div>
                    </div>

                    {/* Discipline & Checklist Streak Strip */}
                    {report.discipline.trackedCount > 0 && (
                        <div className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-semibold text-fg">
                                <ShieldCheck
                                    size={15}
                                    className={
                                        (report.discipline.disciplineRatePct ?? 0) >= 80
                                            ? 'text-emerald-500'
                                            : 'text-amber-500'
                                    }
                                />
                                <span>
                                    {isEn ? 'Plan Discipline:' : 'Disciplina no Plano:'}{' '}
                                    <span className="font-mono font-bold">
                                        {report.discipline.disciplineRatePct ?? 0}%
                                    </span>{' '}
                                    <span className="text-fg-muted font-normal">
                                        ({report.discipline.inPlanCount}/{report.discipline.trackedCount})
                                    </span>
                                </span>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] font-semibold">
                                <span className="inline-flex items-center gap-1 text-amber-500">
                                    <Flame size={13} />
                                    {isEn
                                        ? `Best Streak: ${report.discipline.bestStreak}x`
                                        : `Melhor Sequência: ${report.discipline.bestStreak}x`}
                                </span>
                                {report.discipline.offPlanCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500">
                                        {report.discipline.offPlanCount}{' '}
                                        {isEn ? 'off-plan' : 'fora do plano'}
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Exit Breakdown (TP / SL / Manual) + Long vs Short */}
                    {report.totalTrades > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="rounded-xl border border-line bg-surface-2/40 p-3 space-y-2">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                                    {isEn ? 'Exit Breakdown (TP / SL / Manual)' : 'Distribuição de Fechos (TP / SL / Manual)'}
                                </div>
                                <div className="h-2 rounded-full overflow-hidden flex bg-surface-3">
                                    {tpPct > 0 && <div style={{ width: `${tpPct}%` }} className="bg-emerald-500" />}
                                    {slPct > 0 && <div style={{ width: `${slPct}%` }} className="bg-rose-500" />}
                                    {manualPct > 0 && <div style={{ width: `${manualPct}%` }} className="bg-amber-400" />}
                                </div>
                                <div className="flex items-center justify-between text-[11px] font-mono">
                                    <span className="text-emerald-500 font-semibold">TP: {report.tpCount}</span>
                                    <span className="text-rose-500 font-semibold">SL: {report.slCount}</span>
                                    <span className="text-amber-500 font-semibold">
                                        {isEn ? 'Manual' : 'Manual'}: {report.manualCount + report.partialCount}
                                    </span>
                                </div>
                            </div>

                            <div className="rounded-xl border border-line bg-surface-2/40 p-3 space-y-1.5">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                                    {isEn ? 'Direction Performance' : 'Desempenho por Direção'}
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-emerald-500">
                                        LONG ({report.longStats.count}) · {report.longStats.winRate}%
                                    </span>
                                    <span className={`font-mono font-bold ${report.longStats.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                        {report.longStats.pnl >= 0 ? '+' : '-'}${Math.abs(report.longStats.pnl).toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-rose-500">
                                        SHORT ({report.shortStats.count}) · {report.shortStats.winRate}%
                                    </span>
                                    <span className={`font-mono font-bold ${report.shortStats.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                        {report.shortStats.pnl >= 0 ? '+' : '-'}${Math.abs(report.shortStats.pnl).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Strategy Explanation & Takeaways */}
                    {report.insights.length > 0 && (
                        <div className="space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                                {isEn ? 'Strategy Diagnosis' : 'Diagnóstico da Estratégia'}
                            </div>
                            <div className="space-y-2">
                                {report.insights.map((ins, idx) => (
                                    <div
                                        key={idx}
                                        className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                                            ins.kind === 'strength'
                                                ? 'border-emerald-500/25 bg-emerald-500/8'
                                                : ins.kind === 'warning'
                                                  ? 'border-amber-500/25 bg-amber-500/8'
                                                  : 'border-accent/25 bg-accent/8'
                                        }`}
                                    >
                                        <span
                                            className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${
                                                ins.kind === 'strength'
                                                    ? 'bg-emerald-500'
                                                    : ins.kind === 'warning'
                                                      ? 'bg-amber-500'
                                                      : 'bg-accent'
                                            }`}
                                        />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-fg">{ins.title}</div>
                                            <p className="text-[11px] text-fg-muted leading-relaxed mt-0.5">
                                                {ins.detail}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Notification Dispatch Bar */}
                    <div className="pt-2 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-fg-muted cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={sendEmail}
                                onChange={(e) => setSendEmail(e.target.checked)}
                                className="rounded border-line accent-accent cursor-pointer"
                            />
                            <Mail size={13} className="text-fg-subtle" />
                            <span>{isEn ? 'Also send report by email' : 'Enviar relatório também por e-mail'}</span>
                        </label>

                        <div className="flex items-center flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={handleCopy}
                                className="px-3 py-1.5 rounded-xl border border-line bg-surface-2 hover:bg-surface-3 text-xs font-semibold text-fg flex items-center gap-1.5 cursor-pointer"
                            >
                                <Copy size={13} />
                                <span>{copied ? (isEn ? 'Copied!' : 'Copiado!') : isEn ? 'Copy' : 'Copiar'}</span>
                            </button>

                            <button
                                type="button"
                                disabled={notifySending}
                                onClick={() => onSendNotification(sendEmail)}
                                className="px-3.5 py-1.5 rounded-xl bg-accent hover:opacity-95 text-accent-on text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
                            >
                                {notifySent ? <CheckCircle2 size={14} /> : <Bell size={14} />}
                                <span>
                                    {notifySending
                                        ? isEn
                                            ? 'Sending...'
                                            : 'Enviando...'
                                        : notifySent
                                          ? isEn
                                              ? 'Report Sent!'
                                              : 'Relatório Enviado!'
                                          : isEn
                                            ? 'Notify & Send Report'
                                            : 'Enviar Relatório'}
                                </span>
                            </button>

                            {onBackToHub && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        onBackToHub();
                                    }}
                                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-2 hover:bg-surface-3 text-xs font-semibold text-fg flex items-center gap-1.5 cursor-pointer"
                                >
                                    <ArrowLeft size={13} />
                                    <span>{isEn ? 'Finish' : 'Sair'}</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
