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
    Flame,
    Globe,
    ListFilter,
    PieChart,
    RefreshCw,
    Settings,
    TrendingDown,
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
import { Bar, Doughnut, Line, Pie } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { useChartTheme } from '../../hooks/useChartTheme';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
} from './components/AdminPrimitives';
import { TransactionsLedger } from './finance/TransactionsLedger';
import { EarningsCalendar } from './finance/EarningsCalendar';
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

type FinanceTab = 'overview' | 'transactions' | 'calendar';
type DateRange = 'this_month' | 'last_30d' | 'last_90d' | 'this_year' | 'all_time';

export const AdminFinance = () => {
    const ct = useChartTheme();
    const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
    const [range, setRange] = useState<DateRange>('this_month');
    const [overview, setOverview] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Cash / Treasury Settings Modal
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
                    'Falha ao carregar métricas financeiras em USD.',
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
                message: 'Configurações de Caixa, Taxa de Gateway e Meta USD atualizadas.',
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
                message: `Limpeza concluída: ${data.normalizedTrialCount ?? 0} trial(s) normalizados para $0.00. MRR pago real: ${formatUsd(data.cleanMrrUsd ?? 0)}.`,
            });
            await fetchOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao executar limpeza financeira de trials.',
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

    const baseChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: ct.tooltipBg,
                titleColor: ct.tooltipTitle,
                bodyColor: ct.tooltipBody,
                borderColor: ct.tooltipBorder,
                borderWidth: 1,
                padding: 10,
            },
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: ct.tick, font: { size: 10 } },
            },
            y: {
                grid: { color: ct.grid },
                ticks: { color: ct.tick, font: { size: 10 } },
            },
        },
    };

    const revenueChartData = {
        labels: chartLabels,
        datasets: [
            {
                label: 'Receita USD',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.revenueUsd) : [0],
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                borderWidth: 2.5,
                pointRadius: 3,
                tension: 0.3,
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
                backgroundColor: '#10b981',
                borderRadius: 4,
            },
            {
                label: 'Renovações',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.renewals) : [0],
                backgroundColor: '#f59e0b',
                borderRadius: 4,
            },
            {
                label: 'Upgrades',
                data: dailySeries.length > 0 ? dailySeries.map((d) => d.upgrades) : [0],
                backgroundColor: '#6366f1',
                borderRadius: 4,
            },
        ],
    };

    const methodRows: Array<any> = overview?.revenueByMethod || [];
    const methodsPieData = {
        labels: methodRows.length > 0 ? methodRows.map((m) => m.label) : ['Sem dados'],
        datasets: [
            {
                data: methodRows.length > 0 ? methodRows.map((m) => m.revenueUsd) : [1],
                backgroundColor: [
                    '#10b981',
                    '#0284c7',
                    '#8b5cf6',
                    '#f59e0b',
                    '#e11d48',
                    '#14b8a6',
                    '#64748b',
                ],
                borderWidth: 1,
                borderColor: ct.background,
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
        labels: ['Sucedidos', 'Pendentes', 'Falhados / Cancel.', 'Faturas Vencidas/Pend.'],
        datasets: [
            {
                data: [
                    statuses.succeeded || 0,
                    statuses.pending || 0,
                    statuses.failed || 0,
                    statuses.overdueInvoices || 0,
                ],
                backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#6366f1'],
                borderWidth: 1,
                borderColor: ct.background,
            },
        ],
    };

    const pieOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'right' as const,
                labels: { color: ct.label, font: { size: 11 }, boxWidth: 12 },
            },
            tooltip: {
                backgroundColor: ct.tooltipBg,
                titleColor: ct.tooltipTitle,
                bodyColor: ct.tooltipBody,
                borderColor: ct.tooltipBorder,
                borderWidth: 1,
            },
        },
    };

    return (
        <div className="space-y-6 pb-12 animate-in fade-in duration-300">
            <AdminPageHeader
                badge="Financeiro · Base USD (Trials = $0.00)"
                title="Financeiro CFO, Transações & Calendário"
                subtitle="Receita consolidada em USD (utilizadores em trial contabilizam $0), saldo de caixa, burn rate & runway, churn e ganhos."
                icon={<DollarSign className="h-5 w-5" />}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            isLoading={sanitizingTrials}
                            onClick={() => void handleSanitizeTrials()}
                            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                            Limpar Trials ($0)
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setIsSettingsOpen(true)}
                            icon={<Settings className="h-3.5 w-3.5" />}
                        >
                            Caixa &amp; Taxas
                        </Button>
                        <Button
                            variant="secondary"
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

            {/* FX Strip + Tab Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="inline-flex rounded-xl border border-line bg-surface p-1">
                    <button
                        type="button"
                        onClick={() => setActiveTab('overview')}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all',
                            activeTab === 'overview'
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <Activity className="h-3.5 w-3.5" />
                        Painel CFO (USD)
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('transactions')}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all',
                            activeTab === 'transactions'
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <ListFilter className="h-3.5 w-3.5" />
                        Transações & Pagamentos
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('calendar')}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all',
                            activeTab === 'calendar'
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <Calendar className="h-3.5 w-3.5" />
                        Calendário de Ganhos
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <div className="rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-fg-muted">
                        1 USD = <strong className="text-fg">{rates.MZN} MZN</strong> ·{' '}
                        <strong className="text-fg">{rates.BRL} BRL</strong> ·{' '}
                        <strong className="text-fg">{rates.ZAR} ZAR</strong> ·{' '}
                        <strong className="text-fg">{rates.EUR} EUR</strong>
                    </div>
                    <Link
                        to="/admin/plans"
                        className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1.5 font-semibold text-accent-fg hover:bg-accent/20"
                    >
                        Editar Câmbio <ArrowRight className="h-3 w-3" />
                    </Link>
                </div>
            </div>

            {activeTab === 'overview' && (
                <>
                    {/* Period Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-fg-muted">
                            Valores oficiais registados em <strong className="text-fg">USD ($)</strong> com referência local automática.
                        </div>
                        <div className="flex bg-surface border border-line rounded-xl p-1 items-center flex-wrap">
                            {(
                                [
                                    ['this_month', 'Este Mês'],
                                    ['last_30d', '30 Dias'],
                                    ['last_90d', '90 Dias'],
                                    ['this_year', 'Este Ano'],
                                    ['all_time', 'Tudo'],
                                ] as Array<[DateRange, string]>
                            ).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setRange(key)}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                                        range === key
                                            ? 'bg-accent text-accent-on shadow-sm'
                                            : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                                    )}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {isLoading || !kpis ? (
                        <AdminLoadingState label="Calculando MRR, Saldo de Caixa, Burn Rate, Churn e Inadimplência..." />
                    ) : (
                        <>
                            {/* 6 Core Executive CFO KPI Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                {/* 1. MRR & ARR */}
                                <Card className="p-5 border-line bg-surface space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                                                MRR (Receita Recorrente Mensal)
                                            </span>
                                            <div className="text-2xl font-black font-mono text-fg mt-1">
                                                {formatUsd(kpis.mrrUsd)}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                            <TrendingUp className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">ARR Anual</div>
                                            <div className="font-mono font-bold text-fg">
                                                {formatUsd(kpis.arrUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">ARPU</div>
                                            <div className="font-mono font-bold text-fg">
                                                {formatUsd(kpis.arpuUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Pagos / Trials</div>
                                            <div className="font-mono font-bold text-accent-fg">
                                                {kpis.activePaidSubscribers} / {kpis.activeTrialSubscribers}
                                            </div>
                                        </div>
                                    </div>
                                </Card>

                                {/* 2. Saldo de Caixa */}
                                <Card className="p-5 border-line bg-surface space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                                                Saldo de Caixa (USD)
                                            </span>
                                            <div
                                                className={cn(
                                                    'text-2xl font-black font-mono mt-1',
                                                    kpis.cashBalanceUsd >= 0
                                                        ? 'text-emerald-400'
                                                        : 'text-rose-400',
                                                )}
                                            >
                                                {formatUsd(kpis.cashBalanceUsd)}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                                            <Wallet className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">Caixa Inicial</div>
                                            <div className="font-mono font-bold text-fg">
                                                {formatUsd(kpis.openingCashBalanceUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Entradas Totais</div>
                                            <div className="font-mono font-bold text-emerald-400">
                                                +{formatUsd(kpis.cumulativeInflowUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Saídas + Taxas</div>
                                            <div className="font-mono font-bold text-rose-400">
                                                -{formatUsd(kpis.cumulativeOutflowUsd)}
                                            </div>
                                        </div>
                                    </div>
                                </Card>

                                {/* 3. Burn Rate & Runway */}
                                <Card className="p-5 border-line bg-surface space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                                                Burn Rate &amp; Runway
                                            </span>
                                            <div className="text-2xl font-black font-mono text-fg mt-1">
                                                {kpis.isCashFlowPositive
                                                    ? '∞ Autossustentável'
                                                    : `${kpis.runwayMonths ?? 0} meses`}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                            <Flame className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">Gross Burn/mês</div>
                                            <div className="font-mono font-bold text-fg">
                                                {formatUsd(kpis.grossBurnRateUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">
                                                {kpis.isCashFlowPositive ? 'Superávit/mês' : 'Net Burn/mês'}
                                            </div>
                                            <div
                                                className={cn(
                                                    'font-mono font-bold',
                                                    kpis.isCashFlowPositive
                                                        ? 'text-emerald-400'
                                                        : 'text-rose-400',
                                                )}
                                            >
                                                {kpis.isCashFlowPositive
                                                    ? `+${formatUsd(kpis.monthlySurplusUsd)}`
                                                    : formatUsd(kpis.netBurnRateUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Runway Zero-Rev</div>
                                            <div className="font-mono font-bold text-fg">
                                                {kpis.zeroRevenueRunwayMonths !== null
                                                    ? `${kpis.zeroRevenueRunwayMonths}m`
                                                    : '∞'}
                                            </div>
                                        </div>
                                    </div>
                                </Card>

                                {/* 4. Pagamentos Sucedidos */}
                                <Card className="p-5 border-line bg-surface space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                                                Pagamentos Sucedidos (Período)
                                            </span>
                                            <div className="text-2xl font-black font-mono text-emerald-400 mt-1">
                                                {formatUsd(kpis.succeededPaymentsUsd)}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                            <CheckCircle2 className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">Qtd. Aprovados</div>
                                            <div className="font-mono font-bold text-fg">
                                                {kpis.succeededPaymentsCount}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Taxa Aprovação</div>
                                            <div className="font-mono font-bold text-emerald-400">
                                                {kpis.paymentSuccessRatePct}%
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Ticket Médio</div>
                                            <div className="font-mono font-bold text-fg">
                                                {formatUsd(kpis.avgTicketUsd)}
                                            </div>
                                        </div>
                                    </div>
                                </Card>

                                {/* 5. Churn Financeiro */}
                                <Card className="p-5 border-line bg-surface space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                                                Churn Financeiro (Período)
                                            </span>
                                            <div className="text-2xl font-black font-mono text-fg mt-1">
                                                {kpis.financialChurnRatePct}%
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                                            <TrendingDown className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">MRR Perdido</div>
                                            <div className="font-mono font-bold text-rose-400">
                                                {formatUsd(kpis.churnedMrrUsd)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Logo Churn</div>
                                            <div className="font-mono font-bold text-fg">
                                                {kpis.logoChurnRatePct}%
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Cancel./Exp.</div>
                                            <div className="font-mono font-bold text-fg">
                                                {kpis.churnedSubscribersCount}
                                            </div>
                                        </div>
                                    </div>
                                </Card>

                                {/* 6. Inadimplência (Falhados, Pendentes & Faturas) */}
                                <Card className="p-5 border-rose-500/30 bg-rose-500/5 space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                                                Inadimplência (Falhados &amp; Pendentes)
                                            </span>
                                            <div className="text-2xl font-black font-mono text-fg mt-1">
                                                {formatUsd(kpis.delinquencyUsd)}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                            <AlertTriangle className="h-5 w-5" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-rose-500/20 text-[11px]">
                                        <div>
                                            <div className="text-fg-subtle">Pendentes</div>
                                            <div className="font-mono font-bold text-amber-400">
                                                {kpis.pendingPaymentsCount} ({formatUsd(kpis.pendingPaymentsUsd)})
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Falhados</div>
                                            <div className="font-mono font-bold text-rose-400">
                                                {kpis.failedPaymentsCount} ({formatUsd(kpis.failedPaymentsUsd)})
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-fg-subtle">Faturas CRM</div>
                                            <div className="font-mono font-bold text-fg">
                                                {kpis.overdueInvoicesCount} ({formatUsd(kpis.overdueInvoicesUsd)})
                                            </div>
                                        </div>
                                    </div>
                                    <div className="pt-1 flex items-center justify-between text-[11px]">
                                        <span className="text-fg-muted">
                                            Taxa Inadimplência: <strong className="text-fg">{kpis.delinquencyRatePct}%</strong>
                                        </span>
                                        <Link
                                            to="/admin/crm"
                                            className="font-bold text-accent-fg hover:underline flex items-center gap-1"
                                        >
                                            Cobrar no CRM <ArrowRight className="h-3 w-3" />
                                        </Link>
                                    </div>
                                </Card>
                            </div>

                            {/* Charts Row */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <AdminSectionCard
                                    title="Receita Realizada Diária (USD)"
                                    subtitle={`Equivalente MZN no período: ${formatLocalFromUsd(kpis.succeededPaymentsUsd, 'MZN', rates)}`}
                                    icon={<DollarSign className="h-4 w-4" />}
                                >
                                    <div className="h-64">
                                        <Line options={baseChartOptions} data={revenueChartData} />
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    title="Volume de Transações Sucedidas por Tipo"
                                    subtitle="Novas subscrições, renovações e upgrades confirmados"
                                    icon={<TrendingUp className="h-4 w-4" />}
                                >
                                    <div className="h-64">
                                        <Bar
                                            options={{
                                                ...baseChartOptions,
                                                plugins: {
                                                    ...baseChartOptions.plugins,
                                                    legend: {
                                                        display: true,
                                                        labels: { color: ct.label, font: { size: 11 } },
                                                    },
                                                },
                                            }}
                                            data={txVolumeChartData}
                                        />
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Breakdowns Row */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <AdminSectionCard
                                    title="Receita por Método de Pagamento (USD)"
                                    icon={<CreditCard className="h-4 w-4" />}
                                >
                                    <div className="h-56">
                                        <Pie options={pieOptions} data={methodsPieData} />
                                    </div>
                                    <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs">
                                        {methodRows.map((m) => (
                                            <div key={m.method} className="flex justify-between">
                                                <span className="text-fg-muted">
                                                    {m.label} ({m.count}x)
                                                </span>
                                                <span className="font-mono font-bold text-fg">
                                                    {formatUsd(m.revenueUsd)} ({m.sharePct}%)
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    title="Saúde dos Pagamentos & Cobranças"
                                    icon={<PieChart className="h-4 w-4" />}
                                >
                                    <div className="h-56">
                                        <Doughnut options={pieOptions} data={statusDoughnutData} />
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    title="Receita & MRR por Plano"
                                    icon={<Activity className="h-4 w-4" />}
                                >
                                    <div className="space-y-3">
                                        {(overview?.revenueByTier || []).map((t: any) => (
                                            <div
                                                key={t.tier}
                                                className="rounded-xl border border-line bg-canvas p-3 space-y-1"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="font-bold text-fg text-sm">
                                                        {t.tier}
                                                    </span>
                                                    <AdminBadge tone="success">
                                                        {t.activeCount} ativos
                                                    </AdminBadge>
                                                </div>
                                                <div className="flex justify-between text-xs text-fg-muted">
                                                    <span>MRR Mensal:</span>
                                                    <span className="font-mono font-bold text-accent-fg">
                                                        {formatUsd(t.mrrUsd)}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between text-xs text-fg-muted">
                                                    <span>Receita no Período:</span>
                                                    <span className="font-mono font-bold text-fg">
                                                        {formatUsd(t.revenueUsd)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Revenue by Gateway Breakdown */}
                            <AdminSectionCard
                                title="Receita por Gateway (USD)"
                                subtitle="Distribuição exata das entradas aprovadas por processador (Stripe, ePay, NOWPayments, DebitoPay)"
                                icon={<Globe className="h-4 w-4" />}
                            >
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                    {(overview?.revenueByGateway || []).length === 0 ? (
                                        <div className="col-span-full text-xs text-fg-muted py-4 text-center">
                                            Nenhuma transação liquidada neste período.
                                        </div>
                                    ) : (
                                        (overview?.revenueByGateway || []).map((g: any) => (
                                            <div
                                                key={g.gateway}
                                                className="rounded-xl border border-line bg-canvas p-3.5 space-y-2"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-bold text-xs text-fg uppercase tracking-wide">
                                                        {g.label}
                                                    </span>
                                                    <AdminBadge tone="info">{g.sharePct}%</AdminBadge>
                                                </div>
                                                <div className="font-mono text-lg font-bold text-fg">
                                                    {formatUsd(g.revenueUsd)}
                                                </div>
                                                <div className="text-[11px] text-fg-subtle">
                                                    {g.count} pagamento{g.count === 1 ? '' : 's'} confirmado{g.count === 1 ? '' : 's'}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </AdminSectionCard>
                        </>
                    )}
                </>
            )}

            {activeTab === 'transactions' && <TransactionsLedger />}
            {activeTab === 'calendar' && <EarningsCalendar />}

            {/* Treasury & Finance Settings Modal */}
            <Modal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                title="Configurar Saldo Inicial de Caixa, Taxas & Meta (USD)"
            >
                <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">
                            Saldo Inicial de Caixa / Tesouraria (USD)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            value={openingCashInput}
                            onChange={(e) => setOpeningCashInput(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-fg"
                            required
                        />
                        <p className="text-[11px] text-fg-subtle mt-1">
                            Somado às entradas confirmadas e subtraído das despesas/folha pagas para calcular o Saldo de Caixa e Runway.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Meta Mensal Atual (USD)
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
                            Salvar Configurações
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
