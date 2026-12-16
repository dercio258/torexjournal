import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    Calendar,
    CheckCircle2,
    CreditCard,
    DollarSign,
    Globe,
    ListFilter,
    Lock,
    PieChart,
    RefreshCw,
    Settings,
    TrendingUp,
    Wallet,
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
    Title,
    Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useChartTheme } from '../../hooks/useChartTheme';
import {
    AdminBanner,
    AdminPageHeader,
    AdminProgressRow,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
    AdminTabBar,
} from './components/AdminPrimitives';
import {
    APEX_CHART_COLORS,
    createApexChartOptions,
    createApexDoughnutOptions,
} from './components/adminChartConfig';
import { getAdminSession } from '../../lib/adminAuth';
import { TransactionsLedger } from './finance/TransactionsLedger';
import { EarningsCalendar } from './finance/EarningsCalendar';
import { ImmutableLedgerView } from './finance/ImmutableLedgerView';
import { formatLocalFromUsd, formatUsd } from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler,
);

type FinanceTab = 'overview' | 'transactions' | 'ledger' | 'calendar';
type DateRange = 'this_month' | 'last_30d' | 'last_90d' | 'this_year' | 'all_time';

export const AdminFinance = () => {
    const ct = useChartTheme();
    const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
    const [range, setRange] = useState<DateRange>('this_month');
    const [chartView, setChartView] = useState<'revenue' | 'volume'>('revenue');
    const [overview, setOverview] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info';
        message: string;
    } | null>(null);

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [openingCashInput, setOpeningCashInput] = useState('0');
    const [monthlyGoalInput, setMonthlyGoalInput] = useState('0');
    const [gatewayFeeInput, setGatewayFeeInput] = useState('3.5');
    const [savingSettings, setSavingSettings] = useState(false);
    const [sanitizingTrials, setSanitizingTrials] = useState(false);

    const fetchOverview = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data } = await api.get('/admin/finance/overview', {
                params: { range },
            });
            setOverview(data);
            setOpeningCashInput(String(data?.settings?.openingCashBalanceUsd ?? 0));
            setMonthlyGoalInput(String(data?.settings?.monthlyGoalUsd ?? 0));
            setGatewayFeeInput(String(data?.settings?.gatewayFeePercent ?? 3.5));
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Falha ao carregar métricas financeiras.',
            });
        } finally {
            setIsLoading(false);
        }
    }, [range]);

    useEffect(() => {
        fetchOverview();
    }, [fetchOverview]);

    const handleSaveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingSettings(true);
        try {
            await api.patch('/admin/finance/settings', {
                monthKey: overview?.settings?.monthKey,
                openingCashBalanceUsd: Number(openingCashInput || 0),
                monthlyGoalUsd: Number(monthlyGoalInput || 0),
                gatewayFeePercent: Number(gatewayFeeInput || 3.5),
            });
            setIsSettingsOpen(false);
            setBanner({
                tone: 'success',
                message: 'Configurações financeiras atualizadas.',
            });
            await fetchOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao salvar configurações.',
            });
        } finally {
            setSavingSettings(false);
        }
    };

    const handleSanitizeTrials = async () => {
        setSanitizingTrials(true);
        try {
            const { data } = await api.post('/admin/finance/sanitize-trials');
            setBanner({
                tone: 'success',
                message: `Normalização concluída: ${data.normalizedTrialCount ?? 0} trial(s), ${data.normalizedFreeTierCount ?? 0} free tier(s) · ${data.backfilledLedgerCount ?? 0} selados no ledger · MRR real: ${formatUsd(data.cleanMrrUsd ?? 0)}.`,
            });
            await fetchOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao executar normalização financeira.',
            });
        } finally {
            setSanitizingTrials(false);
        }
    };

    const kpis = overview?.kpis;
    const rates: Record<string, number> = overview?.exchangeRates || {
        USD: 1,
        MZN: 74,
        BRL: 5.8,
        ZAR: 18.2,
        EUR: 0.92,
    };

    const dailySeries: Array<any> = overview?.dailySeries || [];
    const chartLabels =
        dailySeries.length > 0
            ? dailySeries.map((d) => {
                  const p = String(d.date).split('-');
                  return `${p[2]}/${p[1]}`;
              })
            : ['Sem dados'];

    const revenueChartData = {
        labels: chartLabels,
        datasets: [
            {
                label: 'Receita USD',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.revenueUsd) : [0],
                borderColor: APEX_CHART_COLORS.emerald,
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                borderWidth: 2,
                pointRadius: 2.5,
                tension: 0.35,
                fill: true,
            },
        ],
    };

    const txVolumeChartData = {
        labels: chartLabels,
        datasets: [
            {
                label: 'Novas',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.newSubscriptions) : [0],
                backgroundColor: APEX_CHART_COLORS.emerald,
                borderRadius: 4,
            },
            {
                label: 'Renovações',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.renewals) : [0],
                backgroundColor: APEX_CHART_COLORS.amber,
                borderRadius: 4,
            },
            {
                label: 'Upgrades',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.upgrades) : [0],
                backgroundColor: APEX_CHART_COLORS.blue,
                borderRadius: 4,
            },
        ],
    };

    const statuses = overview?.statuses || {
        succeeded: 0,
        pending: 0,
        failed: 0,
        overdueInvoices: 0,
    };
    const statusDoughnutData = {
        labels: ['Sucedidos', 'Pendentes', 'Falhados', 'Faturas CRM'],
        datasets: [
            {
                data: [
                    statuses.succeeded || 0,
                    statuses.pending || 0,
                    statuses.failed || 0,
                    statuses.overdueInvoices || 0,
                ],
                backgroundColor: [
                    APEX_CHART_COLORS.emerald,
                    APEX_CHART_COLORS.amber,
                    APEX_CHART_COLORS.rose,
                    APEX_CHART_COLORS.violet,
                ],
                borderWidth: 2,
                borderColor: ct.background,
            },
        ],
    };

    const methodRows: Array<any> = overview?.revenueByMethod || [];
    const gatewayRows: Array<any> = overview?.revenueByGateway || [];
    const tierRows: Array<any> = overview?.revenueByTier || [];
    const totalTierRev = tierRows.reduce((s, t) => s + Number(t.revenueUsd || 0), 0);

    return (
        <div className="space-y-5 pb-10">
            <AdminPageHeader
                badge="Financeiro"
                title="Financeiro (CFO)"
                subtitle="MRR, tesouraria, burn rate, churn, gateways e ledger imutável."
                icon={<DollarSign className="h-4 w-4" />}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {!getAdminSession()?.isAuditor && (
                            <Button
                                variant="outline"
                                size="sm"
                                isLoading={sanitizingTrials}
                                onClick={() => void handleSanitizeTrials()}
                                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            >
                                Normalizar ($0)
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsSettingsOpen(true)}
                            icon={<Settings className="h-3.5 w-3.5" />}
                        >
                            Caixa &amp; Taxas
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={fetchOverview}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </div>
                }
            />

            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            {/* Navigation Tabs + FX Pill */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <AdminTabBar
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    tabs={[
                        { id: 'overview', label: 'Painel CFO', icon: <Activity className="h-3.5 w-3.5" /> },
                        { id: 'transactions', label: 'Transações', icon: <ListFilter className="h-3.5 w-3.5" /> },
                        { id: 'ledger', label: 'Ledger Imutável', icon: <Lock className="h-3.5 w-3.5" /> },
                        { id: 'calendar', label: 'Calendário', icon: <Calendar className="h-3.5 w-3.5" /> },
                    ]}
                />

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {activeTab === 'overview' && (
                        <div className="inline-flex rounded-lg border border-line/80 bg-surface-2/70 p-0.5">
                            {(
                                [
                                    ['this_month', 'Mês'],
                                    ['last_30d', '30d'],
                                    ['last_90d', '90d'],
                                    ['this_year', 'Ano'],
                                    ['all_time', 'Tudo'],
                                ] as Array<[DateRange, string]>
                            ).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setRange(key)}
                                    className={cn(
                                        'px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer',
                                        range === key
                                            ? 'bg-surface text-fg font-semibold shadow-xs'
                                            : 'text-fg-muted hover:text-fg',
                                    )}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}

                    <Link
                        to="/admin/plans"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line/80 bg-surface px-2.5 py-1.5 font-mono text-fg-muted hover:border-line-strong hover:text-fg transition-colors"
                    >
                        <span>
                            1 USD = <strong className="text-fg">{rates.MZN} MZN</strong> · {rates.BRL} BRL · {rates.EUR} EUR
                        </span>
                        <ArrowRight className="h-3 w-3 text-accent-fg" />
                    </Link>
                </div>
            </div>

            {activeTab === 'overview' && (
                <>
                    {isLoading || !kpis ? (
                        <AdminSkeletonGrid cards={4} />
                    ) : (
                        <>
                            {/* 4 Concentrated Executive CFO KPI Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                                <AdminStatCard
                                    label="MRR Pago (USD)"
                                    value={formatUsd(kpis.mrrUsd)}
                                    delta={{ value: `ARR ${formatUsd(kpis.arrUsd)}`, neutral: true }}
                                    hint={`${kpis.activePaidSubscribers} pagos · ${kpis.activeFreeTierSubscribers ?? 0} free · ${kpis.activeTrialSubscribers} trial`}
                                    icon={<TrendingUp className="h-4 w-4" />}
                                    tone="accent"
                                />
                                <AdminStatCard
                                    label="Saldo de Caixa"
                                    value={formatUsd(kpis.cashBalanceUsd)}
                                    delta={{
                                        value: kpis.isCashFlowPositive
                                            ? 'Fluxo +'
                                            : `Runway ${kpis.runwayMonths ?? 0}m`,
                                        positive: Boolean(kpis.isCashFlowPositive),
                                    }}
                                    hint={`+${formatUsd(kpis.cumulativeInflowUsd)} ent. · -${formatUsd(kpis.cumulativeOutflowUsd)} saídas`}
                                    icon={<Wallet className="h-4 w-4" />}
                                    tone={kpis.cashBalanceUsd >= 0 ? 'info' : 'danger'}
                                />
                                <AdminStatCard
                                    label="Pagamentos Sucedidos"
                                    value={formatUsd(kpis.succeededPaymentsUsd)}
                                    delta={{
                                        value: `${kpis.paymentSuccessRatePct}% aprov.`,
                                        positive: Number(kpis.paymentSuccessRatePct) >= 70,
                                    }}
                                    hint={`${kpis.succeededPaymentsCount} aprovados · Ticket ${formatUsd(kpis.avgTicketUsd)}`}
                                    icon={<CheckCircle2 className="h-4 w-4" />}
                                    tone="accent"
                                />
                                <AdminStatCard
                                    label="Inadimplência & Churn"
                                    value={formatUsd(kpis.delinquencyUsd)}
                                    delta={{
                                        value: `Churn ${kpis.financialChurnRatePct}%`,
                                        positive: Number(kpis.financialChurnRatePct) <= 5,
                                    }}
                                    hint={`${kpis.pendingPaymentsCount} pend · ${kpis.failedPaymentsCount} falh · ${kpis.overdueInvoicesCount} fat.`}
                                    icon={<AlertTriangle className="h-4 w-4" />}
                                    tone={kpis.delinquencyUsd > 0 ? 'danger' : 'default'}
                                />
                            </div>

                            {/* Compact Treasury & Runway Metrics Strip */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3 text-xs">
                                <div>
                                    <div className="text-[11px] text-fg-muted">Gross Burn / mês</div>
                                    <div className="mt-0.5 font-mono font-bold text-fg tabular-nums">
                                        {formatUsd(kpis.grossBurnRateUsd)}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-fg-muted">
                                        {kpis.isCashFlowPositive ? 'Superávit / mês' : 'Net Burn / mês'}
                                    </div>
                                    <div
                                        className={cn(
                                            'mt-0.5 font-mono font-bold tabular-nums',
                                            kpis.isCashFlowPositive ? 'text-accent-fg' : 'text-danger-fg',
                                        )}
                                    >
                                        {kpis.isCashFlowPositive
                                            ? `+${formatUsd(kpis.monthlySurplusUsd)}`
                                            : formatUsd(kpis.netBurnRateUsd)}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-fg-muted">MRR Perdido (Churn)</div>
                                    <div className="mt-0.5 font-mono font-bold text-danger-fg tabular-nums">
                                        {formatUsd(kpis.churnedMrrUsd)} ({kpis.churnedSubscribersCount})
                                    </div>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] text-fg-muted">Faturas CRM Abertas</div>
                                        <div className="mt-0.5 font-mono font-bold text-fg tabular-nums">
                                            {formatUsd(kpis.overdueInvoicesUsd)} ({kpis.overdueInvoicesCount})
                                        </div>
                                    </div>
                                    <Link
                                        to="/admin/crm"
                                        className="text-[11px] font-semibold text-accent-fg hover:underline shrink-0"
                                    >
                                        Cobrar →
                                    </Link>
                                </div>
                            </div>

                            {/* Apex 8/4 Main Chart Split */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-8"
                                    title="Fluxo Financeiro Diário (USD)"
                                    subtitle={`Equivalente MZN: ${formatLocalFromUsd(kpis.succeededPaymentsUsd, 'MZN', rates)}`}
                                    icon={<DollarSign className="h-4 w-4" />}
                                    actions={
                                        <div className="inline-flex rounded-lg border border-line/80 bg-surface-2/70 p-0.5 text-[11px]">
                                            <button
                                                type="button"
                                                onClick={() => setChartView('revenue')}
                                                className={cn(
                                                    'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                                                    chartView === 'revenue'
                                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                                        : 'text-fg-muted hover:text-fg',
                                                )}
                                            >
                                                Receita USD
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setChartView('volume')}
                                                className={cn(
                                                    'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                                                    chartView === 'volume'
                                                        ? 'bg-surface text-fg font-semibold shadow-xs'
                                                        : 'text-fg-muted hover:text-fg',
                                                )}
                                            >
                                                Volume por Tipo
                                            </button>
                                        </div>
                                    }
                                >
                                    <div className="h-64">
                                        {chartView === 'revenue' ? (
                                            <Line
                                                options={createApexChartOptions<'line'>(ct, { currencyPrefix: '$' })}
                                                data={revenueChartData}
                                            />
                                        ) : (
                                            <Bar
                                                options={createApexChartOptions<'bar'>(ct, {
                                                    showLegend: true,
                                                    stacked: true,
                                                })}
                                                data={txVolumeChartData}
                                            />
                                        )}
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-4"
                                    title="Saúde de Cobranças"
                                    subtitle="Status dos checkouts e faturas"
                                    icon={<PieChart className="h-4 w-4" />}
                                >
                                    <div className="h-44">
                                        <Doughnut
                                            options={createApexDoughnutOptions(ct, {
                                                showLegend: false,
                                                cutout: '72%',
                                            })}
                                            data={statusDoughnutData}
                                        />
                                    </div>
                                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line/60 pt-3 text-xs">
                                        <div className="flex items-center justify-between rounded-lg bg-surface-2/40 px-2.5 py-1.5">
                                            <span className="text-fg-muted">Sucedidos</span>
                                            <span className="font-mono font-bold text-accent-fg">{statuses.succeeded}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg bg-surface-2/40 px-2.5 py-1.5">
                                            <span className="text-fg-muted">Pendentes</span>
                                            <span className="font-mono font-bold text-amber-500">{statuses.pending}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg bg-surface-2/40 px-2.5 py-1.5">
                                            <span className="text-fg-muted">Falhados</span>
                                            <span className="font-mono font-bold text-danger-fg">{statuses.failed}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg bg-surface-2/40 px-2.5 py-1.5">
                                            <span className="text-fg-muted">Faturas</span>
                                            <span className="font-mono font-bold text-fg">{statuses.overdueInvoices}</span>
                                        </div>
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Unified 3-Column Distribution Row (No Duplicates) */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <AdminSectionCard
                                    title="Receita por Gateway"
                                    subtitle="Processadores liquidados"
                                    icon={<Globe className="h-4 w-4" />}
                                >
                                    {gatewayRows.length === 0 ? (
                                        <p className="text-xs text-fg-muted py-4 text-center">
                                            Sem transações liquidadas no período.
                                        </p>
                                    ) : (
                                        <div className="space-y-3">
                                            {gatewayRows.map((g) => (
                                                <AdminProgressRow
                                                    key={g.gateway}
                                                    label={g.label}
                                                    sublabel={`${g.count}x`}
                                                    value={formatUsd(g.revenueUsd)}
                                                    percent={Number(g.sharePct || 0)}
                                                    tone="accent"
                                                />
                                            ))}
                                        </div>
                                    )}
                                </AdminSectionCard>

                                <AdminSectionCard
                                    title="Receita por Método"
                                    subtitle="Canais de pagamento"
                                    icon={<CreditCard className="h-4 w-4" />}
                                >
                                    {methodRows.length === 0 ? (
                                        <p className="text-xs text-fg-muted py-4 text-center">
                                            Sem métodos registados no período.
                                        </p>
                                    ) : (
                                        <div className="space-y-3">
                                            {methodRows.map((m) => (
                                                <AdminProgressRow
                                                    key={m.method}
                                                    label={m.label}
                                                    sublabel={`${m.count}x`}
                                                    value={formatUsd(m.revenueUsd)}
                                                    percent={Number(m.sharePct || 0)}
                                                    tone="info"
                                                />
                                            ))}
                                        </div>
                                    )}
                                </AdminSectionCard>

                                <AdminSectionCard
                                    title="MRR & Receita por Plano"
                                    subtitle="Distribuição por tier"
                                    icon={<Activity className="h-4 w-4" />}
                                >
                                    {tierRows.length === 0 ? (
                                        <p className="text-xs text-fg-muted py-4 text-center">
                                            Sem planos ativos no período.
                                        </p>
                                    ) : (
                                        <div className="space-y-3">
                                            {tierRows.map((t) => {
                                                const sharePct =
                                                    totalTierRev > 0
                                                        ? (Number(t.revenueUsd || 0) / totalTierRev) * 100
                                                        : 0;
                                                return (
                                                    <AdminProgressRow
                                                        key={t.tier}
                                                        label={t.tier}
                                                        sublabel={`${t.activeCount} ativos · MRR ${formatUsd(t.mrrUsd)}`}
                                                        value={formatUsd(t.revenueUsd)}
                                                        percent={sharePct}
                                                        tone="accent"
                                                    />
                                                );
                                            })}
                                        </div>
                                    )}
                                </AdminSectionCard>
                            </div>
                        </>
                    )}
                </>
            )}

            {activeTab === 'transactions' && <TransactionsLedger />}
            {activeTab === 'ledger' && <ImmutableLedgerView />}
            {activeTab === 'calendar' && <EarningsCalendar />}

            <Modal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                title="Caixa Inicial, Taxas & Meta (USD)"
            >
                <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">
                            Saldo Inicial de Caixa (USD)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            value={openingCashInput}
                            onChange={(e) => setOpeningCashInput(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-fg"
                            required
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Meta Mensal (USD)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={monthlyGoalInput}
                                onChange={(e) => setMonthlyGoalInput(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-fg"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Taxa Média Gateway (%)
                            </label>
                            <input
                                type="number"
                                step="0.1"
                                min="0"
                                max="30"
                                value={gatewayFeeInput}
                                onChange={(e) => setGatewayFeeInput(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-fg"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsSettingsOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="brand" isLoading={savingSettings}>
                            Salvar
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
