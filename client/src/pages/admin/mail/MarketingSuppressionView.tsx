import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Megaphone, Plus, Search, Send, Trash2 } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { cn } from '../../../lib/cn';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { AdminBadge, AdminEmptyState } from '../components/AdminPrimitives';
import { CampaignItem, EmailSuppressionItem } from './types';

interface MarketingSuppressionViewProps {
    mode: 'CAMPAIGNS' | 'SUPPRESSION';
    onNotify: (tone: 'success' | 'danger' | 'info', message: string) => void;
    onRefreshOverview: () => void;
}

const REASON_LABELS: Record<string, { label: string; tone: 'danger' | 'warning' | 'info' }> = {
    HARD_BOUNCE: { label: 'Hard Bounce (550)', tone: 'danger' },
    OPT_OUT_MARKETING: { label: 'Opt-out Marketing', tone: 'warning' },
    OPT_OUT_DIGEST: { label: 'Opt-out Relatórios', tone: 'info' },
    OPT_OUT_ALL: { label: 'Opt-out Geral', tone: 'warning' },
    COMPLAINT: { label: 'Reclamação Spam', tone: 'danger' },
    MANUAL_BLOCK: { label: 'Bloqueio Manual', tone: 'danger' },
};

export function MarketingSuppressionView({
    mode,
    onNotify,
    onRefreshOverview,
}: MarketingSuppressionViewProps) {
    // Campaigns state
    const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
    const [loadingCamp, setLoadingCamp] = useState(false);
    const [campOpen, setCampOpen] = useState(false);
    const [campTitle, setCampTitle] = useState('');
    const [campMessage, setCampMessage] = useState('');
    const [campCategory, setCampCategory] = useState<'all' | 'free' | 'basic' | 'premium'>('all');
    const [campChannels, setCampChannels] = useState<string[]>(['email', 'in_app']);
    const [campScheduledAt, setCampScheduledAt] = useState('');
    const [campSaveDraft, setCampSaveDraft] = useState(false);
    const [savingCamp, setSavingCamp] = useState(false);

    // Suppression state
    const [suppressions, setSuppressions] = useState<EmailSuppressionItem[]>([]);
    const [loadingSup, setLoadingSup] = useState(false);
    const [supSearch, setSupSearch] = useState('');
    const [supReason, setSupReason] = useState('ALL');
    const [addSupEmail, setAddSupEmail] = useState('');
    const [addSupReason, setAddSupReason] = useState('MANUAL_BLOCK');

    const loadCampaigns = useCallback(async () => {
        setLoadingCamp(true);
        try {
            const { data } = await api.get('/admin/mail/campaigns');
            setCampaigns(Array.isArray(data?.campaigns) ? data.campaigns : []);
        } finally {
            setLoadingCamp(false);
        }
    }, []);

    const loadSuppressions = useCallback(async () => {
        setLoadingSup(true);
        try {
            const { data } = await api.get('/admin/mail/suppressions', {
                params: {
                    search: supSearch.trim() || undefined,
                    reason: supReason,
                    limit: 50,
                },
            });
            setSuppressions(Array.isArray(data?.items) ? data.items : []);
        } finally {
            setLoadingSup(false);
        }
    }, [supSearch, supReason]);

    useEffect(() => {
        if (mode === 'CAMPAIGNS') void loadCampaigns();
        else void loadSuppressions();
    }, [mode, loadCampaigns, loadSuppressions]);

    const handleCreateCampaign = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingCamp(true);
        try {
            await api.post('/admin/mail/campaigns', {
                title: campTitle.trim(),
                message: campMessage.trim(),
                category: campCategory,
                channels: campChannels,
                scheduledAt: campScheduledAt ? new Date(campScheduledAt).toISOString() : undefined,
                saveAsDraft: campSaveDraft,
            });
            setCampOpen(false);
            setCampTitle('');
            setCampMessage('');
            setCampScheduledAt('');
            setCampSaveDraft(false);
            onNotify('success', 'Campanha processada na fila isolada de marketing.');
            void loadCampaigns();
            onRefreshOverview();
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao criar campanha.');
        } finally {
            setSavingCamp(false);
        }
    };

    const handleAddSuppression = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!addSupEmail.trim()) return;
        try {
            await api.post('/admin/mail/suppressions', {
                email: addSupEmail.trim().toLowerCase(),
                reason: addSupReason,
                scope: addSupReason === 'OPT_OUT_MARKETING' ? 'MARKETING' : 'ALL',
            });
            setAddSupEmail('');
            onNotify('success', 'E-mail adicionado à lista de supressão.');
            void loadSuppressions();
            onRefreshOverview();
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao adicionar supressão.');
        }
    };

    const handleRemoveSuppression = async (id: string) => {
        try {
            await api.delete(`/admin/mail/suppressions/${id}`);
            setSuppressions((prev) => prev.filter((s) => s.id !== id));
            onNotify('info', 'Supressão removida.');
            onRefreshOverview();
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao remover supressão.');
        }
    };

    if (mode === 'CAMPAIGNS') {
        return (
            <div className="flex-1 flex flex-col min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/12 px-5 py-3.5">
                    <div>
                        <h3 className="text-sm font-semibold text-fg">
                            Campanhas & Newsletter (news@news.torexjournal.com)
                        </h3>
                        <p className="text-xs text-fg-muted">
                            Subdomínio isolado, fila BullMQ dedicada (`mail-marketing`), cabeçalhos
                            RFC 8058 `List-Unsubscribe` e respeito automático à supressão.
                        </p>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => setCampOpen(true)}>
                        <Plus className="h-3.5 w-3.5 mr-1.5" />
                        Nova Campanha
                    </Button>
                </div>

                {loadingCamp ? (
                    <div className="p-8 text-xs text-fg-muted">A carregar campanhas...</div>
                ) : campaigns.length === 0 ? (
                    <div className="p-10">
                        <AdminEmptyState
                            icon={<Megaphone className="h-5 w-5" />}
                            title="Nenhuma campanha criada"
                            description="Crie uma newsletter isolada das filas transacionais e de autenticação."
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto flex-1">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                    <th className="px-5 py-3">Campanha</th>
                                    <th className="px-4 py-3">Segmento</th>
                                    <th className="px-4 py-3">Estado</th>
                                    <th className="px-4 py-3 text-right">Enviados</th>
                                    <th className="px-4 py-3 text-right">Abertura / CTR</th>
                                    <th className="px-5 py-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/10 text-xs">
                                {campaigns.map((c) => (
                                    <tr key={c.id} className="hover:bg-surface-2/40">
                                        <td className="px-5 py-3 max-w-xs">
                                            <div className="font-semibold text-fg truncate">
                                                {c.title}
                                            </div>
                                            <div className="text-[11px] text-fg-subtle truncate">
                                                {c.message}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <AdminBadge tone="neutral">
                                                {c.category.toUpperCase()}
                                            </AdminBadge>
                                        </td>
                                        <td className="px-4 py-3">
                                            <AdminBadge
                                                tone={
                                                    c.status === 'sent'
                                                        ? 'success'
                                                        : c.status === 'scheduled'
                                                          ? 'info'
                                                          : 'neutral'
                                                }
                                            >
                                                {c.status}
                                            </AdminBadge>
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">
                                            {c.sentCount}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">
                                            <span className="text-emerald-600 font-semibold">
                                                {c.openRatePct}%
                                            </span>{' '}
                                            / {c.clickRatePct}%
                                        </td>
                                        <td className="px-5 py-3 text-right">
                                            <div className="inline-flex items-center gap-1">
                                                {c.status !== 'sent' && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={async () => {
                                                            await api.post(
                                                                `/admin/mail/campaigns/${c.id}/send`,
                                                                {},
                                                            );
                                                            onNotify(
                                                                'success',
                                                                'Campanha disparada.',
                                                            );
                                                            void loadCampaigns();
                                                        }}
                                                    >
                                                        <Send className="h-3 w-3" />
                                                    </Button>
                                                )}
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={async () => {
                                                        await api.delete(
                                                            `/admin/mail/campaigns/${c.id}`,
                                                        );
                                                        setCampaigns((prev) =>
                                                            prev.filter((x) => x.id !== c.id),
                                                        );
                                                        onNotify('info', 'Campanha removida.');
                                                    }}
                                                >
                                                    <Trash2 className="h-3 w-3 text-rose-600" />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <Modal
                    isOpen={campOpen}
                    onClose={() => setCampOpen(false)}
                    title="Nova Campanha (news@news.torexjournal.com)"
                >
                    <form onSubmit={handleCreateCampaign} className="space-y-3">
                        <Input
                            value={campTitle}
                            onChange={(e) => setCampTitle(e.target.value)}
                            placeholder="Título da campanha"
                            required
                        />
                        <div className="grid grid-cols-2 gap-2.5">
                            <select
                                value={campCategory}
                                onChange={(e) => setCampCategory(e.target.value as any)}
                                className="h-9 rounded-xl border border-line/20 bg-canvas px-2.5 text-xs text-fg"
                            >
                                <option value="all">Todos Usuários</option>
                                <option value="free">Free / Trial</option>
                                <option value="basic">Basic</option>
                                <option value="premium">Pro / Premium</option>
                            </select>
                            <input
                                type="datetime-local"
                                value={campScheduledAt}
                                onChange={(e) => setCampScheduledAt(e.target.value)}
                                className="h-9 rounded-xl border border-line/20 bg-canvas px-2.5 text-xs text-fg"
                            />
                        </div>
                        <div className="flex gap-2">
                            {['email', 'in_app', 'push'].map((ch) => {
                                const active = campChannels.includes(ch);
                                return (
                                    <button
                                        key={ch}
                                        type="button"
                                        onClick={() =>
                                            setCampChannels((prev) =>
                                                prev.includes(ch)
                                                    ? prev.length > 1
                                                        ? prev.filter((x) => x !== ch)
                                                        : prev
                                                    : [...prev, ch],
                                            )
                                        }
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs cursor-pointer',
                                            active
                                                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                                : 'border-line/20 text-fg-muted',
                                        )}
                                    >
                                        {active && <CheckCircle2 className="h-3 w-3" />}
                                        {ch}
                                    </button>
                                );
                            })}
                        </div>
                        <textarea
                            rows={5}
                            value={campMessage}
                            onChange={(e) => setCampMessage(e.target.value)}
                            placeholder="Conteúdo da newsletter (mín. 12 caracteres)..."
                            className="w-full rounded-xl border border-line/20 bg-canvas p-3 text-xs text-fg"
                            required
                        />
                        <label className="flex items-center gap-2 text-xs text-fg-muted cursor-pointer">
                            <input
                                type="checkbox"
                                checked={campSaveDraft}
                                onChange={(e) => setCampSaveDraft(e.target.checked)}
                            />
                            Salvar como rascunho
                        </label>
                        <div className="flex justify-end gap-2 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCampOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" variant="primary" size="sm" disabled={savingCamp}>
                                {savingCamp ? 'A processar...' : 'Confirmar'}
                            </Button>
                        </div>
                    </form>
                </Modal>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col min-w-0">
            <div className="border-b border-line/12 px-5 py-3.5 space-y-3">
                <div>
                    <h3 className="text-sm font-semibold text-fg">
                        Lista de Supressão (Opt-out & Hard Bounces 550)
                    </h3>
                    <p className="text-xs text-fg-muted">
                        Endereços nesta lista são bloqueados automaticamente antes do envio SMTP,
                        protegendo a reputação do IP `69.197.174.184`.
                    </p>
                </div>

                <form onSubmit={handleAddSuppression} className="flex flex-wrap gap-2">
                    <input
                        type="email"
                        value={addSupEmail}
                        onChange={(e) => setAddSupEmail(e.target.value)}
                        placeholder="bloquear@exemplo.com"
                        className="h-9 flex-1 min-w-[200px] rounded-xl border border-line/15 bg-canvas px-3 text-xs text-fg"
                        required
                    />
                    <select
                        value={addSupReason}
                        onChange={(e) => setAddSupReason(e.target.value)}
                        className="h-9 rounded-xl border border-line/15 bg-canvas px-2.5 text-xs text-fg"
                    >
                        <option value="MANUAL_BLOCK">Bloqueio Manual</option>
                        <option value="HARD_BOUNCE">Hard Bounce (550)</option>
                        <option value="OPT_OUT_MARKETING">Opt-out Marketing</option>
                        <option value="COMPLAINT">Reclamação Spam</option>
                    </select>
                    <Button type="submit" variant="outline" size="sm">
                        <Ban className="h-3.5 w-3.5 mr-1 text-rose-600" />
                        Adicionar
                    </Button>
                </form>

                <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                        <input
                            type="text"
                            value={supSearch}
                            onChange={(e) => setSupSearch(e.target.value)}
                            placeholder="Filtrar e-mail suprimido..."
                            className="h-9 w-full rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg"
                        />
                    </div>
                    <select
                        value={supReason}
                        onChange={(e) => setSupReason(e.target.value)}
                        className="h-9 rounded-xl border border-line/15 bg-canvas px-2.5 text-xs text-fg"
                    >
                        <option value="ALL">Todos motivos</option>
                        <option value="HARD_BOUNCE">Hard Bounce</option>
                        <option value="OPT_OUT_MARKETING">Opt-out Marketing</option>
                        <option value="OPT_OUT_ALL">Opt-out Geral</option>
                        <option value="MANUAL_BLOCK">Bloqueio Manual</option>
                    </select>
                </div>
            </div>

            {loadingSup ? (
                <div className="p-8 text-xs text-fg-muted">A carregar lista de supressão...</div>
            ) : suppressions.length === 0 ? (
                <div className="p-10">
                    <AdminEmptyState
                        icon={<Ban className="h-5 w-5" />}
                        title="Lista de supressão limpa"
                        description="Hard bounces (550), descadastros one-click e e-mails enviados para unsubscribe@ entram aqui automaticamente."
                    />
                </div>
            ) : (
                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                <th className="px-5 py-3">E-mail</th>
                                <th className="px-4 py-3">Motivo</th>
                                <th className="px-4 py-3">Origem / Diagnóstico</th>
                                <th className="px-4 py-3">Atualizado</th>
                                <th className="px-5 py-3 text-right">Ação</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line/10 text-xs">
                            {suppressions.map((s) => {
                                const meta = REASON_LABELS[s.reason] || {
                                    label: s.reason,
                                    tone: 'warning' as const,
                                };
                                return (
                                    <tr key={s.id} className="hover:bg-surface-2/40">
                                        <td className="px-5 py-3 font-mono text-fg">{s.email}</td>
                                        <td className="px-4 py-3">
                                            <AdminBadge tone={meta.tone}>{meta.label}</AdminBadge>
                                        </td>
                                        <td className="px-4 py-3 text-fg-subtle">
                                            <div>{s.source}</div>
                                            {s.diagnosticMessage && (
                                                <div className="text-[10px] truncate max-w-xs">
                                                    {s.diagnosticMessage}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-fg-subtle tabular-nums whitespace-nowrap">
                                            {formatShortDate(s.updatedAt)}
                                        </td>
                                        <td className="px-5 py-3 text-right">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => void handleRemoveSuppression(s.id)}
                                                title="Reativar endereço"
                                            >
                                                <Trash2 className="h-3 w-3 text-rose-600" />
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
