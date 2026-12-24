import { useCallback, useEffect, useState } from 'react';
import {
    Eye,
    Lock,
    RefreshCw,
    Search,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    UserPlus,
    Users,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { formatDateTime } from '../../lib/adminFinanceFormat';
import { AdminRoleType, getAdminSession } from '../../lib/adminAuth';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
} from './components/AdminPrimitives';

interface AuditLogEntry {
    id: string;
    timestamp: string;
    adminEmail: string;
    action: string;
    targetType: string | null;
    targetId: string | null;
    ip: string | null;
    details?: Record<string, any>;
}

interface AdminAccountItem {
    id: string;
    email: string;
    name: string;
    adminType: AdminRoleType;
    isActive: boolean;
    source: 'env' | 'db';
    createdBy: string | null;
    lastLoginAt: string | null;
    createdAt: string | null;
}

export const AdminGovernance = () => {
    const adminSession = getAdminSession();
    const isSuperAdmin = Boolean(adminSession?.isSuperAdmin);
    const [auditItems, setAuditItems] = useState<AuditLogEntry[]>([]);
    const [adminAccounts, setAdminAccounts] = useState<AdminAccountItem[]>([]);
    const [chainValid, setChainValid] = useState(true);
    const [chainChecked, setChainChecked] = useState(0);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [savingAccount, setSavingAccount] = useState(false);
    const [newName, setNewName] = useState('');
    const [newEmail, setNewEmail] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newRole, setNewRole] = useState<AdminRoleType>('AUDITOR');
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info' | 'warning';
        message: string;
    } | null>(null);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [logsRes, accRes] = await Promise.all([
                api.get('/admin/audit-logs', {
                    params: {
                        search: search.trim() || undefined,
                        limit: 60,
                    },
                }),
                api.get('/admin/accounts').catch(() => ({ data: { accounts: [] } })),
            ]);
            setAuditItems(logsRes.data?.items || []);
            setChainValid(Boolean(logsRes.data?.chainIntegrity?.valid ?? true));
            setChainChecked(Number(logsRes.data?.chainIntegrity?.checked ?? 0));
            setAdminAccounts(accRes.data?.accounts || []);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao carregar dados de auditoria e acessos.',
            });
        } finally {
            setLoading(false);
        }
    }, [search]);

    useEffect(() => {
        void fetchData();
    }, [fetchData]);

    const handleCreateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSuperAdmin) return;
        setSavingAccount(true);
        try {
            await api.post('/admin/accounts', {
                name: newName,
                email: newEmail,
                ...(newPassword.trim() ? { password: newPassword.trim() } : {}),
                adminType: newRole,
            });
            setBanner({
                tone: 'success',
                message: `Conta ${newRole === 'AUDITOR' ? 'Auditor' : 'Super Admin'} criada para ${newEmail}.`,
            });
            setNewName('');
            setNewEmail('');
            setNewPassword('');
            setNewRole('AUDITOR');
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message || 'Erro ao criar conta administrativa.',
            });
        } finally {
            setSavingAccount(false);
        }
    };

    const handleToggleAccountActive = async (acc: AdminAccountItem) => {
        if (!isSuperAdmin || acc.source !== 'db') return;
        try {
            await api.patch(`/admin/accounts/${acc.id}`, {
                isActive: !acc.isActive,
            });
            setBanner({
                tone: 'success',
                message: `Conta ${acc.email} ${!acc.isActive ? 'ativada' : 'desativada'}.`,
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao atualizar estado da conta.',
            });
        }
    };

    const handleDeleteAccount = async (acc: AdminAccountItem) => {
        if (!isSuperAdmin || acc.source !== 'db') return;
        if (!window.confirm(`Remover acesso administrativo de ${acc.email}?`)) return;
        try {
            await api.delete(`/admin/accounts/${acc.id}`);
            setBanner({
                tone: 'success',
                message: `Conta ${acc.email} removida.`,
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao remover conta.',
            });
        }
    };

    if (loading && adminAccounts.length === 0 && auditItems.length === 0) {
        return <AdminSkeletonGrid cards={4} />;
    }

    const totalAccounts = adminAccounts.length;
    const superAdminsCount = adminAccounts.filter((a) => a.adminType === 'SUPER_ADMIN').length;
    const auditorsCount = adminAccounts.filter((a) => a.adminType === 'AUDITOR').length;

    return (
        <div className="space-y-5">
            <AdminPageHeader
                breadcrumb={['System', 'Auditoria & Contas']}
                title="Auditoria & Contas Admin"
                subtitle="Controlo de acessos (Super Admin / Auditor) e trilha SHA-256."
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void fetchData()}
                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                        Atualizar
                    </Button>
                }
            />

            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AdminStatCard
                    label="Contas Admin"
                    value={String(totalAccounts)}
                    hint={`${adminAccounts.filter((a) => a.isActive).length} ativas`}
                    icon={<Users className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Super Admins"
                    value={String(superAdminsCount)}
                    hint="Acesso total de leitura e escrita"
                    icon={<ShieldCheck className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Auditores"
                    value={String(auditorsCount)}
                    hint="Somente leitura"
                    icon={<Eye className="h-4 w-4" />}
                    tone="warning"
                />
                <AdminStatCard
                    label="Cadeia SHA-256"
                    value={chainValid ? 'Íntegra' : 'Alerta'}
                    delta={{ value: `${auditItems.length} logs`, neutral: true }}
                    hint={`${chainChecked} eventos verificados`}
                    icon={chainValid ? <Lock className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                    tone={chainValid ? 'accent' : 'danger'}
                />
            </div>

            <AdminSectionCard
                title="Contas & Perfis Admin"
                subtitle="Gestão de acessos ao painel administrativo"
                icon={<UserPlus className="h-4 w-4" />}
                noPadding
            >
                {isSuperAdmin && (
                    <form
                        onSubmit={(e) => void handleCreateAccount(e)}
                        className="grid grid-cols-1 gap-3 border-b border-line/70 bg-surface-2/25 p-4 sm:grid-cols-2 lg:grid-cols-5"
                    >
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="Nome completo"
                            required
                            minLength={2}
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                        <input
                            type="email"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            placeholder="auditor@torexjournal.com"
                            required
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                        <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Opcional — login via Google"
                            minLength={10}
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                        <select
                            value={newRole}
                            onChange={(e) => setNewRole(e.target.value as AdminRoleType)}
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        >
                            <option value="AUDITOR">Auditor (Leitura)</option>
                            <option value="AGENT">Atendente (E-mails)</option>
                            <option value="SUPER_ADMIN">Super Admin (Total)</option>
                        </select>
                        <Button
                            type="submit"
                            size="sm"
                            isLoading={savingAccount}
                            icon={<UserPlus className="h-3.5 w-3.5" />}
                        >
                            Criar Acesso
                        </Button>
                    </form>
                )}

                {adminAccounts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-fg-muted">
                        Nenhuma conta administrativa adicional encontrada.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-line/70 text-[10.5px] font-semibold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                    <th className="px-4 py-2.5">Nome</th>
                                    <th className="px-4 py-2.5">Email</th>
                                    <th className="px-4 py-2.5">Perfil</th>
                                    <th className="px-4 py-2.5">Origem</th>
                                    <th className="px-4 py-2.5">Estado</th>
                                    <th className="px-4 py-2.5">Último Acesso</th>
                                    <th className="px-4 py-2.5 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/50 text-xs">
                                {adminAccounts.map((acc) => (
                                    <tr key={acc.id} className="hover:bg-surface-2/30 transition-colors">
                                        <td className="px-4 py-2.5 font-medium text-fg">{acc.name}</td>
                                        <td className="px-4 py-2.5 font-mono text-fg-muted">{acc.email}</td>
                                        <td className="px-4 py-2.5">
                                            {acc.adminType === 'SUPER_ADMIN' ? (
                                                <AdminBadge tone="accent">Super Admin</AdminBadge>
                                            ) : acc.adminType === 'AGENT' ? (
                                                <AdminBadge tone="info">Atendente</AdminBadge>
                                            ) : (
                                                <AdminBadge tone="warning">
                                                    <span className="inline-flex items-center gap-1">
                                                        <Eye className="h-3 w-3" />
                                                        Auditor
                                                    </span>
                                                </AdminBadge>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <AdminBadge tone="neutral">
                                                {acc.source === 'env' ? '.env' : 'Base de Dados'}
                                            </AdminBadge>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <AdminBadge tone={acc.isActive ? 'success' : 'danger'}>
                                                {acc.isActive ? 'Ativa' : 'Inativa'}
                                            </AdminBadge>
                                        </td>
                                        <td className="px-4 py-2.5 text-fg-muted whitespace-nowrap">
                                            {acc.lastLoginAt ? formatDateTime(acc.lastLoginAt) : '—'}
                                        </td>
                                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                            {acc.source === 'env' ? (
                                                <span className="text-[11px] text-fg-subtle">.env</span>
                                            ) : isSuperAdmin ? (
                                                <div className="inline-flex items-center gap-1.5">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => void handleToggleAccountActive(acc)}
                                                    >
                                                        {acc.isActive ? 'Desativar' : 'Ativar'}
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => void handleDeleteAccount(acc)}
                                                        icon={<Trash2 className="h-3.5 w-3.5 text-danger-fg" />}
                                                        aria-label={`Remover ${acc.email}`}
                                                    />
                                                </div>
                                            ) : (
                                                <span className="text-[11px] text-fg-subtle">Leitura</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </AdminSectionCard>

            <AdminSectionCard
                title="Trilha de Auditoria"
                subtitle="Registos imutáveis de operações admin"
                icon={<Lock className="h-4 w-4" />}
                noPadding
                actions={
                    <div className="relative w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-fg-subtle" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filtrar ação, alvo ou admin..."
                            className="w-full rounded-lg border border-line bg-canvas pl-8 pr-3 py-1.5 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                    </div>
                }
            >
                {auditItems.length === 0 ? (
                    <div className="p-8 text-center text-xs text-fg-muted">
                        Nenhum evento de auditoria encontrado.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-line/70 text-[10.5px] font-semibold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                    <th className="px-4 py-2.5">Data</th>
                                    <th className="px-4 py-2.5">Ação</th>
                                    <th className="px-4 py-2.5">Admin</th>
                                    <th className="px-4 py-2.5">Alvo</th>
                                    <th className="px-4 py-2.5">IP</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/50 text-xs">
                                {auditItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-surface-2/30 transition-colors">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-fg-muted">
                                            {formatDateTime(item.timestamp)}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <AdminBadge tone="info">{item.action}</AdminBadge>
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-fg">{item.adminEmail}</td>
                                        <td className="px-4 py-2.5 font-mono text-[11px] text-fg-muted">
                                            {[item.targetType, item.targetId]
                                                .filter(Boolean)
                                                .join(': ') || '—'}
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-[11px] text-fg-subtle">
                                            {item.ip || '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </AdminSectionCard>
        </div>
    );
};
