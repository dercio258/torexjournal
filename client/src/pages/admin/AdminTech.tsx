import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    Bug,
    CalendarClock,
    Cpu,
    Database,
    RefreshCw,
    RotateCcw,
    Server,
    Wifi,
    WifiOff,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
} from './components/AdminPrimitives';

const QUEUE_LABELS: Record<string, string> = {
    'email-queue': 'Envio de Emails (SMTP)',
    'subscription-queue': 'Assinaturas & Cobrança',
    'behavioral-analysis': 'Análise Comportamental IA',
    'trade-import': 'Importação de Trades',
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
                        'Erro ao carregar telemetria técnica do servidor.',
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
                    'Sincronização automática do Calendário MT5 disparada com sucesso.',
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
                    err?.response?.data?.message || `Falha ao reprocessar fila ${queueName}.`,
            });
        } finally {
            setRetryingQueue(null);
        }
    };

    if (loading) {
        return <AdminLoadingState label="A carregar telemetria técnica e filas..." />;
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

    return (
        <div className="space-y-6">
            <AdminPageHeader
                badge="Técnico · Observabilidade"
                title="Painel Técnico, Filas & MT5"
                subtitle="Latência da API, consumo de memória, saúde das filas BullMQ e automação do cluster MT5."
                icon={<Cpu className="h-5 w-5" />}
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
                    hint={`p50 ${p50.toFixed(0)}ms · p99 ${p99.toFixed(0)}ms`}
                    icon={<Cpu className="h-4 w-4" />}
                    tone={p95 > 800 ? 'warning' : 'accent'}
                />
                <AdminStatCard
                    label="Workers MT5"
                    value={`${onlineWorkers} / ${workers.length}`}
                    hint={`Feed Demo: ${demoFeed?.connected ? 'Conectado' : 'Offline'}`}
                    icon={onlineWorkers > 0 ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                    tone={onlineWorkers > 0 ? 'accent' : 'warning'}
                />
                <AdminStatCard
                    label="Requisições & Incidentes"
                    value={(httpStats.totalRequests ?? 0).toLocaleString('pt-PT')}
                    hint={`2xx: ${byStatus['2xx'] ?? 0} · 5xx: ${byStatus['5xx'] ?? 0} · ${recentErrors.length} recentes`}
                    icon={<Bug className="h-4 w-4" />}
                    tone={recentErrors.length > 0 ? 'warning' : 'info'}
                />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* BullMQ Queues */}
                <AdminSectionCard
                    title="Filas de Processamento (BullMQ / Redis)"
                    subtitle="Monitorização em tempo real com reprocessamento de jobs falhados."
                    icon={<Database className="h-4 w-4" />}
                >
                    <div className="space-y-3">
                        {queues.map((q) => {
                            const c = q.counts || {};
                            const failed = Number(c.failed || 0);
                            return (
                                <div
                                    key={q.name}
                                    className="rounded-xl border border-line/70 bg-surface-2/30 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold text-xs text-fg">
                                            {QUEUE_LABELS[q.name] || q.name}
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-fg-muted font-mono">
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

                {/* MT5 Calendar Auto-Sync */}
                <AdminSectionCard
                    title="Automação de Calendário & Feed MT5"
                    subtitle="Sincronização do calendário macroeconómico e contas monitorizadas."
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
                    <div className="space-y-3 text-xs">
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Última Sincronização:</span>
                            <span className="font-semibold text-fg">
                                {formatDateTime(calSync?.lastSyncAt)}
                            </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Eventos Armazenados:</span>
                            <span className="font-mono font-bold text-fg">
                                {calSync?.totalStored ?? 0} ({calSync?.upcomingCount ?? 0} futuros)
                            </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-line/60">
                            <span className="text-fg-muted">Demo Feed MT5:</span>
                            <AdminBadge tone={demoFeed?.connected ? 'success' : 'warning'}>
                                {demoFeed?.connected
                                    ? `Online (${demoFeed?.server || 'MT5'})`
                                    : demoFeed?.connectionState || 'Desconectado'}
                            </AdminBadge>
                        </div>
                        {calSync?.lastError && (
                            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-danger-fg text-[11px]">
                                Último erro: {calSync.lastError}
                            </div>
                        )}
                        <div className="pt-2 flex items-center justify-between">
                            <Link
                                to="/admin/mt5-telemetry"
                                className="inline-flex items-center gap-1.5 font-semibold text-accent-fg hover:underline"
                            >
                                Abrir Cluster & Telemetria MT5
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
