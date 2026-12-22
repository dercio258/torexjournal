import { useEffect, useState } from 'react';
import {
    CheckCircle2,
    KeyRound,
    Plus,
    RefreshCw,
    Shield,
    Sparkles,
    Trash2,
    XCircle,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { AdminBadge } from '../components/AdminPrimitives';
import {
    MailAccount,
    MailAccountPermissionRow,
    MailQuickReply,
} from './types';

interface MailSettingsViewProps {
    accounts: MailAccount[];
    quickReplies: MailQuickReply[];
    onRefreshAccounts: () => void;
    onRefreshQuickReplies: () => void;
    onNotify: (tone: 'success' | 'danger' | 'info', message: string) => void;
}

export function MailSettingsView({
    accounts,
    quickReplies,
    onRefreshAccounts,
    onRefreshQuickReplies,
    onNotify,
}: MailSettingsViewProps) {
    const [tab, setTab] = useState<'ACCOUNTS' | 'QUICK_REPLIES'>('ACCOUNTS');
    const [editing, setEditing] = useState<MailAccount | null>(null);
    const [imapHost, setImapHost] = useState('');
    const [imapPort, setImapPort] = useState('993');
    const [imapPassword, setImapPassword] = useState('');
    const [smtpHost, setSmtpHost] = useState('');
    const [smtpPort, setSmtpPort] = useState('587');
    const [smtpPassword, setSmtpPassword] = useState('');
    const [rateLimit, setRateLimit] = useState('30');
    const [saving, setSaving] = useState(false);

    const [permAccount, setPermAccount] = useState<MailAccount | null>(null);
    const [perms, setPerms] = useState<MailAccountPermissionRow[]>([]);
    const [newPermEmail, setNewPermEmail] = useState('');
    const [newPermRole, setNewPermRole] = useState<MailAccountPermissionRow['role']>('AGENT');
    const [newPermSend, setNewPermSend] = useState(true);
    const [newPermAssign, setNewPermAssign] = useState(true);

    const [qrTitle, setQrTitle] = useState('');
    const [qrShortcut, setQrShortcut] = useState('');
    const [qrBody, setQrBody] = useState('');

    useEffect(() => {
        if (!permAccount) return;
        api.get(`/admin/mail/accounts/${permAccount.id}/permissions`)
            .then((res) => setPerms(Array.isArray(res.data) ? res.data : []))
            .catch(() => setPerms([]));
    }, [permAccount]);

    const openEdit = (acc: MailAccount) => {
        setEditing(acc);
        setImapHost(acc.imapHost || 'mail.torexjournal.com');
        setImapPort(String(acc.imapPort || 993));
        setImapPassword('');
        setSmtpHost(acc.smtpHost || 'mail.torexjournal.com');
        setSmtpPort(String(acc.smtpPort || 587));
        setSmtpPassword('');
        setRateLimit(String(acc.rateLimitPerMinute || 30));
    };

    const handleSaveAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        try {
            await api.patch(`/admin/mail/accounts/${editing.id}`, {
                imapHost: imapHost.trim(),
                imapPort: Number(imapPort),
                imapSecure: Number(imapPort) === 993,
                ...(imapPassword.trim() ? { imapPassword: imapPassword.trim() } : {}),
                smtpHost: smtpHost.trim(),
                smtpPort: Number(smtpPort),
                smtpSecure: Number(smtpPort) === 465,
                ...(smtpPassword.trim() ? { smtpPassword: smtpPassword.trim() } : {}),
                rateLimitPerMinute: Number(rateLimit),
            });
            onNotify('success', `Configuração AES-256 salva para ${editing.address}.`);
            setEditing(null);
            onRefreshAccounts();
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao guardar caixa.');
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async (acc: MailAccount) => {
        try {
            const { data } = await api.post(`/admin/mail/accounts/${acc.id}/test`, {});
            const ok = Boolean(data?.imap?.ok && data?.smtp?.ok);
            onNotify(
                ok ? 'success' : 'danger',
                `${acc.address} — IMAP: ${data?.imap?.detail} | SMTP: ${data?.smtp?.detail}`,
            );
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Falha no teste.');
        }
    };

    const handleSyncNow = async (acc: MailAccount) => {
        try {
            const { data } = await api.post(`/admin/mail/accounts/${acc.id}/sync`, {});
            if (data?.error) onNotify('danger', `Erro IMAP (${acc.address}): ${data.error}`);
            else onNotify('success', `Sincronizadas ${data?.synced ?? 0} mensagens em ${acc.address}.`);
            onRefreshAccounts();
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Falha ao sincronizar.');
        }
    };

    const handleUpsertPerm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!permAccount || !newPermEmail.trim()) return;
        try {
            await api.put(`/admin/mail/accounts/${permAccount.id}/permissions`, {
                adminEmail: newPermEmail.trim().toLowerCase(),
                role: newPermRole,
                canRead: true,
                canSend: newPermSend,
                canAssign: newPermAssign,
                canManage: false,
            });
            setNewPermEmail('');
            const { data } = await api.get(`/admin/mail/accounts/${permAccount.id}/permissions`);
            setPerms(Array.isArray(data) ? data : []);
            onNotify('success', 'Permissão RBAC atualizada.');
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao salvar permissão.');
        }
    };

    const handleCreateQuickReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!qrTitle.trim() || !qrBody.trim()) return;
        try {
            await api.post('/admin/mail/quick-replies', {
                title: qrTitle.trim(),
                shortcut: qrShortcut.trim() || undefined,
                body: qrBody.trim(),
            });
            setQrTitle('');
            setQrShortcut('');
            setQrBody('');
            onRefreshQuickReplies();
            onNotify('success', 'Resposta rápida adicionada.');
        } catch (err: any) {
            onNotify('danger', err?.response?.data?.message || 'Erro ao criar resposta rápida.');
        }
    };

    return (
        <div className="flex-1 flex flex-col min-w-0">
            <div className="flex items-center gap-2 border-b border-line/12 px-5 py-3">
                <button
                    type="button"
                    onClick={() => setTab('ACCOUNTS')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        tab === 'ACCOUNTS'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'text-fg-muted hover:text-fg'
                    }`}
                >
                    Inventário de Caixas (17) & RBAC
                </button>
                <button
                    type="button"
                    onClick={() => setTab('QUICK_REPLIES')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        tab === 'QUICK_REPLIES'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'text-fg-muted hover:text-fg'
                    }`}
                >
                    Respostas Rápidas ({quickReplies.length})
                </button>
            </div>

            {tab === 'ACCOUNTS' ? (
                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                <th className="px-5 py-3">Caixa</th>
                                <th className="px-4 py-3">Categoria</th>
                                <th className="px-4 py-3">IMAP / SMTP</th>
                                <th className="px-4 py-3">Último Sync</th>
                                <th className="px-5 py-3 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line/10 text-xs">
                            {accounts.map((acc) => (
                                <tr key={acc.id} className="hover:bg-surface-2/40">
                                    <td className="px-5 py-3">
                                        <div className="font-mono font-semibold text-fg">
                                            {acc.address}
                                        </div>
                                        <div className="text-[11px] text-fg-subtle">
                                            {acc.displayName} · {acc.rateLimitPerMinute}/min
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <AdminBadge
                                            tone={
                                                acc.category === 'AUTH_SECURITY'
                                                    ? 'warning'
                                                    : acc.category === 'MARKETING'
                                                      ? 'info'
                                                      : 'neutral'
                                            }
                                        >
                                            {acc.category}
                                        </AdminBadge>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2 text-[11px]">
                                            <span className="inline-flex items-center gap-1">
                                                {acc.hasImapCredentials || !acc.canReceiveImap ? (
                                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                                ) : (
                                                    <XCircle className="h-3.5 w-3.5 text-amber-500" />
                                                )}
                                                IMAP
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                {acc.hasSmtpCredentials || !acc.canSendSmtp ? (
                                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                                ) : (
                                                    <XCircle className="h-3.5 w-3.5 text-amber-500" />
                                                )}
                                                SMTP
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-[11px] text-fg-subtle">
                                        {acc.lastSyncError ? (
                                            <span className="text-rose-600 truncate max-w-[160px] block">
                                                {acc.lastSyncError}
                                            </span>
                                        ) : acc.lastSyncedAt ? (
                                            new Date(acc.lastSyncedAt).toLocaleString('pt-PT')
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                        <div className="inline-flex items-center gap-1">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openEdit(acc)}
                                                title="Credenciais AES-256"
                                            >
                                                <KeyRound className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setPermAccount(acc)}
                                                title="Permissões RBAC"
                                            >
                                                <Shield className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => void handleTest(acc)}
                                                title="Testar conexão"
                                            >
                                                Testar
                                            </Button>
                                            {acc.canReceiveImap && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => void handleSyncNow(acc)}
                                                    title="Sincronizar IMAP"
                                                >
                                                    <RefreshCw className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="p-5 space-y-5 overflow-y-auto flex-1">
                    <form
                        onSubmit={handleCreateQuickReply}
                        className="rounded-xl border border-line/15 bg-canvas p-4 space-y-2.5"
                    >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                            Nova Resposta Rápida
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input
                                value={qrTitle}
                                onChange={(e) => setQrTitle(e.target.value)}
                                placeholder="Título (ex: Reset MT5)"
                                required
                            />
                            <Input
                                value={qrShortcut}
                                onChange={(e) => setQrShortcut(e.target.value)}
                                placeholder="Atalho (ex: /reset-mt5)"
                            />
                            <Button type="submit" variant="primary" size="sm">
                                <Plus className="h-3.5 w-3.5 mr-1" />
                                Adicionar
                            </Button>
                        </div>
                        <textarea
                            rows={3}
                            value={qrBody}
                            onChange={(e) => setQrBody(e.target.value)}
                            placeholder="Texto da resposta rápida..."
                            className="w-full rounded-xl border border-line/20 bg-surface p-2.5 text-xs text-fg"
                            required
                        />
                    </form>

                    <div className="space-y-2">
                        {quickReplies.map((qr) => (
                            <div
                                key={qr.id}
                                className="rounded-xl border border-line/15 bg-canvas p-3.5 flex items-start justify-between gap-3"
                            >
                                <div className="min-w-0 space-y-1">
                                    <div className="text-xs font-semibold text-fg">
                                        {qr.title}{' '}
                                        {qr.shortcut && (
                                            <span className="font-mono text-[10px] text-emerald-600">
                                                {qr.shortcut}
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-fg-muted whitespace-pre-wrap line-clamp-3">
                                        {qr.body}
                                    </div>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={async () => {
                                        await api.delete(`/admin/mail/quick-replies/${qr.id}`);
                                        onRefreshQuickReplies();
                                    }}
                                >
                                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Edit Credentials Modal (write-only passwords encrypted with AES-256-GCM) */}
            <Modal
                isOpen={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing ? `Configurar ${editing.address}` : ''}
            >
                <form onSubmit={handleSaveAccount} className="space-y-3 text-xs">
                    <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                        As senhas são encriptadas com <strong>AES-256-GCM</strong> antes de gravar no
                        PostgreSQL e nunca retornam ao navegador.
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                            <label className="mb-1 block text-fg-muted">IMAP Host</label>
                            <Input value={imapHost} onChange={(e) => setImapHost(e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-fg-muted">Porta</label>
                            <Input value={imapPort} onChange={(e) => setImapPort(e.target.value)} />
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block text-fg-muted">
                            Nova Senha IMAP {editing?.hasImapCredentials ? '(já configurada)' : ''}
                        </label>
                        <Input
                            type="password"
                            value={imapPassword}
                            onChange={(e) => setImapPassword(e.target.value)}
                            placeholder="Deixe em branco para manter"
                        />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                            <label className="mb-1 block text-fg-muted">SMTP Host</label>
                            <Input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-fg-muted">Porta</label>
                            <Input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block text-fg-muted">
                            Nova Senha SMTP {editing?.hasSmtpCredentials ? '(já configurada)' : ''}
                        </label>
                        <Input
                            type="password"
                            value={smtpPassword}
                            onChange={(e) => setSmtpPassword(e.target.value)}
                            placeholder="Deixe em branco para manter"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-fg-muted">Rate Limit (e-mails/min)</label>
                        <Input value={rateLimit} onChange={(e) => setRateLimit(e.target.value)} />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(null)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="sm" disabled={saving}>
                            {saving ? 'A guardar...' : 'Guardar (AES-256)'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* RBAC Permissions Modal */}
            <Modal
                isOpen={Boolean(permAccount)}
                onClose={() => setPermAccount(null)}
                title={permAccount ? `Permissões RBAC — ${permAccount.address}` : ''}
            >
                <div className="space-y-4 text-xs">
                    <form onSubmit={handleUpsertPerm} className="space-y-2.5">
                        <Input
                            type="email"
                            value={newPermEmail}
                            onChange={(e) => setNewPermEmail(e.target.value)}
                            placeholder="atendente@torexjournal.com"
                            required
                        />
                        <div className="flex flex-wrap items-center gap-3">
                            <select
                                value={newPermRole}
                                onChange={(e) => setNewPermRole(e.target.value as any)}
                                className="h-8 rounded-lg border border-line/20 bg-canvas px-2 text-xs text-fg"
                            >
                                <option value="AGENT">AGENT</option>
                                <option value="SUPPORT">SUPPORT</option>
                                <option value="FINANCE">FINANCE</option>
                                <option value="SALES">SALES</option>
                                <option value="PRIVACY">PRIVACY</option>
                                <option value="VIEWER">VIEWER</option>
                            </select>
                            <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={newPermSend}
                                    onChange={(e) => setNewPermSend(e.target.checked)}
                                />
                                Enviar
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={newPermAssign}
                                    onChange={(e) => setNewPermAssign(e.target.checked)}
                                />
                                Atribuir
                            </label>
                            <Button type="submit" variant="primary" size="sm">
                                Conceder
                            </Button>
                        </div>
                    </form>

                    <div className="divide-y divide-line/10 rounded-xl border border-line/15">
                        {perms.length === 0 ? (
                            <div className="p-4 text-center text-fg-subtle">
                                Sem permissões explícitas (apenas Super Admin / Dono).
                            </div>
                        ) : (
                            perms.map((p) => (
                                <div
                                    key={p.id}
                                    className="flex items-center justify-between gap-2 px-3 py-2"
                                >
                                    <div>
                                        <div className="font-mono font-medium text-fg">
                                            {p.adminEmail}
                                        </div>
                                        <div className="text-[10px] text-fg-subtle">
                                            {p.role} · Ler
                                            {p.canSend ? ' · Enviar' : ''}
                                            {p.canAssign ? ' · Atribuir' : ''}
                                        </div>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={async () => {
                                            if (!permAccount) return;
                                            await api.delete(
                                                `/admin/mail/accounts/${permAccount.id}/permissions/${p.id}`,
                                            );
                                            setPerms((prev) => prev.filter((x) => x.id !== p.id));
                                        }}
                                    >
                                        <Trash2 className="h-3 w-3 text-rose-600" />
                                    </Button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </Modal>
        </div>
    );
}
