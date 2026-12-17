import React, { useId } from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Info,
    AlertTriangle,
    Loader2,
    X,
    TrendingUp,
    TrendingDown,
    ChevronRight,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { Skeleton } from '../../../components/ui/Skeleton';

interface AdminPageHeaderProps {
    breadcrumb?: string[];
    badge?: string;
    title: string;
    subtitle?: string;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
    className?: string;
}

export const AdminPageHeader = ({
    breadcrumb,
    badge,
    title,
    subtitle,
    actions,
    className,
}: AdminPageHeaderProps) => (
    <div
        className={cn(
            'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
            className,
        )}
    >
        <div className="min-w-0 space-y-1">
            {breadcrumb && breadcrumb.length > 0 ? (
                <nav
                    aria-label="Breadcrumb"
                    className="flex items-center gap-1.5 text-xs text-fg-subtle"
                >
                    {breadcrumb.map((item, idx) => (
                        <React.Fragment key={`${item}-${idx}`}>
                            {idx > 0 && <ChevronRight className="h-3 w-3 opacity-70" />}
                            <span
                                className={cn(
                                    idx === breadcrumb.length - 1
                                        ? 'font-medium text-fg-muted'
                                        : 'text-fg-subtle',
                                )}
                            >
                                {item}
                            </span>
                        </React.Fragment>
                    ))}
                </nav>
            ) : badge ? (
                <div className="text-[11px] font-medium text-fg-subtle">{badge}</div>
            ) : null}

            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-fg leading-tight truncate">
                {title}
            </h1>
            {subtitle && (
                <p className="text-[13px] sm:text-sm text-fg-muted truncate max-w-2xl">
                    {subtitle}
                </p>
            )}
        </div>
        {actions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
    </div>
);

type StatTone = 'default' | 'accent' | 'warning' | 'danger' | 'info' | 'cyan' | 'purple';

const statTileClasses: Record<StatTone, string> = {
    default: 'bg-surface-2 text-fg-muted',
    accent: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    info: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    cyan: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    danger: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    purple: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
};

const progressFillClasses: Record<StatTone, string> = {
    default: 'bg-fg-subtle',
    accent: 'bg-[#0d8a3f] dark:bg-emerald-500',
    info: 'bg-[#1570ef] dark:bg-sky-500',
    cyan: 'bg-[#0d9488] dark:bg-cyan-500',
    warning: 'bg-amber-500',
    danger: 'bg-[#e11d2e] dark:bg-rose-500',
    purple: 'bg-violet-600',
};

const sparkStrokeColors: Record<StatTone, string> = {
    default: '#64748b',
    accent: '#0d8a3f',
    info: '#1570ef',
    cyan: '#0d9488',
    warning: '#d97706',
    danger: '#e11d2e',
    purple: '#9333ea',
};

function FlushBottomSparkline({
    data,
    tone = 'accent',
}: {
    data: number[];
    tone?: StatTone;
}) {
    const gradId = useId().replace(/:/g, '');
    const raw = data.length >= 2 ? data : [data[0] ?? 0, data[0] ?? 0];
    const min = Math.min(...raw);
    const max = Math.max(...raw);
    const span = max - min || 1;
    const width = 260;
    const height = 42;
    const padTop = 6;
    const usableH = height - padTop - 4;

    const coords = raw.map((v, idx) => ({
        x: (idx / Math.max(1, raw.length - 1)) * width,
        y: padTop + (1 - (v - min) / span) * usableH,
    }));

    // Build smooth monotone cubic segments matching Apex dashboardpack flush sparkline
    let linePath = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[i];
        const p1 = coords[i + 1];
        const cx = ((p0.x + p1.x) / 2).toFixed(1);
        linePath += ` C ${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
    const stroke = sparkStrokeColors[tone];

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="mt-2 h-11 w-full block"
            aria-hidden
        >
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={stroke} stopOpacity="0.16" />
                    <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
                </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
                d={linePath}
                fill="none"
                stroke={stroke}
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

interface AdminStatCardProps {
    label: string;
    value: React.ReactNode;
    hint?: React.ReactNode;
    icon?: React.ReactNode;
    tone?: StatTone;
    delta?: {
        value: string;
        positive?: boolean;
        neutral?: boolean;
    };
    progress?: number;
    sparkline?: number[];
    onClick?: () => void;
    className?: string;
}

export const AdminStatCard = ({
    label,
    value,
    hint,
    icon,
    tone = 'default',
    delta,
    progress,
    sparkline,
    onClick,
    className,
}: AdminStatCardProps) => {
    const Wrapper: React.ElementType = onClick ? 'button' : 'div';
    const hasSparkline = Boolean(sparkline && sparkline.length > 0);
    const clampedProgress =
        progress !== undefined && Number.isFinite(progress)
            ? Math.max(0, Math.min(100, progress))
            : undefined;

    return (
        <Wrapper
            type={onClick ? 'button' : undefined}
            onClick={onClick}
            className={cn(
                'rounded-2xl border border-line/15 bg-surface text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all overflow-hidden flex flex-col justify-between',
                onClick && 'cursor-pointer hover:border-line/30 hover:shadow-sm active:scale-[0.995]',
                className,
            )}
        >
            <div className={cn('px-5 pt-5', hasSparkline ? 'pb-1' : 'pb-5')}>
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-fg-muted truncate">
                            {label}
                        </div>
                        <div className="mt-1.5 text-[26px] font-bold tracking-tight text-fg tabular-nums leading-none truncate">
                            {value}
                        </div>
                    </div>
                    {icon && (
                        <span
                            className={cn(
                                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                                statTileClasses[tone],
                            )}
                        >
                            {icon}
                        </span>
                    )}
                </div>

                {(delta || hint) && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        {delta && (
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1 font-semibold tabular-nums',
                                    delta.neutral
                                        ? 'text-fg-muted'
                                        : delta.positive
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-600 dark:text-rose-400',
                                )}
                            >
                                {!delta.neutral &&
                                    (delta.positive ? (
                                        <TrendingUp className="h-3.5 w-3.5" />
                                    ) : (
                                        <TrendingDown className="h-3.5 w-3.5" />
                                    ))}
                                {delta.value}
                            </span>
                        )}
                        {hint && (
                            <span className="text-[11px] text-fg-subtle truncate">{hint}</span>
                        )}
                    </div>
                )}

                {clampedProgress !== undefined && (
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                        <div
                            className={cn(
                                'h-full rounded-full transition-all',
                                progressFillClasses[tone],
                            )}
                            style={{ width: `${clampedProgress}%` }}
                        />
                    </div>
                )}
            </div>

            {hasSparkline && sparkline && (
                <FlushBottomSparkline data={sparkline} tone={tone} />
            )}
        </Wrapper>
    );
};

interface AdminSectionCardProps {
    title: string;
    subtitle?: string;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    noPadding?: boolean;
    withHeaderDivider?: boolean;
}

export const AdminSectionCard = ({
    title,
    subtitle,
    actions,
    children,
    className,
    noPadding = false,
    withHeaderDivider = false,
}: AdminSectionCardProps) => (
    <section
        className={cn(
            'rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden',
            className,
        )}
    >
        <div
            className={cn(
                'flex flex-col gap-2 px-6 pt-5 sm:flex-row sm:items-center sm:justify-between',
                withHeaderDivider ? 'border-b border-line/10 pb-4' : 'pb-3',
            )}
        >
            <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-fg tracking-tight truncate">
                    {title}
                </h2>
                {subtitle && (
                    <p className="text-xs text-fg-muted mt-0.5 truncate">{subtitle}</p>
                )}
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
            )}
        </div>
        <div className={noPadding ? '' : 'px-6 pb-5'}>{children}</div>
    </section>
);

export const AdminProgressRow = ({
    label,
    value,
    sublabel,
    percent,
    tone = 'accent',
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    sublabel?: React.ReactNode;
    percent: number;
    tone?: StatTone;
}) => {
    const safePct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[13px]">
                <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-medium text-fg truncate">{label}</span>
                    {sublabel && (
                        <span className="text-[11px] text-fg-subtle shrink-0">{sublabel}</span>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold text-fg">{value}</span>
                </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                    className={cn('h-full rounded-full transition-all', progressFillClasses[tone])}
                    style={{ width: `${safePct}%` }}
                />
            </div>
        </div>
    );
};

export const AdminTargetBar = ({
    label,
    currentLabel,
    targetLabel,
    percent,
    tone = 'accent',
}: {
    label: string;
    currentLabel: React.ReactNode;
    targetLabel: React.ReactNode;
    percent: number;
    tone?: StatTone;
}) => {
    const safePct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="font-medium text-fg truncate">{label}</span>
                <span className="font-semibold text-fg tabular-nums">
                    {safePct.toFixed(0)}%
                </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                    className={cn('h-full rounded-full transition-all', progressFillClasses[tone])}
                    style={{ width: `${safePct}%` }}
                />
            </div>
            <div className="flex items-center justify-between text-[11px] text-fg-subtle tabular-nums">
                <span>{currentLabel}</span>
                <span>Meta: {targetLabel}</span>
            </div>
        </div>
    );
};

export const AdminDonutCenter = ({
    value,
    label,
    children,
    heightClass = 'h-48',
}: {
    value: React.ReactNode;
    label: string;
    children: React.ReactNode;
    heightClass?: string;
}) => (
    <div className={cn('relative w-full', heightClass)}>
        {children}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-bold tracking-tight text-fg tabular-nums">
                {value}
            </span>
            <span className="text-[11px] font-medium text-fg-muted">{label}</span>
        </div>
    </div>
);

export interface AdminTabOption<T extends string> {
    id: T;
    label: string;
    icon?: React.ReactNode;
    badge?: string | number;
}

export function AdminTabBar<T extends string>({
    tabs,
    activeTab,
    onChange,
    className,
}: {
    tabs: AdminTabOption<T>[];
    activeTab: T;
    onChange: (id: T) => void;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'inline-flex max-w-full overflow-x-auto items-center gap-1 rounded-xl border border-line/15 bg-surface-2/80 p-1',
                className,
            )}
        >
            {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => onChange(tab.id)}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                            active
                                ? 'bg-surface text-fg font-semibold shadow-xs border border-line/15'
                                : 'text-fg-muted hover:text-fg border border-transparent',
                        )}
                    >
                        {tab.icon}
                        <span>{tab.label}</span>
                        {tab.badge !== undefined && (
                            <span
                                className={cn(
                                    'rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums',
                                    active
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-surface text-fg-muted',
                                )}
                            >
                                {tab.badge}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const badgeToneClasses: Record<BadgeTone, string> = {
    neutral: 'bg-surface-2 text-fg-muted border-line/20',
    success: 'bg-emerald-600 text-white border-emerald-600',
    accent: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    warning: 'bg-amber-500 text-white border-amber-500',
    danger: 'bg-rose-600 text-white border-rose-600',
    info: 'bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/25',
};

const badgeDotClasses: Record<BadgeTone, string> = {
    neutral: 'bg-fg-subtle',
    success: 'bg-white',
    accent: 'bg-emerald-500',
    warning: 'bg-white',
    danger: 'bg-white',
    info: 'bg-sky-500',
};

export const AdminBadge = ({
    children,
    tone = 'neutral',
    dot = false,
    className,
}: {
    children: React.ReactNode;
    tone?: BadgeTone;
    dot?: boolean;
    className?: string;
}) => (
    <span
        className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight',
            badgeToneClasses[tone],
            className,
        )}
    >
        {dot && <span className={cn('h-1.5 w-1.5 rounded-full', badgeDotClasses[tone])} />}
        {children}
    </span>
);

type BannerTone = 'success' | 'warning' | 'danger' | 'info';

const bannerClasses: Record<BannerTone, string> = {
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    danger: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    info: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
};

const bannerIcons: Record<BannerTone, React.ReactNode> = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0" />,
    warning: <AlertTriangle className="h-4 w-4 shrink-0" />,
    danger: <AlertCircle className="h-4 w-4 shrink-0" />,
    info: <Info className="h-4 w-4 shrink-0" />,
};

export const AdminBanner = ({
    tone,
    title,
    message,
    onDismiss,
    action,
    className,
}: {
    tone: BannerTone;
    title?: string;
    message: React.ReactNode;
    onDismiss?: () => void;
    action?: React.ReactNode;
    className?: string;
}) => (
    <div
        role="status"
        className={cn(
            'flex items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm',
            bannerClasses[tone],
            className,
        )}
    >
        <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5">{bannerIcons[tone]}</span>
            <div className="min-w-0">
                {title && <div className="font-semibold text-fg">{title}</div>}
                <div className="text-xs sm:text-sm leading-relaxed">{message}</div>
            </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
            {action}
            {onDismiss && (
                <button
                    type="button"
                    onClick={onDismiss}
                    className="rounded-lg p-1 text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors"
                    aria-label="Fechar aviso"
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    </div>
);

export const AdminSkeletonGrid = ({ cards = 4 }: { cards?: number }) => (
    <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: cards }).map((_, idx) => (
                <div
                    key={idx}
                    className="rounded-2xl border border-line/15 bg-surface p-5 space-y-3"
                >
                    <div className="flex items-center justify-between">
                        <Skeleton className="h-3.5 w-24 rounded" />
                        <Skeleton className="h-9 w-9 rounded-xl" />
                    </div>
                    <Skeleton className="h-7 w-28 rounded" />
                    <Skeleton className="h-3 w-36 rounded" />
                </div>
            ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-2xl border border-line/15 bg-surface p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-44 rounded" />
                    <Skeleton className="h-7 w-28 rounded-lg" />
                </div>
                <Skeleton className="h-60 w-full rounded-lg" />
            </div>
            <div className="lg:col-span-4 rounded-2xl border border-line/15 bg-surface p-6 space-y-4">
                <Skeleton className="h-4 w-32 rounded" />
                <Skeleton className="h-60 w-full rounded-lg" />
            </div>
        </div>
    </div>
);

export const AdminLoadingState = ({ label = 'A carregar...' }: { label?: string }) => (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line/15 bg-surface p-10 text-center">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <p className="text-xs font-medium text-fg-muted">{label}</p>
    </div>
);

export const AdminEmptyState = ({
    icon,
    title,
    description,
    action,
}: {
    icon?: React.ReactNode;
    title: string;
    description?: string;
    action?: React.ReactNode;
}) => (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line/25 bg-surface/60 px-6 py-10 text-center">
        {icon && (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-fg-muted">
                {icon}
            </div>
        )}
        <h3 className="text-sm font-semibold text-fg mt-1">{title}</h3>
        {description && <p className="text-xs text-fg-muted max-w-md">{description}</p>}
        {action && <div className="mt-3">{action}</div>}
    </div>
);
