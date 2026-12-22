import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    BarChart3,
    Bug,
    CalendarClock,
    Cpu,
    Database,
    ExternalLink,
    PieChart,
    RefreshCw,
    RotateCcw,
    Server,
    Wifi,
    WifiOff,
} from 'lucide-react';
import {
    ArcElement,
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    Legend,
    LinearScale,
    Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
} from './components/AdminPrimitives';
import {
    APEX_CHART_COLORS,
    createApexChartOptions,
    createApexDoughnutOptions,
} from './components/adminChartConfig';
import { useAdminChartTheme } from './components/adminTheme';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const QUEUE_LABELS: Record<string, string> = {
    'email-queue': 'Emails (Legado SMTP)',
    'mail-critical-auth': 'Mail Crítica (Auth/OTP)',
    'mail-transactional': 'Mail Transacional',
    'mail-reports': 'Mail Relatórios',
    'mail-marketing': 'Mail Marketing (Isolada)',
    'subscription-queue': 'Assinaturas & Cobrança',
    'behavioral-analysis': 'Análise Comportamental IA',
    'trade-import': 'Importação de Trades',
    'push-queue': 'Web Push',
    'mt5-data': 'MT5 Sync & Ticks',
};

function formatUptime(sec?: number): string {
    if (!sec || sec < 0) return '0m';
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}

function formatDateTime(iso?: string | null): string {
    if (!iso) return 'Nunca';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Nunca';
    return d.toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' });
}

export const AdminTech = () => {
    const ct = useAdminChartTheme();
    const [overview, setOverview] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [syncingCalendar, setSyncingCalendar] = useState(false);
    const [retryingQueue, setRetryingQueue] = useState<string | null>(null);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    const fetchTech = useCallback(async (silent = false) => {
        if (!silent) setRefreshing(true);
        try {
            const { data } = await api.get('/admin/system-overview');
            setOverview(data);
        } catch (err: any) {
            if (!silent) {
                setBanner({
                    tone: 'danger',
                    message:
                        err?.response?.data?.message ||
                        'Erro ao carregar telemetria técnica.',
                });
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void fetchTech();
    }, [fetchTech]);

    const handleTriggerCalendarSync = async () => {
        setSyncingCalendar(true);
        try {
            const { data } = await api.post('/admin/mt5-calendar/sync');
            setBanner({
                tone: data?.skipped ? 'warning' : 'success',
                message:
                    data?.message ||
                    'Sincronização do Calendário MT5 disparada.',
            });
            await fetchTech(true);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message || 'Falha ao sincronizar calendário MT5.',
            });
        } finally {
            setSyncingCalendar(false);
        }
    };

    const handleRetryQueue = async (queueName: string) => {
        setRetryingQueue(queueName);
        try {
            const { data } = await api.post(`/admin/queues/${queueName}/retry-failed`);
            setBanner({
                tone: 'success',
                message: `Fila ${queueName}: ${data?.retried ?? 0} job(s) reenfileirado(s).`,
            });
            await fetchTech(true);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message || `Falha ao reprocessar ${queueName}.`,
            });
        } finally {
            setRetryingQueue(null);
        }
    };

    if (loading) {
        return <AdminSkeletonGrid cards={4} />;
    }

    const telemetry = overview?.telemetry || {};
    const httpStats = telemetry.http || {};
    const byStatus = httpStats.byStatusClass || {};
    const p50 = Number(httpStats.latency?.p50Ms || 0);
    const p95 = Number(httpStats.latency?.p95Ms || 0);
    const p99 = Number(httpStats.latency?.p99Ms || 0);
    const recentErrors = Array.isArray(telemetry.recentErrors) ? telemetry.recentErrors : [];
    const queues = Object.values(overview?.queues || {}) as Array<{
        name: string;
        error?: string;
        counts?: { active?: number; waiting?: number; completed?: number; failed?: number };
    }>;
    const onlineWorkers = overview?.mt5?.onlineWorkers ?? 0;
    const workers = Array.isArray(overview?.mt5?.workers) ? overview.mt5.workers : [];
    const demoFeed = overview?.mt5?.demoFeed;
    const calSync = overview?.mt5?.calendarSync;

    const latencyBarData = {
        labels: ['p50', 'p95', 'p99'],
        datasets: [
            {
                label: 'Latência (ms)',
                data: [Number(p50.toFixed(1)), Number(p95.toFixed(1)), Number(p99.toFixed(1))],
                backgroundColor: [
                    APEX_CHART_COLORS.emerald,
                    p95 > 800 ? APEX_CHART_COLORS.amber : APEX_CHART_COLORS.blue,
                    p99 > 1500 ? APEX_CHART_COLORS.rose : APEX_CHART_COLORS.violet,
                ],
                borderRadius: 6,
                barThickness: 36,
            },
        ],
    };

    const s2 = Number(byStatus['2xx'] ?? 0);
    const s3 = Number(byStatus['3xx'] ?? 0);
    const s4 = Number(byStatus['4xx'] ?? 0);
    const s5 = Number(byStatus['5xx'] ?? 0);
    const hasHttpStatusData = s2 + s3 + s4 + s5 > 0;

    const statusDoughnutData = {
        labels: ['2xx OK', '3xx Redir.', '4xx Cliente', '5xx Servidor'],
        datasets: [
            {
                data: hasHttpStatusData ? [s2, s3, s4, s5] : [1, 0, 0, 0],
                backgroundColor: [
                    APEX_CHART_COLORS.emerald,
                    APEX_CHART_COLORS.cyan,
                    APEX_CHART_COLORS.amber,
                    APEX_CHART_COLORS.rose,
                ],
                borderWidth: 2,
                borderColor: ct.background,
            },
        ],
    };

    return (
        <div className="space-y-5">
            <AdminPageHeader
                breadcrumb={['System', 'Infra & Filas']}
                title="Infra & Filas"
                subtitle="Latência HTTP, distribuição de status, BullMQ e cluster MT5."
                actions={
                    <>
                        <Link to="/admin/mt5-telemetry">
                            <Button variant="outline" size="sm" icon={<Server className="h-3.5 w-3.5" />}>
                                Telemetria MT5
                            </Button>
                        </Link>
                        <Link to="/admin/errors">
                            <Button variant="outline" size="sm" icon={<Bug className="h-3.5 w-3.5" />}>
                                Erros ({recentErrors.length})
                            </Button>
                        </Link>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void fetchTech()}
                            isLoading={refreshing}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </>
                }
            />

            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard
                    label="Uptime do Servidor"
                    value={formatUptime(telemetry.uptimeSeconds)}
                    hint={`RSS ${telemetry.process?.rssMb ?? 0} MB · Heap ${telemetry.process?.heapUsedMb ?? 0} MB`}
                    icon={<Activity className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Latência HTTP (p95)"
                    value={`${p95.toFixed(0)} ms`}
                    delta={{ value: `p50 ${p50.toFixed(0)}ms`, positive: p95 <= 500 }}
                    hint={`p99 ${p99.toFixed(0)} ms`}
                    icon={<Cpu className="h-4 w-4" />}
                    tone={p95 > 800 ? 'warning' : 'accent'}
                />
                <AdminStatCard
                    label="Workers MT5"
                    value={`${onlineWorkers} / ${workers.length}`}
                    delta={{
                        value: demoFeed?.connected ? 'Demo Online' : 'Demo Off',
                        positive: Boolean(demoFeed?.connected),
                    }}
                    hint={`${workers.length} nó(s) registados`}
                    icon={onlineWorkers > 0 ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                    tone={onlineWorkers > 0 ? 'accent' : 'warning'}
                />
                <AdminStatCard
                    label="Requisições & Incidentes"
                    value={(httpStats.totalRequests ?? 0).toLocaleString('pt-PT')}
                    delta={{ value: `${s5} erros 5xx`, positive: s5 === 0 }}
                    hint={`${recentErrors.length} incidentes recentes`}
                    icon={<Bug className="h-4 w-4" />}
                    tone={recentErrors.length > 0 ? 'warning' : 'info'}
                />
            </div>

            {/* Visual Telemetry Charts Row (7 / 5) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <AdminSectionCard
                    className="lg:col-span-7"
                    title="Percentis de Latência HTTP"
                    subtitle="Tempo de resposta da API em milissegundos"
                    icon={<BarChart3 className="h-4 w-4" />}
                >
                    <div className="h-56">
                        <Bar
                            options={createApexChartOptions<'bar'>(ct, { valueSuffix: 'ms' })}
                            data={latencyBarData}
                        />
                    </div>
                </AdminSectionCard>

                <AdminSectionCard
                    className="lg:col-span-5"
                    title="Respostas HTTP por Classe"
                    subtitle="Saúde das requisições processadas"
                    icon={<PieChart className="h-4 w-4" />}
                >
                    <div className="h-40">
                        <Doughnut
                            options={createApexDoughnutOptions(ct, {
                                showLegend: false,
                                cutout: '70%',
                            })}
                            data={statusDoughnutData}
                        />
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2 border-t border-line/60 pt-3 text-center text-xs">
                        <div>
                            <div className="text-[10px] text-fg-subtle">2xx</div>
                            <div className="font-mono font-bold text-accent-fg">{s2}</div>
                        </div>
                        <div>
                            <div className="text-[10px] text-fg-subtle">3xx</div>
                            <div className="font-mono font-bold text-sky-500">{s3}</div>
                        </div>
                        <div>
                            <div className="text-[10px] text-fg-subtle">4xx</div>
                            <div className="font-mono font-bold text-amber-500">{s4}</div>
                        </div>
                        <div>
                            <div className="text-[10px] text-fg-subtle">5xx</div>
                            <div className="font-mono font-bold text-danger-fg">{s5}</div>
                        </div>
                    </div>
                </AdminSectionCard>
            </div>

            {/* Queues & MT5 Calendar Row */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <AdminSectionCard
                    title="Filas BullMQ / Redis"
                    subtitle="Processamento assíncrono em tempo real"
                    icon={<Database className="h-4 w-4" />}
                    actions={
                        <a
                            href="/api/admin/queues-ui"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line/80 bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-2 transition-colors"
                        >
                            <span>Abrir Bull Board</span>
                            <ExternalLink className="h-3.5 w-3.5 text-fg-muted" />
                        </a>
                    }
                >
                    <div className="space-y-2.5">
                        {queues.map((q) => {
                            const c = q.counts || {};
                            const failed = Number(c.failed || 0);
                            return (
                                <div
                                    key={q.name}
                                    className="rounded-lg border border-line/70 bg-surface-2/30 p-3 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold text-xs text-fg">
                                            {QUEUE_LABELS[q.name] || q.name}
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-fg-muted font-mono tabular-nums">
                                            <span>Ativos: {c.active ?? 0}</span>
                                            <span>Espera: {c.waiting ?? 0}</span>
                                            <span>Concl.: {c.completed ?? 0}</span>
                                            <span className={failed > 0 ? 'text-danger-fg font-bold' : ''}>
                                                Falhas: {failed}
                                            </span>
                                        </div>
                                    </div>
                                    {failed > 0 ? (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            isLoading={retryingQueue === q.name}
                                            onClick={() => void handleRetryQueue(q.name)}
                                            icon={<RotateCcw className="h-3.5 w-3.5" />}
                                        >
                                            Reprocessar
                                        </Button>
                                    ) : (
                                        <AdminBadge tone="success">Saudável</AdminBadge>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </AdminSectionCard>

                <AdminSectionCard
                    title="Calendário & Feed MT5"
                    subtitle="Sincronização automática de eventos macro"
                    icon={<CalendarClock className="h-4 w-4" />}
                    actions={
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleTriggerCalendarSync()}
                            isLoading={syncingCalendar}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Forçar Sync
                        </Button>
                    }
                >
                    <div className="space-y-2.5 text-xs">
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Última Sincronização</span>
                            <span className="font-semibold text-fg">
                                {formatDateTime(calSync?.lastSyncAt)}
                            </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Eventos Armazenados</span>
                            <span className="font-mono font-bold text-fg tabular-nums">
                                {calSync?.totalStored ?? 0} ({calSync?.upcomingCount ?? 0} futuros)
                            </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Demo Feed MT5</span>
                            <AdminBadge tone={demoFeed?.connected ? 'success' : 'warning'}>
                                {demoFeed?.connected
                                    ? `Online (${demoFeed?.server || 'MT5'})`
                                    : demoFeed?.connectionState || 'Desconectado'}
                            </AdminBadge>
                        </div>
                        {calSync?.lastError && (
                            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-danger-fg text-[11px]">
                                Último erro: {calSync.lastError}
                            </div>
                        )}
                        <div className="pt-1 flex items-center justify-between">
                            <Link
                                to="/admin/mt5-telemetry"
                                className="inline-flex items-center gap-1.5 font-semibold text-accent-fg hover:underline"
                            >
                                Cluster &amp; Telemetria MT5
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                                to="/admin/errors"
                                className="text-fg-muted hover:text-fg transition-colors"
                            >
                                Logs TRX-* →
                            </Link>
                        </div>
                    </div>
                </AdminSectionCard>
            </div>
        </div>
    );
};
