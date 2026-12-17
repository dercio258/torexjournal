import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowRight,
    DollarSign,
    RefreshCw,
    TrendingDown,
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
import { formatShortDate, formatUsd } from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';
import {
    AdminBadge,
    AdminBanner,
    AdminDonutCenter,
    AdminPageHeader,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
    AdminTargetBar,
} from './components/AdminPrimitives';
import {
    APEX_CHART_COLORS,
    APEX_SERIES_PALETTE,
    createApexChartOptions,
    createApexDoughnutOptions,
} from './components/adminChartConfig';
import { useAdminChartTheme } from './components/adminTheme';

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

interface RecentUserRow {
    id: string;
    name?: string | null;
    email: string;
    createdAt: string | null;
    plan?: {
        planStatus?: string;
        planTier?: string | null;
        statusLabel?: string;
    };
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
    } | null;
}

function getInitials(name?: string | null, email?: string) {
    const src = (name || '').trim() || (email || 'US').split('@')[0];
    const parts = src.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
}

function resolvePlanBadge(plan?: RecentUserRow['plan']): {
    label: string;
    tone: 'success' | 'warning' | 'info' | 'neutral';
} {
    const tier = String(plan?.planTier || '').toUpperCase();
    const st = String(plan?.planStatus || '').toUpperCase();
    if (st === 'ACTIVE') {
        if (tier === 'PREMIUM' || tier === 'PRO') return { label: tier, tone: 'success' };
        if (tier === 'BASIC') return { label: 'BASIC', tone: 'warning' };
        return { label: tier || 'ATIVO', tone: 'info' };
    }
    if (st === 'TRIAL') return { label: 'Trial', tone: 'info' };
    if (st === 'EXPIRED') return { label: 'Expirado', tone: 'neutral' };
    return { label: tier || 'Free', tone: 'neutral' };
}

export const AdminDashboard = () => {
    const ct = useAdminChartTheme();
    const [overview, setOverview] = useState<OverviewPayload | null>(null);
    const [financeOverview, setFinanceOverview] = useState<any>(null);
    const [recentUsers, setRecentUsers] = useState<RecentUserRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [chartMode, setChartMode] = useState<'revenue' | 'volume'>('revenue');

    const fetchOverview = useCallback(async (silent = false) => {
        if (!silent) setRefreshing(true);
        try {
            const [sysRes, finRes, usrRes] = await Promise.all([
                api.get('/admin/system-overview'),
                api
                    .get('/admin/finance/overview', { params: { range: 'last_30d' } })
                    .catch(() => ({ data: null })),
                api
                    .get('/admin/users', {
                        params: { page: 1, limit: 6, sortBy: 'createdAt', sortDir: 'desc' },
                    })
                    .catch(() => ({ data: null })),
            ]);
            setOverview(sysRes.data);
            setFinanceOverview(finRes.data || null);
            const items = Array.isArray(usrRes.data)
                ? usrRes.data
                : Array.isArray(usrRes.data?.items)
                  ? usrRes.data.items
                  : [];
            setRecentUsers(items.slice(0, 6));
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

    const revenueSparkline = useMemo(() => {
        if (dailySeries.length === 0) return [0, 0];
        return dailySeries.slice(-14).map((d) => Number(d.revenueUsd || 0));
    }, [dailySeries]);

    const volumeSparkline = useMemo(() => {
        if (dailySeries.length === 0) return [0, 0];
        return dailySeries
            .slice(-14)
            .map(
                (d) =>
                    Number(d.newSubscriptions || 0) +
                    Number(d.renewals || 0) +
                    Number(d.upgrades || 0),
            );
    }, [dailySeries]);

    const revenueAreaData = useMemo(
        () => ({
            labels: chartLabels,
            datasets: [
                {
                    label: 'Receita USD',
                    data:
                        dailySeries.length > 0
                            ? dailySeries.map((d) => Number(d.revenueUsd || 0))
                            : [0],
                    borderColor: APEX_CHART_COLORS.forest,
                    backgroundColor: (ctx: any) => {
                        const chart = ctx.chart;
                        const { ctx: c, chartArea } = chart;
                        if (!chartArea) return 'rgba(13, 138, 63, 0.12)';
                        const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
                        g.addColorStop(0, 'rgba(13, 138, 63, 0.22)');
                        g.addColorStop(1, 'rgba(13, 138, 63, 0.0)');
                        return g;
                    },
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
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
                    data:
                        dailySeries.length > 0
                            ? dailySeries.map((d) => Number(d.newSubscriptions || 0))
                            : [0],
                    backgroundColor: APEX_CHART_COLORS.forest,
                    borderRadius: 4,
                },
                {
                    label: 'Renovações',
                    data:
                        dailySeries.length > 0
                            ? dailySeries.map((d) => Number(d.renewals || 0))
                            : [0],
                    backgroundColor: APEX_CHART_COLORS.royalBlue,
                    borderRadius: 4,
                },
                {
                    label: 'Upgrades',
                    data:
                        dailySeries.length > 0
                            ? dailySeries.map((d) => Number(d.upgrades || 0))
                            : [0],
                    backgroundColor: APEX_CHART_COLORS.purple,
                    borderRadius: 4,
                },
            ],
        }),
        [chartLabels, dailySeries],
    );

    const planDistribution = useMemo(() => {
        const finK = financeOverview?.kpis || overview?.financeOverview?.kpis;
        const tiers: Array<any> = financeOverview?.revenueByTier || [];
        const freeAndTrial =
            Number(finK?.activeFreeTierSubscribers ?? 0) +
            Number(finK?.activeTrialSubscribers ?? 0);

        const rows: Array<{ label: string; count: number; color: string }> = [
            ...(freeAndTrial > 0
                ? [{ label: 'Free & Trial', count: freeAndTrial, color: APEX_CHART_COLORS.amber }]
                : []),
            ...tiers.map((t, idx) => ({
                label: String(t.tier || 'BASIC'),
                count: Number(t.activeCount || 0),
                color: APEX_SERIES_PALETTE[idx % APEX_SERIES_PALETTE.length],
            })),
        ];

        const totalActive = rows.reduce((s, r) => s + r.count, 0);
        return { rows, totalActive };
    }, [financeOverview, overview]);

    const plansDoughnutData = useMemo(
        () => ({
            labels:
                planDistribution.rows.length > 0
                    ? planDistribution.rows.map((r) => r.label)
                    : ['Sem dados'],
            datasets: [
                {
                    data:
                        planDistribution.rows.length > 0 && planDistribution.totalActive > 0
                            ? planDistribution.rows.map((r) => Math.max(0, r.count))
                            : [1],
                    backgroundColor:
                        planDistribution.rows.length > 0
                            ? planDistribution.rows.map((r) => r.color)
                            : [APEX_CHART_COLORS.slate],
                    borderWidth: 2,
                    borderColor: ct.background,
                },
            ],
        }),
        [planDistribution, ct.background],
    );

    const gatewayRows: Array<{ label: string; revenueUsd: number; count: number }> = useMemo(() => {
        const list = financeOverview?.revenueByGateway || [];
        return list.map((g: any) => ({
            label: String(g.label || g.gateway || 'Gateway'),
            revenueUsd: Number(g.revenueUsd || 0),
            count: Number(g.count || 0),
        }));
    }, [financeOverview]);

    const gatewayBarData = useMemo(
        () => ({
            labels: gatewayRows.length > 0 ? gatewayRows.map((g) => g.label) : ['Sem dados'],
            datasets: [
                {
                    label: 'Receita USD',
                    data: gatewayRows.length > 0 ? gatewayRows.map((g) => g.revenueUsd) : [0],
                    backgroundColor: APEX_CHART_COLORS.royalBlue,
                    borderRadius: 6,
                    barThickness: 18,
                },
            ],
        }),
        [gatewayRows],
    );

    if (loading) {
        return <AdminSkeletonGrid cards={4} />;
    }

    const finKpis = financeOverview?.kpis || overview?.financeOverview?.kpis;
    const intel = overview?.intelligence?.summary;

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
    const approvalRate = Number(finKpis?.paymentSuccessRatePct ?? 0);
    const churnRate = Number(finKpis?.financialChurnRatePct ?? 0);
    const conversionRate = Number(intel?.overallConversionRatePct ?? 0);
    const monthlyGoalUsd = Number(financeOverview?.settings?.monthlyGoalUsd || 0) || 1000;
    const succeededUsd = Number(finKpis?.succeededPaymentsUsd ?? 0);

    const topChannels = (overview?.intelligence?.originPerformance || []).slice(0, 6);

    return (
        <div className="space-y-6">
            <AdminPageHeader
                title="SaaS"
                subtitle="Monitore receita recorrente, subscrições e performance de aquisição."
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void fetchOverview()}
                        isLoading={refreshing}
                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                        Atualizar
                    </Button>
                }
            />

            {error && (
                <AdminBanner tone="danger" message={error} onDismiss={() => setError(null)} />
            )}

            {/* Row 1: 4 Flush-Bottom Sparkline KPI Cards */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard
                    label="MRR"
                    value={formatUsd(mrrUsd)}
                    delta={{ value: `ARR ${formatUsd(arrUsd)}`, neutral: true }}
                    sparkline={revenueSparkline}
                    hint={`${activePaid} pagos · ${activeFreeTier} free`}
                    icon={<DollarSign className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Usuários Ativos"
                    value={totalUsers.toLocaleString('pt-PT')}
                    delta={{
                        value: `+${intel?.newUsers7d ?? 0} (7d)`,
                        positive: (intel?.newUsers7d ?? 0) > 0,
                    }}
                    sparkline={volumeSparkline}
                    hint={`${activeTrials} em trial`}
                    icon={<Users className="h-4 w-4" />}
                    tone="cyan"
                />
                <AdminStatCard
                    label="Churn Rate"
                    value={`${churnRate}%`}
                    delta={{ value: `${approvalRate}% aprov.`, positive: churnRate <= 5 }}
                    sparkline={revenueSparkline}
                    icon={<TrendingDown className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Conversão Paga"
                    value={`${conversionRate}%`}
                    delta={{ value: formatUsd(succeededUsd), positive: succeededUsd > 0 }}
                    sparkline={volumeSparkline}
                    icon={<TrendingUp className="h-4 w-4" />}
                    tone="warning"
                />
            </div>

            {/* Row 2 (8/4): Revenue Growth Area + Subscription Plans Donut */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-8"
                    title="Crescimento de Receita"
                    subtitle="Receita recorrente e volume confirmado (30d)"
                    actions={
                        <div className="inline-flex rounded-lg border border-line/15 bg-surface-2/80 p-0.5 text-[11px]">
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
                                MRR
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
                    <div className="h-72 pt-2">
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
                    title="Planos & Subscrições"
                    subtitle="Usuários por plano"
                >
                    <AdminDonutCenter
                        value={planDistribution.totalActive.toLocaleString('pt-PT')}
                        label="Ativos"
                        heightClass="h-48"
                    >
                        <Doughnut
                            options={createApexDoughnutOptions(ct, {
                                showLegend: false,
                                cutout: '68%',
                            })}
                            data={plansDoughnutData}
                        />
                    </AdminDonutCenter>
                    <div className="mt-4 space-y-2.5 border-t border-line/10 pt-3.5">
                        {planDistribution.rows.length === 0 ? (
                            <p className="text-xs text-fg-muted text-center py-2">
                                Sem subscrições ativas.
                            </p>
                        ) : (
                            planDistribution.rows.map((row) => (
                                <div
                                    key={row.label}
                                    className="flex items-center justify-between text-[13px]"
                                >
                                    <span className="flex items-center gap-2 text-fg-muted">
                                        <span
                                            className="h-2.5 w-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: row.color }}
                                        />
                                        <span className="font-medium text-fg">{row.label}</span>
                                    </span>
                                    <span className="font-semibold text-fg tabular-nums">
                                        {row.count.toLocaleString('pt-PT')}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </AdminSectionCard>
            </div>

            {/* Row 3 (7/5): Marketing Channels Table + Horizontal Gateway Bar */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-7"
                    title="Canais de Marketing"
                    subtitle="Performance de aquisição por canal"
                    noPadding
                    actions={
                        <Link
                            to="/admin/marketing"
                            className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg transition-colors"
                        >
                            Ver todos
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    }
                >
                    {topChannels.length === 0 ? (
                        <p className="px-6 py-8 text-xs text-fg-muted">
                            Sem dados de atribuição registados.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                        <th className="px-6 py-3">Canal</th>
                                        <th className="px-4 py-3 text-right">Leads</th>
                                        <th className="px-4 py-3 text-right">Pagos</th>
                                        <th className="px-4 py-3 text-right">Conv.</th>
                                        <th className="px-6 py-3 text-right">Receita</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line/10 text-[13px]">
                                    {topChannels.map((ch) => (
                                        <tr
                                            key={ch.channelKey}
                                            className="hover:bg-surface-2/50 transition-colors"
                                        >
                                            <td className="px-6 py-3.5 font-medium text-fg">
                                                {ch.channelLabel}
                                            </td>
                                            <td className="px-4 py-3.5 text-right tabular-nums text-fg-muted">
                                                {ch.users}
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-fg">
                                                {ch.converted}
                                            </td>
                                            <td className="px-4 py-3.5 text-right tabular-nums text-fg-muted">
                                                {ch.conversionRatePct}%
                                            </td>
                                            <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-fg">
                                                {ch.revenue > 0 ? formatUsd(ch.revenue) : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </AdminSectionCard>

                <AdminSectionCard
                    className="lg:col-span-5"
                    title="Receita por Gateway"
                    subtitle="Entradas confirmadas últimos 30 dias"
                >
                    <div className="h-64 pt-1">
                        <Bar
                            options={createApexChartOptions<'bar'>(ct, {
                                horizontal: true,
                                currencyPrefix: '$',
                            })}
                            data={gatewayBarData}
                        />
                    </div>
                </AdminSectionCard>
            </div>

            {/* Row 4 (7/5): Recent Signups + Growth Targets */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-7"
                    title="Registos Recentes"
                    subtitle="Últimas inscrições na plataforma"
                    noPadding
                    actions={
                        <Link
                            to="/admin/users"
                            className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg transition-colors"
                        >
                            Ver todos
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    }
                >
                    {recentUsers.length === 0 ? (
                        <p className="px-6 py-8 text-xs text-fg-muted">
                            Nenhum utilizador registado recentemente.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                        <th className="px-6 py-3">Usuário</th>
                                        <th className="px-4 py-3">E-mail</th>
                                        <th className="px-4 py-3 text-right">Plano</th>
                                        <th className="px-6 py-3 text-right">Registo</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line/10 text-[13px]">
                                    {recentUsers.map((u) => {
                                        const badge = resolvePlanBadge(u.plan);
                                        return (
                                            <tr
                                                key={u.id}
                                                className="hover:bg-surface-2/50 transition-colors"
                                            >
                                                <td className="px-6 py-3">
                                                    <Link
                                                        to={`/admin/users?inspect=${u.id}`}
                                                        className="flex items-center gap-2.5 min-w-0 hover:text-emerald-600"
                                                    >
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[10px] font-bold text-fg-muted">
                                                            {getInitials(u.name, u.email)}
                                                        </span>
                                                        <span className="font-medium text-fg truncate max-w-[150px]">
                                                            {u.name || u.email.split('@')[0]}
                                                        </span>
                                                    </Link>
                                                </td>
                                                <td className="px-4 py-3 text-xs text-fg-muted truncate max-w-[180px]">
                                                    {u.email}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <AdminBadge tone={badge.tone}>
                                                        {badge.label}
                                                    </AdminBadge>
                                                </td>
                                                <td className="px-6 py-3 text-right text-xs text-fg-subtle tabular-nums whitespace-nowrap">
                                                    {u.createdAt ? formatShortDate(u.createdAt) : '—'}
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
                    title="Metas de Crescimento"
                    subtitle="Progresso rumo aos objetivos do trimestre"
                >
                    <div className="space-y-5 pt-1">
                        <AdminTargetBar
                            label="Meta de MRR"
                            currentLabel={formatUsd(mrrUsd)}
                            targetLabel={formatUsd(monthlyGoalUsd)}
                            percent={(mrrUsd / Math.max(1, monthlyGoalUsd)) * 100}
                            tone="accent"
                        />
                        <AdminTargetBar
                            label="Taxa de Aprovação Gateways"
                            currentLabel={`${approvalRate}%`}
                            targetLabel="85%"
                            percent={(approvalRate / 85) * 100}
                            tone="cyan"
                        />
                        <AdminTargetBar
                            label="Conversão Trial → Pago"
                            currentLabel={`${conversionRate}%`}
                            targetLabel="20%"
                            percent={(conversionRate / 20) * 100}
                            tone="warning"
                        />
                    </div>
                </AdminSectionCard>
            </div>
        </div>
    );
};
