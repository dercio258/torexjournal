import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    BarChart3,
    Building2,
    Cpu,
    DollarSign,
    RefreshCw,
    Server,
    Shield,
    Sparkles,
    TrendingUp,
    Users,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { formatUsd } from '../../lib/adminFinanceFormat';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
} from './components/AdminPrimitives';

interface OriginMetric {
    channelKey: string;
    channelLabel: string;
    users: number;
    converted: number;
    conversionRatePct: number;
    revenue: number;
}

interface OverviewPayload {
    timestamp: string;
    finance?: {
        totalUsers?: number;
        activeSubscribers?: number;
        activeTrialSubscribers?: number;
        activeFreeTierSubscribers?: number;
        estimatedMonthlyRevenueUSD?: number;
    } | null;
    financeOverview?: {
        kpis?: {
            mrrUsd?: number;
            arrUsd?: number;
            activePaidSubscribers?: number;
            activeTrialSubscribers?: number;
            activeFreeTierSubscribers?: number;
            succeededPaymentsUsd?: number;
            succeededPaymentsCount?: number;
            paymentSuccessRatePct?: number;
            pendingPaymentsUsd?: number;
            pendingPaymentsCount?: number;
            failedPaymentsUsd?: number;
            failedPaymentsCount?: number;
            financialChurnRatePct?: number;
        };
    } | null;
    plans?: {
        total: number;
        active: number;
        trialCampaign?: { enabled?: boolean; active?: boolean; days?: number } | null;
    };
    mt5?: {
        workers: Array<{ isOnline?: boolean }>;
        onlineWorkers: number;
    };
    telemetry?: {
        uptimeSeconds?: number;
        http?: { latency?: { p95Ms?: number } };
        recentErrors?: Array<any>;
    };
    queues?: Record<string, { counts?: { failed?: number; active?: number; waiting?: number } }>;
    intelligence?: {
        summary?: {
            totalUsers: number;
            verifiedUsers: number;
            newUsers7d: number;
            activeSubscribers: number;
            trialUsers?: number;
            freeTierUsers?: number;
            expiredSubscribers: number;
            pendingCheckouts: number;
            overallConversionRatePct: number;
            activationRatePct: number;
            totalRevenueAllTime: number;
        };
        originPerformance?: OriginMetric[];
        supportQueues?: {
            checkoutAbandoned?: any[];
            recentlyExpired?: any[];
            expiringSoon?: any[];
            importErrors?: any[];
        };
    } | null;
}

export const AdminDashboard = () => {
    const [overview, setOverview] = useState<OverviewPayload | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchOverview = useCallback(async (silent = false) => {
        if (!silent) setRefreshing(true);
        try {
            const { data } = await api.get('/admin/system-overview');
            setOverview(data);
            setError(null);
        } catch (err: any) {
            if (!silent) {
                setError(
                    err?.response?.data?.message || 'Erro ao carregar visão executiva do sistema.',
                );
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void fetchOverview();
        const timer = window.setInterval(() => void fetchOverview(true), 45_000);
        return () => window.clearInterval(timer);
    }, [fetchOverview]);

    if (loading) {
        return <AdminLoadingState label="A consolidar indicadores executivos em USD..." />;
    }

    const finKpis = overview?.financeOverview?.kpis;
    const intel = overview?.intelligence?.summary;
    const queues = Object.values(overview?.queues || {});
    const failedJobs = queues.reduce((s, q) => s + Number(q?.counts?.failed || 0), 0);

    const totalUsers = intel?.totalUsers ?? overview?.finance?.totalUsers ?? 0;
    const activePaid =
        finKpis?.activePaidSubscribers ??
        intel?.activeSubscribers ??
        overview?.finance?.activeSubscribers ??
        0;
    const activeTrials =
        finKpis?.activeTrialSubscribers ??
        intel?.trialUsers ??
        overview?.finance?.activeTrialSubscribers ??
        0;
    const activeFreeTier =
        finKpis?.activeFreeTierSubscribers ??
        intel?.freeTierUsers ??
        overview?.finance?.activeFreeTierSubscribers ??
        0;
    const mrrUsd = Number(
        finKpis?.mrrUsd ?? overview?.finance?.estimatedMonthlyRevenueUSD ?? 0,
    );
    const succeededUsd = Number(finKpis?.succeededPaymentsUsd ?? 0);
    const succeededCount = Number(finKpis?.succeededPaymentsCount ?? 0);
    const approvalRate = Number(finKpis?.paymentSuccessRatePct ?? 0);
    const p95Ms = Number(overview?.telemetry?.http?.latency?.p95Ms ?? 0);
    const openErrors = overview?.telemetry?.recentErrors?.length ?? 0;
    const onlineWorkers = overview?.mt5?.onlineWorkers ?? 0;
    const totalWorkers = overview?.mt5?.workers?.length ?? 0;

    const sq = overview?.intelligence?.supportQueues;
    const priorityActions = [
        {
            label: 'Checkouts & Leads Pendentes',
            count: sq?.checkoutAbandoned?.length ?? 0,
            hint: `${formatUsd(finKpis?.pendingPaymentsUsd ?? 0)} em aberto`,
            to: '/admin/crm',
            tone: 'warning' as const,
        },
        {
            label: 'Expirados Aguardando Win-back',
            count: sq?.recentlyExpired?.length ?? 0,
            hint: `Churn financeiro: ${finKpis?.financialChurnRatePct ?? 0}%`,
            to: '/admin/users?planStatus=EXPIRED',
            tone: 'danger' as const,
        },
        {
            label: 'Planos / Trials a Vencer (≤ 7d)',
            count: sq?.expiringSoon?.length ?? 0,
            hint: `${activeTrials} em trial gratuito ($0)`,
            to: '/admin/crm',
            tone: 'info' as const,
        },
        {
            label: 'Erros de Importação / Filas',
            count: (sq?.importErrors?.length ?? 0) + failedJobs,
            hint: `${failedJobs} jobs falhados em filas`,
            to: '/admin/tech',
            tone: failedJobs > 0 ? ('danger' as const) : ('neutral' as const),
        },
    ];

    const topChannels = (overview?.intelligence?.originPerformance || []).slice(0, 5);

    const categoryCards = [
        {
            category: 'Usuários',
            metric: `${totalUsers} contas`,
            detail: `${activePaid} pagantes · ${activeTrials} trial · ${activeFreeTier} free tier`,
            icon: <Users className="h-4 w-4" />,
            to: '/admin/users',
            secondaryTo: '/admin/crm',
            secondaryLabel: 'CRM & Cobranças',
        },
        {
            category: 'Financeiro',
            metric: formatUsd(mrrUsd),
            detail: `MRR Pago USD · ${formatUsd(succeededUsd)} mês`,
            icon: <DollarSign className="h-4 w-4" />,
            to: '/admin/finance',
            secondaryTo: '/admin/plans',
            secondaryLabel: 'Planos & Câmbio',
        },
        {
            category: 'Técnico',
            metric: `${p95Ms.toFixed(0)} ms`,
            detail: `${onlineWorkers}/${totalWorkers} MT5 online · ${openErrors} erros`,
            icon: <Cpu className="h-4 w-4" />,
            to: '/admin/tech',
            secondaryTo: '/admin/mt5-telemetry',
            secondaryLabel: 'Telemetria MT5',
        },
        {
            category: 'Marketing',
            metric: `${intel?.overallConversionRatePct ?? 0}%`,
            detail: `Conversão paga real · ${intel?.activationRatePct ?? 0}% ativação`,
            icon: <BarChart3 className="h-4 w-4" />,
            to: '/admin/analytics',
            secondaryTo: '/admin/lessons',
            secondaryLabel: 'Academia & Aulas',
        },
        {
            category: 'Gestão Admin',
            metric: 'USD & Equipa',
            detail: 'Sócios, percentagens, folha & auditoria SHA-256',
            icon: <Building2 className="h-4 w-4" />,
            to: '/admin/company',
            secondaryTo: '/admin/governance',
            secondaryLabel: 'Auditoria & Limpeza',
        },
    ];

    return (
        <div className="space-y-6">
            <AdminPageHeader
                badge="Visão Executiva"
                title="Visão Geral"
                subtitle="Receita USD (trials = $0), crescimento e infra."
                icon={<Activity className="h-5 w-5" />}
                actions={
                    <>
                        <Link to="/admin/finance">
                            <Button variant="outline" size="sm" icon={<DollarSign className="h-3.5 w-3.5" />}>
                                Financeiro
                            </Button>
                        </Link>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void fetchOverview()}
                            isLoading={refreshing}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </>
                }
            />

            {error && (
                <AdminBanner tone="danger" message={error} onDismiss={() => setError(null)} />
            )}

            {/* 4 Primary Concrete KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard
                    label="MRR Pago (USD)"
                    value={formatUsd(mrrUsd)}
                    hint={`${activePaid} pagantes · ${activeTrials} trial ($0)`}
                    icon={<TrendingUp className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Pagamentos Sucedidos (Mês)"
                    value={formatUsd(succeededUsd)}
                    hint={`${succeededCount} aprovados · ${approvalRate}% aprovação`}
                    icon={<DollarSign className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Base & Conversão Paga"
                    value={`${intel?.overallConversionRatePct ?? 0}%`}
                    hint={`${totalUsers} utilizadores · +${intel?.newUsers7d ?? 0} últimos 7d`}
                    icon={<Users className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Infraestrutura & MT5"
                    value={`${p95Ms.toFixed(0)} ms`}
                    hint={`${onlineWorkers}/${totalWorkers} workers MT5 · ${openErrors} incidentes`}
                    icon={<Server className="h-4 w-4" />}
                    tone={openErrors > 0 || failedJobs > 0 ? 'warning' : 'accent'}
                />
            </div>

            {/* 5 Categorized Admin Domains */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                {categoryCards.map((card) => (
                    <div
                        key={card.category}
                        className="rounded-2xl border border-line/90 bg-surface p-4 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
                    >
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-fg-subtle">
                                    {card.category}
                                </span>
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2 text-accent-fg">
                                    {card.icon}
                                </span>
                            </div>
                            <div className="text-lg font-bold text-fg tabular-nums">
                                {card.metric}
                            </div>
                            <p className="text-xs text-fg-muted leading-snug">{card.detail}</p>
                        </div>
                        <div className="pt-2 border-t border-line/60 flex flex-col gap-1.5 text-xs">
                            <Link
                                to={card.to}
                                className="inline-flex items-center justify-between font-semibold text-accent-fg hover:underline"
                            >
                                <span>Abrir painel</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                                to={card.secondaryTo}
                                className="text-[11px] text-fg-muted hover:text-fg transition-colors"
                            >
                                {card.secondaryLabel} →
                            </Link>
                        </div>
                    </div>
                ))}
            </div>

            {/* 2-Column Focused Action Row */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <AdminSectionCard
                    title="Canais de Marketing (USD)"
                    subtitle="Receita paga por canal"
                    icon={<Sparkles className="h-4 w-4" />}
                    actions={
                        <Link
                            to="/admin/analytics"
                            className="text-xs font-semibold text-accent-fg hover:underline"
                        >
                            Ver completo →
                        </Link>
                    }
                >
                    {topChannels.length === 0 ? (
                        <p className="text-xs text-fg-muted py-4">
                            Sem dados de atribuição registados ainda.
                        </p>
                    ) : (
                        <div className="divide-y divide-line/60">
                            {topChannels.map((ch) => (
                                <div
                                    key={ch.channelKey}
                                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold text-fg truncate">
                                            {ch.channelLabel}
                                        </div>
                                        <div className="text-[11px] text-fg-subtle">
                                            {ch.users} leads · {ch.converted} pagantes ({ch.conversionRatePct}%)
                                        </div>
                                    </div>
                                    <div className="font-mono font-bold text-fg shrink-0">
                                        {formatUsd(ch.revenue)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </AdminSectionCard>

                <AdminSectionCard
                    title="Fila Operacional"
                    subtitle="Ações prioritárias"
                    icon={<Shield className="h-4 w-4" />}
                >
                    <div className="space-y-2.5">
                        {priorityActions.map((act) => (
                            <Link
                                key={act.label}
                                to={act.to}
                                className="flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-surface-2/30 px-3.5 py-2.5 hover:border-line-strong hover:bg-surface-2/60 transition-colors"
                            >
                                <div className="min-w-0">
                                    <div className="text-xs font-semibold text-fg">
                                        {act.label}
                                    </div>
                                    <div className="text-[11px] text-fg-subtle">{act.hint}</div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <AdminBadge tone={act.count > 0 ? act.tone : 'neutral'}>
                                        {act.count}
                                    </AdminBadge>
                                    <ArrowRight className="h-3.5 w-3.5 text-fg-subtle" />
                                </div>
                            </Link>
                        ))}
                    </div>
                </AdminSectionCard>
            </div>
        </div>
    );
};
