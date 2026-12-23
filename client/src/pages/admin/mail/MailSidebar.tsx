import {
    Ban,
    Headphones,
    Lock,
    Megaphone,
    Plus,
    ServerCog,
    Settings2,
    UserCircle2,
    Users,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { MailAccount, MailOverview, MailViewSection } from './types';

interface MailSidebarProps {
    section: MailViewSection;
    selectedAccountId: string | null;
    currentUserEmail: string;
    accounts: MailAccount[];
    overview: MailOverview | null;
    isSuperAdmin: boolean;
    isAgent: boolean;
    canCompose: boolean;
    onSelectSection: (section: MailViewSection, accountId?: string | null) => void;
    onOpenCompose: () => void;
}

function getStatusDot(acc: MailAccount): { className: string; title: string } {
    if (!acc.canReceiveImap) {
        return { className: 'bg-zinc-400/50', title: 'Somente envio' };
    }
    if (acc.lastSyncError) {
        return { className: 'bg-rose-500', title: `Erro IMAP: ${acc.lastSyncError}` };
    }
    if (!acc.hasImapCredentials) {
        return { className: 'bg-amber-400', title: 'Credenciais IMAP pendentes' };
    }
    if (acc.lastSyncedAt) {
        return { className: 'bg-emerald-500', title: 'IMAP sincronizado' };
    }
    return { className: 'bg-sky-400', title: 'Pronto para sincronizar' };
}

function getAvatarTone(key: string): string {
    const palettes = [
        'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        'bg-sky-500/15 text-sky-700 dark:text-sky-300',
        'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
        'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    ];
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return palettes[hash % palettes.length];
}

export function MailSidebar({
    section,
    selectedAccountId,
    currentUserEmail,
    accounts,
    overview,
    isSuperAdmin,
    isAgent,
    canCompose,
    onSelectSection,
    onOpenCompose,
}: MailSidebarProps) {
    const me = (currentUserEmail || '').trim().toLowerCase();
    const teamAccounts = accounts.filter((a) => a.category === 'TEAM');
    const sharedAccounts = accounts.filter((a) => a.category === 'SHARED_INBOX');
    const unreadMap = overview?.accountUnreadMap || {};

    const myPersonalBox = teamAccounts.find(
        (a) =>
            a.address.toLowerCase() !== 'team@torexjournal.com' &&
            ((a.ownerAdminEmail && a.ownerAdminEmail.toLowerCase() === me) ||
                a.address.toLowerCase() === me),
    );
    const sharedTeamBox = teamAccounts.find(
        (a) => a.address.toLowerCase() === 'team@torexjournal.com',
    );
    const otherTeamBoxes = isSuperAdmin
        ? teamAccounts.filter(
              (a) =>
                  a.id !== myPersonalBox?.id &&
                  a.id !== sharedTeamBox?.id,
          )
        : [];

    const renderMailboxButton = (
        acc: MailAccount,
        targetSection: MailViewSection,
        tag?: string,
    ) => {
        const active = section === targetSection && selectedAccountId === acc.id;
        const unread = unreadMap[acc.id] || 0;
        const localPart = acc.address.split('@')[0];
        const status = getStatusDot(acc);
        return (
            <button
                key={acc.id}
                type="button"
                onClick={() => onSelectSection(targetSection, acc.id)}
                className={cn(
                    'group flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-all cursor-pointer',
                    active
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25'
                        : 'text-fg-muted hover:bg-surface-2/70 hover:text-fg',
                )}
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    <div
                        className={cn(
                            'relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold uppercase',
                            getAvatarTone(acc.address),
                        )}
                    >
                        {localPart.slice(0, 2)}
                        <span
                            className={cn(
                                'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-surface',
                                status.className,
                            )}
                            title={status.title}
                        />
                    </div>
                    <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={cn(
                                    'text-xs truncate',
                                    active ? 'font-semibold' : 'font-medium',
                                )}
                            >
                                {localPart}@
                            </span>
                            {tag && (
                                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-fg-subtle">
                                    {tag}
                                </span>
                            )}
                        </div>
                        <div className="text-[10px] text-fg-subtle truncate">
                            {acc.displayName}
                        </div>
                    </div>
                </div>
                {unread > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums shrink-0">
                        {unread}
                    </span>
                )}
            </button>
        );
    };

    return (
        <aside className="lg:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-line/12 p-4 flex flex-col gap-4 bg-surface">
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

            <nav className="space-y-5 overflow-y-auto flex-1 pr-0.5">
                {/* 1. Minhas Caixas (própria + team@) */}
                <div className="space-y-1.5">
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

                    <div className="space-y-1">
                        {myPersonalBox && renderMailboxButton(myPersonalBox, 'MY_BOXES', 'Minha')}
                        {sharedTeamBox && renderMailboxButton(sharedTeamBox, 'MY_BOXES', 'Equipa')}
                        {!myPersonalBox && !sharedTeamBox && (
                            <div className="px-2.5 py-1.5 text-[11px] text-fg-subtle">
                                Nenhuma caixa atribuída.
                            </div>
                        )}
                    </div>

                    {isSuperAdmin && otherTeamBoxes.length > 0 && (
                        <div className="pt-2 space-y-1">
                            <div className="flex items-center gap-1.5 px-2 text-[9.5px] font-semibold uppercase tracking-wider text-fg-subtle">
                                <Users className="h-3 w-3" />
                                Caixas da Equipa (Admin)
                            </div>
                            {otherTeamBoxes.map((acc) => renderMailboxButton(acc, 'MY_BOXES'))}
                        </div>
                    )}
                </div>

                {/* 2. Atendimento Compartilhado */}
                <div className="space-y-1.5 border-t border-line/10 pt-4">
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
                            Atendimento
                        </span>
                        {(overview?.sharedInboxUnread || 0) > 0 && (
                            <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-700 dark:text-sky-300 tabular-nums">
                                {overview?.sharedInboxUnread}
                            </span>
                        )}
                    </button>
                    <div className="space-y-1">
                        {sharedAccounts.length === 0 ? (
                            <div className="px-2.5 py-1.5 text-[11px] text-fg-subtle">
                                Sem caixas partilhadas.
                            </div>
                        ) : (
                            sharedAccounts.map((acc) => renderMailboxButton(acc, 'SHARED_INBOX'))
                        )}
                    </div>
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
