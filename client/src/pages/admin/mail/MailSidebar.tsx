import {
    Ban,
    Headphones,
    Lock,
    Megaphone,
    Plus,
    ServerCog,
    Settings2,
    UserCircle2,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { MailAccount, MailOverview, MailViewSection } from './types';

interface MailSidebarProps {
    section: MailViewSection;
    selectedAccountId: string | null;
    accounts: MailAccount[];
    overview: MailOverview | null;
    isSuperAdmin: boolean;
    isAgent: boolean;
    canCompose: boolean;
    onSelectSection: (section: MailViewSection, accountId?: string | null) => void;
    onOpenCompose: () => void;
}

export function MailSidebar({
    section,
    selectedAccountId,
    accounts,
    overview,
    isSuperAdmin,
    isAgent,
    canCompose,
    onSelectSection,
    onOpenCompose,
}: MailSidebarProps) {
    const teamAccounts = accounts.filter((a) => a.category === 'TEAM');
    const sharedAccounts = accounts.filter((a) => a.category === 'SHARED_INBOX');
    const unreadMap = overview?.accountUnreadMap || {};

    return (
        <aside className="lg:w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-line/12 p-4 flex flex-col gap-5 bg-surface">
            <button
                type="button"
                disabled={!canCompose}
                onClick={onOpenCompose}
                className={cn(
                    'w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors',
                    canCompose
                        ? 'bg-[#0d7a3e] hover:bg-[#0b6633] cursor-pointer'
                        : 'bg-zinc-400/50 cursor-not-allowed',
                )}
            >
                <Plus className="h-4 w-4" />
                Escrever E-mail
            </button>

            <nav className="space-y-5 overflow-y-auto flex-1">
                {/* 1. Minhas Caixas */}
                <div className="space-y-1">
                    <button
                        type="button"
                        onClick={() => onSelectSection('MY_BOXES', null)}
                        className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2 py-1 text-[10px] font-semibold uppercase tracking-wider cursor-pointer',
                            section === 'MY_BOXES' && !selectedAccountId
                                ? 'text-emerald-600'
                                : 'text-fg-subtle hover:text-fg',
                        )}
                    >
                        <span className="flex items-center gap-1.5">
                            <UserCircle2 className="h-3.5 w-3.5" />
                            Minhas Caixas
                        </span>
                        {(overview?.myBoxesUnread || 0) > 0 && (
                            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                                {overview?.myBoxesUnread}
                            </span>
                        )}
                    </button>
                    {teamAccounts.length === 0 ? (
                        <div className="px-2.5 py-1 text-[11px] text-fg-subtle">
                            Nenhuma caixa individual atribuída.
                        </div>
                    ) : (
                        teamAccounts.map((acc) => {
                            const active =
                                section === 'MY_BOXES' && selectedAccountId === acc.id;
                            const unread = unreadMap[acc.id] || 0;
                            return (
                                <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => onSelectSection('MY_BOXES', acc.id)}
                                    className={cn(
                                        'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs transition-colors cursor-pointer',
                                        active
                                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                                            : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                                    )}
                                >
                                    <span className="truncate">{acc.address.split('@')[0]}@</span>
                                    <span className="flex items-center gap-1.5 shrink-0">
                                        {!acc.hasImapCredentials && (
                                            <span
                                                className="h-1.5 w-1.5 rounded-full bg-amber-400"
                                                title="Credenciais IMAP/SMTP pendentes"
                                            />
                                        )}
                                        {unread > 0 && (
                                            <span className="text-[11px] font-semibold tabular-nums">
                                                {unread}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>

                {/* 2. Atendimento Compartilhado */}
                <div className="space-y-1">
                    <button
                        type="button"
                        onClick={() => onSelectSection('SHARED_INBOX', null)}
                        className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2 py-1 text-[10px] font-semibold uppercase tracking-wider cursor-pointer',
                            section === 'SHARED_INBOX' && !selectedAccountId
                                ? 'text-emerald-600'
                                : 'text-fg-subtle hover:text-fg',
                        )}
                    >
                        <span className="flex items-center gap-1.5">
                            <Headphones className="h-3.5 w-3.5" />
                            Atendimento Compartilhado
                        </span>
                        {(overview?.sharedInboxUnread || 0) > 0 && (
                            <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-700 dark:text-sky-300 tabular-nums">
                                {overview?.sharedInboxUnread}
                            </span>
                        )}
                    </button>
                    {sharedAccounts.length === 0 ? (
                        <div className="px-2.5 py-1 text-[11px] text-fg-subtle">
                            Sem caixas partilhadas.
                        </div>
                    ) : (
                        sharedAccounts.map((acc) => {
                            const active =
                                section === 'SHARED_INBOX' && selectedAccountId === acc.id;
                            const unread = unreadMap[acc.id] || 0;
                            return (
                                <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => onSelectSection('SHARED_INBOX', acc.id)}
                                    className={cn(
                                        'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs transition-colors cursor-pointer',
                                        active
                                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                                            : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                                    )}
                                >
                                    <span className="truncate">{acc.address.split('@')[0]}@</span>
                                    {unread > 0 && (
                                        <span className="text-[11px] font-semibold tabular-nums">
                                            {unread}
                                        </span>
                                    )}
                                </button>
                            );
                        })
                    )}
                </div>

                {/* 3. Logs de Auth & Sistema */}
                {!isAgent && (
                    <div className="space-y-1 border-t border-line/10 pt-4">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                            Logs Auth / Sistema
                        </div>
                        <button
                            type="button"
                            onClick={() => onSelectSection('LOGS_AUTH')}
                            className={cn(
                                'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer',
                                section === 'LOGS_AUTH'
                                    ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold'
                                    : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                            )}
                        >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Auth & Segurança (Mascarado)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onSelectSection('LOGS_SYSTEM')}
                            className={cn(
                                'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer',
                                section === 'LOGS_SYSTEM'
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                            )}
                        >
                            <ServerCog className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Transacionais & Módulos</span>
                        </button>
                    </div>
                )}

                {/* 4. Newsletter & Supressão */}
                {!isAgent && (
                    <div className="space-y-1 border-t border-line/10 pt-4">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                            Newsletter / Supressão
                        </div>
                        <button
                            type="button"
                            onClick={() => onSelectSection('MARKETING_CAMPAIGNS')}
                            className={cn(
                                'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer',
                                section === 'MARKETING_CAMPAIGNS'
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                            )}
                        >
                            <span className="flex items-center gap-2 truncate">
                                <Megaphone className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Campanhas (news@)</span>
                            </span>
                            {(overview?.campaignsTotal || 0) > 0 && (
                                <span className="text-[11px] tabular-nums text-fg-subtle">
                                    {overview?.campaignsTotal}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => onSelectSection('SUPPRESSION')}
                            className={cn(
                                'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer',
                                section === 'SUPPRESSION'
                                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 font-semibold'
                                    : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                            )}
                        >
                            <span className="flex items-center gap-2 truncate">
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Supressão & Bounces</span>
                            </span>
                            {(overview?.suppressionsActive || 0) > 0 && (
                                <span className="text-[11px] tabular-nums text-rose-600 font-semibold">
                                    {overview?.suppressionsActive}
                                </span>
                            )}
                        </button>
                    </div>
                )}

                {/* 5. Settings (Super Admin) */}
                {isSuperAdmin && (
                    <div className="border-t border-line/10 pt-4">
                        <button
                            type="button"
                            onClick={() => onSelectSection('SETTINGS')}
                            className={cn(
                                'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer',
                                section === 'SETTINGS'
                                    ? 'bg-surface-2 text-fg font-semibold'
                                    : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                            )}
                        >
                            <Settings2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Caixas, IMAP/SMTP & RBAC</span>
                        </button>
                    </div>
                )}
            </nav>
        </aside>
    );
}
