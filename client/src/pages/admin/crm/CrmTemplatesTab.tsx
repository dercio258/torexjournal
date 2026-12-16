import { useCallback, useEffect, useState } from 'react';
import {
    Activity,
    BellRing,
    CheckCircle2,
    Clock,
    Edit3,
    Eye,
    Mail,
    Play,
    RotateCcw,
    Send,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    X,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminLoadingState,
    AdminSectionCard,
    AdminStatCard,
} from '../components/AdminPrimitives';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { cn } from '../../../lib/cn';

interface CrmSystemTemplate {
    id: string;
    key: string;
    name: string;
    description: string | null;
    category:
        | 'RETENTION_7D'
        | 'ONBOARDING'
        | 'SYNC'
        | 'BEHAVIORAL'
        | 'WINBACK_EXPIRED'
        | 'TRIAL_INVITE'
        | 'SOLUTIONS'
        | 'CALENDAR';
    triggerUnit: 'days' | 'hours' | 'trades' | 'event';
    triggerValue: number;
    cooldownHours: number;
    enabled: boolean;
    sendEmail: boolean;
    sendPush: boolean;
    sendInApp: boolean;
    tone: string;
    subject: string;
    eyebrow: string;
    headline: string;
    body: string;
    pushTitle: string;
    pushBody: string;
    ctaLabel: string;
    ctaUrl: string;
    sentCount: number;
    lastTriggeredAt: string | null;
    updatedBy: string | null;
}

interface TemplatesSummary {
    totalTemplates: number;
    enabledTemplates: number;
    totalSent: number;
    activePushDevices: number;
    activePushUsers: number;
    pushClickRate: number;
    availableVariables: Array<{ token: string; description: string; sample: string }>;
}

const CATEGORY_META: Record<
    string,
    { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent' }
> = {
    ALL: { label: 'Todos', tone: 'info' },
    TRIAL_INVITE: { label: 'Convite Gratuito', tone: 'success' },
    WINBACK_EXPIRED: { label: 'Planos Expirados', tone: 'accent' },
    SOLUTIONS: { label: 'Soluções & IA', tone: 'info' },
    CALENDAR: { label: 'Calendário & Notícias', tone: 'warning' },
    RETENTION_7D: { label: 'Retencao 7 Dias', tone: 'warning' },
    ONBOARDING: { label: 'Primeiros Passos', tone: 'success' },
    SYNC: { label: 'Sincronizacao', tone: 'info' },
    BEHAVIORAL: { label: 'Comportamental', tone: 'danger' },
};

function formatTriggerBadge(tpl: CrmSystemTemplate): string {
    if (tpl.triggerUnit === 'event') return 'Evento Imediato';
    if (tpl.triggerUnit === 'trades') return `>= ${tpl.triggerValue} trades`;
    if (tpl.triggerUnit === 'hours') return `>= ${tpl.triggerValue}h`;
    return `>= ${tpl.triggerValue} dia(s)`;
}

export const CrmTemplatesTab = () => {
    const [templates, setTemplates] = useState<CrmSystemTemplate[]>([]);
    const [summary, setSummary] = useState<TemplatesSummary | null>(null);
    const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
    const [loading, setLoading] = useState(true);
    const [runningSweep, setRunningSweep] = useState(false);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Editor modal state
    const [editing, setEditing] = useState<CrmSystemTemplate | null>(null);
    const [savingEdit, setSavingEdit] = useState(false);
    const [previewData, setPreviewData] = useState<{
        subject: string;
        html: string;
        pushTitle: string;
        pushBody: string;
        ctaUrl: string;
    } | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [testEmail, setTestEmail] = useState('');
    const [sendingTest, setSendingTest] = useState(false);

    const loadTemplates = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/admin/crm/templates');
            setTemplates(Array.isArray(data?.templates) ? data.templates : []);
            setSummary(data?.summary || null);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar templates do CRM.',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadTemplates();
    }, [loadTemplates]);

    const handleToggleEnabled = async (tpl: CrmSystemTemplate) => {
        setBusyKey(tpl.key);
        try {
            const { data } = await api.patch(`/admin/crm/templates/${tpl.key}`, {
                enabled: !tpl.enabled,
            });
            setTemplates((prev) => prev.map((t) => (t.key === tpl.key ? data : t)));
            setBanner({
                tone: data.enabled ? 'success' : 'warning',
                message: `Gatilho "${tpl.name}" ${data.enabled ? 'ativado' : 'pausado'}.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao atualizar estado do gatilho.',
            });
        } finally {
            setBusyKey(null);
        }
    };

    const handleRunSweep = async () => {
        setRunningSweep(true);
        try {
            const { data } = await api.post('/admin/crm/templates/run-sweep');
            setBanner({
                tone: 'success',
                message: `Varredura executada: ${data?.evaluatedUsers ?? 0} usuarios avaliados, ${data?.totalDispatched ?? 0} comunicacoes enviadas.`,
            });
            await loadTemplates();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao executar varredura de retencao.',
            });
        } finally {
            setRunningSweep(false);
        }
    };

    const openEditor = async (tpl: CrmSystemTemplate) => {
        setEditing({ ...tpl });
        setPreviewData(null);
        setPreviewLoading(true);
        try {
            const { data } = await api.post(`/admin/crm/templates/${tpl.key}/preview`, {});
            setPreviewData(data);
        } catch {
            // ignore
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleSaveEdit = async () => {
        if (!editing) return;
        setSavingEdit(true);
        try {
            const { data } = await api.patch(`/admin/crm/templates/${editing.key}`, {
                enabled: editing.enabled,
                triggerValue: Number(editing.triggerValue) || 1,
                cooldownHours: Number(editing.cooldownHours) || 24,
                sendEmail: editing.sendEmail,
                sendPush: editing.sendPush,
                sendInApp: editing.sendInApp,
                tone: editing.tone,
                name: editing.name,
                subject: editing.subject,
                eyebrow: editing.eyebrow,
                headline: editing.headline,
                body: editing.body,
                pushTitle: editing.pushTitle,
                pushBody: editing.pushBody,
                ctaLabel: editing.ctaLabel,
                ctaUrl: editing.ctaUrl,
            });
            setTemplates((prev) => prev.map((t) => (t.key === data.key ? data : t)));
            setEditing(data);
            const prevRes = await api.post(`/admin/crm/templates/${data.key}/preview`, {});
            setPreviewData(prevRes.data);
            setBanner({
                tone: 'success',
                message: `Template "${data.name}" guardado com sucesso.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao guardar configuracao.',
            });
        } finally {
            setSavingEdit(false);
        }
    };

    const handleResetEdit = async () => {
        if (!editing) return;
        setSavingEdit(true);
        try {
            const { data } = await api.post(`/admin/crm/templates/${editing.key}/reset`);
            setTemplates((prev) => prev.map((t) => (t.key === data.key ? data : t)));
            setEditing(data);
            const prevRes = await api.post(`/admin/crm/templates/${data.key}/preview`, {});
            setPreviewData(prevRes.data);
            setBanner({
                tone: 'info',
                message: `Template "${data.name}" restaurado para o padrao.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao restaurar template.',
            });
        } finally {
            setSavingEdit(false);
        }
    };

    const handleSendTest = async () => {
        if (!editing || !testEmail.trim()) return;
        setSendingTest(true);
        try {
            const { data } = await api.post(`/admin/crm/templates/${editing.key}/test`, {
                email: testEmail.trim(),
            });
            setBanner({
                tone: 'success',
                message: `E-mail de teste enviado para ${data?.sentTo || testEmail} (${editing.key}).`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao enviar e-mail de teste.',
            });
        } finally {
            setSendingTest(false);
        }
    };

    const filteredTemplates =
        categoryFilter === 'ALL'
            ? templates
            : templates.filter((t) => t.category === categoryFilter);

    if (loading) {
        return <AdminLoadingState label="Carregando templates e gatilhos do CRM..." />;
    }

    return (
        <div className="space-y-6">
            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <AdminStatCard
                    label="Gatilhos Ativos"
                    value={`${summary?.enabledTemplates ?? 0} / ${summary?.totalTemplates ?? 0}`}
                    hint="Regras automaticas no CRM"
                    icon={<SlidersHorizontal className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Disparos Acumulados"
                    value={String(summary?.totalSent ?? 0)}
                    hint="E-mails, Push e In-App"
                    icon={<Send className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Traders com Web Push"
                    value={String(summary?.activePushUsers ?? 0)}
                    hint={`${summary?.activePushDevices ?? 0} dispositivos ativos`}
                    icon={<Smartphone className="h-4 w-4" />}
                    tone="warning"
                />
                <AdminStatCard
                    label="Taxa de Clique (Push)"
                    value={`${summary?.pushClickRate ?? 0}%`}
                    hint="Nos ultimos 400 envios"
                    icon={<Activity className="h-4 w-4" />}
                    tone="info"
                />
            </div>

            {/* Filters & Action Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {Object.entries(CATEGORY_META).map(([catKey, meta]) => (
                        <button
                            key={catKey}
                            type="button"
                            onClick={() => setCategoryFilter(catKey)}
                            className={cn(
                                'rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-all cursor-pointer',
                                categoryFilter === catKey
                                    ? 'bg-accent text-accent-on border-accent shadow-sm'
                                    : 'bg-surface border-line text-fg-muted hover:text-fg hover:border-line-strong',
                            )}
                        >
                            {meta.label}
                        </button>
                    ))}
                </div>

                <Button
                    variant="brand"
                    size="sm"
                    onClick={handleRunSweep}
                    disabled={runningSweep}
                    icon={<Play className="h-3.5 w-3.5" />}
                >
                    {runningSweep ? 'Executando...' : 'Executar Varredura 7d Agora'}
                </Button>
            </div>

            {/* Templates Grid */}
            <AdminSectionCard
                title="Templates & Gatilhos"
                subtitle="Regras de retenção, cooldowns e canais"
                icon={<Sparkles className="h-4 w-4" />}
            >
                {filteredTemplates.length === 0 ? (
                    <AdminEmptyState
                        title="Nenhum template encontrado nesta categoria"
                        description="Selecione outra categoria ou recarregue os templates."
                    />
                ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {filteredTemplates.map((tpl) => {
                            const catMeta = CATEGORY_META[tpl.category] || CATEGORY_META.ALL;
                            return (
                                <div
                                    key={tpl.key}
                                    className={cn(
                                        'rounded-2xl border p-4 transition-all flex flex-col justify-between gap-4',
                                        tpl.enabled
                                            ? 'border-line bg-surface hover:border-accent/40'
                                            : 'border-line/60 bg-canvas-subtle opacity-75',
                                    )}
                                >
                                    <div className="space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <AdminBadge tone={catMeta.tone}>
                                                        {catMeta.label}
                                                    </AdminBadge>
                                                    <AdminBadge tone="neutral">
                                                        {formatTriggerBadge(tpl)}
                                                    </AdminBadge>
                                                    <AdminBadge tone="neutral">
                                                        Cooldown {tpl.cooldownHours}h
                                                    </AdminBadge>
                                                </div>
                                                <h4 className="text-sm font-bold text-fg leading-snug">
                                                    {tpl.name}
                                                </h4>
                                            </div>

                                            <button
                                                type="button"
                                                disabled={busyKey === tpl.key}
                                                onClick={() => handleToggleEnabled(tpl)}
                                                className={cn(
                                                    'shrink-0 rounded-full px-3 py-1 text-[11px] font-bold border transition-colors cursor-pointer',
                                                    tpl.enabled
                                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                                                        : 'bg-surface-2 text-fg-subtle border-line hover:text-fg',
                                                )}
                                            >
                                                {tpl.enabled ? 'Ativo' : 'Pausado'}
                                            </button>
                                        </div>

                                        {tpl.description && (
                                            <p className="text-xs text-fg-muted leading-relaxed">
                                                {tpl.description}
                                            </p>
                                        )}

                                        <div className="rounded-xl bg-canvas-subtle border border-line/70 p-2.5 space-y-1 text-[11px]">
                                            <div className="flex items-center gap-1.5 text-fg">
                                                <Mail className="h-3.5 w-3.5 text-accent-fg shrink-0" />
                                                <span className="font-semibold truncate">
                                                    {tpl.subject}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-fg-muted">
                                                <BellRing className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                                <span className="truncate">
                                                    {tpl.pushTitle} — {tpl.pushBody}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
                                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-subtle">
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border',
                                                    tpl.sendEmail
                                                        ? 'border-accent/30 text-accent-fg bg-accent/10'
                                                        : 'border-line text-fg-subtle line-through',
                                                )}
                                            >
                                                <Mail className="h-3 w-3" /> Email
                                            </span>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border',
                                                    tpl.sendPush
                                                        ? 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10'
                                                        : 'border-line text-fg-subtle line-through',
                                                )}
                                            >
                                                <BellRing className="h-3 w-3" /> Push
                                            </span>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border',
                                                    tpl.sendInApp
                                                        ? 'border-blue-500/30 text-blue-400 bg-blue-500/10'
                                                        : 'border-line text-fg-subtle line-through',
                                                )}
                                            >
                                                <CheckCircle2 className="h-3 w-3" /> In-App
                                            </span>
                                            <span className="inline-flex items-center gap-1 ml-1">
                                                <Clock className="h-3 w-3" /> {tpl.sentCount} envios
                                                {tpl.lastTriggeredAt
                                                    ? ` · ${formatShortDate(tpl.lastTriggeredAt)}`
                                                    : ''}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => openEditor(tpl)}
                                                icon={<Edit3 className="h-3.5 w-3.5" />}
                                            >
                                                Configurar & Testar
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </AdminSectionCard>

            {/* Configurator + Preview Modal */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                    <div className="bg-surface border border-line rounded-3xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
                        {/* Modal Header */}
                        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-line">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-mono uppercase tracking-wider text-accent-fg">
                                        {editing.key}
                                    </span>
                                    <AdminBadge tone={editing.enabled ? 'success' : 'neutral'}>
                                        {editing.enabled ? 'Ativo' : 'Pausado'}
                                    </AdminBadge>
                                </div>
                                <h3 className="text-base font-bold text-fg mt-0.5">
                                    {editing.name}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="rounded-xl p-2 text-fg-muted hover:bg-surface-2 hover:text-fg cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Modal Body (Left Editor + Right Preview) */}
                        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-line">
                            {/* Left: Form */}
                            <div className="p-6 space-y-4">
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    <label className="space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">
                                            Limiar ({editing.triggerUnit})
                                        </span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={365}
                                            value={editing.triggerValue}
                                            onChange={(e) =>
                                                setEditing({
                                                    ...editing,
                                                    triggerValue: Number(e.target.value) || 1,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">
                                            Cooldown (horas)
                                        </span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={8760}
                                            value={editing.cooldownHours}
                                            onChange={(e) =>
                                                setEditing({
                                                    ...editing,
                                                    cooldownHours: Number(e.target.value) || 24,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Tom visual</span>
                                        <select
                                            value={editing.tone}
                                            onChange={(e) =>
                                                setEditing({ ...editing, tone: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        >
                                            <option value="blue">Blue (Informativo)</option>
                                            <option value="emerald">Emerald (Sucesso/Foco)</option>
                                            <option value="amber">Amber (Retencao/Aviso)</option>
                                            <option value="crimson">Crimson (Risco Critico)</option>
                                            <option value="slate">Slate (Neutro)</option>
                                        </select>
                                    </label>
                                </div>

                                {/* Channels */}
                                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-canvas-subtle p-3 text-xs">
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editing.enabled}
                                            onChange={(e) =>
                                                setEditing({ ...editing, enabled: e.target.checked })
                                            }
                                        />
                                        <span className="font-semibold text-fg">Gatilho Ativo</span>
                                    </label>
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editing.sendEmail}
                                            onChange={(e) =>
                                                setEditing({
                                                    ...editing,
                                                    sendEmail: e.target.checked,
                                                })
                                            }
                                        />
                                        <span>Enviar E-mail</span>
                                    </label>
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editing.sendPush}
                                            onChange={(e) =>
                                                setEditing({ ...editing, sendPush: e.target.checked })
                                            }
                                        />
                                        <span>Enviar Web Push</span>
                                    </label>
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editing.sendInApp}
                                            onChange={(e) =>
                                                setEditing({
                                                    ...editing,
                                                    sendInApp: e.target.checked,
                                                })
                                            }
                                        />
                                        <span>Alerta In-App</span>
                                    </label>
                                </div>

                                {summary?.availableVariables && (
                                    <div className="space-y-1">
                                        <span className="text-[11px] font-semibold text-fg-subtle">
                                            Variaveis disponiveis (clique para copiar):
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {summary.availableVariables.map((v) => (
                                                <button
                                                    key={v.token}
                                                    type="button"
                                                    title={v.description}
                                                    onClick={() =>
                                                        navigator.clipboard?.writeText(v.token)
                                                    }
                                                    className="rounded-lg border border-line bg-canvas-subtle px-2 py-0.5 text-[10.5px] font-mono text-accent-fg hover:border-accent cursor-pointer"
                                                >
                                                    {v.token}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <label className="block space-y-1 text-xs">
                                    <span className="font-semibold text-fg-muted">Assunto do E-mail</span>
                                    <input
                                        type="text"
                                        value={editing.subject}
                                        onChange={(e) =>
                                            setEditing({ ...editing, subject: e.target.value })
                                        }
                                        className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                    />
                                </label>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Eyebrow</span>
                                        <input
                                            type="text"
                                            value={editing.eyebrow}
                                            onChange={(e) =>
                                                setEditing({ ...editing, eyebrow: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Titulo Principal</span>
                                        <input
                                            type="text"
                                            value={editing.headline}
                                            onChange={(e) =>
                                                setEditing({ ...editing, headline: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                </div>

                                <label className="block space-y-1 text-xs">
                                    <span className="font-semibold text-fg-muted">Corpo do E-mail</span>
                                    <textarea
                                        rows={4}
                                        value={editing.body}
                                        onChange={(e) =>
                                            setEditing({ ...editing, body: e.target.value })
                                        }
                                        className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                    />
                                </label>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Titulo Web Push</span>
                                        <input
                                            type="text"
                                            value={editing.pushTitle}
                                            onChange={(e) =>
                                                setEditing({ ...editing, pushTitle: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Botao CTA</span>
                                        <input
                                            type="text"
                                            value={editing.ctaLabel}
                                            onChange={(e) =>
                                                setEditing({ ...editing, ctaLabel: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Mensagem Web Push</span>
                                        <input
                                            type="text"
                                            value={editing.pushBody}
                                            onChange={(e) =>
                                                setEditing({ ...editing, pushBody: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs text-fg"
                                        />
                                    </label>
                                    <label className="block space-y-1 text-xs">
                                        <span className="font-semibold text-fg-muted">Rota CTA</span>
                                        <input
                                            type="text"
                                            value={editing.ctaUrl}
                                            onChange={(e) =>
                                                setEditing({ ...editing, ctaUrl: e.target.value })
                                            }
                                            className="w-full rounded-xl border border-line bg-canvas-subtle px-3 py-2 text-xs font-mono text-fg"
                                        />
                                    </label>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleResetEdit}
                                        disabled={savingEdit}
                                        icon={<RotateCcw className="h-3.5 w-3.5" />}
                                    >
                                        Restaurar Padrao
                                    </Button>
                                    <Button
                                        variant="brand"
                                        size="sm"
                                        onClick={handleSaveEdit}
                                        disabled={savingEdit}
                                    >
                                        {savingEdit ? 'Guardando...' : 'Guardar Alteracoes'}
                                    </Button>
                                </div>
                            </div>

                            {/* Right: Live Email & Push Preview + Test Email */}
                            <div className="p-6 space-y-4 bg-canvas-subtle/50 flex flex-col">
                                <div className="flex items-center justify-between gap-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-fg-muted flex items-center gap-1.5">
                                        <Eye className="h-3.5 w-3.5" />
                                        Pre-visualizacao ao Vivo
                                    </h4>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="email"
                                            placeholder="email-teste@dominio.com"
                                            value={testEmail}
                                            onChange={(e) => setTestEmail(e.target.value)}
                                            className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-fg w-48"
                                        />
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            disabled={sendingTest || !testEmail.trim()}
                                            onClick={handleSendTest}
                                            icon={<Send className="h-3.5 w-3.5" />}
                                        >
                                            {sendingTest ? 'Enviando...' : 'Enviar Teste'}
                                        </Button>
                                    </div>
                                </div>

                                {/* Simulated Web Push Card */}
                                {previewData && (
                                    <div className="rounded-2xl border border-line bg-surface p-3.5 space-y-1">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle flex items-center gap-1.5">
                                            <BellRing className="h-3 w-3 text-accent-fg" />
                                            Previa Web Push (Android / Desktop / iOS)
                                        </div>
                                        <div className="text-xs font-bold text-fg">
                                            {previewData.pushTitle}
                                        </div>
                                        <div className="text-[11px] text-fg-muted">
                                            {previewData.pushBody}
                                        </div>
                                    </div>
                                )}

                                {/* Simulated Email Preview */}
                                <div className="flex-1 min-h-[360px] rounded-2xl border border-line bg-white overflow-hidden">
                                    {previewLoading ? (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-500">
                                            Renderizando HTML institucional...
                                        </div>
                                    ) : previewData?.html ? (
                                        <iframe
                                            title="Pre-visualizacao de E-mail CRM"
                                            srcDoc={previewData.html}
                                            className="w-full h-full min-h-[380px] border-0"
                                            sandbox=""
                                        />
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-500">
                                            Guarde para atualizar a pre-visualizacao.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
