import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { RefreshCw } from 'lucide-react';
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
    MailThreadFolder,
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
    const [folder, setFolder] = useState<MailThreadFolder>('INBOX');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [assignedFilter, setAssignedFilter] = useState<string>('');
    const [search, setSearch] = useState('');
    const [unreadOnly, setUnreadOnly] = useState(false);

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
            setAccounts(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar caixas de e-mail.',
            });
        }
    }, []);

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
        if (!selectedAccountId) return;
        setSyncingImap(true);
        try {
            const { data } = await api.post(`/admin/mail/accounts/${selectedAccountId}/sync`, {});
            if (data?.error) {
                setBanner({ tone: 'warning', message: `IMAP: ${data.error}` });
            } else {
                setBanner({
                    tone: 'success',
                    message: `Sincronização IMAP concluída (${data?.synced ?? 0} novas mensagens).`,
                });
            }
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
                            onClick={() => {
                                void loadOverview();
                                void loadAccounts();
                                if (isInboxSection) void loadThreads();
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

            <div className="rounded-2xl border border-line/15 bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col lg:flex-row min-h-[680px]">
                <MailSidebar
                    section={section}
                    selectedAccountId={selectedAccountId}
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
                        threads={threads}
                        loading={threadsLoading}
                        syncing={syncingImap}
                        folder={folder}
                        statusFilter={statusFilter}
                        assignedFilter={assignedFilter}
                        search={search}
                        unreadOnly={unreadOnly}
                        showSyncButton={Boolean(selectedAccountId)}
                        onFolderChange={setFolder}
                        onStatusFilterChange={setStatusFilter}
                        onAssignedFilterChange={setAssignedFilter}
                        onSearchChange={setSearch}
                        onUnreadOnlyToggle={() => setUnreadOnly((v) => !v)}
                        onSyncImap={() => void handleSyncImap()}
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
