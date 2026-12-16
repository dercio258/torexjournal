import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowRight,
    Building2,
    CheckCircle2,
    CreditCard,
    Lock,
    RefreshCw,
    Search,
    Shield,
    ShieldAlert,
    Sparkles,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { formatDateTime, formatUsd } from '../../lib/adminFinanceFormat';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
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

export const AdminGovernance = () => {
    const [auditItems, setAuditItems] = useState<AuditLogEntry[]>([]);
    const [chainValid, setChainValid] = useState(true);
    const [chainChecked, setChainChecked] = useState(0);
    const [financeKpis, setFinanceKpis] = useState<any>(null);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [sanitizing, setSanitizing] = useState(false);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info' | 'warning';
        message: string;
    } | null>(null);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [logsRes, finRes] = await Promise.all([
                api.get('/admin/audit-logs', {
                    params: {
                        search: search.trim() || undefined,
                        limit: 60,
                    },
                }),
                api.get('/admin/finance/overview', { params: { range: 'this_month' } }),
            ]);
            setAuditItems(logsRes.data?.items || []);
            setChainValid(Boolean(logsRes.data?.chainIntegrity?.valid ?? true));
            setChainChecked(Number(logsRes.data?.chainIntegrity?.checked ?? 0));
            setFinanceKpis(finRes.data?.kpis || null);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao carregar dados de gestão e auditoria administrativa.',
            });
        } finally {
            setLoading(false);
        }
    }, [search]);

    useEffect(() => {
        void fetchData();
    }, [fetchData]);

    const handleSanitizeTrials = async () => {
        setSanitizing(true);
        try {
            const { data } = await api.post('/admin/finance/sanitize-trials');
            setBanner({
                tone: 'success',
                message: `Saneamento financeiro concluído: ${data.normalizedTrialCount ?? 0} registo(s) de trial normalizados para $0.00. MRR pago limpo: ${formatUsd(data.cleanMrrUsd || 0)}.`,
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao executar saneamento financeiro de trials.',
            });
        } finally {
            setSanitizing(false);
        }
    };

    if (loading && !financeKpis) {
        return <AdminLoadingState label="A verificar integridade administrativa e auditoria..." />;
    }

    return (
        <div className="space-y-6">
            <AdminPageHeader
                badge="Gestão Admin · Governança & Auditoria"
                title="Governança, Higiene Financeira & Auditoria"
                subtitle="Controlo de saneamento de dados trial ($0.00), integridade da cadeia SHA-256 de logs e acessos administrativos."
                icon={<Shield className="h-5 w-5" />}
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
                    label="MRR Pago Limpo (USD)"
                    value={formatUsd(financeKpis?.mrrUsd ?? 0)}
                    hint={`${financeKpis?.activePaidSubscribers ?? 0} assinantes pagantes`}
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Trials Ativos ($0.00)"
                    value={String(financeKpis?.activeTrialSubscribers ?? 0)}
                    hint="Excluídos 100% da receita"
                    icon={<Sparkles className="h-4 w-4" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Cadeia de Auditoria"
                    value={chainValid ? 'Íntegra' : 'Alerta'}
                    hint={`${chainChecked} eventos encadeados SHA-256`}
                    icon={chainValid ? <Lock className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                    tone={chainValid ? 'accent' : 'danger'}
                />
                <AdminStatCard
                    label="Registos Carregados"
                    value={String(auditItems.length)}
                    hint="Trilha imutável de ações Admin"
                    icon={<Shield className="h-4 w-4" />}
                    tone="default"
                />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <AdminSectionCard
                    title="Saneamento Financeiro de Trials"
                    subtitle="Garante que nenhuma subscrição Trial ou gratuita contabilize receita na base."
                    icon={<Sparkles className="h-4 w-4" />}
                    className="lg:col-span-2"
                >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <p className="text-xs text-fg-muted leading-relaxed max-w-xl">
                            Normaliza subscrições de campanha Trial e créditos para{' '}
                            <strong className="text-fg">$0.00 USD</strong> (`payment_gateway = internal`),
                            limpa caches financeiros e regista a execução no log imutável de auditoria.
                        </p>
                        <Button
                            onClick={() => void handleSanitizeTrials()}
                            isLoading={sanitizing}
                            icon={<CheckCircle2 className="h-4 w-4" />}
                            className="shrink-0"
                        >
                            Limpar &amp; Normalizar Trials
                        </Button>
                    </div>
                </AdminSectionCard>

                <AdminSectionCard
                    title="Atalhos de Gestão"
                    subtitle="Configuração societária e comercial."
                    icon={<Building2 className="h-4 w-4" />}
                >
                    <div className="space-y-2 text-xs">
                        <Link
                            to="/admin/company"
                            className="flex items-center justify-between rounded-xl border border-line/70 bg-surface-2/40 px-3.5 py-2.5 font-semibold text-fg hover:border-line-strong"
                        >
                            <span className="flex items-center gap-2">
                                <Building2 className="h-3.5 w-3.5 text-accent-fg" />
                                Empresa, Sócios &amp; Folha
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-fg-subtle" />
                        </Link>
                        <Link
                            to="/admin/plans"
                            className="flex items-center justify-between rounded-xl border border-line/70 bg-surface-2/40 px-3.5 py-2.5 font-semibold text-fg hover:border-line-strong"
                        >
                            <span className="flex items-center gap-2">
                                <CreditCard className="h-3.5 w-3.5 text-accent-fg" />
                                Planos, Preços USD &amp; Câmbio
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-fg-subtle" />
                        </Link>
                    </div>
                </AdminSectionCard>
            </div>

            <AdminSectionCard
                title="Trilha de Auditoria Administrativa"
                subtitle="Histórico imutável de operações críticas no painel."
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
                            className="w-full rounded-xl border border-line bg-canvas pl-8 pr-3 py-1.5 text-xs text-fg focus:outline-none focus:border-accent"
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
                                <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-fg-subtle bg-surface-2/30">
                                    <th className="px-4 py-3">Data</th>
                                    <th className="px-4 py-3">Ação</th>
                                    <th className="px-4 py-3">Admin</th>
                                    <th className="px-4 py-3">Alvo</th>
                                    <th className="px-4 py-3">IP</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line/60 text-xs">
                                {auditItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-surface-2/30">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-fg-muted">
                                            {formatDateTime(item.timestamp)}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <AdminBadge tone="info">{item.action}</AdminBadge>
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-fg">
                                            {item.adminEmail}
                                        </td>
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
