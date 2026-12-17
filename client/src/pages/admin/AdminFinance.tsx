import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    Calendar,
    CheckCircle2,
    Landmark,
    ListFilter,
    Lock,
    Percent,
    RefreshCw,
    RotateCcw,
    Settings,
    Wallet,
} from 'lucide-react';
import {
    BarController,
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    Filler,
    Legend,
    LineController,
    LineElement,
    LinearScale,
    PointElement,
    Title,
    Tooltip,
} from 'chart.js';
import { Bar, Chart } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminProgressRow,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
    AdminTabBar,
} from './components/AdminPrimitives';
import { APEX_CHART_COLORS, createApexChartOptions } from './components/adminChartConfig';
import { useAdminChartTheme } from './components/adminTheme';
import { getAdminSession } from '../../lib/adminAuth';
import { TransactionsLedger } from './finance/TransactionsLedger';
import { EarningsCalendar } from './finance/EarningsCalendar';
import { ImmutableLedgerView } from './finance/ImmutableLedgerView';
import { formatLocalFromUsd, formatShortDate, formatUsd } from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    BarController,
    LineController,
    Title,
    Tooltip,
    Legend,
    Filler,
);

type FinanceTab = 'overview' | 'transactions' | 'ledger' | 'calendar';
type DateRange = 'this_month' | 'last_30d' | 'last_90d' | 'this_year' | 'all_time';

const TX_STATUS_BADGE: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    PAID: { label: 'Pago', tone: 'success' },
    PENDING: { label: 'Pendente', tone: 'warning' },
    FAILED: { label: 'Falhou', tone: 'danger' },
    CANCELLED: { label: 'Cancelado', tone: 'danger' },
    SCHEDULED: { label: 'Agendado', tone: 'info' },
    TRIAL: { label: 'Trial', tone: 'info' },
    FREE_TIER: { label: 'Free Tier', tone: 'neutral' },
    EXPIRED: { label: 'Expirado', tone: 'neutral' },
};

export const AdminFinance = () => {
    const ct = useAdminChartTheme();
    const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
    const [range, setRange] = useState<DateRange>('this_month');
    const [overview, setOverview] = useState<any>(null);
    const [recentTxs, setRecentTxs] = useState<any[]>([]);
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
    const [isResetModalOpen, setIsResetModalOpen] = useState(false);
    const [resettingKpis, setResettingKpis] = useState(false);
    const [restoringKpis, setRestoringKpis] = useState(false);
    const isAuditor = Boolean(getAdminSession()?.isAuditor);

    const fetchOverview = useCallback(async () => {
        setIsLoading(true);
        try {
            const [ovRes, txRes] = await Promise.all([
                api.get('/admin/finance/overview', { params: { range } }),
                api
                    .get('/admin/finance/transactions', { params: { page: 1, limit: 6 } })
                    .catch(() => ({ data: null })),
            ]);
            const data = ovRes.data;
            setOverview(data);
            setRecentTxs(Array.isArray(txRes.data?.items) ? txRes.data.items.slice(0, 6) : []);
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
        void fetchOverview();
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
                message: `Normalização concluída: ${data.normalizedTrialCount ?? 0} trial(s), ${data.normalizedFreeTierCount ?? 0} free tier(s) · MRR real: ${formatUsd(data.cleanMrrUsd ?? 0)}.`,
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

    const handleResetKpis = async () => {
        setResettingKpis(true);
        try {
            await api.post('/admin/finance/reset-kpis');
            setIsResetModalOpen(false);
            setBanner({
                tone: 'success',
                message:
                    'KPIs financeiros zerados com sucesso. Todas as transações e o Ledger Imutável foram preservados.',
            });
            await fetchOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao zerar KPIs financeiros.',
            });
        } finally {
            setResettingKpis(false);
        }
    };

    const handleRestoreKpis = async () => {
        setRestoringKpis(true);
        try {
            await api.post('/admin/finance/restore-kpis');
            setBanner({
                tone: 'info',
                message: 'Histórico completo de KPIs restaurado.',
            });
            await fetchOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao restaurar histórico de KPIs.',
            });
        } finally {
            setRestoringKpis(false);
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
    const statuses = overview?.statuses || {
        succeeded: 0,
        pending: 0,
        failed: 0,
        overdueInvoices: 0,
    };
    const gatewayRows: Array<any> = overview?.revenueByGateway || [];

    const totalChargeCount =
        Number(statuses.succeeded || 0) +
        Number(statuses.pending || 0) +
        Number(statuses.failed || 0) +
        Number(statuses.overdueInvoices || 0);

    const inflow = Number(kpis?.cumulativeInflowUsd ?? 0);
    const outflow = Number(kpis?.cumulativeOutflowUsd ?? 0);
    const opening = Number(overview?.settings?.openingCashBalanceUsd ?? 0);
    const closing = Number(kpis?.cashBalanceUsd ?? Math.max(0, opening + inflow - outflow));
    const netMarginPct =
        inflow > 0 ? Number((((inflow - outflow) / inflow) * 100).toFixed(1)) : 0;

    // Left 50%: True Waterfall Cash Flow Bar Chart
    const waterfallData = useMemo(() => {
        const feePct = Number(overview?.settings?.gatewayFeePercent ?? 3.5) / 100;
        const feesEst = Math.min(outflow, Number((inflow * feePct).toFixed(2)));

        const afterInflow = opening + inflow;
        const afterFees = Math.max(0, afterInflow - feesEst);
        const finalClosing = closing;

        return {
            labels: ['Inicial', 'Subscrições', 'Taxas', 'Saídas / Burn', 'Caixa Atual'],
            datasets: [
                {
                    label: 'Fluxo (USD)',
                    data: [
                        [0, opening],
                        [opening, afterInflow],
                        [afterFees, afterInflow],
                        [Math.min(afterFees, finalClosing), afterFees],
                        [0, Math.max(0, finalClosing)],
                    ] as [number, number][],
                    backgroundColor: [
                        APEX_CHART_COLORS.forest,
                        APEX_CHART_COLORS.forest,
                        APEX_CHART_COLORS.crimson,
                        APEX_CHART_COLORS.crimson,
                        APEX_CHART_COLORS.forest,
                    ],
                    borderRadius: 6,
                    barPercentage: 0.56,
                },
            ],
        };
    }, [opening, inflow, outflow, closing, overview?.settings?.gatewayFeePercent]);

    // Right 50%: Profit & Loss Dual-Axis Combo Chart (Bars + Net Margin Line)
    const pnlComboData = useMemo(() => {
        const recentDays = dailySeries.slice(-10);
        const labels =
            recentDays.length > 0
                ? recentDays.map((d) => {
                      const p = String(d.date).split('-');
                      return p.length === 3 ? `${p[2]}/${p[1]}` : String(d.date);
                  })
                : ['Sem dados'];

        const feeRate = Number(overview?.settings?.gatewayFeePercent ?? 3.5) / 100;
        const dailyBurnEst =
            Number(kpis?.grossBurnRateUsd ?? 0) > 0
                ? Number(kpis.grossBurnRateUsd) / 30
                : 0;

        const revVals = recentDays.map((d) => Number(d.revenueUsd || 0));
        const costVals = recentDays.map((d) =>
            Number((Number(d.revenueUsd || 0) * feeRate + dailyBurnEst).toFixed(2)),
        );
        const marginVals = revVals.map((r, i) => {
            if (r <= 0) return 0;
            return Number((((r - costVals[i]) / r) * 100).toFixed(1));
        });

        return {
            labels,
            datasets: [
                {
                    type: 'bar' as const,
                    label: 'Receita',
                    data: recentDays.length > 0 ? revVals : [0],
                    backgroundColor: APEX_CHART_COLORS.forest,
                    borderRadius: 5,
                    barPercentage: 0.65,
                    yAxisID: 'y',
                },
                {
                    type: 'bar' as const,
                    label: 'Custos & Taxas',
                    data: recentDays.length > 0 ? costVals : [0],
                    backgroundColor: APEX_CHART_COLORS.royalBlue,
                    borderRadius: 5,
                    barPercentage: 0.65,
                    yAxisID: 'y',
                },
                {
                    type: 'line' as const,
                    label: 'Margem %',
                    data: recentDays.length > 0 ? marginVals : [0],
                    borderColor: APEX_CHART_COLORS.purple,
                    backgroundColor: APEX_CHART_COLORS.purple,
                    borderWidth: 2,
                    pointRadius: 3.5,
                    pointBackgroundColor: ct.background,
                    pointBorderColor: APEX_CHART_COLORS.purple,
                    pointBorderWidth: 2,
                    tension: 0.35,
                    yAxisID: 'y1',
                },
            ],
        };
    }, [dailySeries, kpis?.grossBurnRateUsd, overview?.settings?.gatewayFeePercent, ct.background]);

    return (
        <div className="space-y-6 pb-10">
            <AdminPageHeader
                breadcrumb={['Dashboard', 'Financeiro']}
                title="Financeiro"
                subtitle="Posição de caixa, rentabilidade e recebíveis."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {!isAuditor && (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    isLoading={sanitizingTrials}
                                    onClick={() => void handleSanitizeTrials()}
                                    icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                >
                                    Normalizar ($0)
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsResetModalOpen(true)}
                                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                                >
                                    Zerar KPIs
                                </Button>
                            </>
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
                            onClick={() => void fetchOverview()}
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

            {overview?.settings?.kpiResetAt && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2 text-fg">
                        <RotateCcw className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>
                            KPIs contabilizados desde{' '}
                            <strong className="font-mono">
                                {formatShortDate(overview.settings.kpiResetAt)}
                            </strong>{' '}
                            · Transações históricas preservadas.
                        </span>
                    </div>
                    {!isAuditor && (
                        <Button
                            variant="outline"
                            size="sm"
                            isLoading={restoringKpis}
                            onClick={() => void handleRestoreKpis()}
                        >
                            Restaurar Histórico
                        </Button>
                    )}
                </div>
            )}

            {/* Navigation Tabs + Period + FX */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <AdminTabBar
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    tabs={[
                        {
                            id: 'overview',
                            label: 'Visão Geral',
                            icon: <Activity className="h-3.5 w-3.5" />,
                        },
                        {
                            id: 'transactions',
                            label: 'Transações',
                            icon: <ListFilter className="h-3.5 w-3.5" />,
                        },
                        {
                            id: 'ledger',
                            label: 'Ledger Imutável',
                            icon: <Lock className="h-3.5 w-3.5" />,
                        },
                        {
                            id: 'calendar',
                            label: 'Calendário',
                            icon: <Calendar className="h-3.5 w-3.5" />,
                        },
                    ]}
                />

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {activeTab === 'overview' && (
                        <div className="inline-flex rounded-xl border border-line/15 bg-surface-2/80 p-1">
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
                                        'px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer',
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-line/15 bg-surface px-3 py-1.5 font-mono text-fg-muted hover:text-fg transition-colors"
                    >
                        <span>
                            1 USD = <strong className="text-fg">{rates.MZN} MZN</strong> ·{' '}
                            {rates.BRL} BRL · {rates.EUR} EUR
                        </span>
                        <ArrowRight className="h-3 w-3 text-emerald-600" />
                    </Link>
                </div>
            </div>

            {activeTab === 'overview' && (
                <>
                    {isLoading || !kpis ? (
                        <AdminSkeletonGrid cards={4} />
                    ) : (
                        <>
                            {/* Row 1: 4 Clean Pastel-Tile Apex KPI Cards (No Sparklines) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                                <AdminStatCard
                                    label="Saldo de Caixa"
                                    value={formatUsd(kpis.cashBalanceUsd)}
                                    delta={{
                                        value: kpis.isCashFlowPositive
                                            ? `Superávit +${formatUsd(kpis.monthlySurplusUsd)}`
                                            : `Runway ${kpis.runwayMonths ?? 0}m`,
                                        positive: Boolean(kpis.isCashFlowPositive),
                                    }}
                                    icon={<Wallet className="h-5 w-5" />}
                                    tone="accent"
                                />
                                <AdminStatCard
                                    label="Margem Líquida"
                                    value={`${netMarginPct}%`}
                                    delta={{
                                        value: `MRR ${formatUsd(kpis.mrrUsd)}`,
                                        positive: netMarginPct >= 50,
                                    }}
                                    icon={<Percent className="h-5 w-5" />}
                                    tone="cyan"
                                />
                                <AdminStatCard
                                    label="Inadimplência"
                                    value={formatUsd(kpis.delinquencyUsd)}
                                    delta={{
                                        value: `${kpis.pendingPaymentsCount} pend · ${kpis.failedPaymentsCount} falh`,
                                        positive: Number(kpis.delinquencyUsd || 0) === 0,
                                    }}
                                    icon={<AlertTriangle className="h-5 w-5" />}
                                    tone="warning"
                                />
                                <AdminStatCard
                                    label="Burn Rate"
                                    value={`${formatUsd(kpis.grossBurnRateUsd)}/mo`}
                                    delta={{
                                        value: `MZN ${formatLocalFromUsd(kpis.succeededPaymentsUsd, 'MZN', rates)}`,
                                        neutral: true,
                                    }}
                                    icon={<Landmark className="h-5 w-5" />}
                                    tone="info"
                                />
                            </div>

                            {/* Row 2 (6/6): Cash Flow Waterfall + Profit & Loss Dual-Axis */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Fluxo de Caixa"
                                    subtitle="Movimentos entre saldo inicial e saldo atual"
                                >
                                    <div className="h-72 pt-1">
                                        <Bar
                                            options={createApexChartOptions<'bar'>(ct, {
                                                currencyPrefix: '$',
                                            })}
                                            data={waterfallData as any}
                                        />
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Receita e Custos"
                                    subtitle="Receita confirmada vs custos e margem líquida (%)"
                                >
                                    <div className="h-72 pt-1">
                                        <Chart
                                            type="bar"
                                            options={
                                                createApexChartOptions<'bar'>(ct, {
                                                    showLegend: true,
                                                    currencyPrefix: '$',
                                                    dualAxis: true,
                                                    rightAxisSuffix: '%',
                                                }) as any
                                            }
                                            data={pnlComboData as any}
                                        />
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Row 3 (8/4): Receivables Table + Ageing & Gateway Distribution */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-8"
                                    title="Recebíveis & Cobranças"
                                    subtitle={`${kpis.pendingPaymentsCount} pendentes · ${formatUsd(kpis.overdueInvoicesUsd)} em faturas CRM`}
                                    noPadding
                                    actions={
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('transactions')}
                                            className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg cursor-pointer"
                                        >
                                            Ver todas
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </button>
                                    }
                                >
                                    {recentTxs.length === 0 ? (
                                        <p className="px-6 py-8 text-xs text-fg-muted">
                                            Nenhuma transação registada no período.
                                        </p>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                        <th className="px-6 py-3">Referência</th>
                                                        <th className="px-4 py-3">Cliente</th>
                                                        <th className="px-4 py-3 text-right">
                                                            Valor
                                                        </th>
                                                        <th className="px-4 py-3 text-right">
                                                            Data
                                                        </th>
                                                        <th className="px-6 py-3 text-right">
                                                            Estado
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-line/10 text-[13px]">
                                                    {recentTxs.map((tx) => {
                                                        const badge =
                                                            TX_STATUS_BADGE[tx.status] ||
                                                            TX_STATUS_BADGE.PENDING;
                                                        return (
                                                            <tr
                                                                key={tx.id}
                                                                className="hover:bg-surface-2/50 transition-colors"
                                                            >
                                                                <td className="px-6 py-3.5 font-mono text-xs font-medium text-fg">
                                                                    {tx.paymentReference ||
                                                                        tx.id.slice(0, 10)}
                                                                </td>
                                                                <td className="px-4 py-3.5 max-w-[200px]">
                                                                    <div className="font-medium text-fg truncate">
                                                                        {tx.customerName ||
                                                                            tx.customerEmail}
                                                                    </div>
                                                                    <div className="text-[11px] text-fg-subtle truncate">
                                                                        {tx.paymentGateway ||
                                                                            tx.paymentMethod}
                                                                    </div>
                                                                </td>
                                                                <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-fg">
                                                                    {formatUsd(tx.amountUsd)}
                                                                </td>
                                                                <td className="px-4 py-3.5 text-right text-xs text-fg-muted tabular-nums whitespace-nowrap">
                                                                    {formatShortDate(
                                                                        tx.paidAt || tx.createdAt,
                                                                    )}
                                                                </td>
                                                                <td className="px-6 py-3.5 text-right">
                                                                    <AdminBadge tone={badge.tone}>
                                                                        {badge.label}
                                                                    </AdminBadge>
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
                                    className="lg:col-span-4"
                                    title="Estado & Gateways"
                                    subtitle="Saúde das cobranças por categoria"
                                >
                                    <div className="space-y-4 pt-1">
                                        <AdminProgressRow
                                            label="Pagamentos Sucedidos"
                                            value={`${statuses.succeeded || 0}`}
                                            percent={
                                                totalChargeCount > 0
                                                    ? ((statuses.succeeded || 0) /
                                                          totalChargeCount) *
                                                      100
                                                    : 0
                                            }
                                            tone="accent"
                                        />
                                        <AdminProgressRow
                                            label="Pendentes / Abertos"
                                            value={`${statuses.pending || 0}`}
                                            percent={
                                                totalChargeCount > 0
                                                    ? ((statuses.pending || 0) /
                                                          totalChargeCount) *
                                                      100
                                                    : 0
                                            }
                                            tone="warning"
                                        />
                                        <AdminProgressRow
                                            label="Falhados / Recusados"
                                            value={`${statuses.failed || 0}`}
                                            percent={
                                                totalChargeCount > 0
                                                    ? ((statuses.failed || 0) /
                                                          totalChargeCount) *
                                                      100
                                                    : 0
                                            }
                                            tone="danger"
                                        />
                                        <AdminProgressRow
                                            label="Faturas CRM Vencidas"
                                            value={`${statuses.overdueInvoices || 0}`}
                                            percent={
                                                totalChargeCount > 0
                                                    ? ((statuses.overdueInvoices || 0) /
                                                          totalChargeCount) *
                                                      100
                                                    : 0
                                            }
                                            tone="danger"
                                        />

                                        {gatewayRows.length > 0 && (
                                            <div className="border-t border-line/10 pt-4 space-y-2.5">
                                                <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                                                    Top Gateways
                                                </div>
                                                {gatewayRows.slice(0, 4).map((gw) => (
                                                    <div
                                                        key={gw.gateway || gw.label}
                                                        className="flex items-center justify-between text-xs"
                                                    >
                                                        <span className="font-medium text-fg">
                                                            {gw.label || gw.gateway}
                                                        </span>
                                                        <span className="font-mono font-semibold text-fg tabular-nums">
                                                            {formatUsd(gw.revenueUsd)} (
                                                            {gw.sharePct ?? 0}%)
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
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
                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 text-sm font-mono text-fg"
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
                                className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 text-sm font-mono text-fg"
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
                                className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 text-sm font-mono text-fg"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setIsSettingsOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            isLoading={savingSettings}
                        >
                            Guardar
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isResetModalOpen}
                onClose={() => !resettingKpis && setIsResetModalOpen(false)}
                title="Zerar KPIs Financeiros"
            >
                <div className="space-y-4 text-xs text-fg-muted">
                    <p className="leading-relaxed">
                        Esta ação reinicia os indicadores e gráficos financeiros para{' '}
                        <strong className="text-fg">$0.00 / 0</strong> a partir de agora: Saldo de
                        Caixa, MRR, ARR, Receita do Período, Inadimplência, Churn e Burn Rate.
                    </p>
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-fg">
                        <strong>Nenhuma transação, subscrição ou registo do Ledger Imutável será apagado.</strong>{' '}
                        Todo o histórico permanece acessível nas abas Transações e Ledger Imutável.
                    </div>
                    <p className="text-[11px] text-fg-subtle">
                        Pode restaurar a contabilização histórica completa a qualquer momento através
                        do botão &ldquo;Restaurar Histórico&rdquo;.
                    </p>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={resettingKpis}
                            onClick={() => setIsResetModalOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            isLoading={resettingKpis}
                            onClick={() => void handleResetKpis()}
                            icon={<RotateCcw className="h-3.5 w-3.5" />}
                        >
                            Confirmar e Zerar KPIs
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};
