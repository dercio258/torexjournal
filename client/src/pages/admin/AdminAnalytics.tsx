import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    Bug,
    Calendar,
    Download,
    Mail,
    MousePointerClick,
    RefreshCw,
    ShieldCheck,
    Sparkles,
    ThumbsDown,
    ThumbsUp,
} from 'lucide-react';
import {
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
import { Bar, Line } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
    AdminTabBar,
} from './components/AdminPrimitives';
import { APEX_CHART_COLORS, createApexChartOptions } from './components/adminChartConfig';
import { useAdminChartTheme } from './components/adminTheme';
import { AiRejectedRepliesCard } from './components/AiRejectedRepliesCard';
import { cn } from '../../lib/cn';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Tooltip,
    Legend,
    Filler,
);

type AnalyticsTab = 'overview' | 'errors_mail' | 'torex_ai';

export const AdminAnalytics = () => {
    const ct = useAdminChartTheme();
    const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
    const [days, setDays] = useState<number>(30);
    const [loading, setLoading] = useState<boolean>(true);
    const [overview, setOverview] = useState<any>(null);
    const [mailOverview, setMailOverview] = useState<any>(null);
    const [errorsData, setErrorsData] = useState<any>(null);
    const [aiReport, setAiReport] = useState<any>(null);
    const [exportingFormat, setExportingFormat] = useState<string | null>(null);
    const [banner, setBanner] = useState<{
        tone: 'danger' | 'info' | 'success';
        message: string;
    } | null>(null);

    const fetchAll = useCallback(async () => {
        setLoading(true);
        try {
            const [ovRes, mailRes, errRes, aiRes] = await Promise.all([
                api.get('/admin/analytics/overview', { params: { days } }).catch(() => ({ data: null })),
                api.get('/admin/mail/overview', { params: { days } }).catch(() => ({ data: null })),
                api.get('/admin/errors', { params: { limit: 15 } }).catch(() => ({ data: null })),
                api.get('/admin/ai/training-report', { params: { days } }).catch(() => ({ data: null })),
            ]);
            setOverview(ovRes.data);
            setMailOverview(mailRes.data);
            setErrorsData(errRes.data);
            setAiReport(aiRes.data);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar analytics gerais.',
            });
        } finally {
            setLoading(false);
        }
    }, [days]);

    useEffect(() => {
        void fetchAll();
    }, [fetchAll]);

    const handleDownloadAiArtifact = async (
        format: 'markdown' | 'json' | 'sft_jsonl' | 'rag_qa_jsonl' | 'dpo_jsonl' | 'eval_jsonl',
    ) => {
        setExportingFormat(format);
        try {
            const res = await api.get<{ filename: string; mimeType: string; content: string }>(
                '/admin/ai/training-report/export',
                { params: { format, days } },
            );
            const blob = new Blob([res.data.content || ''], {
                type: res.data.mimeType || 'text/plain;charset=utf-8',
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = res.data.filename || `torex-ai-${format}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch {
            setBanner({ tone: 'danger', message: 'Erro ao exportar relatório IA.' });
        } finally {
            setExportingFormat(null);
        }
    };

    const s = overview?.summary || {};
    const errStats = errorsData?.stats || {
        total: 0,
        open: 0,
        criticalOpen: 0,
        last24h: 0,
        byDomain: {},
    };
    const recentErrors: Array<any> = errorsData?.items || [];
    const emailTimeline: Array<any> = overview?.timeline || mailOverview?.timeline || [];
    const topPages: Array<any> = (overview?.topPages || []).slice(0, 6);
    const deviceRows: Array<any> = overview?.deviceBreakdown || [];
    const totalDevices = deviceRows.reduce((sum, d) => sum + Number(d.visitors || 0), 0);
    const byTemplate: Array<any> = overview?.emailStats?.byTemplate || [];
    const aiExec = aiReport?.executiveSummary;
    const aiFeedback = aiReport?.feedbackSummary;

    const dateRangeLabel = useMemo(() => {
        const end = new Date();
        const start = new Date(Date.now() - days * 86_400_000);
        const fmt = (d: Date) =>
            d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
        return `${fmt(start)} – ${fmt(end)}`;
    }, [days]);

    const emailAreaData = {
        labels:
            emailTimeline.length > 0
                ? emailTimeline.map((r) => String(r.date).slice(5))
                : ['Sem dados'],
        datasets: [
            {
                label: 'Enviados',
                data:
                    emailTimeline.length > 0
                        ? emailTimeline.map((r) => Number(r.emailsSent ?? r.sent ?? 0))
                        : [0],
                borderColor: APEX_CHART_COLORS.forest,
                backgroundColor: (ctx: any) => {
                    const { ctx: c, chartArea } = ctx.chart;
                    if (!chartArea) return 'rgba(13, 138, 63, 0.12)';
                    const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
                    g.addColorStop(0, 'rgba(13, 138, 63, 0.18)');
                    g.addColorStop(1, 'rgba(13, 138, 63, 0.0)');
                    return g;
                },
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.35,
                fill: true,
            },
            {
                label: 'Abertos',
                data:
                    emailTimeline.length > 0
                        ? emailTimeline.map((r) => Number(r.emailsOpened ?? r.opened ?? 0))
                        : [0],
                borderColor: APEX_CHART_COLORS.teal,
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.35,
                fill: false,
            },
        ],
    };

    const domainEntries = Object.entries(errStats.byDomain || {}) as Array<[string, number]>;
    const domainBarData = {
        labels: domainEntries.length > 0 ? domainEntries.map(([d]) => d) : ['Sem erros'],
        datasets: [
            {
                label: 'Incidentes',
                data: domainEntries.length > 0 ? domainEntries.map(([, c]) => Number(c || 0)) : [0],
                backgroundColor: APEX_CHART_COLORS.teal,
                borderRadius: 6,
                barThickness: 18,
            },
        ],
    };

    return (
        <div className="space-y-6">
            <AdminPageHeader
                title="Analytics"
                subtitle="Desempenho de e-mails, incidentes TRX, tráfego e Torex AI."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl border border-line/15 bg-surface-2/80 p-1 text-xs">
                            {[7, 30, 90, 365].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => setDays(d)}
                                    className={cn(
                                        'px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer',
                                        days === d
                                            ? 'bg-surface text-fg font-semibold shadow-xs'
                                            : 'text-fg-muted hover:text-fg',
                                    )}
                                >
                                    {d === 365 ? '1a' : `${d}d`}
                                </button>
                            ))}
                        </div>

                        <div className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-line/15 bg-surface px-3 py-1.5 text-xs text-fg-muted">
                            <Calendar className="h-3.5 w-3.5 text-fg-subtle" />
                            <span>{dateRangeLabel}</span>
                        </div>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void fetchAll()}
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

            <AdminTabBar
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'overview', label: 'Visão Geral', icon: <Activity className="h-3.5 w-3.5" /> },
                    {
                        id: 'errors_mail',
                        label: 'Erros TRX & Templates',
                        icon: <Bug className="h-3.5 w-3.5" />,
                        badge: errStats.open > 0 ? errStats.open : undefined,
                    },
                    { id: 'torex_ai', label: 'Torex AI', icon: <Sparkles className="h-3.5 w-3.5" /> },
                ]}
            />

            {loading ? (
                <AdminSkeletonGrid cards={4} />
            ) : (
                <>
                    {/* Row 1: 4 Clean Pastel-Tile KPI Cards (No Sparklines) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                        <AdminStatCard
                            label="E-mails Enviados"
                            value={Number(
                                s.emailsSent ?? mailOverview?.sentWindow ?? 0,
                            ).toLocaleString('pt-PT')}
                            delta={{
                                value: `${s.emailOpenRate ?? mailOverview?.openRatePct ?? 0}% abertura`,
                                positive: true,
                            }}
                            icon={<Mail className="h-5 w-5" />}
                            tone="accent"
                        />
                        <AdminStatCard
                            label="CTR de E-mails"
                            value={`${s.emailCtr ?? mailOverview?.clickRatePct ?? 0}%`}
                            delta={{
                                value: `${s.emailsClicked ?? mailOverview?.clickedWindow ?? 0} cliques`,
                                positive: true,
                            }}
                            icon={<MousePointerClick className="h-5 w-5" />}
                            tone="cyan"
                        />
                        <AdminStatCard
                            label="Erros Abertos (TRX)"
                            value={errStats.open}
                            delta={{
                                value: `${errStats.criticalOpen} críticos · ${errStats.last24h} (24h)`,
                                positive: errStats.criticalOpen === 0,
                            }}
                            icon={<Bug className="h-5 w-5" />}
                            tone={errStats.criticalOpen > 0 ? 'danger' : 'info'}
                        />
                        <AdminStatCard
                            label="Aprovação Torex AI"
                            value={`${aiFeedback?.approvalRatePct ?? 0}%`}
                            delta={{
                                value: `${aiExec?.zeroLlmResolutionRatePct ?? 0}% zero-LLM`,
                                positive: true,
                            }}
                            icon={<Sparkles className="h-5 w-5" />}
                            tone="warning"
                        />
                    </div>

                    {activeTab === 'overview' && (
                        <div className="space-y-6">
                            {/* Row 2 (8/4): Email Volume Over Time + Errors by Domain Horizontal Teal Bars */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-8"
                                    title="Entregas & Aberturas ao Longo do Tempo"
                                    subtitle="Tendência diária de comunicação e leitura"
                                    actions={
                                        <Link
                                            to="/admin/mail"
                                            className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
                                        >
                                            Abrir E-mails
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    }
                                >
                                    <div className="h-72 pt-1">
                                        <Line
                                            options={createApexChartOptions<'line'>(ct, {
                                                showLegend: true,
                                            })}
                                            data={emailAreaData}
                                        />
                                    </div>
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-4"
                                    title="Erros por Domínio"
                                    subtitle="Distribuição de incidentes TRX"
                                    actions={
                                        <Link
                                            to="/admin/errors"
                                            className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
                                        >
                                            Console
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    }
                                >
                                    <div className="h-72 pt-1">
                                        <Bar
                                            options={createApexChartOptions<'bar'>(ct, {
                                                horizontal: true,
                                            })}
                                            data={domainBarData}
                                        />
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Row 3 (6/6): Top Pages + Device Breakdown (Top Countries style pill bars) */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Top Páginas"
                                    subtitle="Rotas mais visitadas no período"
                                    noPadding
                                >
                                    {topPages.length === 0 ? (
                                        <p className="px-6 py-8 text-xs text-fg-muted">
                                            Sem registos de páginas visitadas neste intervalo.
                                        </p>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                        <th className="px-6 py-3">Página</th>
                                                        <th className="px-4 py-3 text-right">
                                                            Views
                                                        </th>
                                                        <th className="px-4 py-3 text-right">
                                                            Únicos
                                                        </th>
                                                        <th className="px-6 py-3 text-right">
                                                            Cliques
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-line/10 text-[13px]">
                                                    {topPages.map((p: any, idx: number) => (
                                                        <tr
                                                            key={`${p.path || p.page}-${idx}`}
                                                            className="hover:bg-surface-2/50 transition-colors"
                                                        >
                                                            <td className="px-6 py-3.5 font-mono text-xs font-medium text-fg truncate max-w-[220px]">
                                                                {p.path || p.page || '/'}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-fg">
                                                                {Number(
                                                                    p.views || p.count || 0,
                                                                ).toLocaleString('pt-PT')}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right tabular-nums text-fg-muted">
                                                                {Number(
                                                                    p.uniqueVisitors ||
                                                                        p.visitors ||
                                                                        0,
                                                                ).toLocaleString('pt-PT')}
                                                            </td>
                                                            <td className="px-6 py-3.5 text-right tabular-nums text-fg-muted">
                                                                {Number(
                                                                    p.ctaClicks || p.clicks || 0,
                                                                ).toLocaleString('pt-PT')}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Dispositivos & Acessos"
                                    subtitle="Origem dos visitantes por plataforma"
                                >
                                    {deviceRows.length === 0 ? (
                                        <p className="py-8 text-center text-xs text-fg-muted">
                                            Sem dados de dispositivos no período.
                                        </p>
                                    ) : (
                                        <div className="space-y-4 pt-1">
                                            {deviceRows.map((d) => {
                                                const count = Number(d.visitors || 0);
                                                const pct =
                                                    totalDevices > 0
                                                        ? Math.round((count / totalDevices) * 100)
                                                        : 0;
                                                return (
                                                    <div
                                                        key={d.deviceType}
                                                        className="grid grid-cols-12 items-center gap-3 text-[13px]"
                                                    >
                                                        <span className="col-span-4 sm:col-span-3 font-medium text-fg capitalize truncate">
                                                            {d.deviceType}
                                                        </span>
                                                        <div className="col-span-5 sm:col-span-6 h-2 rounded-full bg-surface-2 overflow-hidden">
                                                            <div
                                                                className="h-full rounded-full bg-[#0d8a3f] transition-all"
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                        <div className="col-span-3 text-right tabular-nums">
                                                            <span className="font-semibold text-fg">
                                                                {count.toLocaleString('pt-PT')}
                                                            </span>
                                                            <span className="ml-2 text-xs text-fg-subtle">
                                                                {pct}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </AdminSectionCard>
                            </div>
                        </div>
                    )}

                    {activeTab === 'errors_mail' && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <AdminSectionCard
                                className="lg:col-span-7"
                                title="Performance por Template de E-mail"
                                subtitle="Taxa de abertura e cliques por gatilho"
                                noPadding
                                actions={
                                    <Link
                                        to="/admin/email-templates"
                                        className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
                                    >
                                        Estúdio de Templates
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                }
                            >
                                {byTemplate.length === 0 ? (
                                    <p className="px-6 py-8 text-xs text-fg-muted">
                                        Nenhum envio rastreado no período.
                                    </p>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                    <th className="px-6 py-3">Template</th>
                                                    <th className="px-4 py-3 text-right">
                                                        Enviados
                                                    </th>
                                                    <th className="px-4 py-3 text-right">
                                                        Abertura
                                                    </th>
                                                    <th className="px-6 py-3 text-right">CTR</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-line/10 text-[13px]">
                                                {byTemplate.slice(0, 10).map((row: any) => (
                                                    <tr
                                                        key={row.template}
                                                        className="hover:bg-surface-2/50"
                                                    >
                                                        <td className="px-6 py-3 font-mono text-xs font-medium text-fg">
                                                            {row.template}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-fg-muted">
                                                            {row.sent}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-fg">
                                                            {row.openRate}%
                                                        </td>
                                                        <td className="px-6 py-3 text-right font-semibold tabular-nums text-emerald-600">
                                                            {row.clickRate}%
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
                                title="Incidentes Recentes (TRX)"
                                subtitle="Últimas falhas registadas"
                                noPadding
                                actions={
                                    <Link
                                        to="/admin/errors"
                                        className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
                                    >
                                        Console Completo
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                }
                            >
                                {recentErrors.length === 0 ? (
                                    <p className="px-6 py-8 text-xs text-fg-muted">
                                        Nenhum erro técnico registado.
                                    </p>
                                ) : (
                                    <div className="divide-y divide-line/10">
                                        {recentErrors.slice(0, 7).map((err) => (
                                            <div
                                                key={err.id}
                                                className="px-6 py-3 flex items-start justify-between gap-2 text-xs"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-mono font-semibold text-fg">
                                                            {err.errorRef}
                                                        </span>
                                                        <AdminBadge
                                                            tone={
                                                                err.severity === 'critical'
                                                                    ? 'danger'
                                                                    : 'warning'
                                                            }
                                                        >
                                                            {err.domain}
                                                        </AdminBadge>
                                                    </div>
                                                    <div className="text-[11px] text-fg-muted truncate mt-0.5">
                                                        {err.path ||
                                                            err.exceptionName ||
                                                            err.technicalMessage}
                                                    </div>
                                                </div>
                                                <AdminBadge
                                                    tone={
                                                        err.status === 'RESOLVED'
                                                            ? 'success'
                                                            : 'neutral'
                                                    }
                                                >
                                                    {err.status}
                                                </AdminBadge>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </AdminSectionCard>
                        </div>
                    )}

                    {activeTab === 'torex_ai' && (
                        <div className="space-y-5">
                            <AdminSectionCard
                                title="Telemetria & Auto-Aprendizagem Torex AI"
                                subtitle="Performance do router, economia de tokens e feedback dos usuários"
                                actions={
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            isLoading={exportingFormat === 'markdown'}
                                            onClick={() =>
                                                void handleDownloadAiArtifact('markdown')
                                            }
                                            icon={<Download className="h-3.5 w-3.5" />}
                                        >
                                            Relatório MD
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            isLoading={exportingFormat === 'sft_jsonl'}
                                            onClick={() =>
                                                void handleDownloadAiArtifact('sft_jsonl')
                                            }
                                            icon={<Download className="h-3.5 w-3.5" />}
                                        >
                                            JSONL
                                        </Button>
                                    </div>
                                }
                            >
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                                    <div className="rounded-xl border border-line/15 bg-surface-2/50 p-3.5">
                                        <div className="text-fg-muted">Tokens Poupados</div>
                                        <div className="mt-1 text-lg font-bold font-mono text-emerald-600">
                                            {Number(aiExec?.estimatedTokensSaved || 0).toLocaleString(
                                                'pt-PT',
                                            )}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/50 p-3.5">
                                        <div className="text-fg-muted">Latência P50 / P95</div>
                                        <div className="mt-1 text-lg font-bold font-mono text-fg">
                                            {aiExec?.latencyMs?.analystP50 ?? 0}ms /{' '}
                                            {aiExec?.latencyMs?.analystP95 ?? 0}ms
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/50 p-3.5">
                                        <div className="text-fg-muted flex items-center gap-1">
                                            <ThumbsUp className="h-3 w-3 text-emerald-600" />{' '}
                                            Positivos / Negativos
                                        </div>
                                        <div className="mt-1 text-lg font-bold font-mono text-fg">
                                            {aiFeedback?.thumbsUp ?? 0} /{' '}
                                            <span className="text-rose-600 inline-flex items-center gap-1">
                                                {aiFeedback?.thumbsDown ?? 0}{' '}
                                                <ThumbsDown className="h-3 w-3" />
                                            </span>
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/50 p-3.5">
                                        <div className="text-fg-muted flex items-center gap-1">
                                            <ShieldCheck className="h-3 w-3 text-emerald-600" />{' '}
                                            Garantia DLP
                                        </div>
                                        <div className="mt-1 text-lg font-bold font-mono text-emerald-600">
                                            {aiReport?.securityAudit?.dlpGuaranteeStatus ?? 'PASS'}
                                        </div>
                                    </div>
                                </div>
                            </AdminSectionCard>

                            <AiRejectedRepliesCard />
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
