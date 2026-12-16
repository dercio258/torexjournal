import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    DollarSign,
    PieChart,
    RefreshCw,
    Server,
    Shield,
    Sparkles,
    TrendingUp,
    Users,
} from 'lucide-react';
import {
    ArcElement,
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    Filler,
    Legend,
    LineElement,
    LinearScale,
    PointElement,
    Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { useChartTheme } from '../../hooks/useChartTheme';
import { formatUsd } from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminProgressRow,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
} from './components/AdminPrimitives';
import {
    APEX_CHART_COLORS,
    APEX_SERIES_PALETTE,
    createApexChartOptions,
    createApexDoughnutOptions,
} from './components/adminChartConfig';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Tooltip,
    Legend,
    Filler,
);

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
            financialChurnRatePct?: number;
        };
    } | null;
    mt5?: {
        workers: Array<{ isOnline?: boolean }>;
        onlineWorkers: number;
    };
    telemetry?: {
        http?: { latency?: { p95Ms?: number } };
        recentErrors?: Array<any>;
    };
    queues?: Record<string, { counts?: { failed?: number } }>;
    intelligence?: {
        summary?: {
            totalUsers: number;
            newUsers7d: number;
            activeSubscribers: number;
            trialUsers?: number;
            freeTierUsers?: number;
            overallConversionRatePct: number;
            activationRatePct: number;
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
    const ct = useChartTheme();
    const [overview, setOverview] = useState<OverviewPayload | null>(null);
    const [financeOverview, setFinanceOverview] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [chartMode, setChartMode] = useState<'revenue' | 'volume'>('revenue');
    const [mixMode, setMixMode] = useState<'tier' | 'gateway'>('tier');

    const fetchOverview = useCallback(async (silent = false) => {
        if (!silent) setRefreshing(true);
        try {
            const [sysRes, finRes] = await Promise.all([
                api.get('/admin/system-overview'),
                api
                    .get('/admin/finance/overview', { params: { range: 'last_30d' } })
                    .catch(() => ({ data: null })),
            ]);
            setOverview(sysRes.data);
            setFinanceOverview(finRes.data || null);
            setError(null);
        } catch (err: any) {
            if (!silent) {
                setError(
                    err?.response?.data?.message || 'Erro ao carregar visão executiva.',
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

    const dailySeries: Array<any> = useMemo(
        () => financeOverview?.dailySeries || [],
        [financeOverview],
    );

    const chartLabels = useMemo(
        () =>
            dailySeries.length > 0
                ? dailySeries.map((d) => {
                      const p = String(d.date).split('-');
                      return p.length === 3 ? `${p[2]}/${p[1]}` : String(d.date);
                  })
                : ['Sem dados'],
        [dailySeries],
    );

    const revenueAreaData = useMemo(
        () => ({
            labels: chartLabels,
            datasets: [
                {
                    label: 'Receita USD',
                    data: dailySeries.length > 0 ? dailySeries.map((d) => Number(d.revenueUsd || 0)) : [0],
                    borderColor: APEX_CHART_COLORS.emerald,
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    borderWidth: 2,
                    pointRadius: 2.5,
                    pointHoverRadius: 5,
                    tension: 0.35,
                    fill: true,
                },
            ],
        }),
        [chartLabels, dailySeries],
    );

    const volumeBarData = useMemo(
        () => ({
            labels: chartLabels,
            datasets: [
                {
                    label: 'Novas',
                    data: dailySeries.length > 0 ? dailySeries.map((d) => Number(d.newSubscriptions || 0)) : [0],
                    backgroundColor: APEX_CHART_COLORS.emerald,
                    borderRadius: 4,
                },
                {
                    label: 'Renovações',
                    data: dailySeries.length > 0 ? dailySeries.map((d) => Number(d.renewals || 0)) : [0],
                    backgroundColor: APEX_CHART_COLORS.blue,
                    borderRadius: 4,
                },
                {
                    label: 'Upgrades',
                    data: dailySeries.length > 0 ? dailySeries.map((d) => Number(d.upgrades || 0)) : [0],
                    backgroundColor: APEX_CHART_COLORS.violet,
                    borderRadius: 4,
                },
            ],
        }),
        [chartLabels, dailySeries],
    );

    const tierRows: Array<{ label: string; valueUsd: number; count: number; sharePct: number }> = useMemo(() => {
        const list = financeOverview?.revenueByTier || [];
        const total = list.reduce((s: number, t: any) => s + Number(t.revenueUsd || 0), 0);
        return list.map((t: any) => ({
            label: String(t.tier || 'BASIC'),
            valueUsd: Number(t.revenueUsd || 0),
            count: Number(t.activeCount || 0),
            sharePct: total > 0 ? (Number(t.revenueUsd || 0) / total) * 100 : 0,
        }));
    }, [financeOverview]);

    const gatewayRows: Array<{ label: string; valueUsd: number; count: number; sharePct: number }> = useMemo(() => {
        const list = financeOverview?.revenueByGateway || [];
        return list.map((g: any) => ({
            label: String(g.label || g.gateway || 'Gateway'),
            valueUsd: Number(g.revenueUsd || 0),
            count: Number(g.count || 0),
            sharePct: Number(g.sharePct || 0),
        }));
    }, [financeOverview]);

    const activeMixRows = mixMode === 'tier' ? tierRows : gatewayRows;
    const mixDoughnutData = useMemo(
        () => ({
            labels: activeMixRows.length > 0 ? activeMixRows.map((r) => r.label) : ['Sem dados'],
            datasets: [
                {
                    data: activeMixRows.length > 0 ? activeMixRows.map((r) => Math.max(r.valueUsd, 0.01)) : [1],
                    backgroundColor: APEX_SERIES_PALETTE,
                    borderWidth: 2,
                    borderColor: ct.background,
                },
            ],
        }),
        [activeMixRows, ct.background],
    );

    if (loading) {
        return <AdminSkeletonGrid cards={4} />;
    }

    const finKpis = financeOverview?.kpis || overview?.financeOverview?.kpis;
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
    const arrUsd = Number(finKpis?.arrUsd ?? mrrUsd * 12);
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
            label: 'Checkouts Pendentes',
            count: sq?.checkoutAbandoned?.length ?? 0,
            hint: `${formatUsd(finKpis?.pendingPaymentsUsd ?? 0)} em aberto`,
            to: '/admin/crm',
            tone: 'warning' as const,
        },
        {
            label: 'Expirados (Win-back)',
            count: sq?.recentlyExpired?.length ?? 0,
            hint: `Churn: ${finKpis?.financialChurnRatePct ?? 0}%`,
            to: '/admin/users?planStatus=EXPIRED',
            tone: 'danger' as const,
        },
        {
            label: 'Planos / Trials ≤ 7d',
            count: sq?.expiringSoon?.length ?? 0,
            hint: `${activeTrials} em trial gratuito`,
            to: '/admin/crm',
            tone: 'info' as const,
        },
        {
            label: 'Erros & Filas',
            count: (sq?.importErrors?.length ?? 0) + failedJobs,
            hint: `${failedJobs} jobs falhados`,
            to: '/admin/tech',
            tone: failedJobs > 0 ? ('danger' as const) : ('neutral' as const),
        },
    ];

    const topChannels = (overview?.intelligence?.originPerformance || []).slice(0, 6);
    const maxChannelRev = Math.max(1, ...topChannels.map((c) => Number(c.revenue || 0)));

    return (
        <div className="space-y-5">
            <AdminPageHeader
                badge="Visão Executiva"
                title="Visão Geral SaaS"
                subtitle="Receita USD, base pagante, aquisição e saúde operacional."
                icon={<Activity className="h-4 w-4" />}
                actions={
                    <>
                        <Link to="/admin/finance">
                            <Button variant="outline" size="sm" icon={<DollarSign className="h-3.5 w-3.5" />}>
                                Painel CFO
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

            {/* Tier 1: 4 Core SaaS KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard
                    label="MRR Pago (USD)"
                    value={formatUsd(mrrUsd)}
                    delta={{ value: `ARR ${formatUsd(arrUsd)}`, neutral: true }}
                    hint={`${activePaid} pagantes · ${activeFreeTier} free · ${activeTrials} trial`}
                    icon={<TrendingUp className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Receita Confirmada (30d)"
                    value={formatUsd(succeededUsd)}
                    delta={{ value: `${approvalRate}% aprov.`, positive: approvalRate >= 70 }}
                    hint={`${succeededCount} pagamentos liquidados`}
                    icon={<DollarSign className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Base & Conversão"
                    value={totalUsers.toLocaleString('pt-PT')}
                    delta={{ value: `+${intel?.newUsers7d ?? 0} (7d)`, positive: (intel?.newUsers7d ?? 0) > 0 }}
                    hint={`${intel?.overallConversionRatePct ?? 0}% conversão paga · ${intel?.activationRatePct ?? 0}% ativação`}
                    icon={<Users className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Infraestrutura & MT5"
                    value={`${p95Ms.toFixed(0)} ms`}
                    delta={{ value: `${onlineWorkers}/${totalWorkers} MT5`, positive: onlineWorkers > 0 }}
                    hint={`${openErrors} incidentes · ${failedJobs} jobs falhados`}
                    icon={<Server className="h-4 w-4" />}
                    tone={openErrors > 0 || failedJobs > 0 ? 'warning' : 'accent'}
                />
            </div>

            {/* Tier 2: Apex Shadcn 8/4 Charts Split */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-8"
                    title="Receita & Volume (30 dias)"
                    subtitle="Apenas pagamentos reais confirmados em USD"
                    icon={<TrendingUp className="h-4 w-4" />}
                    actions={
                        <div className="inline-flex rounded-lg border border-line/80 bg-surface-2/70 p-0.5 text-[11px]">
                            <button
                                type="button"
                                onClick={() => setChartMode('revenue')}
                                className={cn(
                                    'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                                    chartMode === 'revenue'
                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                        : 'text-fg-muted hover:text-fg',
                                )}
                            >
                                Receita USD
                            </button>
                            <button
                                type="button"
                                onClick={() => setChartMode('volume')}
                                className={cn(
                                    'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                                    chartMode === 'volume'
                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                        : 'text-fg-muted hover:text-fg',
                                )}
                            >
                                Volume
                            </button>
                        </div>
                    }
                >
                    <div className="h-64">
                        {chartMode === 'revenue' ? (
                            <Line
                                options={createApexChartOptions<'line'>(ct, { currencyPrefix: '$' })}
                                data={revenueAreaData}
                            />
                        ) : (
                            <Bar
                                options={createApexChartOptions<'bar'>(ct, { showLegend: true })}
                                data={volumeBarData}
                            />
                        )}
                    </div>
                </AdminSectionCard>

                <AdminSectionCard
                    className="lg:col-span-4"
                    title="Mix de Receita"
                    subtitle="Distribuição no período"
                    icon={<PieChart className="h-4 w-4" />}
                    actions={
                        <div className="inline-flex rounded-lg border border-line/80 bg-surface-2/70 p-0.5 text-[11px]">
                            <button
                                type="button"
                                onClick={() => setMixMode('tier')}
                                className={cn(
                                    'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                                    mixMode === 'tier'
                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                        : 'text-fg-muted hover:text-fg',
                                )}
                            >
                                Planos
                            </button>
                            <button
                                type="button"
                                onClick={() => setMixMode('gateway')}
                                className={cn(
                                    'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                                    mixMode === 'gateway'
                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                        : 'text-fg-muted hover:text-fg',
                                )}
                            >
                                Gateways
                            </button>
                        </div>
                    }
                >
                    <div className="h-40">
                        <Doughnut
                            options={createApexDoughnutOptions(ct, { showLegend: false, cutout: '72%' })}
                            data={mixDoughnutData}
                        />
                    </div>
                    <div className="mt-4 space-y-2.5 border-t border-line/60 pt-3">
                        {activeMixRows.length === 0 ? (
                            <p className="text-xs text-fg-muted text-center py-2">
                                Sem receita registada no período.
                            </p>
                        ) : (
                            activeMixRows.slice(0, 4).map((row) => (
                                <AdminProgressRow
                                    key={row.label}
                                    label={row.label}
                                    sublabel={`(${row.count})`}
                                    value={formatUsd(row.valueUsd)}
                                    percent={row.sharePct}
                                    tone="accent"
                                />
                            ))
                        )}
                    </div>
                </AdminSectionCard>
            </div>

            {/* Tier 3: Acquisition Channels Table + Operational Queue */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-7"
                    title="Canais de Aquisição"
                    subtitle="Conversão paga e receita por origem"
                    icon={<Sparkles className="h-4 w-4" />}
                    noPadding
                    actions={
                        <Link
                            to="/admin/analytics"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-accent-fg hover:underline"
                        >
                            Marketing
                            <ArrowRight className="h-3 w-3" />
                        </Link>
                    }
                >
                    {topChannels.length === 0 ? (
                        <p className="p-5 text-xs text-fg-muted">
                            Sem dados de atribuição registados.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-line/60 bg-surface-2/40 text-[10.5px] font-semibold uppercase tracking-wider text-fg-subtle">
                                        <th className="px-4 py-2.5">Canal</th>
                                        <th className="px-4 py-2.5 text-right">Leads</th>
                                        <th className="px-4 py-2.5 text-right">Pagos</th>
                                        <th className="px-4 py-2.5 text-right">Conv.</th>
                                        <th className="px-4 py-2.5 text-right">Receita</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line/50 text-xs">
                                    {topChannels.map((ch) => {
                                        const barPct = Math.round(
                                            (Number(ch.revenue || 0) / maxChannelRev) * 100,
                                        );
                                        return (
                                            <tr key={ch.channelKey} className="hover:bg-surface-2/30 transition-colors">
                                                <td className="px-4 py-2.5 font-medium text-fg">
                                                    <div>{ch.channelLabel}</div>
                                                    <div className="mt-1 h-1 w-24 rounded-full bg-surface-2 overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full bg-emerald-500/70"
                                                            style={{ width: `${barPct}%` }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-fg-muted">
                                                    {ch.users}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-fg">
                                                    {ch.converted}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-fg-muted">
                                                    {ch.conversionRatePct}%
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-fg">
                                                    {formatUsd(ch.revenue)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </AdminSectionCard>

                <AdminSectionCard
                    className="lg:col-span-5"
                    title="Fila Operacional"
                    subtitle="Pendências que exigem ação"
                    icon={<Shield className="h-4 w-4" />}
                >
                    <div className="space-y-2">
                        {priorityActions.map((act) => (
                            <Link
                                key={act.label}
                                to={act.to}
                                className="flex items-center justify-between gap-3 rounded-lg border border-line/70 bg-surface-2/25 px-3.5 py-2.5 hover:border-line-strong hover:bg-surface-2/60 transition-colors"
                            >
                                <div className="min-w-0">
                                    <div className="text-xs font-semibold text-fg truncate">
                                        {act.label}
                                    </div>
                                    <div className="text-[11px] text-fg-subtle truncate">{act.hint}</div>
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
