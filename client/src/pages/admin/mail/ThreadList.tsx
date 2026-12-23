import {
    Archive,
    ArrowDownLeft,
    ArrowUpRight,
    Inbox,
    Mail,
    Paperclip,
    Plus,
    RefreshCw,
    Search,
    Send,
    Star,
    Trash2,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { Button } from '../../../components/ui/Button';
import { AdminBadge, AdminEmptyState } from '../components/AdminPrimitives';
import {
    MailAccount,
    MailThreadFolderFilter,
    MailThreadItem,
    MailThreadStatus,
    TEAM_AGENTS,
} from './types';

const STATUS_BADGE: Record<
    MailThreadStatus,
    { label: string; tone: 'warning' | 'info' | 'success' }
> = {
    OPEN: { label: 'Aberto', tone: 'warning' },
    PENDING: { label: 'Pendente', tone: 'info' },
    RESOLVED: { label: 'Resolvido', tone: 'success' },
};

const FOLDER_TABS: Array<{
    id: MailThreadFolderFilter;
    label: string;
    icon: typeof Inbox;
}> = [
    { id: 'ALL', label: 'Todos', icon: Mail },
    { id: 'INBOX', label: 'Recebidos', icon: Inbox },
    { id: 'SENT', label: 'Enviados', icon: Send },
    { id: 'ARCHIVE', label: 'Arquivo', icon: Archive },
    { id: 'TRASH', label: 'Lixeira', icon: Trash2 },
];

interface ThreadListProps {
    selectedAccount: MailAccount | null;
    threads: MailThreadItem[];
    loading: boolean;
    syncing: boolean;
    folder: MailThreadFolderFilter;
    statusFilter: string;
    assignedFilter: string;
    search: string;
    unreadOnly: boolean;
    showSyncButton: boolean;
    canCompose: boolean;
    onFolderChange: (f: MailThreadFolderFilter) => void;
    onStatusFilterChange: (s: string) => void;
    onAssignedFilterChange: (a: string) => void;
    onSearchChange: (q: string) => void;
    onUnreadOnlyToggle: () => void;
    onSyncImap: () => void;
    onOpenCompose: () => void;
    onOpenThread: (thread: MailThreadItem) => void;
    onToggleStar: (thread: MailThreadItem) => void;
}

export function ThreadList({
    selectedAccount,
    threads,
    loading,
    syncing,
    folder,
    statusFilter,
    assignedFilter,
    search,
    unreadOnly,
    showSyncButton,
    canCompose,
    onFolderChange,
    onStatusFilterChange,
    onAssignedFilterChange,
    onSearchChange,
    onUnreadOnlyToggle,
    onSyncImap,
    onOpenCompose,
    onOpenThread,
    onToggleStar,
}: ThreadListProps) {
    return (
        <div className="flex-1 flex flex-col min-w-0">
            {/* Active Mailbox Header + Folder Pill Tabs */}
            <div className="border-b border-line/12 px-5 py-3.5 space-y-3 bg-surface/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-fg truncate">
                            {selectedAccount ? selectedAccount.displayName : 'Todas as caixas visíveis'}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-subtle">
                            <span className="font-mono">
                                {selectedAccount
                                    ? selectedAccount.address
                                    : 'Visualização unificada de recebidos e enviados'}
                            </span>
                            {selectedAccount?.lastSyncedAt && (
                                <span>
                                    · Último sync:{' '}
                                    {new Date(selectedAccount.lastSyncedAt).toLocaleTimeString('pt-PT', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </span>
                            )}
                        </div>
                    </div>

                    {showSyncButton && (
                        <button
                            type="button"
                            disabled={syncing}
                            onClick={onSyncImap}
                            className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-canvas px-3 text-xs font-medium text-fg-muted hover:text-fg hover:border-emerald-500/40 cursor-pointer disabled:opacity-50 transition-colors"
                            title="Sincronizar recebidos e enviados via IMAP"
                        >
                            <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
                            {syncing ? 'A sincronizar...' : 'Sincronizar IMAP'}
                        </button>
                    )}
                </div>

                {/* Pill Tabs: Todos / Recebidos / Enviados / Arquivo / Lixeira */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {FOLDER_TABS.map((tab) => {
                        const Icon = tab.icon;
                        const active = folder === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => onFolderChange(tab.id)}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                                    active
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'bg-canvas border border-line/15 text-fg-muted hover:text-fg hover:bg-surface-2',
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Search & Secondary Filters */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line/12 px-5 py-2.5 bg-canvas/30">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Pesquisar assunto, remetente ou destinatário..."
                        className="h-8 w-full rounded-lg border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                    />
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => onStatusFilterChange(e.target.value)}
                    className="h-8 rounded-lg border border-line/15 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                >
                    <option value="ALL">Todos status</option>
                    <option value="OPEN">Aberto</option>
                    <option value="PENDING">Pendente</option>
                    <option value="RESOLVED">Resolvido</option>
                </select>

                <select
                    value={assignedFilter}
                    onChange={(e) => onAssignedFilterChange(e.target.value)}
                    className="h-8 rounded-lg border border-line/15 bg-canvas px-2.5 text-xs text-fg focus:outline-none"
                >
                    <option value="">Qualquer atendente</option>
                    <option value="UNASSIGNED">Não atribuído</option>
                    {TEAM_AGENTS.map((ag) => (
                        <option key={ag.email} value={ag.email}>
                            {ag.label}
                        </option>
                    ))}
                </select>

                <button
                    type="button"
                    onClick={onUnreadOnlyToggle}
                    className={cn(
                        'h-8 rounded-lg border px-2.5 text-xs font-medium cursor-pointer transition-colors',
                        unreadOnly
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-line/15 bg-canvas text-fg-muted hover:text-fg',
                    )}
                >
                    Não lidas
                </button>
            </div>

            {/* Thread Items */}
            {loading ? (
                <div className="p-8 text-xs text-fg-muted">A carregar mensagens...</div>
            ) : threads.length === 0 ? (
                <div className="p-10 flex flex-col items-center gap-4">
                    <AdminEmptyState
                        icon={<Inbox className="h-5 w-5" />}
                        title="Sem mensagens nesta pasta"
                        description={
                            selectedAccount
                                ? `Ainda não existem mensagens sincronizadas em ${folder === 'ALL' ? 'Todos' : folder} para ${selectedAccount.address}.`
                                : 'Quando chegarem ou forem enviados e-mails nas caixas selecionadas, aparecerão listados aqui.'
                        }
                    />
                    <div className="flex flex-wrap items-center gap-2">
                        {showSyncButton && (
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={syncing}
                                onClick={onSyncImap}
                                icon={
                                    <RefreshCw
                                        className={cn('h-3.5 w-3.5', syncing && 'animate-spin')}
                                    />
                                }
                            >
                                Sincronizar IMAP Agora
                            </Button>
                        )}
                        {canCompose && (
                            <Button
                                variant="primary"
                                size="sm"
                                onClick={onOpenCompose}
                                icon={<Plus className="h-3.5 w-3.5" />}
                            >
                                Escrever E-mail
                            </Button>
                        )}
                    </div>
                </div>
            ) : (
                <div className="divide-y divide-line/10 overflow-y-auto flex-1">
                    {threads.map((t) => {
                        const unread = t.unreadCount > 0;
                        const st = STATUS_BADGE[t.status] || STATUS_BADGE.OPEN;
                        const isOutbound =
                            t.lastMessageDirection === 'OUTBOUND' || t.folder === 'SENT';
                        const agentLabel = t.assignedToEmail
                            ? t.assignedToEmail.split('@')[0]
                            : null;
                        const counterpartLabel = isOutbound
                            ? `Para: ${(t.lastToEmails && t.lastToEmails[0]) || t.participants.find((p) => p !== t.accountAddress) || 'destinatário'}`
                            : `De: ${t.lastFromName || t.lastFromEmail || t.participants[0] || 'remetente'}`;

                        return (
                            <div
                                key={t.id}
                                className={cn(
                                    'flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2/60',
                                    unread && 'bg-emerald-500/[0.04]',
                                )}
                            >
                                <button
                                    type="button"
                                    onClick={() => onToggleStar(t)}
                                    className="mt-0.5 text-fg-subtle hover:text-amber-500 cursor-pointer shrink-0"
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
                                    className="min-w-0 flex-1 text-left cursor-pointer space-y-1"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={cn(
                                                'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                                                isOutbound
                                                    ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                                                    : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                                            )}
                                        >
                                            {isOutbound ? (
                                                <>
                                                    <ArrowUpRight className="h-3 w-3" />
                                                    Enviado
                                                </>
                                            ) : (
                                                <>
                                                    <ArrowDownLeft className="h-3 w-3" />
                                                    Recebido
                                                </>
                                            )}
                                        </span>

                                        <span
                                            className={cn(
                                                'text-xs truncate max-w-[240px]',
                                                unread
                                                    ? 'font-bold text-fg'
                                                    : 'font-medium text-fg-muted',
                                            )}
                                        >
                                            {counterpartLabel}
                                        </span>

                                        {!selectedAccount && (
                                            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono text-fg-subtle">
                                                {t.accountAddress.split('@')[0]}@
                                            </span>
                                        )}

                                        {t.hasAttachments && (
                                            <Paperclip className="h-3.5 w-3.5 text-fg-subtle shrink-0" />
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <span
                                            className={cn(
                                                'text-[13px] truncate',
                                                unread ? 'font-bold text-fg' : 'font-semibold text-fg/90',
                                            )}
                                        >
                                            {t.subject}
                                        </span>
                                        {t.messageCount > 1 && (
                                            <span className="text-[11px] font-semibold text-fg-subtle tabular-nums shrink-0">
                                                ({t.messageCount})
                                            </span>
                                        )}
                                    </div>

                                    <div className="text-xs text-fg-subtle truncate">
                                        {t.snippet}
                                    </div>
                                </button>

                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                    <span className="text-[11px] text-fg-subtle tabular-nums whitespace-nowrap">
                                        {formatShortDate(t.lastMessageAt)}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        {agentLabel && (
                                            <span className="hidden sm:inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-fg-muted">
                                                @{agentLabel}
                                            </span>
                                        )}
                                        <AdminBadge tone={st.tone}>{st.label}</AdminBadge>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
