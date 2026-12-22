import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { formatShortDate } from '../../../lib/adminFinanceFormat';
import { AdminBadge, AdminEmptyState } from '../components/AdminPrimitives';
import { MailLogItem, MailQueueStatsMap } from './types';

const STATUS_META: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    SENT: { label: 'Enviado', tone: 'success' },
    DELIVERED: { label: 'Entregue', tone: 'success' },
    QUEUED: { label: 'Em fila', tone: 'info' },
    SUPPRESSED: { label: 'Suprimido', tone: 'warning' },
    BOUNCED: { label: 'Bounce 550', tone: 'danger' },
    FAILED: { label: 'Falhou', tone: 'danger' },
};

const QUEUE_META: Array<{ key: keyof MailQueueStatsMap; label: string; desc: string }> = [
    { key: 'mail-critical-auth', label: 'Crítica (Auth)', desc: 'OTP, reset, segurança' },
    { key: 'mail-transactional', label: 'Transacional', desc: 'Pagamentos, IA, backtest' },
    { key: 'mail-reports', label: 'Relatórios', desc: 'Resumos & anexos' },
    { key: 'mail-marketing', label: 'Marketing', desc: 'Isolada · news@news' },
];

interface SystemLogsViewProps {
    mode: 'AUTH' | 'SYSTEM';
}

export function SystemLogsView({ mode }: SystemLogsViewProps) {
    const [logs, setLogs] = useState<MailLogItem[]>([]);
    const [queues, setQueues] = useState<MailQueueStatsMap | null>(null);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    const loadLogs = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/admin/mail/logs', {
                params: {
                    category: mode === 'AUTH' ? 'AUTH_SECURITY' : 'TRANSACTIONAL_SYSTEM',
                    status: statusFilter,
                    search: search.trim() || undefined,
                    limit: 50,
                },
            });
            setLogs(Array.isArray(data?.items) ? data.items : []);
            setQueues(data?.queues || null);
        } finally {
            setLoading(false);
        }
    }, [mode, statusFilter, search]);

    useEffect(() => {
        void loadLogs();
    }, [loadLogs]);

    return (
        <div className="flex-1 flex flex-col min-w-0">
            {/* Security Notice for Auth Logs */}
            {mode === 'AUTH' && (
                <div className="mx-5 mt-4 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                        <strong className="font-semibold">Logs de Autenticação Mascarados:</strong>{' '}
                        códigos OTP, tokens de verificação e links de reset de senha{' '}
                        <strong>nunca</strong> são exibidos ou gravados em texto aberto neste painel.
                        Apenas metadados (destinatário, template, status, Message-ID e timestamp).
                    </div>
                </div>
            )}

            {/* Priority Queues Strip */}
            {queues && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 pt-4">
                    {QUEUE_META.map((q) => {
                        const stats = queues[q.key];
                        return (
                            <div
                                key={q.key}
                                className="rounded-xl border border-line/15 bg-canvas p-3 space-y-1"
                            >
                                <div className="text-xs font-semibold text-fg">{q.label}</div>
                                <div className="text-[10px] text-fg-subtle">{q.desc}</div>
                                <div className="flex items-center gap-3 pt-1 text-[11px] tabular-nums">
                                    <span className="text-fg-muted">
                                        Fila: <strong className="text-fg">{stats?.waiting ?? 0}</strong>
                                    </span>
                                    <span className="text-emerald-600">
                                        OK: <strong>{stats?.completed ?? 0}</strong>
                                    </span>
                                    {(stats?.failed ?? 0) > 0 && (
                                        <span className="text-rose-600">
                                            Falha: <strong>{stats?.failed ?? 0}</strong>
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line/12 px-5 py-3.5 mt-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Pesquisar destinatário, template ou Message-ID..."
                        className="h-9 w-full rounded-xl border border-line/15 bg-canvas pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-emerald-600 focus:outline-none"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-xl border border-line/15 bg-canvas px-3 text-xs text-fg"
                >
                    <option value="ALL">Todos status</option>
                    <option value="SENT">Enviados</option>
                    <option value="SUPPRESSED">Suprimidos</option>
                    <option value="BOUNCED">Bounces 550</option>
                    <option value="FAILED">Falhados</option>
                </select>
                <Button variant="outline" size="sm" onClick={() => void loadLogs()}>
                    <RefreshCw className="h-3.5 w-3.5" />
                </Button>
            </div>

            {loading ? (
                <div className="p-8 text-xs text-fg-muted">A carregar logs...</div>
            ) : logs.length === 0 ? (
                <div className="p-10">
                    <AdminEmptyState
                        icon={<Lock className="h-5 w-5" />}
                        title="Sem registos nesta categoria"
                        description="Os disparos das filas prioritárias aparecerão aqui automaticamente."
                    />
                </div>
            ) : (
                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                <th className="px-5 py-3">Destinatário / Remetente</th>
                                <th className="px-4 py-3">Template / Fila</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3">Message-ID</th>
                                <th className="px-5 py-3 text-right">Data</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line/10 text-xs">
                            {logs.map((l) => {
                                const st = STATUS_META[l.status] || {
                                    label: l.status,
                                    tone: 'neutral' as const,
                                };
                                return (
                                    <tr key={l.id} className="hover:bg-surface-2/40">
                                        <td className="px-5 py-3">
                                            <div className="font-medium text-fg">
                                                {l.recipientEmail}
                                            </div>
                                            <div className="text-[11px] font-mono text-fg-subtle">
                                                de: {l.senderAddress}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-1.5 font-mono text-[11px] text-fg">
                                                {l.isSensitiveMasked && (
                                                    <Lock className="h-3 w-3 text-amber-600 shrink-0" />
                                                )}
                                                {l.templateName || 'RAW'}
                                            </div>
                                            <div className="text-[10px] text-fg-subtle">
                                                {l.queueName}
                                                {l.subject ? ` · ${l.subject}` : ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <AdminBadge tone={st.tone}>{st.label}</AdminBadge>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[10px] text-fg-subtle max-w-[180px] truncate">
                                            {l.messageIdHeader || '—'}
                                        </td>
                                        <td className="px-5 py-3 text-right text-fg-subtle tabular-nums whitespace-nowrap">
                                            {formatShortDate(l.createdAt)}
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
