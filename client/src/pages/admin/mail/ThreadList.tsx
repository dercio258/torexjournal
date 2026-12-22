import { Inbox, Paperclip, RefreshCw, Search, Star } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { AdminBadge, AdminEmptyState } from '../components/AdminPrimitives';
import { MailThreadFolder, MailThreadItem, MailThreadStatus, TEAM_AGENTS } from './types';

const STATUS_BADGE: Record<
    MailThreadStatus,
    { label: string; tone: 'warning' | 'info' | 'success' }
> = {
    OPEN: { label: 'Aberto', tone: 'warning' },
    PENDING: { label: 'Pendente', tone: 'info' },
    RESOLVED: { label: 'Resolvido', tone: 'success' },
};

interface ThreadListProps {
    threads: MailThreadItem[];
    loading: boolean;
    syncing: boolean;
    folder: MailThreadFolder;
    statusFilter: string;
    assignedFilter: string;
    search: string;
    unreadOnly: boolean;
    showSyncButton: boolean;
    onFolderChange: (f: MailThreadFolder) => void;
    onStatusFilterChange: (s: string) => void;
    onAssignedFilterChange: (a: string) => void;
    onSearchChange: (q: string) => void;
    onUnreadOnlyToggle: () => void;
    onSyncImap: () => void;
    onOpenThread: (thread: MailThreadItem) => void;
    onToggleStar: (thread: MailThreadItem) => void;
}

export function ThreadList({
    threads,
    loading,
    syncing,
    folder,
    statusFilter,
    assignedFilter,
    search,
    unreadOnly,
    showSyncButton,
    onFolderChange,
    onStatusFilterChange,
    onAssignedFilterChange,
    onSearchChange,
    onUnreadOnlyToggle,
    onSyncImap,
    onOpenThread,
    onToggleStar,
}: ThreadListProps) {
    return (
        <div className="flex-1 flex flex-col min-w-0">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line/12 px-4 py-3">
                <select
                    value={folder}
                    onChange={(e) => onFolderChange(e.target.value as MailThreadFolder)}
                    className="h-9 rounded-xl border border-line/15 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                >
                    <option value="INBOX">Entrada</option>
                    <option value="SENT">Enviados</option>
                    <option value="ARCHIVE">Arquivo</option>
                    <option value="TRASH">Lixeira</option>
                </select>

                <select
                    value={statusFilter}
                    onChange={(e) => onStatusFilterChange(e.target.value)}
                    className="h-9 rounded-xl border border-line/15 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                >
                    <option value="ALL">Todos status</option>
                    <option value="OPEN">Aberto</option>
                    <option value="PENDING">Pendente</option>
                    <option value="RESOLVED">Resolvido</option>
                </select>

                <select
                    value={assignedFilter}
                    onChange={(e) => onAssignedFilterChange(e.target.value)}
                    className="h-9 rounded-xl border border-line/15 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                >
                    <option value="">Qualquer atendente</option>
                    <option value="UNASSIGNED">Não atribuído</option>
                    {TEAM_AGENTS.map((ag) => (
                        <option key={ag.email} value={ag.email}>
                            {ag.label}
                        </option>
                    ))}
                </select>

                <div className="relative flex-1 min-w-[180px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Pesquisar assunto, remetente..."
                        className="h-9 w-full rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                    />
                </div>

                <button
                    type="button"
                    onClick={onUnreadOnlyToggle}
                    className={cn(
                        'h-9 rounded-xl border px-3 text-xs font-medium cursor-pointer transition-colors',
                        unreadOnly
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-line/15 bg-canvas text-fg-muted hover:text-fg',
                    )}
                >
                    Não lidas
                </button>

                {showSyncButton && (
                    <button
                        type="button"
                        disabled={syncing}
                        onClick={onSyncImap}
                        className="h-9 inline-flex items-center gap-1.5 rounded-xl border border-line/15 bg-canvas px-3 text-xs font-medium text-fg-muted hover:text-fg cursor-pointer disabled:opacity-50"
                        title="Sincronizar caixa via IMAP agora"
                    >
                        <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
                        IMAP
                    </button>
                )}
            </div>

            {/* Thread Items */}
            {loading ? (
                <div className="p-8 text-xs text-fg-muted">A carregar conversas...</div>
            ) : threads.length === 0 ? (
                <div className="p-10">
                    <AdminEmptyState
                        icon={<Inbox className="h-5 w-5" />}
                        title="Sem conversas nesta visualização"
                        description="Quando chegarem e-mails via IMAP ou pelo formulário de contacto, eles aparecerão agrupados por thread aqui."
                    />
                </div>
            ) : (
                <div className="divide-y divide-line/10 overflow-y-auto flex-1">
                    {threads.map((t) => {
                        const unread = t.unreadCount > 0;
                        const st = STATUS_BADGE[t.status] || STATUS_BADGE.OPEN;
                        const agentLabel = t.assignedToEmail
                            ? t.assignedToEmail.split('@')[0]
                            : null;
                        return (
                            <div
                                key={t.id}
                                className={cn(
                                    'flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/50',
                                    unread && 'bg-emerald-500/[0.035]',
                                )}
                            >
                                <button
                                    type="button"
                                    onClick={() => onToggleStar(t)}
                                    className="text-fg-subtle hover:text-amber-500 cursor-pointer shrink-0"
                                    aria-label="Favoritar"
                                >
                                    <Star
                                        className={cn(
                                            'h-4 w-4',
                                            t.isStarred ? 'fill-amber-400 text-amber-400' : '',
                                        )}
                                    />
                                </button>

                                <button
                                    type="button"
                                    onClick={() => onOpenThread(t)}
                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono text-fg-muted">
                                            {t.accountAddress.split('@')[0]}@
                                        </span>
                                        <span
                                            className={cn(
                                                'text-[13px] truncate',
                                                unread
                                                    ? 'font-bold text-fg'
                                                    : 'font-medium text-fg-muted',
                                            )}
                                        >
                                            {t.subject}
                                        </span>
                                        {t.messageCount > 1 && (
                                            <span className="text-[11px] font-semibold text-fg-subtle tabular-nums">
                                                ({t.messageCount})
                                            </span>
                                        )}
                                        {t.hasAttachments && (
                                            <Paperclip className="h-3.5 w-3.5 text-fg-subtle shrink-0" />
                                        )}
                                    </div>
                                    <div className="mt-1 flex items-center gap-2 text-xs text-fg-subtle truncate">
                                        <span className="truncate">{t.snippet}</span>
                                    </div>
                                </button>

                                <div className="flex items-center gap-2 shrink-0">
                                    {agentLabel && (
                                        <span className="hidden sm:inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-fg-muted">
                                            @{agentLabel}
                                        </span>
                                    )}
                                    <AdminBadge tone={st.tone}>{st.label}</AdminBadge>
                                    <span className="text-[11px] text-fg-subtle tabular-nums whitespace-nowrap">
                                        {formatShortDate(t.lastMessageAt)}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
