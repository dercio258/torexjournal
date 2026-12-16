import { useCallback, useEffect, useState } from 'react';
import {
    CheckCircle2,
    Clock,
    Copy,
    Eye,
    FilePlus2,
    Mail,
    MessageCircle,
    Receipt,
    RefreshCw,
    RotateCcw,
    Search,
    Users,
    XCircle,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
} from './components/AdminPrimitives';
import { CreateInvoiceModal } from './crm/CreateInvoiceModal';
import { CrmCustomerDrawer } from './crm/CrmCustomerDrawer';
import {
    formatLocalFromUsd,
    formatShortDate,
    formatUsd,
} from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';

type CrmView = 'pipeline' | 'invoices';

const STAGE_LABEL: Record<string, string> = {
    EXPIRING_SOON: 'Vencendo ≤ 7d',
    PENDING_INVOICES: 'Fatura Pendente',
    OVERDUE_CHURNED: 'Expirado / Atraso',
    ABANDONED_CHECKOUTS: 'Checkout Pendente',
    TRIAL_CONVERSION: 'Em Trial',
    ACTIVE: 'Ativo',
};

export const AdminCrm = () => {
    const [view, setView] = useState<CrmView>('pipeline');
    const [stage, setStage] = useState('ALL');
    const [invoiceStatus, setInvoiceStatus] = useState('ALL');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const [pipeline, setPipeline] = useState<any>(null);
    const [invoicesData, setInvoicesData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Modals / Drawers
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [createPreUser, setCreatePreUser] = useState<any>(null);
    const [createPreTier, setCreatePreTier] = useState<string | null>(null);
    const [createPreCycle, setCreatePreCycle] = useState<string | null>(null);
    const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            if (view === 'pipeline') {
                const { data } = await api.get('/admin/crm/pipeline', {
                    params: {
                        stage,
                        search: search.trim() || undefined,
                        page,
                        limit: 25,
                    },
                });
                setPipeline(data);
            } else {
                const { data } = await api.get('/admin/crm/invoices', {
                    params: {
                        status: invoiceStatus,
                        search: search.trim() || undefined,
                        page,
                        limit: 25,
                    },
                });
                setInvoicesData(data);
            }
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao carregar CRM & Faturas.',
            });
        } finally {
            setIsLoading(false);
        }
    }, [view, stage, invoiceStatus, search, page]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const openCreateForCustomer = (row: any) => {
        setCreatePreUser({
            id: row.userId || row.id,
            name: row.name || row.customerName,
            email: row.email || row.customerEmail,
            whatsapp: row.whatsapp || null,
        });
        setCreatePreTier(row.planTier || 'PRO');
        setCreatePreCycle(row.cycle || 'MONTHLY');
        setIsCreateOpen(true);
    };

    const handleCopyLink = (url: string, id: string) => {
        navigator.clipboard?.writeText(url);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const handleSendReminder = async (invoiceId: string) => {
        setBusyId(invoiceId);
        try {
            await api.post(`/admin/crm/invoices/${invoiceId}/remind`, { channel: 'BOTH' });
            setBanner({
                tone: 'success',
                message: 'Lembrete enviado por E-mail e Notificação na plataforma.',
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao enviar lembrete.',
            });
        } finally {
            setBusyId(null);
        }
    };

    const handleMarkPaid = async (invoiceId: string) => {
        setBusyId(invoiceId);
        try {
            await api.post(`/admin/crm/invoices/${invoiceId}/mark-paid`, {
                paymentMethod: 'admin_manual',
                notes: 'Confirmado via Admin CRM',
            });
            setBanner({
                tone: 'success',
                message: 'Fatura liquidada e assinatura ativada automaticamente!',
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao liquidar fatura.',
            });
        } finally {
            setBusyId(null);
        }
    };

    const handleReissue = async (invoiceId: string) => {
        setBusyId(invoiceId);
        try {
            const { data } = await api.post(`/admin/crm/invoices/${invoiceId}/reissue`);
            setBanner({
                tone: 'info',
                message: `Nova fatura emitida com link atualizado (${data.paymentUrl}).`,
            });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao reemitir fatura.',
            });
        } finally {
            setBusyId(null);
        }
    };

    const handleCancelInvoice = async (invoiceId: string) => {
        setBusyId(invoiceId);
        try {
            await api.post(`/admin/crm/invoices/${invoiceId}/cancel`);
            setBanner({ tone: 'warning', message: 'Fatura cancelada.' });
            await fetchData();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao cancelar fatura.',
            });
        } finally {
            setBusyId(null);
        }
    };

    const counts = pipeline?.counts || {
        expiringSoon: 0,
        pendingInvoices: 0,
        overdueChurned: 0,
        abandonedCheckouts: 0,
        trialConversion: 0,
        activePaid: 0,
    };

    return (
        <div className="space-y-6 pb-12 animate-in fade-in duration-300">
            <AdminPageHeader
                badge="Clientes & Receita · CRM de Cobrança"
                title="CRM de Cobranças & Faturas (USD)"
                subtitle="Gerencie vencimentos, faturas manuais/automáticas, cobranças via WhatsApp/E-mail, follow-ups e recuperação de inadimplência."
                icon={<Receipt className="h-5 w-5" />}
                actions={
                    <div className="flex items-center gap-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={fetchData}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                        <Button
                            variant="brand"
                            size="sm"
                            onClick={() => {
                                setCreatePreUser(null);
                                setCreatePreTier('PRO');
                                setCreatePreCycle('MONTHLY');
                                setIsCreateOpen(true);
                            }}
                            icon={<FilePlus2 className="h-3.5 w-3.5" />}
                        >
                            Nova Fatura / Cobrança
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

            {/* View Switcher & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-line bg-surface p-1">
                    <button
                        type="button"
                        onClick={() => {
                            setPage(1);
                            setView('pipeline');
                        }}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all',
                            view === 'pipeline'
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <Users className="h-3.5 w-3.5" />
                        Pipeline de Cobrança (CRM)
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setPage(1);
                            setView('invoices');
                        }}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all',
                            view === 'invoices'
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <Receipt className="h-3.5 w-3.5" />
                        Todas as Faturas &amp; Links
                    </button>
                </div>

                <div className="relative w-full sm:w-80">
                    <Search className="h-4 w-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setPage(1);
                            setSearch(e.target.value);
                        }}
                        placeholder="Buscar por nome, email, plano ou ref..."
                        className="w-full rounded-xl border border-line bg-surface pl-9 pr-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                    />
                </div>
            </div>

            {view === 'pipeline' && (
                <>
                    {/* Pipeline Stage Selector Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                        <AdminStatCard
                            label="Receita Recuperável"
                            value={formatUsd(pipeline?.recoverableUsd || 0)}
                            hint="Vencendo + Pendentes + Atraso"
                            tone="accent"
                            onClick={() => {
                                setPage(1);
                                setStage('ALL');
                            }}
                            className={stage === 'ALL' ? 'ring-1 ring-accent' : ''}
                        />
                        <AdminStatCard
                            label="Faturas Pendentes"
                            value={counts.pendingInvoices}
                            hint="Links aguardando pgto"
                            tone="warning"
                            onClick={() => {
                                setPage(1);
                                setStage('PENDING_INVOICES');
                            }}
                            className={stage === 'PENDING_INVOICES' ? 'ring-1 ring-amber-400' : ''}
                        />
                        <AdminStatCard
                            label="Vencendo ≤ 7 dias"
                            value={counts.expiringSoon}
                            hint="Renovação preventiva"
                            tone="info"
                            onClick={() => {
                                setPage(1);
                                setStage('EXPIRING_SOON');
                            }}
                            className={stage === 'EXPIRING_SOON' ? 'ring-1 ring-sky-400' : ''}
                        />
                        <AdminStatCard
                            label="Expirados / Atraso"
                            value={counts.overdueChurned}
                            hint="Inadimplentes / Churn"
                            tone="danger"
                            onClick={() => {
                                setPage(1);
                                setStage('OVERDUE_CHURNED');
                            }}
                            className={stage === 'OVERDUE_CHURNED' ? 'ring-1 ring-rose-400' : ''}
                        />
                        <AdminStatCard
                            label="Checkouts Pendentes"
                            value={counts.abandonedCheckouts}
                            hint="Sem confirmação"
                            tone="warning"
                            onClick={() => {
                                setPage(1);
                                setStage('ABANDONED_CHECKOUTS');
                            }}
                            className={
                                stage === 'ABANDONED_CHECKOUTS' ? 'ring-1 ring-amber-400' : ''
                            }
                        />
                        <AdminStatCard
                            label="Em Trial"
                            value={counts.trialConversion}
                            hint="Oportunidade conversão"
                            onClick={() => {
                                setPage(1);
                                setStage('TRIAL_CONVERSION');
                            }}
                            className={stage === 'TRIAL_CONVERSION' ? 'ring-1 ring-accent' : ''}
                        />
                    </div>

                    <AdminSectionCard
                        title={`Pipeline CRM — ${STAGE_LABEL[stage] || 'Todos os Clientes Acionáveis'}`}
                        subtitle="Clique em 360° para ver notas, definir follow-up ou liquidar cobranças."
                        noPadding
                    >
                        {isLoading ? (
                            <div className="p-6">
                                <AdminLoadingState label="Carregando pipeline de cobrança..." />
                            </div>
                        ) : !pipeline?.items?.length ? (
                            <div className="p-6">
                                <AdminEmptyState
                                    title="Nenhum cliente neste estágio"
                                    description="Altere o filtro acima ou emita uma nova fatura manualmente."
                                />
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                            <th className="px-4 py-3">Cliente</th>
                                            <th className="px-4 py-3">Estágio &amp; Plano</th>
                                            <th className="px-4 py-3">Valor Esperado</th>
                                            <th className="px-4 py-3">LTV (USD)</th>
                                            <th className="px-4 py-3">Última Nota CRM</th>
                                            <th className="px-4 py-3 text-right">Ações Rápidas</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line text-xs">
                                        {pipeline.items.map((row: any) => (
                                            <tr
                                                key={row.userId}
                                                className="hover:bg-surface-2/40 transition-colors"
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-fg">
                                                        {row.name}
                                                    </div>
                                                    <div className="text-[11px] text-fg-subtle">
                                                        {row.email}
                                                    </div>
                                                    {row.whatsapp && (
                                                        <div className="text-[10px] font-mono text-fg-muted">
                                                            {row.whatsapp}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <AdminBadge
                                                            tone={
                                                                row.pipelineBucket === 'OVERDUE_CHURNED'
                                                                    ? 'danger'
                                                                    : row.pipelineBucket === 'PENDING_INVOICES' ||
                                                                        row.pipelineBucket === 'ABANDONED_CHECKOUTS'
                                                                      ? 'warning'
                                                                      : row.pipelineBucket === 'EXPIRING_SOON'
                                                                        ? 'info'
                                                                        : 'neutral'
                                                            }
                                                        >
                                                            {STAGE_LABEL[row.pipelineBucket] ||
                                                                row.pipelineBucket}
                                                        </AdminBadge>
                                                    </div>
                                                    <div className="text-[11px] text-fg-muted mt-1">
                                                        {row.planTier || '—'} · {row.cycle || '—'}
                                                        {row.daysLeft !== null && ` (${row.daysLeft}d rest.)`}
                                                        {row.expiredDaysAgo !== null &&
                                                            ` (exp. há ${row.expiredDaysAgo}d)`}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="font-mono font-bold text-fg">
                                                        {formatUsd(row.expectedAmountUsd)}
                                                    </div>
                                                    <div className="text-[10px] font-mono text-fg-subtle">
                                                        {formatLocalFromUsd(
                                                            row.expectedAmountUsd,
                                                            'MZN',
                                                            pipeline.exchangeRates,
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap font-mono font-bold text-emerald-400">
                                                    {formatUsd(row.ltvUsd)}
                                                </td>
                                                <td className="px-4 py-3 max-w-[240px]">
                                                    <div className="text-[11px] text-fg truncate">
                                                        {row.lastNote || 'Sem contato registrado'}
                                                    </div>
                                                    {row.nextFollowUpAt && (
                                                        <div className="text-[10px] text-amber-400 flex items-center gap-1 mt-0.5">
                                                            <Clock className="h-3 w-3" /> Follow-up:{' '}
                                                            {formatShortDate(row.nextFollowUpAt)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            onClick={() => openCreateForCustomer(row)}
                                                            icon={<FilePlus2 className="h-3 w-3" />}
                                                            title="Gerar Fatura"
                                                        >
                                                            Fatura
                                                        </Button>
                                                        {row.whatsappUrl && (
                                                            <a
                                                                href={row.whatsappUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/20"
                                                                title="Cobrar no WhatsApp"
                                                            >
                                                                <MessageCircle className="h-3 w-3" />
                                                                WhatsApp
                                                            </a>
                                                        )}
                                                        <Button
                                                            size="sm"
                                                            variant="brand"
                                                            onClick={() => setDrawerUserId(row.userId)}
                                                            icon={<Eye className="h-3 w-3" />}
                                                        >
                                                            360°
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </AdminSectionCard>
                </>
            )}

            {view === 'invoices' && (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5 bg-surface border border-line rounded-xl p-1">
                            {(['ALL', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED'] as const).map(
                                (st) => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => {
                                            setPage(1);
                                            setInvoiceStatus(st);
                                        }}
                                        className={cn(
                                            'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                                            invoiceStatus === st
                                                ? 'bg-accent text-accent-on shadow-sm'
                                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                                        )}
                                    >
                                        {st === 'ALL'
                                            ? 'Todas'
                                            : st === 'PENDING'
                                              ? 'Pendentes'
                                              : st === 'PAID'
                                                ? 'Pagas'
                                                : st === 'EXPIRED'
                                                  ? 'Expiradas'
                                                  : 'Canceladas'}
                                    </button>
                                ),
                            )}
                        </div>

                        {invoicesData?.summary && (
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-mono text-amber-400">
                                    Pendentes: {formatUsd(invoicesData.summary.pendingUsd)}
                                </span>
                                <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-emerald-400">
                                    Pagas: {formatUsd(invoicesData.summary.paidUsd)}
                                </span>
                            </div>
                        )}
                    </div>

                    <AdminSectionCard
                        title="Faturas Emitidas & Links de Pagamento"
                        subtitle="Cada fatura possui um link público seguro /subscription/payment/:token para pagamento imediato."
                        noPadding
                    >
                        {isLoading ? (
                            <div className="p-6">
                                <AdminLoadingState label="Carregando faturas..." />
                            </div>
                        ) : !invoicesData?.items?.length ? (
                            <div className="p-6">
                                <AdminEmptyState
                                    title="Nenhuma fatura encontrada"
                                    description="Crie uma fatura manual no botão Nova Fatura / Cobrança."
                                />
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                            <th className="px-4 py-3">Cliente</th>
                                            <th className="px-4 py-3">Plano / Origem</th>
                                            <th className="px-4 py-3">Valor USD (+ Local)</th>
                                            <th className="px-4 py-3">Vencimento &amp; Envios</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-4 py-3 text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line text-xs">
                                        {invoicesData.items.map((inv: any) => (
                                            <tr
                                                key={inv.id}
                                                className="hover:bg-surface-2/40 transition-colors"
                                            >
                                                <td className="px-4 py-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => setDrawerUserId(inv.userId)}
                                                        className="font-semibold text-fg hover:text-accent-fg text-left"
                                                    >
                                                        {inv.customerName}
                                                    </button>
                                                    <div className="text-[11px] text-fg-subtle">
                                                        {inv.customerEmail}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-fg">
                                                        {inv.tier} · {inv.cycle}
                                                    </div>
                                                    <div className="text-[10px] text-fg-subtle">
                                                        {inv.source === 'CRM_MANUAL'
                                                            ? `CRM (${inv.createdByAdmin || 'admin'})`
                                                            : 'Renovação Auto'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="font-mono font-bold text-fg text-sm">
                                                        {formatUsd(inv.amountUsd)}
                                                    </div>
                                                    <div className="text-[10px] font-mono text-fg-subtle">
                                                        {inv.amountMzn} MT · R$ {inv.amountBrl}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="text-fg">
                                                        Vence: {formatShortDate(inv.dueDate)}
                                                    </div>
                                                    <div className="text-[10px] text-fg-subtle">
                                                        Lembretes: {inv.reminderCount || 0}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <AdminBadge
                                                        tone={
                                                            inv.status === 'PAID'
                                                                ? 'success'
                                                                : inv.status === 'PENDING'
                                                                  ? 'warning'
                                                                  : inv.status === 'EXPIRED'
                                                                    ? 'neutral'
                                                                    : 'danger'
                                                        }
                                                        dot
                                                    >
                                                        {inv.status}
                                                    </AdminBadge>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleCopyLink(inv.fullUrl, inv.id)
                                                            }
                                                            className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg hover:bg-surface-2"
                                                            title="Copiar link de pagamento"
                                                        >
                                                            {copiedId === inv.id ? (
                                                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                                            ) : (
                                                                <Copy className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                        {inv.whatsappUrl && (
                                                            <a
                                                                href={inv.whatsappUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                                                                title="Enviar por WhatsApp"
                                                            >
                                                                <MessageCircle className="h-3.5 w-3.5" />
                                                            </a>
                                                        )}
                                                        {inv.status === 'PENDING' && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyId === inv.id}
                                                                    onClick={() =>
                                                                        handleSendReminder(inv.id)
                                                                    }
                                                                    className="p-1.5 rounded-lg border border-sky-500/30 text-sky-400 hover:bg-sky-500/10"
                                                                    title="Enviar lembrete por E-mail/App"
                                                                >
                                                                    <Mail className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyId === inv.id}
                                                                    onClick={() =>
                                                                        handleMarkPaid(inv.id)
                                                                    }
                                                                    className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                                                                    title="Marcar como Pago"
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyId === inv.id}
                                                                    onClick={() =>
                                                                        handleCancelInvoice(inv.id)
                                                                    }
                                                                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                                                                    title="Cancelar fatura"
                                                                >
                                                                    <XCircle className="h-3.5 w-3.5" />
                                                                </button>
                                                            </>
                                                        )}
                                                        {(inv.status === 'EXPIRED' ||
                                                            inv.status === 'CANCELLED') && (
                                                            <button
                                                                type="button"
                                                                disabled={busyId === inv.id}
                                                                onClick={() => handleReissue(inv.id)}
                                                                className="p-1.5 rounded-lg border border-amber-500/30 text-amber-400 hover:bg-amber-500/10"
                                                                title="Reemitir fatura"
                                                            >
                                                                <RotateCcw className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </AdminSectionCard>
                </>
            )}

            <CreateInvoiceModal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                preselectedUser={createPreUser}
                preselectedTier={createPreTier}
                preselectedCycle={createPreCycle}
                onCreated={(res) => {
                    setBanner({
                        tone: 'success',
                        message: `Fatura criada com sucesso! Link: ${res.fullUrl}`,
                    });
                    fetchData();
                }}
            />

            <CrmCustomerDrawer
                userId={drawerUserId}
                onClose={() => setDrawerUserId(null)}
                onUpdated={fetchData}
                onOpenCreateInvoice={(u) => {
                    setDrawerUserId(null);
                    setCreatePreUser(u);
                    setIsCreateOpen(true);
                }}
            />
        </div>
    );
};
