import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    ArrowUpRight,
    ChevronDown,
    ChevronUp,
    RefreshCw,
    Sparkles,
    X,
} from 'lucide-react';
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

const VISIT_DAYS_STORAGE_KEY = 'torex_dash_visit_days_v1';
const DISMISSED_INSIGHT_STORAGE_KEY = 'torex_ai_insight_dismissed_v1';
const DISMISS_COOLDOWN_MS = 24 * 3600_000;

function getCategoryLabel(category: DashboardAiCategory | undefined, locale: 'pt' | 'en'): string {
    const isEn = locale === 'en';
    switch (category) {
        case 'RISK':
            return isEn ? 'Risk Alert' : 'Alerta de Risco';
        case 'EDGE':
            return isEn ? 'Trend & Edge' : 'Tendência & Edge';
        case 'JOURNAL':
            return isEn ? 'Journal' : 'Diário';
        case 'PSYCHOLOGY':
            return isEn ? 'Behavior' : 'Comportamento';
        case 'DISCIPLINE':
        default:
            return isEn ? 'Discipline' : 'Disciplina';
    }
}

function recordAndCountDashboardVisitDays(): number {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return 0;
        const today = new Date().toISOString().slice(0, 10);
        const cutoff = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
        const raw = window.localStorage.getItem(VISIT_DAYS_STORAGE_KEY);
        const parsed: string[] = raw ? JSON.parse(raw) : [];
        const unique = Array.from(
            new Set(
                (Array.isArray(parsed) ? parsed : [])
                    .filter((d) => typeof d === 'string' && d >= cutoff)
                    .concat(today),
            ),
        ).sort();
        window.localStorage.setItem(VISIT_DAYS_STORAGE_KEY, JSON.stringify(unique));
        return unique.length;
    } catch {
        return 0;
    }
}

function readDismissedState(): { id: string; at: number } | null {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        const raw = window.localStorage.getItem(DISMISSED_INSIGHT_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.id === 'string' && typeof parsed.at === 'number') {
            return parsed;
        }
        return null;
    } catch {
        return null;
    }
}

function saveDismissedState(id: string): { id: string; at: number } {
    const next = { id, at: Date.now() };
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(DISMISSED_INSIGHT_STORAGE_KEY, JSON.stringify(next));
        }
    } catch {
        // ignore storage errors
    }
    return next;
}

function formatHumanCtaLabel(rawLabel: string | undefined, isEn: boolean): string {
    const fallback = isEn ? 'Talk to Torex AI' : 'Falar com a Torex AI';
    const clean = String(rawLabel || '').trim();
    if (!clean) return fallback;
    if (/audit|auditar|estudo|study|consulta|consult/i.test(clean)) {
        return fallback;
    }
    return clean;
}

function getSeverityTone(severity: DashboardAiSeverity) {
    if (severity === 'red') {
        return {
            strip: 'border-rose-500/40 bg-rose-500/[0.06]',
            pill: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
            dot: 'bg-rose-500',
            glow: 'shadow-rose-500/25',
        };
    }
    if (severity === 'green') {
        return {
            strip: 'border-emerald-500/35 bg-emerald-500/[0.05]',
            pill: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
            dot: 'bg-emerald-500',
            glow: 'shadow-emerald-500/25',
        };
    }
    return {
        strip: 'border-amber-500/40 bg-amber-500/[0.06]',
        pill: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        dot: 'bg-amber-400',
        glow: 'shadow-amber-500/25',
    };
}

/**
 * Custom communicative 3D-styled glossy SVG emblems per AI insight domain & severity.
 * Pure inline SVG (0 KB external dependencies, instant paint, crisp on Retina/HiDPI).
 */
const Insight3DIcon: React.FC<{
    category?: DashboardAiCategory;
    severity?: DashboardAiSeverity;
    size?: 'sm' | 'lg';
}> = ({ category = 'DISCIPLINE', severity = 'yellow', size = 'sm' }) => {
    const dim = size === 'lg' ? 56 : 32;
    const uid = `i3d-${category}-${severity}-${size}`;

    if (category === 'RISK') {
        const c1 = severity === 'red' ? '#fb7185' : '#fbbf24';
        const c2 = severity === 'red' ? '#e11d48' : '#d97706';
        const c3 = severity === 'red' ? '#881337' : '#78350f';
        return (
            <svg width={dim} height={dim} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-md">
                <defs>
                    <linearGradient id={`${uid}-body`} x1="12" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor={c1} />
                        <stop offset="55%" stopColor={c2} />
                        <stop offset="100%" stopColor={c3} />
                    </linearGradient>
                    <linearGradient id={`${uid}-shine`} x1="16" y1="8" x2="36" y2="38" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                </defs>
                {/* 3D depth extrusion */}
                <path d="M34 9L54 17V32C54 45.5 44.5 54.5 34 58C23.5 54.5 14 45.5 14 32V17L34 9Z" fill={c3} opacity="0.7" />
                {/* Main glossy shield */}
                <path d="M31 6L51 14V29C51 42.5 41.5 51.5 31 55C20.5 51.5 11 42.5 11 29V14L31 6Z" fill={`url(#${uid}-body)`} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
                {/* Top specular bevel */}
                <path d="M31 9L48 16V27C40 24 23 26 14 32V16L31 9Z" fill={`url(#${uid}-shine)`} />
                {/* 3D exclamation symbol */}
                <rect x="28.2" y="19" width="5.6" height="15" rx="2.8" fill="#ffffff" />
                <circle cx="31" cy="40.5" r="3.2" fill="#ffffff" />
            </svg>
        );
    }

    if (category === 'EDGE') {
        const isNeg = severity === 'red';
        const c1 = isNeg ? '#fb7185' : '#34d399';
        const c2 = isNeg ? '#e11d48' : '#059669';
        const c3 = isNeg ? '#881337' : '#064e3b';
        return (
            <svg width={dim} height={dim} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-md">
                <defs>
                    <linearGradient id={`${uid}-bg`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor={c1} />
                        <stop offset="60%" stopColor={c2} />
                        <stop offset="100%" stopColor={c3} />
                    </linearGradient>
                    <linearGradient id={`${uid}-gl`} x1="12" y1="10" x2="40" y2="34" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                </defs>
                {/* 3D rounded cube shadow */}
                <rect x="11" y="12" width="46" height="46" rx="15" fill={c3} opacity="0.7" />
                {/* Front glossy tile */}
                <rect x="8" y="8" width="46" height="46" rx="15" fill={`url(#${uid}-bg)`} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
                <path d="M11 22C11 14 15 11 23 11H42C47 11 51 14 51 19C39 18 25 22 11 31V22Z" fill={`url(#${uid}-gl)`} />
                {/* 3D directional trend arrow */}
                <path d="M18 39L28 29L34 34L44 22" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M36 22H44V30" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        );
    }

    if (category === 'JOURNAL') {
        return (
            <svg width={dim} height={dim} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-md">
                <defs>
                    <linearGradient id={`${uid}-bk`} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#a78bfa" />
                        <stop offset="55%" stopColor="#6366f1" />
                        <stop offset="100%" stopColor="#312e81" />
                    </linearGradient>
                    <linearGradient id={`${uid}-pg`} x1="18" y1="16" x2="46" y2="44" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                        <stop offset="100%" stopColor="#e0e7ff" stopOpacity="0.85" />
                    </linearGradient>
                </defs>
                {/* 3D spine & back cover */}
                <rect x="14" y="12" width="40" height="46" rx="10" fill="#1e1b4b" opacity="0.75" />
                {/* Main glossy book */}
                <rect x="10" y="8" width="40" height="46" rx="10" fill={`url(#${uid}-bk)`} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
                {/* Glowing bookmark ribbon */}
                <path d="M36 8H44V24L40 20.5L36 24V8Z" fill="#34d399" />
                {/* Embossed journal lines */}
                <rect x="18" y="24" width="20" height="4" rx="2" fill={`url(#${uid}-pg)`} />
                <rect x="18" y="32" width="24" height="4" rx="2" fill={`url(#${uid}-pg)`} opacity="0.9" />
                <rect x="18" y="40" width="15" height="4" rx="2" fill={`url(#${uid}-pg)`} opacity="0.75" />
            </svg>
        );
    }

    if (category === 'PSYCHOLOGY') {
        return (
            <svg width={dim} height={dim} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-md">
                <defs>
                    <radialGradient id={`${uid}-orb`} cx="35%" cy="28%" r="70%">
                        <stop offset="0%" stopColor="#67e8f9" />
                        <stop offset="55%" stopColor="#0284c7" />
                        <stop offset="100%" stopColor="#1e1b4b" />
                    </radialGradient>
                </defs>
                <circle cx="34" cy="34" r="22" fill="#0f172a" opacity="0.55" />
                <circle cx="31" cy="31" r="22" fill={`url(#${uid}-orb)`} stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
                {/* Glass highlight */}
                <ellipse cx="24" cy="21" rx="8" ry="4.5" transform="rotate(-24 24 21)" fill="#ffffff" opacity="0.55" />
                {/* Neural pulse ring */}
                <path d="M18 32H24L27.5 23L33.5 39L37 30H44" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        );
    }

    // DISCIPLINE (default) — 3D Emerald/Cyan Verified Medallion
    return (
        <svg width={dim} height={dim} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-md">
            <defs>
                <linearGradient id={`${uid}-med`} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="55%" stopColor="#0d9488" />
                    <stop offset="100%" stopColor="#115e59" />
                </linearGradient>
            </defs>
            <circle cx="34" cy="34" r="22" fill="#042f2e" opacity="0.7" />
            <circle cx="31" cy="31" r="22" fill={`url(#${uid}-med)`} stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
            <ellipse cx="24" cy="20" rx="8" ry="4" transform="rotate(-22 24 20)" fill="#ffffff" opacity="0.5" />
            <path d="M21 31.5L28 38.5L42 24.5" stroke="#ffffff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
};

/**
 * Selective, humanized Torex AI Insights bar (minimized by default).
 * Appears only when curated trade data (10+ trades) and consistent user access
 * are met, respecting persistent dismiss cooldowns unless opened from a notification.
 */
export const AiDashboardInsightsCard: React.FC<AiDashboardInsightsCardProps> = ({
    accountId,
    locale = 'pt',
    totalTrades,
}) => {
    const navigate = useNavigate();
    const location = useLocation();
    const isEn = locale === 'en';
    const [expanded, setExpanded] = useState(false);
    const [dismissedState, setDismissedState] = useState<{ id: string; at: number } | null>(() =>
        readDismissedState(),
    );
    const [visitDaysCount, setVisitDaysCount] = useState(0);
    const [activeIdx, setActiveIdx] = useState(0);

    useEffect(() => {
        setVisitDaysCount(recordAndCountDashboardVisitDays());
    }, []);

    const { data, isLoading, isError } = useDashboardAiInsights(accountId, locale);
    const refreshMutation = useRefreshDashboardAiInsights(accountId, locale);

    const insight = data?.insight || null;
    const items: DashboardAiInsightItem[] = Array.isArray(insight?.insights) ? insight!.insights : [];
    const meta: any = insight?.metadata || {};

    const openedFromNotification =
        location.search.includes('from=ai_insight') || location.hash === '#ai-insights';
    const effectiveTrades = Number(meta?.totalTrades ?? data?.totalTrades ?? totalTrades ?? 0);
    const hasAlertItem = items.some((i) => i.severity === 'red' || i.severity === 'yellow');
    const hasEnoughData = effectiveTrades >= 10 && items.length > 0;
    const backendEligible =
        meta?.eligibleForDashboard !== false && meta?.consistentUserAccess !== false;
    const legacyEligible =
        meta?.eligibleForDashboard !== undefined || openedFromNotification || visitDaysCount >= 2;
    const hasOccasion =
        meta?.hasAlertOccasion !== undefined
            ? Boolean(meta.hasAlertOccasion)
            : Boolean(hasAlertItem || meta?.notifyRequested || (meta?.slWidenedTrades ?? 0) > 0);

    const isDismissed =
        !openedFromNotification &&
        Boolean(
            dismissedState &&
                insight &&
                (dismissedState.id === insight.id ||
                    Date.now() - dismissedState.at < DISMISS_COOLDOWN_MS),
        );

    // Strict selective gate: only show to consistent users with curated data
    if (
        isLoading ||
        isError ||
        !insight ||
        !hasEnoughData ||
        !backendEligible ||
        !legacyEligible ||
        !hasOccasion ||
        isDismissed
    ) {
        return null;
    }

    const selectedItem = items[Math.min(activeIdx, Math.max(0, items.length - 1))] || items[0];
    const topSeverity: DashboardAiSeverity = items.some((i) => i.severity === 'red')
        ? 'red'
        : items.some((i) => i.severity === 'yellow')
          ? 'yellow'
          : 'green';
    const tone = getSeverityTone(topSeverity);
    const topCategory = items[0]?.category || 'DISCIPLINE';

    const handleDismiss = () => {
        setDismissedState(saveDismissedState(insight.id));
    };

    const handleAction = (item: DashboardAiInsightItem) => {
        const target = item.ctaPath || '/torex-ai';
        if (target === '/torex-ai') {
            navigate('/torex-ai', {
                state: { prefillPrompt: `${item.title || ''} — ${item.text}` },
            });
            return;
        }
        navigate(target);
    };

    return (
        <section
            id="ai-insights"
            aria-label="Torex AI Insights"
            className={`rounded-2xl border transition-all ${tone.strip}`}
        >
            {/* Minimized Alert Bar (default state) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
                <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                    <div className="relative shrink-0">
                        <Insight3DIcon category={topCategory} severity={topSeverity} size="sm" />
                        <span
                            className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${tone.dot}`}
                        />
                    </div>

                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                                <Sparkles className="h-2.5 w-2.5" />
                                Torex AI
                            </span>
                            <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${tone.pill}`}
                            >
                                {getCategoryLabel(topCategory, locale)}
                            </span>
                            {meta?.consistencyScore !== null && meta?.consistencyScore !== undefined && (
                                <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono font-bold text-fg-muted">
                                    {meta.consistencyScore}/100
                                </span>
                            )}
                            <span className="text-xs font-bold text-fg truncate">{insight.headline}</span>
                        </div>
                    </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => setExpanded((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-fg hover:bg-surface-2 cursor-pointer"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{expanded ? (isEn ? 'Minimize' : 'Minimizar') : isEn ? 'Torex AI Insights' : 'Insights da Torex AI'}</span>
                        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    <button
                        type="button"
                        onClick={handleDismiss}
                        aria-label={isEn ? 'Dismiss insight' : 'Fechar insight'}
                        className="rounded-lg p-1 text-fg-subtle hover:bg-surface-2 hover:text-fg cursor-pointer"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Interactive Expanded Insights Drawer — 3D Communicative Icons, Zero Charts */}
            {expanded && selectedItem && (
                <div className="border-t border-line/60 px-4 pb-4 pt-3.5 space-y-3 bg-surface/85 rounded-b-2xl">
                    {/* Diversified Insight Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                            {items.map((item, idx) => {
                                const st = getSeverityTone(item.severity);
                                const active = idx === activeIdx;
                                return (
                                    <button
                                        key={`${item.title}-${idx}`}
                                        type="button"
                                        onClick={() => setActiveIdx(idx)}
                                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all ${
                                            active
                                                ? st.pill
                                                : 'border-line bg-surface-2/40 text-fg-muted hover:text-fg'
                                        }`}
                                    >
                                        <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                                        <span>{getCategoryLabel(item.category, locale)}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {data?.canRefresh && (
                            <button
                                type="button"
                                disabled={refreshMutation.isPending}
                                onClick={() => refreshMutation.mutate()}
                                className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-fg-muted hover:text-fg cursor-pointer"
                            >
                                <RefreshCw className={`h-3 w-3 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
                                <span>{isEn ? 'Refresh' : 'Atualizar'}</span>
                            </button>
                        )}
                    </div>

                    {/* Featured 3D Communicative Spotlight Card */}
                    <div className="rounded-xl border border-line/70 bg-canvas-subtle p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                        <div
                            className={`h-16 w-16 rounded-2xl border border-line/60 bg-surface flex items-center justify-center shrink-0 shadow-lg ${
                                getSeverityTone(selectedItem.severity).glow
                            }`}
                        >
                            <Insight3DIcon
                                category={selectedItem.category}
                                severity={selectedItem.severity}
                                size="lg"
                            />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm font-bold text-fg">
                                    {selectedItem.title || insight.headline}
                                </h4>
                                {selectedItem.evidence && (
                                    <span className="rounded-md bg-surface-2 border border-line/70 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-400">
                                        {selectedItem.evidence}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-fg-muted leading-relaxed">{selectedItem.text}</p>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-fg-subtle font-mono">
                                    <span>
                                        {isEn
                                            ? `${effectiveTrades} trades analyzed`
                                            : `${effectiveTrades} trades analisados`}
                                    </span>
                                    {meta?.slViolationCostUsd < 0 && (
                                        <span className="text-rose-400 font-bold">
                                            · SL {`-$${Math.abs(Number(meta.slViolationCostUsd)).toFixed(2)}`}
                                        </span>
                                    )}
                                    {meta?.avgRMultiple !== null && meta?.avgRMultiple !== undefined && (
                                        <span>
                                            · R {Number(meta.avgRMultiple) >= 0 ? '+' : ''}
                                            {meta.avgRMultiple}R
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleAction(selectedItem)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                                >
                                    <span>{formatHumanCtaLabel(selectedItem.ctaLabel, isEn)}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};
