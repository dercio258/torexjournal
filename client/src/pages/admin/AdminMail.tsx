import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { getAdminSession } from '../../lib/adminAuth';
import { AdminBanner, AdminPageHeader } from './components/AdminPrimitives';
import { MailComposerModal } from './mail/MailComposerModal';
import { MailSettingsView } from './mail/MailSettingsView';
import { MailSidebar } from './mail/MailSidebar';
import { MarketingSuppressionView } from './mail/MarketingSuppressionView';
import { SystemLogsView } from './mail/SystemLogsView';
import { ThreadList } from './mail/ThreadList';
import { ThreadViewer } from './mail/ThreadViewer';
import {
    ComposerLaunchState,
    MailAccount,
    MailMessage,
    MailOverview,
    MailQuickReply,
    MailThreadFolderFilter,
    MailThreadItem,
    MailThreadStatus,
    MailViewSection,
} from './mail/types';

export const AdminMail = () => {
    const adminSession = getAdminSession();
    const isSuperAdmin = Boolean(adminSession?.isSuperAdmin);
    const isAgent = Boolean(adminSession?.isAgent);

    const [section, setSection] = useState<MailViewSection>('SHARED_INBOX');
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
    const didAutoSelectPersonalBox = useRef(false);

    const [overview, setOverview] = useState<MailOverview | null>(null);
    const [accounts, setAccounts] = useState<MailAccount[]>([]);
    const [quickReplies, setQuickReplies] = useState<MailQuickReply[]>([]);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Threads state
    const [threads, setThreads] = useState<MailThreadItem[]>([]);
    const [threadsLoading, setThreadsLoading] = useState(false);
    const [syncingImap, setSyncingImap] = useState(false);
    const [folder, setFolder] = useState<MailThreadFolderFilter>('ALL');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [assignedFilter, setAssignedFilter] = useState<string>('');
    const [search, setSearch] = useState('');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const lastAutoSyncedRef = useRef<Record<string, number>>({});

    // Thread reading pane
    const [activeThread, setActiveThread] = useState<MailThreadItem | null>(null);
    const [activeMessages, setActiveMessages] = useState<MailMessage[]>([]);
    const [detailLoading, setDetailLoading] = useState(false);

    // Composer modal
    const [composerOpen, setComposerOpen] = useState(false);
    const [composerLaunch, setComposerLaunch] = useState<ComposerLaunchState | null>(null);

    const sendableAccounts = useMemo(
        () => accounts.filter((a) => Boolean(a.permissions?.canSend && !a.isSendOnly)),
        [accounts],
    );

    const selectedAccount = useMemo(
        () => accounts.find((a) => a.id === selectedAccountId) || null,
        [accounts, selectedAccountId],
    );

    const loadOverview = useCallback(async () => {
        try {
            const { data } = await api.get('/admin/mail/overview', { params: { days: 30 } });
            setOverview(data || null);
        } catch {
            // non-fatal
        }
    }, []);

    const loadAccounts = useCallback(async () => {
        try {
            const { data } = await api.get('/admin/mail/accounts');
            const list: MailAccount[] = Array.isArray(data) ? data : [];
            setAccounts(list);
            if (!didAutoSelectPersonalBox.current && adminSession?.email) {
                didAutoSelectPersonalBox.current = true;
                const myEmail = adminSession.email.trim().toLowerCase();
                const ownBox = list.find(
                    (a) =>
                        a.category === 'TEAM' &&
                        (a.ownerAdminEmail?.toLowerCase() === myEmail ||
                            a.address.toLowerCase() === myEmail),
                );
                if (ownBox) {
                    setSection('MY_BOXES');
                    setSelectedAccountId(ownBox.id);
                }
            }
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar caixas de e-mail.',
            });
        }
    }, [adminSession?.email]);

    const loadQuickReplies = useCallback(async () => {
        try {
            const { data } = await api.get('/admin/mail/quick-replies');
            setQuickReplies(Array.isArray(data) ? data : []);
        } catch {
            // ignore
        }
    }, []);

    const loadThreads = useCallback(async () => {
        if (section !== 'MY_BOXES' && section !== 'SHARED_INBOX') return;
        setThreadsLoading(true);
        try {
            const category = section === 'MY_BOXES' ? 'TEAM' : 'SHARED_INBOX';
            const { data } = await api.get('/admin/mail/threads', {
                params: {
                    accountId: selectedAccountId || undefined,
                    category: selectedAccountId ? undefined : category,
                    folder,
                    status: statusFilter,
                    assignedToEmail: assignedFilter || undefined,
                    unreadOnly: unreadOnly ? 'true' : undefined,
                    search: search.trim() || undefined,
                    limit: 50,
                },
            });
            setThreads(Array.isArray(data?.items) ? data.items : []);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar conversas.',
            });
        } finally {
            setThreadsLoading(false);
        }
    }, [section, selectedAccountId, folder, statusFilter, assignedFilter, unreadOnly, search]);

    const openThread = useCallback(
        async (thread: MailThreadItem) => {
            setActiveThread(thread);
            setDetailLoading(true);
            try {
                const { data } = await api.get(`/admin/mail/threads/${thread.id}`);
                setActiveThread(data.thread);
                setActiveMessages(Array.isArray(data.messages) ? data.messages : []);
                if (thread.unreadCount > 0) {
                    await api
                        .patch(`/admin/mail/threads/${thread.id}`, { isRead: true })
                        .catch(() => {});
                    setThreads((prev) =>
                        prev.map((x) => (x.id === thread.id ? { ...x, unreadCount: 0 } : x)),
                    );
                    void loadOverview();
                }
            } catch (err: any) {
                setBanner({
                    tone: 'danger',
                    message: err?.response?.data?.message || 'Erro ao abrir conversa.',
                });
            } finally {
                setDetailLoading(false);
            }
        },
        [loadOverview],
    );

    useEffect(() => {
        void loadOverview();
        void loadAccounts();
        void loadQuickReplies();
    }, [loadOverview, loadAccounts, loadQuickReplies]);

    useEffect(() => {
        setActiveThread(null);
        setActiveMessages([]);
        if (section === 'MY_BOXES' || section === 'SHARED_INBOX') {
            void loadThreads();
        }
    }, [section, selectedAccountId, loadThreads]);

    // Auto-trigger lightweight IMAP sync when opening a mailbox not synced in the last 90s
    useEffect(() => {
        if (!selectedAccount || !selectedAccount.canReceiveImap || !selectedAccount.hasImapCredentials) {
            return;
        }
        const now = Date.now();
        const lastAttempt = lastAutoSyncedRef.current[selectedAccount.id] || 0;
        const lastServerSync = selectedAccount.lastSyncedAt
            ? new Date(selectedAccount.lastSyncedAt).getTime()
            : 0;
        if (now - lastAttempt < 90_000 || now - lastServerSync < 90_000) {
            return;
        }
        lastAutoSyncedRef.current[selectedAccount.id] = now;
        void api
            .post(`/admin/mail/accounts/${selectedAccount.id}/sync`, {})
            .then((res) => {
                if (Number(res.data?.synced || 0) > 0) {
                    void loadThreads();
                    void loadOverview();
                }
            })
            .catch(() => {});
    }, [selectedAccount, loadThreads, loadOverview]);

    // Real-time Socket.IO subscription on /admin-mail
    useEffect(() => {
        const token =
            typeof localStorage !== 'undefined' ? localStorage.getItem('adminToken') : null;
        if (!token) return;
        const socket = io('/admin-mail', {
            auth: { adminToken: token },
            withCredentials: true,
            transports: ['websocket', 'polling'],
        });
        socket.on('mail:received', () => {
            void loadOverview();
            void loadThreads();
        });
        socket.on('mail:thread-updated', () => {
            void loadOverview();
            void loadThreads();
        });
        return () => {
            socket.disconnect();
        };
    }, [loadOverview, loadThreads]);

    const handleSyncImap = async () => {
        setSyncingImap(true);
        try {
            if (selectedAccountId) {
                const { data } = await api.post(`/admin/mail/accounts/${selectedAccountId}/sync`, {});
                if (data?.error) {
                    setBanner({ tone: 'warning', message: `IMAP: ${data.error}` });
                } else {
                    setBanner({
                        tone: 'success',
                        message: `Sincronização IMAP concluída (${data?.synced ?? 0} nova(s) mensagem(ns)).`,
                    });
                }
            } else {
                const { data } = await api.post('/admin/mail/sync-all', {});
                const errs = Array.isArray(data?.results)
                    ? data.results.filter((r: any) => Boolean(r.error))
                    : [];
                if (errs.length > 0) {
                    setBanner({
                        tone: 'warning',
                        message: `Sync IMAP concluído (${data?.totalSynced ?? 0} nova(s)). ${errs.length} caixa(s) com erro: ${errs.map((e: any) => `${e.address}: ${e.error}`).join(' | ')}`,
                    });
                } else {
                    setBanner({
                        tone: 'success',
                        message: `Todas as caixas IMAP sincronizadas (${data?.totalSynced ?? 0} nova(s) mensagem(ns)).`,
                    });
                }
            }
            void loadAccounts();
            void loadThreads();
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao sincronizar IMAP.',
            });
        } finally {
            setSyncingImap(false);
        }
    };

    const syncDiagnostics = useMemo(() => {
        const scoped = selectedAccountId
            ? accounts.filter((a) => a.id === selectedAccountId && a.canReceiveImap)
            : accounts.filter(
                  (a) =>
                      a.canReceiveImap &&
                      (section === 'MY_BOXES'
                          ? a.category === 'TEAM'
                          : section === 'SHARED_INBOX'
                            ? a.category === 'SHARED_INBOX'
                            : false),
              );
        const missingCreds = scoped.filter((a) => !a.hasImapCredentials);
        const withErrors = scoped.filter((a) => Boolean(a.lastSyncError));
        return { missingCreds, withErrors };
    }, [accounts, selectedAccountId, section]);

    const handleUpdateThread = async (patch: {
        status?: MailThreadStatus;
        assignedToEmail?: string | null;
        folder?: 'INBOX' | 'ARCHIVE' | 'TRASH';
        isStarred?: boolean;
    }) => {
        if (!activeThread) return;
        try {
            await api.patch(`/admin/mail/threads/${activeThread.id}`, patch);
            if (patch.folder && patch.folder !== folder) {
                setActiveThread(null);
                setThreads((prev) => prev.filter((t) => t.id !== activeThread.id));
            } else {
                setActiveThread((prev) => (prev ? { ...prev, ...patch } : prev));
                setThreads((prev) =>
                    prev.map((t) => (t.id === activeThread.id ? { ...t, ...patch } : t)),
                );
            }
            void loadOverview();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao atualizar conversa.',
            });
        }
    };

    const isInboxSection = section === 'MY_BOXES' || section === 'SHARED_INBOX';

    return (
        <div className="space-y-5">
            <AdminPageHeader
                breadcrumb={['Dashboard', 'Central de E-mails']}
                title="Central de E-mails"
                subtitle="Caixas de equipa, atendimento compartilhado, logs de segurança mascarados e supressão."
                actions={
                    <div className="flex items-center gap-2">
                        <span className="hidden md:inline-flex items-center gap-2 rounded-xl border border-line/15 bg-surface px-3 py-1.5 text-xs text-fg-muted">
                            Abertos:{' '}
                            <strong className="text-amber-600 font-semibold">
                                {overview?.openTickets ?? 0}
                            </strong>{' '}
                            · Pendentes:{' '}
                            <strong className="text-sky-600 font-semibold">
                                {overview?.pendingTickets ?? 0}
                            </strong>
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={syncingImap}
                            onClick={() => void handleSyncImap()}
                            icon={
                                <RefreshCw
                                    className={`h-3.5 w-3.5 ${syncingImap ? 'animate-spin' : ''}`}
                                />
                            }
                        >
                            {syncingImap ? 'A sincronizar...' : 'Sincronizar IMAP'}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                void loadOverview();
                                void loadAccounts();
                                if (isInboxSection) void loadThreads();
                            }}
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

            {isInboxSection &&
                (syncDiagnostics.withErrors.length > 0 || syncDiagnostics.missingCreds.length > 0) && (
                    <div className="space-y-2">
                        {syncDiagnostics.withErrors.map((acc) => (
                            <div
                                key={`err-${acc.id}`}
                                className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200"
                            >
                                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                                <div>
                                    <strong className="font-mono">{acc.address}</strong>: falha ao sincronizar IMAP ({acc.imapHost}:{acc.imapPort}) —{' '}
                                    <span>{acc.lastSyncError}</span>
                                </div>
                            </div>
                        ))}
                        {syncDiagnostics.missingCreds.length > 0 && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                                <div>
                                    Credenciais IMAP não configuradas para:{' '}
                                    <strong className="font-mono">
                                        {syncDiagnostics.missingCreds.map((a) => a.address).join(', ')}
                                    </strong>
                                    . Defina <code className="font-mono">MAIL_PASS_*</code> no <code className="font-mono">.env</code> do servidor da aplicação ou cadastre em{' '}
                                    <strong>Caixas, IMAP/SMTP & RBAC</strong>.
                                </div>
                            </div>
                        )}
                    </div>
                )}

            <div className="rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col lg:flex-row min-h-[680px]">
                <MailSidebar
                    section={section}
                    selectedAccountId={selectedAccountId}
                    currentUserEmail={adminSession?.email || ''}
                    accounts={accounts}
                    overview={overview}
                    isSuperAdmin={isSuperAdmin}
                    isAgent={isAgent}
                    canCompose={sendableAccounts.length > 0}
                    onSelectSection={(nextSection, accId = null) => {
                        setSection(nextSection);
                        setSelectedAccountId(accId);
                    }}
                    onOpenCompose={() => {
                        const fallbackAcc =
                            sendableAccounts.find((a) => a.id === selectedAccountId) ||
                            sendableAccounts[0];
                        if (!fallbackAcc) return;
                        setComposerLaunch({ mode: 'NEW', accountId: fallbackAcc.id });
                        setComposerOpen(true);
                    }}
                />

                {isInboxSection && !activeThread && (
                    <ThreadList
                        selectedAccount={selectedAccount}
                        threads={threads}
                        loading={threadsLoading}
                        syncing={syncingImap}
                        folder={folder}
                        statusFilter={statusFilter}
                        assignedFilter={assignedFilter}
                        search={search}
                        unreadOnly={unreadOnly}
                        showSyncButton={true}
                        canCompose={sendableAccounts.length > 0}
                        onFolderChange={setFolder}
                        onStatusFilterChange={setStatusFilter}
                        onAssignedFilterChange={setAssignedFilter}
                        onSearchChange={setSearch}
                        onUnreadOnlyToggle={() => setUnreadOnly((v) => !v)}
                        onSyncImap={() => void handleSyncImap()}
                        onOpenCompose={() => {
                            const fallbackAcc =
                                sendableAccounts.find((a) => a.id === selectedAccountId) ||
                                sendableAccounts[0];
                            if (!fallbackAcc) return;
                            setComposerLaunch({ mode: 'NEW', accountId: fallbackAcc.id });
                            setComposerOpen(true);
                        }}
                        onOpenThread={(t) => void openThread(t)}
                        onToggleStar={(t) => {
                            void api
                                .patch(`/admin/mail/threads/${t.id}`, {
                                    isStarred: !t.isStarred,
                                })
                                .then(() =>
                                    setThreads((prev) =>
                                        prev.map((x) =>
                                            x.id === t.id
                                                ? { ...x, isStarred: !t.isStarred }
                                                : x,
                                        ),
                                    ),
                                );
                        }}
                    />
                )}

                {isInboxSection && activeThread && (
                    <ThreadViewer
                        thread={activeThread}
                        messages={activeMessages}
                        loading={detailLoading}
                        onBack={() => setActiveThread(null)}
                        onUpdateThread={(patch) => void handleUpdateThread(patch)}
                        onActionMessage={(mode, msg) => {
                            setComposerLaunch({
                                mode,
                                accountId: activeThread.accountId,
                                threadId: activeThread.id,
                                replyToMessage: msg,
                            });
                            setComposerOpen(true);
                        }}
                    />
                )}

                {section === 'LOGS_AUTH' && <SystemLogsView mode="AUTH" />}
                {section === 'LOGS_SYSTEM' && <SystemLogsView mode="SYSTEM" />}

                {section === 'MARKETING_CAMPAIGNS' && (
                    <MarketingSuppressionView
                        mode="CAMPAIGNS"
                        onNotify={(tone, message) => setBanner({ tone, message })}
                        onRefreshOverview={() => void loadOverview()}
                    />
                )}
                {section === 'SUPPRESSION' && (
                    <MarketingSuppressionView
                        mode="SUPPRESSION"
                        onNotify={(tone, message) => setBanner({ tone, message })}
                        onRefreshOverview={() => void loadOverview()}
                    />
                )}

                {section === 'SETTINGS' && isSuperAdmin && (
                    <MailSettingsView
                        accounts={accounts}
                        quickReplies={quickReplies}
                        onRefreshAccounts={() => void loadAccounts()}
                        onRefreshQuickReplies={() => void loadQuickReplies()}
                        onNotify={(tone, message) => setBanner({ tone, message })}
                    />
                )}
            </div>

            <MailComposerModal
                isOpen={composerOpen}
                launch={composerLaunch}
                sendableAccounts={sendableAccounts}
                quickReplies={quickReplies}
                onClose={() => setComposerOpen(false)}
                onSent={(sentThreadId) => {
                    setBanner({ tone: 'success', message: 'E-mail enviado com sucesso.' });
                    void loadThreads();
                    void loadOverview();
                    if (activeThread && activeThread.id === sentThreadId) {
                        void openThread(activeThread);
                    }
                }}
                onError={(message) => setBanner({ tone: 'danger', message })}
            />
        </div>
    );
};
