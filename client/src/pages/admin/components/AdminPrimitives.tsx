import React from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Info,
    AlertTriangle,
    Loader2,
    X,
    ArrowUpRight,
    ArrowDownRight,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { Skeleton } from '../../../components/ui/Skeleton';

interface AdminPageHeaderProps {
    badge?: string;
    title: string;
    subtitle?: string;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
    className?: string;
}

export const AdminPageHeader = ({
    badge,
    title,
    subtitle,
    icon,
    actions,
    className,
}: AdminPageHeaderProps) => (
    <div
        className={cn(
            'flex flex-col gap-3 border-b border-line/70 pb-3.5 lg:flex-row lg:items-center lg:justify-between',
            className,
        )}
    >
        <div className="min-w-0 space-y-0.5">
            {badge && (
                <div className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                    {badge}
                </div>
            )}
            <div className="flex items-center gap-2.5 min-w-0">
                {icon && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line/80 bg-surface text-accent-fg">
                        {icon}
                    </div>
                )}
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-fg truncate">
                        {title}
                    </h1>
                    {subtitle && (
                        <p className="text-xs text-fg-muted mt-0.5 truncate max-w-2xl">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
        </div>
        {actions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                {actions}
            </div>
        )}
    </div>
);

type StatTone = 'default' | 'accent' | 'warning' | 'danger' | 'info';

const statToneClasses: Record<StatTone, string> = {
    default: 'bg-surface-2 text-fg-muted border-line/80',
    accent: 'bg-emerald-500/10 text-accent-fg border-emerald-500/20',
    warning: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    danger: 'bg-rose-500/10 text-danger-fg border-rose-500/20',
    info: 'bg-sky-500/10 text-sky-500 border-sky-500/20',
};

const progressFillClasses: Record<StatTone, string> = {
    default: 'bg-fg-subtle',
    accent: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    info: 'bg-sky-500',
};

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
    onClick,
    className,
}: AdminStatCardProps) => {
    const Wrapper: React.ElementType = onClick ? 'button' : 'div';
    const clampedProgress =
        progress !== undefined && Number.isFinite(progress)
            ? Math.max(0, Math.min(100, progress))
            : undefined;

    return (
        <Wrapper
            type={onClick ? 'button' : undefined}
            onClick={onClick}
            className={cn(
                'rounded-xl border border-line/80 bg-surface p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all',
                onClick && 'cursor-pointer hover:border-line-strong hover:bg-surface-2/40 active:scale-[0.99]',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-fg-muted truncate">
                    {label}
                </span>
                {icon && (
                    <span
                        className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                            statToneClasses[tone],
                        )}
                    >
                        {icon}
                    </span>
                )}
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2">
                <div className="text-2xl font-bold tracking-tight text-fg tabular-nums leading-tight truncate">
                    {value}
                </div>
                {delta && (
                    <span
                        className={cn(
                            'inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                            delta.neutral
                                ? 'border-line bg-surface-2 text-fg-muted'
                                : delta.positive
                                  ? 'border-emerald-500/25 bg-emerald-500/10 text-accent-fg'
                                  : 'border-rose-500/25 bg-rose-500/10 text-danger-fg',
                        )}
                    >
                        {!delta.neutral &&
                            (delta.positive ? (
                                <ArrowUpRight className="h-3 w-3" />
                            ) : (
                                <ArrowDownRight className="h-3 w-3" />
                            ))}
                        {delta.value}
                    </span>
                )}
            </div>

            {clampedProgress !== undefined && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                    <div
                        className={cn('h-full rounded-full transition-all', progressFillClasses[tone])}
                        style={{ width: `${clampedProgress}%` }}
                    />
                </div>
            )}

            {hint && (
                <div className="mt-1.5 text-[11px] text-fg-subtle flex items-center gap-1.5 truncate">
                    {hint}
                </div>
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
}

export const AdminSectionCard = ({
    title,
    subtitle,
    icon,
    actions,
    children,
    className,
    noPadding = false,
}: AdminSectionCardProps) => (
    <section
        className={cn(
            'rounded-xl border border-line/80 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden',
            className,
        )}
    >
        <div className="flex flex-col gap-2 border-b border-line/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
                {icon && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-accent-fg">
                        {icon}
                    </span>
                )}
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-fg truncate">{title}</h2>
                    {subtitle && <p className="text-[11px] text-fg-muted mt-0.5 truncate">{subtitle}</p>}
                </div>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
        <div className={noPadding ? '' : 'p-4 sm:p-5'}>{children}</div>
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
            <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-medium text-fg truncate">{label}</span>
                    {sublabel && <span className="text-[11px] text-fg-subtle shrink-0">{sublabel}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                    <span className="font-semibold text-fg">{value}</span>
                    <span className="text-[11px] text-fg-subtle w-10 text-right">{safePct.toFixed(0)}%</span>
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
                'inline-flex max-w-full overflow-x-auto items-center gap-1 rounded-lg border border-line/80 bg-surface-2/70 p-1',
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
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                            active
                                ? 'bg-surface text-fg font-semibold shadow-xs border border-line/60'
                                : 'text-fg-muted hover:text-fg hover:bg-surface/40 border border-transparent',
                        )}
                    >
                        {tab.icon}
                        <span>{tab.label}</span>
                        {tab.badge !== undefined && (
                            <span
                                className={cn(
                                    'rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums',
                                    active ? 'bg-accent/15 text-accent-fg' : 'bg-surface text-fg-muted',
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
    neutral: 'bg-surface-2 text-fg-muted border-line-strong',
    success: 'bg-emerald-500/10 text-accent-fg border-emerald-500/25',
    accent: 'bg-accent/15 text-accent-fg border-accent/30',
    warning: 'bg-amber-500/10 text-amber-500 border-amber-500/25',
    danger: 'bg-rose-500/10 text-danger-fg border-rose-500/25',
    info: 'bg-sky-500/10 text-sky-500 border-sky-500/25',
};

const badgeDotClasses: Record<BadgeTone, string> = {
    neutral: 'bg-fg-subtle',
    success: 'bg-emerald-500',
    accent: 'bg-accent',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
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
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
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
    success: 'border-emerald-500/30 bg-emerald-500/10 text-accent-fg',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
    danger: 'border-rose-500/30 bg-rose-500/10 text-danger-fg',
    info: 'border-sky-500/30 bg-sky-500/10 text-sky-500',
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
                <div key={idx} className="rounded-xl border border-line/80 bg-surface p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <Skeleton className="h-3.5 w-24 rounded" />
                        <Skeleton className="h-7 w-7 rounded-lg" />
                    </div>
                    <Skeleton className="h-7 w-28 rounded" />
                    <Skeleton className="h-3 w-36 rounded" />
                </div>
            ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-xl border border-line/80 bg-surface p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-44 rounded" />
                    <Skeleton className="h-7 w-28 rounded-lg" />
                </div>
                <Skeleton className="h-60 w-full rounded-lg" />
            </div>
            <div className="lg:col-span-4 rounded-xl border border-line/80 bg-surface p-5 space-y-4">
                <Skeleton className="h-4 w-32 rounded" />
                <Skeleton className="h-60 w-full rounded-lg" />
            </div>
        </div>
    </div>
);

export const AdminLoadingState = ({ label = 'A carregar...' }: { label?: string }) => (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line/80 bg-surface p-10 text-center">
        <Loader2 className="h-5 w-5 animate-spin text-accent-fg" />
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
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface/60 px-6 py-10 text-center">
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
