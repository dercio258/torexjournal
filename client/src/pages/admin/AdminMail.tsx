import { useCallback, useEffect, useState } from 'react';
import {
    Archive,
    ArrowLeft,
    CheckCircle2,
    Inbox,
    MailOpen,
    Megaphone,
    MousePointerClick,
    Plus,
    RefreshCw,
    Reply,
    Search,
    Send,
    Star,
    Trash2,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminPageHeader,
} from './components/AdminPrimitives';
import { cn } from '../../lib/cn';
import { formatShortDate } from '../../lib/adminFinanceFormat';

type MailSection = 'INBOX' | 'STARRED' | 'SENT' | 'CAMPAIGNS' | 'ARCHIVE';
type LabelFilter = 'ALL' | 'CONTACT_FORM' | 'INBOUND_WEBHOOK' | 'REPLIED' | 'UNREPLIED';

interface InboundReply {
    at: string;
    by: string;
    subject: string;
    body: string;
}

interface InboundEmail {
    id: string;
    fromName: string;
    fromEmail: string;
    toEmail: string;
    subject: string;
    bodyText: string;
    bodyHtml: string | null;
    topic: string | null;
    source: string;
    folder: string;
    isRead: boolean;
    isStarred: boolean;
    repliedAt: string | null;
    repliedBy: string | null;
    replyCount: number;
    metadata?: {
        locale?: string;
        replies?: InboundReply[];
    } | null;
    createdAt: string;
}

interface MailOverview {
    windowDays: number;
    inboxUnread: number;
    inboxTotal: number;
    starredCount: number;
    sentTotal: number;
    sentWindow: number;
    openedWindow: number;
    clickedWindow: number;
    openRatePct: number;
    clickRatePct: number;
    campaignsTotal: number;
    campaignsSent: number;
    campaignsScheduled: number;
}

interface SentLogItem {
    id: string;
    recipientEmail: string;
    subject: string;
    template: string;
    broadcastId: string | null;
    utmCampaign: string | null;
    sentAt: string;
    openedAt: string | null;
    openCount: number;
    firstClickedAt: string | null;
    clickCount: number;
    status: 'CLICKED' | 'OPENED' | 'SENT';
}

interface CampaignItem {
    id: string;
    title: string;
    message: string;
    category: 'all' | 'free' | 'basic' | 'premium';
    channels: string[];
    status: 'draft' | 'scheduled' | 'sent' | 'cancelled';
    scheduledAt: string | null;
    isRecurring: boolean;
    recurrenceInterval: string;
    sentAt: string | null;
    createdAt: string;
    sentCount: number;
    openedCount: number;
    clickedCount: number;
    openRatePct: number;
    clickRatePct: number;
}

const CAMPAIGN_STATUS_META: Record<
    string,
    { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }
> = {
    sent: { label: 'Enviada', tone: 'success' },
    scheduled: { label: 'Agendada', tone: 'info' },
    draft: { label: 'Rascunho', tone: 'neutral' },
    cancelled: { label: 'Cancelada', tone: 'danger' },
};

const SENT_STATUS_META: Record<
    SentLogItem['status'],
    { label: string; tone: 'neutral' | 'info' | 'success' }
> = {
    SENT: { label: 'Entregue', tone: 'neutral' },
    OPENED: { label: 'Aberto', tone: 'info' },
    CLICKED: { label: 'Clicado', tone: 'success' },
};

function getInitials(name: string, email: string) {
    const raw = (name || '').trim() || email.split('@')[0];
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase();
}

export const AdminMail = () => {
    const [section, setSection] = useState<MailSection>('INBOX');
    const [labelFilter, setLabelFilter] = useState<LabelFilter>('ALL');
    const [overview, setOverview] = useState<MailOverview | null>(null);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Inbox state
    const [inboxItems, setInboxItems] = useState<InboundEmail[]>([]);
    const [inboxLoading, setInboxLoading] = useState(false);
    const [inboxSearch, setInboxSearch] = useState('');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [checkedIds, setCheckedIds] = useState<string[]>([]);
    const [readingEmail, setReadingEmail] = useState<InboundEmail | null>(null);
    const [replyOpen, setReplyOpen] = useState(false);
    const [replySubject, setReplySubject] = useState('');
    const [replyBody, setReplyBody] = useState('');
    const [sendingReply, setSendingReply] = useState(false);

    // Sent state
    const [sentItems, setSentItems] = useState<SentLogItem[]>([]);
    const [sentTemplates, setSentTemplates] = useState<string[]>([]);
    const [sentLoading, setSentLoading] = useState(false);
    const [sentSearch, setSentSearch] = useState('');
    const [sentStatusFilter, setSentStatusFilter] = useState<string>('ALL');
    const [sentTemplateFilter, setSentTemplateFilter] = useState<string>('ALL');

    // Campaigns state
    const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
    const [campaignsLoading, setCampaignsLoading] = useState(false);
    const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

    // Compose modal
    const [composeOpen, setComposeOpen] = useState(false);
    const [composeTo, setComposeTo] = useState('');
    const [composeSubject, setComposeSubject] = useState('');
    const [composeBody, setComposeBody] = useState('');
    const [sendingCompose, setSendingCompose] = useState(false);

    // Campaign modal
    const [campaignOpen, setCampaignOpen] = useState(false);
    const [campTitle, setCampTitle] = useState('');
    const [campMessage, setCampMessage] = useState('');
    const [campCategory, setCampCategory] = useState<'all' | 'free' | 'basic' | 'premium'>('all');
    const [campChannels, setCampChannels] = useState<string[]>(['email', 'in_app']);
    const [campScheduledAt, setCampScheduledAt] = useState('');
    const [campSaveDraft, setCampSaveDraft] = useState(false);
    const [creatingCampaign, setCreatingCampaign] = useState(false);

    const loadOverview = useCallback(async () => {
        try {
            const { data } = await api.get('/admin/mail/overview', { params: { days: 30 } });
            setOverview(data || null);
        } catch {
            // handled per view
        }
    }, []);

    const loadInbox = useCallback(async () => {
        setInboxLoading(true);
        try {
            const folder = section === 'ARCHIVE' ? 'ARCHIVE' : 'INBOX';
            const { data } = await api.get('/admin/mail/inbox', {
                params: {
                    folder,
                    starredOnly: section === 'STARRED' ? 'true' : undefined,
                    unreadOnly: unreadOnly ? 'true' : undefined,
                    search: inboxSearch.trim() || undefined,
                    limit: 50,
                },
            });
            const items: InboundEmail[] = Array.isArray(data?.items) ? data.items : [];
            setInboxItems(items);
            setCheckedIds([]);
            setReadingEmail((prev) => {
                if (!prev) return null;
                return items.find((i) => i.id === prev.id) || null;
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar caixa de entrada.',
            });
        } finally {
            setInboxLoading(false);
        }
    }, [section, unreadOnly, inboxSearch]);

    const loadSent = useCallback(async () => {
        setSentLoading(true);
        try {
            const { data } = await api.get('/admin/mail/sent', {
                params: {
                    search: sentSearch.trim() || undefined,
                    status: sentStatusFilter,
                    template: sentTemplateFilter,
                    limit: 50,
                },
            });
            setSentItems(Array.isArray(data?.items) ? data.items : []);
            setSentTemplates(Array.isArray(data?.templates) ? data.templates : []);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar histórico de envios.',
            });
        } finally {
            setSentLoading(false);
        }
    }, [sentSearch, sentStatusFilter, sentTemplateFilter]);

    const loadCampaigns = useCallback(async () => {
        setCampaignsLoading(true);
        try {
            const { data } = await api.get('/admin/mail/campaigns');
            setCampaigns(Array.isArray(data?.campaigns) ? data.campaigns : []);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar campanhas.',
            });
        } finally {
            setCampaignsLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadOverview();
    }, [loadOverview]);

    useEffect(() => {
        setReadingEmail(null);
        setReplyOpen(false);
        if (section === 'INBOX' || section === 'STARRED' || section === 'ARCHIVE') {
            void loadInbox();
        } else if (section === 'SENT') {
            void loadSent();
        } else if (section === 'CAMPAIGNS') {
            void loadCampaigns();
        }
    }, [section, loadInbox, loadSent, loadCampaigns]);

    const filteredInbox = inboxItems.filter((item) => {
        if (labelFilter === 'CONTACT_FORM') return item.source === 'CONTACT_FORM';
        if (labelFilter === 'INBOUND_WEBHOOK') return item.source === 'INBOUND_WEBHOOK';
        if (labelFilter === 'REPLIED') return Number(item.replyCount || 0) > 0;
        if (labelFilter === 'UNREPLIED') return Number(item.replyCount || 0) === 0;
        return true;
    });

    const handleOpenMessage = async (item: InboundEmail) => {
        setReadingEmail(item);
        setReplySubject(
            item.subject.toLowerCase().startsWith('re:') ? item.subject : `Re: ${item.subject}`,
        );
        setReplyBody('');
        setReplyOpen(false);
        if (!item.isRead) {
            try {
                const { data } = await api.patch(`/admin/mail/inbox/${item.id}`, { isRead: true });
                setInboxItems((prev) => prev.map((x) => (x.id === item.id ? data : x)));
                setReadingEmail(data);
                void loadOverview();
            } catch {
                // ignore read failure
            }
        }
    };

    const handlePatchEmail = async (
        id: string,
        patch: { isRead?: boolean; isStarred?: boolean; folder?: string },
    ) => {
        try {
            const { data } = await api.patch(`/admin/mail/inbox/${id}`, patch);
            const movedOut =
                (patch.folder && patch.folder !== section && section !== 'STARRED') ||
                (section === 'STARRED' && patch.isStarred === false);
            setInboxItems((prev) =>
                movedOut ? prev.filter((x) => x.id !== id) : prev.map((x) => (x.id === id ? data : x)),
            );
            if (readingEmail?.id === id) {
                setReadingEmail(movedOut ? null : data);
            }
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao atualizar mensagem.',
            });
        }
    };

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!readingEmail || !replyBody.trim()) return;
        setSendingReply(true);
        try {
            const { data } = await api.post(`/admin/mail/inbox/${readingEmail.id}/reply`, {
                subject: replySubject.trim() || undefined,
                message: replyBody.trim(),
            });
            setInboxItems((prev) => prev.map((x) => (x.id === data.id ? data : x)));
            setReadingEmail(data);
            setReplyBody('');
            setReplyOpen(false);
            setBanner({
                tone: 'success',
                message: `Resposta enviada para ${readingEmail.fromEmail}.`,
            });
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao enviar resposta SMTP.',
            });
        } finally {
            setSendingReply(false);
        }
    };

    const handleSendDirect = async (e: React.FormEvent) => {
        e.preventDefault();
        setSendingCompose(true);
        try {
            await api.post('/admin/mail/send', {
                to: composeTo.trim(),
                subject: composeSubject.trim(),
                message: composeBody.trim(),
            });
            setBanner({
                tone: 'success',
                message: `E-mail enviado para ${composeTo.trim()}.`,
            });
            setComposeOpen(false);
            setComposeTo('');
            setComposeSubject('');
            setComposeBody('');
            void loadOverview();
            if (section === 'SENT') void loadSent();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao enviar e-mail direto.',
            });
        } finally {
            setSendingCompose(false);
        }
    };

    const handleCreateCampaign = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreatingCampaign(true);
        try {
            await api.post('/admin/mail/campaigns', {
                title: campTitle.trim(),
                message: campMessage.trim(),
                category: campCategory,
                channels: campChannels,
                scheduledAt: campScheduledAt ? new Date(campScheduledAt).toISOString() : undefined,
                saveAsDraft: campSaveDraft,
            });
            setBanner({
                tone: 'success',
                message: campSaveDraft
                    ? 'Campanha salva como rascunho.'
                    : campScheduledAt
                      ? 'Campanha agendada com sucesso.'
                      : 'Campanha disparada para os canais selecionados.',
            });
            setCampaignOpen(false);
            setCampTitle('');
            setCampMessage('');
            setCampScheduledAt('');
            setCampSaveDraft(false);
            void loadOverview();
            setSection('CAMPAIGNS');
            void loadCampaigns();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao criar campanha.',
            });
        } finally {
            setCreatingCampaign(false);
        }
    };

    const handleSendCampaignNow = async (id: string) => {
        setBusyCampaignId(id);
        try {
            await api.post(`/admin/mail/campaigns/${id}/send`, {});
            setBanner({ tone: 'success', message: 'Campanha enviada imediatamente.' });
            void loadCampaigns();
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao disparar campanha.',
            });
        } finally {
            setBusyCampaignId(null);
        }
    };

    const handleDeleteCampaign = async (id: string) => {
        setBusyCampaignId(id);
        try {
            await api.delete(`/admin/mail/campaigns/${id}`);
            setCampaigns((prev) => prev.filter((c) => c.id !== id));
            setBanner({ tone: 'info', message: 'Campanha removida.' });
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao remover campanha.',
            });
        } finally {
            setBusyCampaignId(null);
        }
    };

    const toggleChannel = (ch: string) => {
        setCampChannels((prev) =>
            prev.includes(ch)
                ? prev.length > 1
                    ? prev.filter((x) => x !== ch)
                    : prev
                : [...prev, ch],
        );
    };

    const isInboxSection = section === 'INBOX' || section === 'STARRED' || section === 'ARCHIVE';
    const allChecked =
        filteredInbox.length > 0 && filteredInbox.every((m) => checkedIds.includes(m.id));

    return (
        <div className="space-y-6">
            <AdminPageHeader
                breadcrumb={['Dashboard', 'E-mails']}
                title="E-mails"
                subtitle="Caixa de entrada, histórico de envios e gestão de campanhas."
                actions={
                    <div className="flex items-center gap-2">
                        <span className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-line/15 bg-surface px-3 py-1.5 text-xs text-fg-muted">
                            Abertura 30d:{' '}
                            <strong className="text-fg font-semibold">
                                {overview?.openRatePct ?? 0}%
                            </strong>{' '}
                            · CTR{' '}
                            <strong className="text-emerald-600 font-semibold">
                                {overview?.clickRatePct ?? 0}%
                            </strong>
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                void loadOverview();
                                if (isInboxSection) void loadInbox();
                                else if (section === 'SENT') void loadSent();
                                else void loadCampaigns();
                            }}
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

            {/* Apex Full-Width Rounded App Card (Left Folder/Labels Rail + Full Workspace) */}
            <div className="rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col lg:flex-row min-h-[650px]">
                {/* Left Folder & Labels Rail */}
                <aside className="lg:w-[232px] shrink-0 border-b lg:border-b-0 lg:border-r border-line/12 p-4 flex flex-col gap-4">
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={() => setComposeOpen(true)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0d7a3e] hover:bg-[#0b6633] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                            Escrever
                        </button>
                        <button
                            type="button"
                            onClick={() => setCampaignOpen(true)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-line/20 bg-canvas hover:bg-surface-2 px-4 py-2 text-xs font-medium text-fg transition-colors cursor-pointer"
                        >
                            <Megaphone className="h-3.5 w-3.5 text-emerald-600" />
                            Nova Campanha
                        </button>
                    </div>

                    <nav className="space-y-0.5">
                        {[
                            {
                                id: 'INBOX' as MailSection,
                                label: 'Caixa de Entrada',
                                icon: Inbox,
                                badge: overview?.inboxUnread || undefined,
                            },
                            {
                                id: 'STARRED' as MailSection,
                                label: 'Com Estrela',
                                icon: Star,
                                badge: overview?.starredCount || undefined,
                            },
                            {
                                id: 'SENT' as MailSection,
                                label: 'Enviados',
                                icon: Send,
                                badge: overview?.sentTotal || undefined,
                            },
                            {
                                id: 'CAMPAIGNS' as MailSection,
                                label: 'Campanhas',
                                icon: Megaphone,
                                badge: overview?.campaignsTotal || undefined,
                            },
                            {
                                id: 'ARCHIVE' as MailSection,
                                label: 'Arquivo',
                                icon: Archive,
                            },
                        ].map((nav) => {
                            const Icon = nav.icon;
                            const active = section === nav.id;
                            return (
                                <button
                                    key={nav.id}
                                    type="button"
                                    onClick={() => setSection(nav.id)}
                                    className={cn(
                                        'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] transition-colors cursor-pointer',
                                        active
                                            ? 'bg-surface-2 text-fg font-semibold'
                                            : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg font-medium',
                                    )}
                                >
                                    <span className="flex items-center gap-2.5 truncate">
                                        <Icon className="h-4 w-4 shrink-0" />
                                        <span className="truncate">{nav.label}</span>
                                    </span>
                                    {nav.badge !== undefined && (
                                        <span className="text-[11px] font-semibold tabular-nums text-fg-muted">
                                            {nav.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="border-t border-line/12 pt-4 space-y-1.5">
                        <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                            Etiquetas
                        </div>
                        {[
                            { id: 'ALL' as LabelFilter, label: 'Todas', dot: 'bg-zinc-400' },
                            {
                                id: 'CONTACT_FORM' as LabelFilter,
                                label: 'Contacto Site',
                                dot: 'bg-emerald-500',
                            },
                            {
                                id: 'INBOUND_WEBHOOK' as LabelFilter,
                                label: 'Recebidos',
                                dot: 'bg-teal-500',
                            },
                            {
                                id: 'REPLIED' as LabelFilter,
                                label: 'Respondidos',
                                dot: 'bg-sky-500',
                            },
                            {
                                id: 'UNREPLIED' as LabelFilter,
                                label: 'Pendentes',
                                dot: 'bg-amber-500',
                            },
                        ].map((lbl) => (
                            <button
                                key={lbl.id}
                                type="button"
                                onClick={() => {
                                    setLabelFilter(lbl.id);
                                    if (!isInboxSection) setSection('INBOX');
                                }}
                                className={cn(
                                    'flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs transition-colors cursor-pointer',
                                    labelFilter === lbl.id && isInboxSection
                                        ? 'bg-surface-2 text-fg font-semibold'
                                        : 'text-fg-muted hover:text-fg hover:bg-surface-2/50',
                                )}
                            >
                                <span className={cn('h-2 w-2 rounded-full shrink-0', lbl.dot)} />
                                <span>{lbl.label}</span>
                            </button>
                        ))}
                    </div>
                </aside>

                {/* Right Full Workspace */}
                <div className="flex-1 min-w-0 flex flex-col">
                    {isInboxSection && !readingEmail && (
                        <>
                            {/* Thread List Top Toolbar */}
                            <div className="flex flex-wrap items-center gap-3 border-b border-line/12 px-5 py-3">
                                <input
                                    type="checkbox"
                                    checked={allChecked}
                                    onChange={() =>
                                        setCheckedIds(
                                            allChecked ? [] : filteredInbox.map((m) => m.id),
                                        )
                                    }
                                    className="rounded border-line/30 cursor-pointer"
                                    aria-label="Selecionar todos"
                                />
                                <div className="relative flex-1 min-w-[200px]">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                                    <input
                                        type="text"
                                        value={inboxSearch}
                                        onChange={(e) => setInboxSearch(e.target.value)}
                                        placeholder="Pesquisar e-mails..."
                                        className="h-9 w-full rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setUnreadOnly((v) => !v)}
                                    className={cn(
                                        'h-9 rounded-xl border px-3 text-xs font-medium cursor-pointer transition-colors',
                                        unreadOnly
                                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                            : 'border-line/15 bg-canvas text-fg-muted hover:text-fg',
                                    )}
                                >
                                    Não lidas
                                </button>
                            </div>

                            {inboxLoading ? (
                                <div className="p-8 text-xs text-fg-muted">
                                    A carregar mensagens...
                                </div>
                            ) : filteredInbox.length === 0 ? (
                                <div className="p-10">
                                    <AdminEmptyState
                                        icon={<Inbox className="h-5 w-5" />}
                                        title="Caixa vazia"
                                        description="Mensagens enviadas pelo formulário /contact ou webhook de entrada aparecem aqui."
                                    />
                                </div>
                            ) : (
                                <div className="divide-y divide-line/10 overflow-y-auto flex-1">
                                    {filteredInbox.map((item) => {
                                        const isChecked = checkedIds.includes(item.id);
                                        const dotColor =
                                            item.replyCount > 0
                                                ? 'bg-sky-500'
                                                : item.source === 'INBOUND_WEBHOOK'
                                                  ? 'bg-teal-500'
                                                  : 'bg-emerald-500';
                                        return (
                                            <div
                                                key={item.id}
                                                className={cn(
                                                    'flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2/50',
                                                    !item.isRead && 'bg-emerald-500/[0.03]',
                                                )}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={() =>
                                                        setCheckedIds((prev) =>
                                                            isChecked
                                                                ? prev.filter((x) => x !== item.id)
                                                                : [...prev, item.id],
                                                        )
                                                    }
                                                    className="rounded border-line/30 cursor-pointer shrink-0"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handlePatchEmail(item.id, {
                                                            isStarred: !item.isStarred,
                                                        })
                                                    }
                                                    className="text-fg-subtle hover:text-amber-500 cursor-pointer shrink-0"
                                                    aria-label="Favoritar"
                                                >
                                                    <Star
                                                        className={cn(
                                                            'h-4 w-4',
                                                            item.isStarred
                                                                ? 'fill-amber-400 text-amber-400'
                                                                : '',
                                                        )}
                                                    />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleOpenMessage(item)}
                                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className={cn(
                                                                'text-[13px] truncate',
                                                                item.isRead
                                                                    ? 'font-medium text-fg-muted'
                                                                    : 'font-bold text-fg',
                                                            )}
                                                        >
                                                            {item.fromName}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                'h-1.5 w-1.5 rounded-full shrink-0',
                                                                dotColor,
                                                            )}
                                                        />
                                                        {item.replyCount > 0 && (
                                                            <span className="text-[10px] font-semibold text-emerald-600">
                                                                ({item.replyCount} resp.)
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="mt-0.5 text-xs truncate">
                                                        <span
                                                            className={cn(
                                                                item.isRead
                                                                    ? 'font-medium text-fg'
                                                                    : 'font-semibold text-fg',
                                                            )}
                                                        >
                                                            {item.subject}
                                                        </span>
                                                        <span className="text-fg-subtle">
                                                            {' — '}
                                                            {item.bodyText}
                                                        </span>
                                                    </div>
                                                </button>
                                                <div className="text-xs text-fg-subtle tabular-nums shrink-0 whitespace-nowrap">
                                                    {formatShortDate(item.createdAt)}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {/* State B: Full Reading Pane */}
                    {isInboxSection && readingEmail && (
                        <div className="flex-1 flex flex-col">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/12 px-6 py-3.5">
                                <div className="flex items-center gap-3 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => setReadingEmail(null)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 text-fg-muted hover:bg-surface-2 hover:text-fg cursor-pointer"
                                        title="Voltar para lista"
                                    >
                                        <ArrowLeft className="h-4 w-4" />
                                    </button>
                                    <h2 className="text-base font-semibold text-fg truncate">
                                        {readingEmail.subject}
                                    </h2>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            void handlePatchEmail(readingEmail.id, {
                                                isStarred: !readingEmail.isStarred,
                                            })
                                        }
                                    >
                                        <Star
                                            className={cn(
                                                'h-3.5 w-3.5',
                                                readingEmail.isStarred
                                                    ? 'fill-amber-400 text-amber-400'
                                                    : '',
                                            )}
                                        />
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            void handlePatchEmail(readingEmail.id, {
                                                isRead: !readingEmail.isRead,
                                            })
                                        }
                                    >
                                        <MailOpen className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            void handlePatchEmail(readingEmail.id, {
                                                folder:
                                                    readingEmail.folder === 'ARCHIVE'
                                                        ? 'INBOX'
                                                        : 'ARCHIVE',
                                            })
                                        }
                                    >
                                        <Archive className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>

                            <div className="p-6 space-y-5 flex-1 overflow-y-auto">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-fg-muted">
                                            {getInitials(
                                                readingEmail.fromName,
                                                readingEmail.fromEmail,
                                            )}
                                        </div>
                                        <div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-sm">
                                                <span className="font-semibold text-fg">
                                                    {readingEmail.fromName}
                                                </span>
                                                <span className="text-xs text-fg-muted">
                                                    &lt;{readingEmail.fromEmail}&gt;
                                                </span>
                                            </div>
                                            <div className="text-xs text-fg-subtle mt-0.5">
                                                para {readingEmail.toEmail} ·{' '}
                                                {formatShortDate(readingEmail.createdAt)}
                                            </div>
                                        </div>
                                    </div>
                                    {readingEmail.topic && (
                                        <AdminBadge tone="info">{readingEmail.topic}</AdminBadge>
                                    )}
                                </div>

                                <div className="text-sm leading-relaxed text-fg whitespace-pre-wrap pt-2">
                                    {readingEmail.bodyText}
                                </div>

                                {Array.isArray(readingEmail.metadata?.replies) &&
                                    readingEmail.metadata!.replies!.length > 0 && (
                                        <div className="space-y-2.5 border-t border-line/10 pt-4">
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                                                Respostas Enviadas
                                            </div>
                                            {readingEmail.metadata!.replies!.map((r, i) => (
                                                <div
                                                    key={i}
                                                    className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs space-y-1"
                                                >
                                                    <div className="flex items-center justify-between text-[11px] text-fg-muted">
                                                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                            {r.by} · {r.subject}
                                                        </span>
                                                        <span>{formatShortDate(r.at)}</span>
                                                    </div>
                                                    <div className="text-fg whitespace-pre-wrap">
                                                        {r.body}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                {replyOpen && (
                                    <form
                                        onSubmit={handleSendReply}
                                        className="space-y-3 rounded-xl border border-line/15 bg-canvas p-4"
                                    >
                                        <Input
                                            value={replySubject}
                                            onChange={(e) => setReplySubject(e.target.value)}
                                            placeholder="Assunto"
                                        />
                                        <textarea
                                            rows={4}
                                            value={replyBody}
                                            onChange={(e) => setReplyBody(e.target.value)}
                                            placeholder="Escreva a sua resposta..."
                                            className="w-full rounded-xl border border-line/20 bg-surface p-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                                            required
                                        />
                                        <div className="flex justify-end gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setReplyOpen(false)}
                                            >
                                                Cancelar
                                            </Button>
                                            <Button
                                                type="submit"
                                                variant="primary"
                                                size="sm"
                                                disabled={sendingReply || !replyBody.trim()}
                                            >
                                                <Send className="h-3.5 w-3.5 mr-1.5" />
                                                {sendingReply ? 'A enviar...' : 'Enviar Resposta'}
                                            </Button>
                                        </div>
                                    </form>
                                )}
                            </div>

                            {!replyOpen && (
                                <div className="border-t border-line/12 px-6 py-3.5 flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setReplyOpen(true)}
                                    >
                                        <Reply className="h-3.5 w-3.5 mr-1.5" />
                                        Responder
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* SENT HISTORY */}
                    {section === 'SENT' && (
                        <>
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/12 px-5 py-3">
                                <div className="relative flex-1 min-w-[200px]">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                                    <input
                                        type="text"
                                        value={sentSearch}
                                        onChange={(e) => setSentSearch(e.target.value)}
                                        placeholder="Pesquisar destinatário ou assunto..."
                                        className="h-9 w-full rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <select
                                        value={sentStatusFilter}
                                        onChange={(e) => setSentStatusFilter(e.target.value)}
                                        className="h-9 rounded-xl border border-line/15 bg-canvas px-3 text-xs text-fg focus:outline-none"
                                    >
                                        <option value="ALL">Todos estados</option>
                                        <option value="CLICKED">Clicados</option>
                                        <option value="OPENED">Abertos</option>
                                        <option value="SENT">Sem abertura</option>
                                    </select>
                                    <select
                                        value={sentTemplateFilter}
                                        onChange={(e) => setSentTemplateFilter(e.target.value)}
                                        className="h-9 rounded-xl border border-line/15 bg-canvas px-3 text-xs text-fg focus:outline-none"
                                    >
                                        <option value="ALL">Todos templates</option>
                                        {sentTemplates.map((tpl) => (
                                            <option key={tpl} value={tpl}>
                                                {tpl}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {sentLoading ? (
                                <div className="p-8 text-xs text-fg-muted">
                                    A carregar histórico de envios...
                                </div>
                            ) : sentItems.length === 0 ? (
                                <div className="p-10">
                                    <AdminEmptyState
                                        icon={<Send className="h-5 w-5" />}
                                        title="Nenhum envio encontrado"
                                        description="E-mails enviados aparecem aqui com métricas de abertura e clique."
                                    />
                                </div>
                            ) : (
                                <div className="overflow-x-auto flex-1">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                <th className="px-6 py-3">Destinatário</th>
                                                <th className="px-4 py-3">Assunto / Template</th>
                                                <th className="px-4 py-3">Estado</th>
                                                <th className="px-4 py-3 text-right">
                                                    Aberturas / Cliques
                                                </th>
                                                <th className="px-6 py-3 text-right">Enviado</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line/10 text-[13px]">
                                            {sentItems.map((item) => {
                                                const meta = SENT_STATUS_META[item.status];
                                                return (
                                                    <tr
                                                        key={item.id}
                                                        className="hover:bg-surface-2/50"
                                                    >
                                                        <td className="px-6 py-3.5 font-medium text-fg">
                                                            {item.recipientEmail}
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <div className="font-medium text-fg truncate max-w-xs">
                                                                {item.subject}
                                                            </div>
                                                            <div className="text-[11px] font-mono text-fg-subtle">
                                                                {item.template}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <AdminBadge tone={meta.tone}>
                                                                {meta.label}
                                                            </AdminBadge>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-fg">
                                                            {item.openCount} / {item.clickCount}
                                                        </td>
                                                        <td className="px-6 py-3.5 text-right text-xs text-fg-subtle tabular-nums whitespace-nowrap">
                                                            {formatShortDate(item.sentAt)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </>
                    )}

                    {/* CAMPAIGNS */}
                    {section === 'CAMPAIGNS' && (
                        <>
                            <div className="flex items-center justify-between gap-3 border-b border-line/12 px-6 py-3.5">
                                <div>
                                    <h3 className="text-sm font-semibold text-fg">
                                        Campanhas Broadcast
                                    </h3>
                                    <p className="text-xs text-fg-muted">
                                        Disparos multicanal com rastreio real
                                    </p>
                                </div>
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setCampaignOpen(true)}
                                >
                                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                                    Nova Campanha
                                </Button>
                            </div>

                            {campaignsLoading ? (
                                <div className="p-8 text-xs text-fg-muted">
                                    A carregar campanhas...
                                </div>
                            ) : campaigns.length === 0 ? (
                                <div className="p-10">
                                    <AdminEmptyState
                                        icon={<Megaphone className="h-5 w-5" />}
                                        title="Nenhuma campanha criada"
                                        description="Crie uma campanha segmentada por plano com envio imediato ou agendado."
                                    />
                                </div>
                            ) : (
                                <div className="overflow-x-auto flex-1">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                <th className="px-6 py-3">Campanha</th>
                                                <th className="px-4 py-3">Audiência</th>
                                                <th className="px-4 py-3">Estado</th>
                                                <th className="px-4 py-3 text-right">Enviados</th>
                                                <th className="px-4 py-3 text-right">
                                                    Abertura / CTR
                                                </th>
                                                <th className="px-6 py-3 text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line/10 text-[13px]">
                                            {campaigns.map((camp) => {
                                                const stMeta =
                                                    CAMPAIGN_STATUS_META[camp.status] ||
                                                    CAMPAIGN_STATUS_META.draft;
                                                const isBusy = busyCampaignId === camp.id;
                                                return (
                                                    <tr
                                                        key={camp.id}
                                                        className="hover:bg-surface-2/50"
                                                    >
                                                        <td className="px-6 py-3.5 max-w-xs">
                                                            <div className="font-semibold text-fg truncate">
                                                                {camp.title}
                                                            </div>
                                                            <div className="text-[11px] text-fg-subtle truncate">
                                                                {camp.message}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <div className="flex flex-wrap items-center gap-1">
                                                                <AdminBadge tone="neutral">
                                                                    {camp.category.toUpperCase()}
                                                                </AdminBadge>
                                                                {(camp.channels || []).map((ch) => (
                                                                    <AdminBadge key={ch} tone="info">
                                                                        {ch}
                                                                    </AdminBadge>
                                                                ))}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <AdminBadge tone={stMeta.tone}>
                                                                {stMeta.label}
                                                            </AdminBadge>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-fg">
                                                            {camp.sentCount}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                                                            <span className="text-emerald-600 font-semibold">
                                                                {camp.openRatePct}%
                                                            </span>{' '}
                                                            <span className="text-fg-subtle">/</span>{' '}
                                                            <span className="text-fg inline-flex items-center gap-0.5">
                                                                <MousePointerClick className="h-3 w-3 text-fg-subtle" />
                                                                {camp.clickRatePct}%
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-3.5 text-right">
                                                            <div className="inline-flex items-center gap-1">
                                                                {camp.status !== 'sent' && (
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        disabled={isBusy}
                                                                        onClick={() =>
                                                                            void handleSendCampaignNow(
                                                                                camp.id,
                                                                            )
                                                                        }
                                                                        title="Disparar agora"
                                                                    >
                                                                        <Send className="h-3 w-3" />
                                                                    </Button>
                                                                )}
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    disabled={isBusy}
                                                                    onClick={() =>
                                                                        void handleDeleteCampaign(
                                                                            camp.id,
                                                                        )
                                                                    }
                                                                    title="Apagar campanha"
                                                                >
                                                                    <Trash2 className="h-3 w-3 text-rose-600" />
                                                                </Button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* New Email Compose Modal */}
            <Modal
                isOpen={composeOpen}
                onClose={() => setComposeOpen(false)}
                title="Novo E-mail"
            >
                <form onSubmit={handleSendDirect} className="space-y-3.5">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">Para</label>
                        <Input
                            type="email"
                            value={composeTo}
                            onChange={(e) => setComposeTo(e.target.value)}
                            placeholder="trader@exemplo.com"
                            required
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">
                            Assunto
                        </label>
                        <Input
                            value={composeSubject}
                            onChange={(e) => setComposeSubject(e.target.value)}
                            placeholder="Assunto do e-mail"
                            required
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">
                            Mensagem
                        </label>
                        <textarea
                            rows={6}
                            value={composeBody}
                            onChange={(e) => setComposeBody(e.target.value)}
                            placeholder="Escreva a sua mensagem..."
                            className="w-full rounded-xl border border-line/20 bg-canvas p-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                            required
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setComposeOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={sendingCompose}>
                            <Send className="h-3.5 w-3.5 mr-1.5" />
                            {sendingCompose ? 'A enviar...' : 'Enviar'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* New Campaign Modal */}
            <Modal
                isOpen={campaignOpen}
                onClose={() => setCampaignOpen(false)}
                title="Nova Campanha Broadcast"
            >
                <form onSubmit={handleCreateCampaign} className="space-y-3.5">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">
                            Título da Campanha
                        </label>
                        <Input
                            value={campTitle}
                            onChange={(e) => setCampTitle(e.target.value)}
                            placeholder="Ex: Novas métricas de Backtesting no Torex"
                            required
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-fg-muted">
                                Segmento
                            </label>
                            <select
                                value={campCategory}
                                onChange={(e) => setCampCategory(e.target.value as any)}
                                className="h-9 w-full rounded-xl border border-line/20 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                            >
                                <option value="all">Todos Usuários</option>
                                <option value="free">Plano Free / Trial</option>
                                <option value="basic">Plano Basic</option>
                                <option value="premium">Plano Pro / Premium</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-fg-muted">
                                Agendar (opcional)
                            </label>
                            <input
                                type="datetime-local"
                                value={campScheduledAt}
                                onChange={(e) => setCampScheduledAt(e.target.value)}
                                className="h-9 w-full rounded-xl border border-line/20 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">
                            Canais de Entrega
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {[
                                { id: 'email', label: 'E-mail' },
                                { id: 'in_app', label: 'In-App' },
                                { id: 'push', label: 'Web Push' },
                            ].map((ch) => {
                                const active = campChannels.includes(ch.id);
                                return (
                                    <button
                                        key={ch.id}
                                        type="button"
                                        onClick={() => toggleChannel(ch.id)}
                                        className={cn(
                                            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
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

                    <div>
                        <label className="mb-1 block text-xs font-medium text-fg-muted">
                            Mensagem
                        </label>
                        <textarea
                            rows={5}
                            value={campMessage}
                            onChange={(e) => setCampMessage(e.target.value)}
                            placeholder="Conteúdo completo da campanha (mínimo 12 caracteres)..."
                            className="w-full rounded-xl border border-line/20 bg-canvas p-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                            required
                        />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-fg-muted cursor-pointer">
                        <input
                            type="checkbox"
                            checked={campSaveDraft}
                            onChange={(e) => setCampSaveDraft(e.target.checked)}
                            className="rounded border-line/30"
                        />
                        Salvar como rascunho sem disparar agora
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setCampaignOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={creatingCampaign}
                        >
                            <Send className="h-3.5 w-3.5 mr-1.5" />
                            {creatingCampaign
                                ? 'A processar...'
                                : campSaveDraft
                                  ? 'Salvar Rascunho'
                                  : campScheduledAt
                                    ? 'Agendar Campanha'
                                    : 'Disparar Agora'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
