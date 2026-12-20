import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ArrowLeft,
    ArrowUpRight,
    BellRing,
    Check,
    CheckCircle2,
    Copy,
    Download,
    FileCode2,
    Monitor,
    Play,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    Send,
    Smartphone,
    Sparkles,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminSkeletonGrid,
} from './components/AdminPrimitives';
import { cn } from '../../lib/cn';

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
        | 'CALENDAR'
        | 'TRADING_COACH';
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

interface TemplatePreviewData {
    subject: string;
    html: string;
    pushTitle: string;
    pushBody: string;
    ctaUrl: string;
    fromAddress?: string;
    senderRole?: string;
    replyTo?: string;
}

type StudioTab = 'preview' | 'html' | 'text' | 'push';

const TONE_ACCENT_BAR: Record<string, string> = {
    emerald: 'bg-[#0d8a3f]',
    blue: 'bg-blue-600',
    indigo: 'bg-indigo-600',
    amber: 'bg-amber-500',
    crimson: 'bg-rose-600',
    rose: 'bg-rose-600',
    slate: 'bg-slate-600',
};

const CATEGORY_GROUPS: Array<{
    title: string;
    categories: CrmSystemTemplate['category'][];
}> = [
    {
        title: 'Coach de Execução & Mercado',
        categories: ['TRADING_COACH'],
    },
    {
        title: 'Onboarding & Convites',
        categories: ['ONBOARDING', 'TRIAL_INVITE', 'SYNC'],
    },
    {
        title: 'Retenção & Win-back',
        categories: ['RETENTION_7D', 'WINBACK_EXPIRED', 'BEHAVIORAL'],
    },
    {
        title: 'Soluções, IA & Calendário',
        categories: ['SOLUTIONS', 'CALENDAR'],
    },
];

function formatTriggerBadge(tpl: CrmSystemTemplate): string {
    if (tpl.triggerUnit === 'event') return 'Evento imediato';
    if (tpl.triggerUnit === 'trades') return `>= ${tpl.triggerValue} trades`;
    if (tpl.triggerUnit === 'hours') return `>= ${tpl.triggerValue}h`;
    return `>= ${tpl.triggerValue}d`;
}

export const AdminEmailTemplates = () => {
    const [templates, setTemplates] = useState<CrmSystemTemplate[]>([]);
    const [summary, setSummary] = useState<TemplatesSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [activeKey, setActiveKey] = useState<string | null>(null);
    const [draft, setDraft] = useState<CrmSystemTemplate | null>(null);

    const [preview, setPreview] = useState<TemplatePreviewData | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [studioTab, setStudioTab] = useState<StudioTab>('preview');
    const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
    const [previewLocale, setPreviewLocale] = useState<'pt' | 'en'>('pt');

    const [saving, setSaving] = useState(false);
    const [busyToggleKey, setBusyToggleKey] = useState<string | null>(null);
    const [runningSweep, setRunningSweep] = useState(false);
    const [copiedHtml, setCopiedHtml] = useState(false);
    const [testEmail, setTestEmail] = useState('');
    const [sendingTest, setSendingTest] = useState(false);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    const loadPreview = useCallback(
        async (tpl: CrmSystemTemplate, locale: 'pt' | 'en' = previewLocale) => {
            setPreviewLoading(true);
            try {
                const { data } = await api.post(`/admin/crm/templates/${tpl.key}/preview`, {
                    locale,
                    variables: {
                        subject: tpl.subject,
                        eyebrow: tpl.eyebrow,
                        headline: tpl.headline,
                        body: tpl.body,
                        pushTitle: tpl.pushTitle,
                        pushBody: tpl.pushBody,
                        ctaLabel: tpl.ctaLabel,
                        ctaUrl: tpl.ctaUrl,
                        tone: tpl.tone,
                    },
                });
                setPreview(data || null);
            } catch {
                // ignore preview error
            } finally {
                setPreviewLoading(false);
            }
        },
        [previewLocale],
    );

    const loadTemplates = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/admin/crm/templates');
            const list: CrmSystemTemplate[] = Array.isArray(data?.templates) ? data.templates : [];
            setTemplates(list);
            setSummary(data?.summary || null);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar templates.',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadTemplates();
    }, [loadTemplates]);

    useEffect(() => {
        if (!activeKey) {
            setDraft(null);
            setPreview(null);
            return;
        }
        const found = templates.find((t) => t.key === activeKey);
        if (found) {
            setDraft({ ...found });
            void loadPreview(found, previewLocale);
        }
    }, [activeKey, templates, previewLocale, loadPreview]);

    const filteredTemplates = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return templates;
        return templates.filter(
            (t) =>
                t.name.toLowerCase().includes(q) ||
                t.key.toLowerCase().includes(q) ||
                t.subject.toLowerCase().includes(q),
        );
    }, [templates, search]);

    const handleToggleEnabled = async (tpl: CrmSystemTemplate) => {
        setBusyToggleKey(tpl.key);
        try {
            const { data } = await api.patch(`/admin/crm/templates/${tpl.key}`, {
                enabled: !tpl.enabled,
            });
            setTemplates((prev) => prev.map((t) => (t.key === data.key ? data : t)));
            setBanner({
                tone: data.enabled ? 'success' : 'warning',
                message: `Template "${tpl.name}" ${data.enabled ? 'ativado' : 'pausado'}.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao alternar estado.',
            });
        } finally {
            setBusyToggleKey(null);
        }
    };

    const handleSave = async () => {
        if (!draft) return;
        setSaving(true);
        try {
            const { data } = await api.patch(`/admin/crm/templates/${draft.key}`, {
                enabled: draft.enabled,
                triggerValue: Number(draft.triggerValue) || 1,
                cooldownHours: Number(draft.cooldownHours) || 24,
                sendEmail: draft.sendEmail,
                sendPush: draft.sendPush,
                sendInApp: draft.sendInApp,
                tone: draft.tone,
                name: draft.name,
                subject: draft.subject,
                eyebrow: draft.eyebrow,
                headline: draft.headline,
                body: draft.body,
                pushTitle: draft.pushTitle,
                pushBody: draft.pushBody,
                ctaLabel: draft.ctaLabel,
                ctaUrl: draft.ctaUrl,
            });
            setTemplates((prev) => prev.map((t) => (t.key === data.key ? data : t)));
            setDraft(data);
            void loadPreview(data, previewLocale);
            setBanner({
                tone: 'success',
                message: `Template "${data.name}" salvo com sucesso.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao guardar alterações.',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleReset = async () => {
        if (!draft) return;
        setSaving(true);
        try {
            const { data } = await api.post(`/admin/crm/templates/${draft.key}/reset`, {});
            setTemplates((prev) => prev.map((t) => (t.key === data.key ? data : t)));
            setDraft(data);
            void loadPreview(data, previewLocale);
            setBanner({
                tone: 'info',
                message: `Template "${data.name}" restaurado ao padrão original.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao restaurar padrão.',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSendTest = async () => {
        if (!draft || !testEmail.trim()) return;
        setSendingTest(true);
        try {
            await api.post(`/admin/crm/templates/${draft.key}/test`, {
                email: testEmail.trim(),
                locale: previewLocale,
            });
            setBanner({
                tone: 'success',
                message: `E-mail de teste enviado para ${testEmail.trim()}.`,
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao enviar teste.',
            });
        } finally {
            setSendingTest(false);
        }
    };

    const handleRunSweep = async () => {
        setRunningSweep(true);
        try {
            const { data } = await api.post('/admin/crm/templates/run-sweep', {});
            setBanner({
                tone: 'success',
                message: `Varredura concluída: ${data?.evaluatedUsers ?? 0} avaliados, ${data?.totalDispatched ?? 0} envios.`,
            });
            void loadTemplates();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao executar varredura.',
            });
        } finally {
            setRunningSweep(false);
        }
    };

    const handleCopyHtml = async () => {
        if (!preview?.html) return;
        try {
            await navigator.clipboard.writeText(preview.html);
            setCopiedHtml(true);
            window.setTimeout(() => setCopiedHtml(false), 2000);
        } catch {
            // ignore clipboard failure
        }
    };

    const handleDownloadHtml = () => {
        if (!preview?.html || !draft) return;
        const blob = new Blob([preview.html], { type: 'text/html;charset=utf-8' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `torex-${draft.key.toLowerCase()}-${previewLocale}.html`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    };

    const insertTokenIntoBody = (token: string) => {
        if (!draft) return;
        setDraft({ ...draft, body: `${draft.body}${draft.body ? ' ' : ''}${token}` });
    };

    if (loading && templates.length === 0) {
        return <AdminSkeletonGrid cards={4} />;
    }

    // MODE B: Interactive Split Studio
    if (activeKey && draft) {
        const plainTextPreview = [
            `ASSUNTO: ${preview?.subject || draft.subject}`,
            '',
            draft.eyebrow,
            draft.headline,
            '',
            draft.body,
            '',
            `${draft.ctaLabel}: ${preview?.ctaUrl || draft.ctaUrl}`,
        ].join('\n');

        return (
            <div className="space-y-6 pb-10">
                {/* Studio Top Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <button
                            type="button"
                            onClick={() => setActiveKey(null)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg cursor-pointer mb-1"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Todos os templates
                        </button>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0d8a3f]">
                            {draft.category} / EMAIL STUDIO
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-fg">
                            {draft.name}
                        </h1>
                        {draft.description && (
                            <p className="text-sm text-fg-muted">{draft.description}</p>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            disabled={busyToggleKey === draft.key}
                            onClick={() => void handleToggleEnabled(draft)}
                            className={cn(
                                'rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors',
                                draft.enabled
                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-line/20 bg-surface text-fg-muted',
                            )}
                        >
                            {draft.enabled ? 'Ativo' : 'Pausado'}
                        </button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() => void handleReset()}
                            icon={<RotateCcw className="h-3.5 w-3.5" />}
                        >
                            Restaurar
                        </Button>
                        <Button
                            variant="primary"
                            size="sm"
                            disabled={saving}
                            onClick={() => void handleSave()}
                            icon={<Save className="h-3.5 w-3.5" />}
                        >
                            {saving ? 'A guardar...' : 'Guardar'}
                        </Button>
                    </div>
                </div>

                {banner && (
                    <AdminBanner
                        tone={banner.tone}
                        message={banner.message}
                        onDismiss={() => setBanner(null)}
                    />
                )}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    {/* Left Form Panel (~4/12): Make it yours */}
                    <div className="xl:col-span-4 space-y-4">
                        <div className="rounded-2xl border border-line/15 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-3.5">
                            <div>
                                <h2 className="text-[15px] font-semibold text-fg">
                                    Personalizar
                                </h2>
                                <p className="text-xs text-fg-muted">
                                    Edite texto, variáveis e gatilho de disparo
                                </p>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5">
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Gatilho ({draft.triggerUnit})
                                    </label>
                                    <Input
                                        type="number"
                                        min={0}
                                        value={draft.triggerValue}
                                        onChange={(e) =>
                                            setDraft({
                                                ...draft,
                                                triggerValue: Number(e.target.value),
                                            })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Cooldown (h)
                                    </label>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={draft.cooldownHours}
                                        onChange={(e) =>
                                            setDraft({
                                                ...draft,
                                                cooldownHours: Number(e.target.value),
                                            })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Cor
                                    </label>
                                    <select
                                        value={draft.tone}
                                        onChange={(e) =>
                                            setDraft({ ...draft, tone: e.target.value })
                                        }
                                        className="h-9 w-full rounded-xl border border-line/20 bg-canvas px-2 text-xs text-fg focus:outline-none"
                                    >
                                        <option value="emerald">Verde</option>
                                        <option value="indigo">Índigo</option>
                                        <option value="amber">Âmbar</option>
                                        <option value="rose">Rosa</option>
                                        <option value="slate">Neutro</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                    Assunto
                                </label>
                                <Input
                                    value={draft.subject}
                                    onChange={(e) =>
                                        setDraft({ ...draft, subject: e.target.value })
                                    }
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Eyebrow
                                    </label>
                                    <Input
                                        value={draft.eyebrow}
                                        onChange={(e) =>
                                            setDraft({ ...draft, eyebrow: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Título (Headline)
                                    </label>
                                    <Input
                                        value={draft.headline}
                                        onChange={(e) =>
                                            setDraft({ ...draft, headline: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between gap-2">
                                    <label className="text-[11px] font-medium text-fg-muted">
                                        Corpo da Mensagem
                                    </label>
                                    {summary?.availableVariables && (
                                        <div className="flex flex-wrap gap-1 justify-end">
                                            {summary.availableVariables.slice(0, 4).map((v) => (
                                                <button
                                                    key={v.token}
                                                    type="button"
                                                    onClick={() => insertTokenIntoBody(v.token)}
                                                    title={v.description}
                                                    className="rounded border border-line/20 bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-fg-muted hover:text-emerald-600 cursor-pointer"
                                                >
                                                    {v.token}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <textarea
                                    rows={4}
                                    value={draft.body}
                                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                                    className="w-full rounded-xl border border-line/20 bg-canvas p-3 text-xs text-fg focus:border-emerald-600 focus:outline-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        Botão CTA
                                    </label>
                                    <Input
                                        value={draft.ctaLabel}
                                        onChange={(e) =>
                                            setDraft({ ...draft, ctaLabel: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-fg-muted">
                                        URL CTA
                                    </label>
                                    <Input
                                        value={draft.ctaUrl}
                                        onChange={(e) =>
                                            setDraft({ ...draft, ctaUrl: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {[
                                    { key: 'sendEmail' as const, label: 'E-mail' },
                                    { key: 'sendPush' as const, label: 'Web Push' },
                                    { key: 'sendInApp' as const, label: 'In-App' },
                                ].map((ch) => {
                                    const active = draft[ch.key];
                                    return (
                                        <button
                                            key={ch.key}
                                            type="button"
                                            onClick={() =>
                                                setDraft({ ...draft, [ch.key]: !active })
                                            }
                                            className={cn(
                                                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer',
                                                active
                                                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                                    : 'border-line/20 bg-canvas text-fg-muted',
                                            )}
                                        >
                                            {active && <CheckCircle2 className="h-3 w-3" />}
                                            {ch.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Right Column (~8/12): Envelope Card + Preview Studio + Action Bar */}
                    <div className="xl:col-span-8 space-y-4">
                        {/* Envelope Metadata Card */}
                        <div className="rounded-2xl border border-line/15 bg-surface px-5 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-1">
                            <div className="text-xs text-fg-muted">
                                De:{' '}
                                <span className="font-medium text-fg">
                                    {preview?.fromAddress ||
                                        'Equipa Torex Journal <team@torexjournal.com>'}
                                </span>
                                {preview?.replyTo ? (
                                    <span className="ml-2 text-fg-subtle">
                                        (Responder para: {preview.replyTo})
                                    </span>
                                ) : null}
                            </div>
                            <div className="text-sm font-semibold text-fg">
                                {preview?.subject || draft.subject}
                            </div>
                            <div className="text-xs text-fg-subtle truncate">
                                Push: {preview?.pushTitle || draft.pushTitle} —{' '}
                                {preview?.pushBody || draft.pushBody}
                            </div>
                        </div>

                        {/* Preview / Code Card */}
                        <div className="rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/12 px-5 py-3">
                                <div className="inline-flex rounded-xl border border-line/15 bg-surface-2/80 p-1 text-xs">
                                    {(
                                        [
                                            ['preview', 'Preview'],
                                            ['html', 'HTML'],
                                            ['text', 'Texto'],
                                            ['push', 'Web Push'],
                                        ] as Array<[StudioTab, string]>
                                    ).map(([id, label]) => (
                                        <button
                                            key={id}
                                            type="button"
                                            onClick={() => setStudioTab(id)}
                                            className={cn(
                                                'px-3 py-1 rounded-lg font-medium cursor-pointer transition-colors',
                                                studioTab === id
                                                    ? 'bg-surface text-fg font-semibold shadow-xs'
                                                    : 'text-fg-muted hover:text-fg',
                                            )}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex items-center gap-2">
                                    <div className="inline-flex rounded-lg border border-line/15 bg-surface-2/80 p-0.5 text-xs">
                                        <button
                                            type="button"
                                            onClick={() => setPreviewDevice('desktop')}
                                            className={cn(
                                                'rounded-md p-1.5 cursor-pointer',
                                                previewDevice === 'desktop'
                                                    ? 'bg-surface text-fg shadow-xs'
                                                    : 'text-fg-muted',
                                            )}
                                            title="Desktop"
                                        >
                                            <Monitor className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewDevice('mobile')}
                                            className={cn(
                                                'rounded-md p-1.5 cursor-pointer',
                                                previewDevice === 'mobile'
                                                    ? 'bg-surface text-fg shadow-xs'
                                                    : 'text-fg-muted',
                                            )}
                                            title="Mobile"
                                        >
                                            <Smartphone className="h-3.5 w-3.5" />
                                        </button>
                                    </div>

                                    <div className="inline-flex rounded-lg border border-line/15 bg-surface-2/80 p-0.5 text-[11px]">
                                        {(['pt', 'en'] as const).map((loc) => (
                                            <button
                                                key={loc}
                                                type="button"
                                                onClick={() => setPreviewLocale(loc)}
                                                className={cn(
                                                    'rounded-md px-2 py-1 font-semibold uppercase cursor-pointer',
                                                    previewLocale === loc
                                                        ? 'bg-surface text-fg shadow-xs'
                                                        : 'text-fg-muted',
                                                )}
                                            >
                                                {loc}
                                            </button>
                                        ))}
                                    </div>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={previewLoading}
                                        onClick={() => void loadPreview(draft, previewLocale)}
                                    >
                                        <RefreshCw
                                            className={cn(
                                                'h-3.5 w-3.5',
                                                previewLoading && 'animate-spin',
                                            )}
                                        />
                                    </Button>
                                </div>
                            </div>

                            <div className="bg-[#f1f3f5] dark:bg-zinc-950 p-5 flex justify-center min-h-[480px]">
                                {studioTab === 'preview' && preview?.html && (
                                    <iframe
                                        title="Preview HTML Template"
                                        sandbox=""
                                        srcDoc={preview.html}
                                        className={cn(
                                            'rounded-xl border border-line/15 bg-white shadow-sm transition-all duration-200',
                                            previewDevice === 'mobile'
                                                ? 'w-[375px] h-[520px]'
                                                : 'w-full h-[520px]',
                                        )}
                                    />
                                )}
                                {studioTab === 'preview' && !preview?.html && (
                                    <div className="flex items-center justify-center text-xs text-fg-muted">
                                        A renderizar pré-visualização...
                                    </div>
                                )}
                                {studioTab === 'html' && (
                                    <pre className="w-full max-h-[520px] overflow-auto rounded-xl bg-zinc-900 p-4 text-[11px] font-mono text-zinc-200">
                                        {preview?.html || ''}
                                    </pre>
                                )}
                                {studioTab === 'text' && (
                                    <pre className="w-full max-h-[520px] overflow-auto rounded-xl bg-surface p-5 text-xs font-mono text-fg whitespace-pre-wrap">
                                        {plainTextPreview}
                                    </pre>
                                )}
                                {studioTab === 'push' && (
                                    <div className="flex items-center justify-center w-full">
                                        <div className="w-full max-w-md rounded-2xl border border-line/15 bg-surface p-5 shadow-md space-y-3">
                                            <div className="flex items-center gap-2 text-xs font-semibold text-[#0d8a3f]">
                                                <BellRing className="h-4 w-4" />
                                                Preview Web Push
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-medium text-fg-muted">
                                                    Título Push
                                                </label>
                                                <Input
                                                    value={draft.pushTitle}
                                                    onChange={(e) =>
                                                        setDraft({
                                                            ...draft,
                                                            pushTitle: e.target.value,
                                                        })
                                                    }
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-medium text-fg-muted">
                                                    Corpo Push
                                                </label>
                                                <Input
                                                    value={draft.pushBody}
                                                    onChange={(e) =>
                                                        setDraft({
                                                            ...draft,
                                                            pushBody: e.target.value,
                                                        })
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Bottom Export & Test Action Bar */}
                        <div className="rounded-2xl border border-line/15 bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => void handleCopyHtml()}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0d7a3e] hover:bg-[#0b6633] px-4 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
                                >
                                    {copiedHtml ? (
                                        <Check className="h-3.5 w-3.5" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedHtml ? 'HTML Copiado' : 'Copiar HTML'}
                                </button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleDownloadHtml}
                                    icon={<Download className="h-3.5 w-3.5" />}
                                >
                                    Download HTML
                                </Button>
                            </div>

                            <div className="flex items-center gap-2">
                                <Input
                                    type="email"
                                    value={testEmail}
                                    onChange={(e) => setTestEmail(e.target.value)}
                                    placeholder="E-mail de teste..."
                                    className="w-56"
                                />
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={sendingTest || !testEmail.trim()}
                                    onClick={() => void handleSendTest()}
                                    icon={<Send className="h-3.5 w-3.5" />}
                                >
                                    {sendingTest ? 'A enviar...' : 'Testar'}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // MODE A: Editorial Gallery Index (/email-templates)
    return (
        <div className="space-y-6 pb-10">
            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            {/* Editorial Hero Card */}
            <div className="rounded-2xl border border-line/15 bg-surface p-7 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-2.5 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0d8a3f]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Estúdio de Comunicação
                    </div>
                    <h1 className="text-3xl font-bold tracking-tight text-fg leading-tight">
                        E-mails precisos. Em cada etapa.
                    </h1>
                    <p className="text-sm text-fg-muted leading-relaxed">
                        Templates transacionais e gatilhos automáticos de retenção, sincronização e
                        Web Push com personalização ao vivo e pré-visualização HTML.
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-fg-subtle">
                        <span>
                            <strong className="text-fg">{summary?.totalTemplates ?? 0}</strong>{' '}
                            templates
                        </span>
                        <span>
                            <strong className="text-fg">{summary?.enabledTemplates ?? 0}</strong>{' '}
                            ativos
                        </span>
                        <span>
                            <strong className="text-fg">{summary?.totalSent ?? 0}</strong> envios
                        </span>
                        <span>
                            <strong className="text-fg">
                                {summary?.activePushDevices ?? 0}
                            </strong>{' '}
                            dispositivos Push
                        </span>
                        <button
                            type="button"
                            disabled={runningSweep}
                            onClick={() => void handleRunSweep()}
                            className="inline-flex items-center gap-1 font-semibold text-[#0d8a3f] hover:underline cursor-pointer"
                        >
                            <Play className="h-3 w-3" />
                            {runningSweep ? 'A executar varredura...' : 'Executar varredura agora'}
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filtrar templates..."
                            className="h-9 w-56 rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                        />
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void loadTemplates()}
                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                    />
                </div>
            </div>

            {filteredTemplates.length === 0 ? (
                <AdminEmptyState
                    icon={<FileCode2 className="h-5 w-5" />}
                    title="Nenhum template encontrado"
                    description="Ajuste o termo de pesquisa."
                />
            ) : (
                <div className="space-y-8">
                    {CATEGORY_GROUPS.map((group) => {
                        const groupItems = filteredTemplates.filter((t) =>
                            group.categories.includes(t.category),
                        );
                        if (groupItems.length === 0) return null;
                        return (
                            <section key={group.title} className="space-y-4">
                                <h2 className="text-lg font-bold tracking-tight text-fg">
                                    {group.title}
                                </h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    {groupItems.map((tpl) => {
                                        const stripeClass =
                                            TONE_ACCENT_BAR[tpl.tone] || TONE_ACCENT_BAR.emerald;
                                        return (
                                            <div
                                                key={tpl.key}
                                                onClick={() => setActiveKey(tpl.key)}
                                                className="group rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-md hover:border-line/30 transition-all overflow-hidden cursor-pointer flex flex-col"
                                            >
                                                {/* Miniature HTML Canvas Stage */}
                                                <div className="h-52 bg-[#eff1f3] dark:bg-surface-2/80 p-5 flex items-center justify-center overflow-hidden">
                                                    <div className="w-full max-w-[320px] rounded-xl bg-white dark:bg-zinc-900 border border-black/5 shadow-xs overflow-hidden transition-transform duration-200 group-hover:scale-[1.015]">
                                                        <div
                                                            className={cn('h-1 w-full', stripeClass)}
                                                        />
                                                        <div className="p-4 space-y-1.5">
                                                            <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 truncate">
                                                                {tpl.eyebrow || 'TOREX JOURNAL'}
                                                            </div>
                                                            <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                                                                {tpl.headline || tpl.name}
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                                                                {tpl.body}
                                                            </p>
                                                            <div className="pt-1.5">
                                                                <span
                                                                    className={cn(
                                                                        'inline-block rounded-md px-2.5 py-1 text-[9px] font-semibold text-white',
                                                                        stripeClass,
                                                                    )}
                                                                >
                                                                    {tpl.ctaLabel || 'Abrir'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Card Footer Metadata */}
                                                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                                                    <div>
                                                        <div className="flex items-start justify-between gap-2">
                                                            <h3 className="text-[15px] font-semibold text-fg group-hover:text-[#0d8a3f] transition-colors">
                                                                {tpl.name}
                                                            </h3>
                                                            <ArrowUpRight className="h-4 w-4 text-fg-subtle group-hover:text-[#0d8a3f] shrink-0 transition-colors" />
                                                        </div>
                                                        <p className="mt-1 text-xs text-fg-muted line-clamp-1">
                                                            {tpl.subject}
                                                        </p>
                                                    </div>

                                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <AdminBadge
                                                                tone={
                                                                    tpl.enabled
                                                                        ? 'accent'
                                                                        : 'neutral'
                                                                }
                                                            >
                                                                {tpl.enabled ? 'Ativo' : 'Pausado'}
                                                            </AdminBadge>
                                                            <AdminBadge tone="neutral">
                                                                {formatTriggerBadge(tpl)}
                                                            </AdminBadge>
                                                        </div>
                                                        <span className="text-[11px] text-fg-subtle tabular-nums">
                                                            {tpl.sentCount} envios
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
