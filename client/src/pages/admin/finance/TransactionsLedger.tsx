import { useCallback, useEffect, useState } from 'react';
import {
    CheckCircle2,
    Download,
    Eye,
    RefreshCw,
    Search,
    ShieldCheck,
    XCircle,
    ChevronLeft,
    ChevronRight,
    Clock,
    AlertTriangle,
    RotateCcw,
} from 'lucide-react';
import api from '../../../api';
import { getAdminSession } from '../../../lib/adminAuth';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminLoadingState,
    AdminSectionCard,
} from '../components/AdminPrimitives';
import {
    downloadCsv,
    formatCurrencyAmount,
    formatDateTime,
    formatUsd,
} from '../../../lib/adminFinanceFormat';

interface TransactionItem {
    id: string;
    sourceType: 'SUBSCRIPTION' | 'INVOICE' | 'LEGACY_PAYMENT';
    subscriptionId: string | null;
    invoiceId: string | null;
    userId: string | null;
    customerName: string;
    customerEmail: string;
    customerWhatsapp: string | null;
    tier: string;
    cycle: string;
    transactionType: string;
    amountUsd: number;
    monthlyEquivalentUsd: number;
    localAmount: number | null;
    localCurrency: string | null;
    fxRate: number | null;
    paymentMethod: string;
    paymentGateway: string;
    paymentReference: string | null;
    externalTransactionId: string | null;
    status: 'PAID' | 'SCHEDULED' | 'PENDING' | 'FAILED' | 'EXPIRED' | 'CANCELLED' | 'TRIAL' | 'FREE_TIER';
    isTrial: boolean;
    isFreeTier?: boolean;
    billingCategory?: string;
    ledgerImmutable?: boolean;
    createdAt: string;
    paidAt: string | null;
    expiresAt: string | null;
    metadata?: Record<string, any> | null;
}

const GATEWAY_BADGE: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    stripe: { label: 'Stripe', tone: 'info' },
    epay: { label: 'ePay', tone: 'success' },
    nowpayments: { label: 'NOWPayments', tone: 'warning' },
    debitopay: { label: 'DebitoPay', tone: 'neutral' },
    hubbly: { label: 'Hubbly (PIX Legado)', tone: 'neutral' },
    internal: { label: 'Interno', tone: 'neutral' },
    legacy: { label: 'Legado', tone: 'neutral' },
};

const STATUS_BADGE: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    PAID: { label: 'Pago', tone: 'success' },
    SCHEDULED: { label: 'Agendado', tone: 'info' },
    PENDING: { label: 'Pendente', tone: 'warning' },
    FAILED: { label: 'Falhou', tone: 'danger' },
    EXPIRED: { label: 'Expirado', tone: 'neutral' },
    CANCELLED: { label: 'Cancelado', tone: 'danger' },
    TRIAL: { label: 'Trial', tone: 'info' },
    FREE_TIER: { label: 'Free Tier ($0)', tone: 'info' },
};

const TYPE_LABEL: Record<string, string> = {
    NEW: 'Nova Subscrição',
    RENEWAL: 'Renovação',
    UPGRADE: 'Upgrade',
    TRIAL: 'Trial',
    FREE_TIER: 'Free Tier / Manual',
    INVOICE: 'Fatura CRM',
    DIRECT: 'Direto',
};

export const TransactionsLedger = () => {
    const [items, setItems] = useState<TransactionItem[]>([]);
    const [summary, setSummary] = useState({
        totalCount: 0,
        totalPaidUsd: 0,
        totalPendingUsd: 0,
        totalFailedUsd: 0,
        paidCount: 0,
        pendingCount: 0,
        failedCount: 0,
    });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'warning' | 'danger' | 'info';
        message: string;
    } | null>(null);
    const [refundTargetTx, setRefundTargetTx] = useState<TransactionItem | null>(null);
    const [refundReason, setRefundReason] = useState('');
    const [refundSubmitting, setRefundSubmitting] = useState(false);
    const isSuperAdmin = getAdminSession()?.isSuperAdmin ?? false;

    // Filters
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('ALL');
    const [method, setMethod] = useState('all');
    const [gateway, setGateway] = useState('all');
    const [tier, setTier] = useState('ALL');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    // Details modal
    const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);

    const fetchTransactions = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data } = await api.get('/admin/finance/transactions', {
                params: {
                    page,
                    limit: 25,
                    search: search.trim() || undefined,
                    status,
                    method,
                    gateway,
                    tier,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                },
            });
            setItems(data.items || []);
            setSummary(data.summary || summary);
            setTotalPages(data.totalPages || 1);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar ledger de transações.',
            });
        } finally {
            setIsLoading(false);
        }
    }, [page, search, status, method, gateway, tier, startDate, endDate]);

    useEffect(() => {
        fetchTransactions();
    }, [fetchTransactions]);

    const handleVerifyGateway = async (tx: TransactionItem) => {
        if (!tx.subscriptionId) return;
        setActionLoadingId(tx.id);
        setBanner(null);
        try {
            const { data } = await api.post(`/admin/finance/transactions/${tx.subscriptionId}/verify`);
            setBanner({
                tone: 'info',
                message: `Status sincronizado no gateway: ${data?.status || 'VERIFICADO'}.`,
            });
            await fetchTransactions();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao consultar gateway.',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleReconcile = async (tx: TransactionItem) => {
        if (!tx.subscriptionId) return;
        setActionLoadingId(tx.id);
        setBanner(null);
        try {
            await api.post(`/admin/finance/transactions/${tx.subscriptionId}/reconcile`, {
                paymentMethod: tx.paymentMethod,
                reason: 'Conciliação manual administrativa',
            });
            setBanner({
                tone: 'success',
                message: `Transação de ${tx.customerEmail} aprovada manualmente como Free Tier ($0.00 · sem contabilizar receita paga).`,
            });
            await fetchTransactions();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao conciliar transação.',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleCancelTx = async (tx: TransactionItem) => {
        if (!tx.subscriptionId) return;
        setActionLoadingId(tx.id);
        setBanner(null);
        try {
            await api.post(`/admin/finance/transactions/${tx.subscriptionId}/cancel`, {
                reason: 'Cancelada pelo admin no ledger financeiro',
            });
            setBanner({
                tone: 'warning',
                message: `Transação ${tx.paymentReference || tx.id} marcada como cancelada.`,
            });
            await fetchTransactions();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao cancelar transação.',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    const isRefundEligible7d = (tx: TransactionItem): boolean => {
        if (!isSuperAdmin) return false;
        if (tx.sourceType !== 'SUBSCRIPTION' || !tx.subscriptionId || tx.isTrial) return false;
        if (tx.amountUsd <= 0) return false;
        if (!['PAID', 'SCHEDULED', 'EXPIRED'].includes(tx.status)) return false;
        if (tx.metadata?.refund?.refunded) return false;
        const createdMs = new Date(tx.createdAt).getTime();
        if (!Number.isFinite(createdMs)) return false;
        return Date.now() - createdMs <= 7 * 24 * 60 * 60 * 1000;
    };

    const handleConfirmRefund = async () => {
        if (!refundTargetTx?.subscriptionId || !isSuperAdmin) return;
        setRefundSubmitting(true);
        setBanner(null);
        try {
            const res = await api.post(
                `/admin/finance/transactions/${refundTargetTx.subscriptionId}/refund`,
                {
                    reason:
                        refundReason.trim() ||
                        'Reembolso administrativo e revogação de acesso (janela de 7 dias)',
                },
            );
            const refundedAmt = Number(res?.data?.refundedAmountUsd ?? refundTargetTx.amountUsd);
            setBanner({
                tone: 'success',
                message: `Reembolso (${formatUsd(refundedAmt)}) registado e acesso removido com sucesso.`,
            });
            setRefundTargetTx(null);
            setRefundReason('');
            setSelectedTx(null);
            await fetchTransactions();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Não foi possível concluir o reembolso e revogação.',
            });
        } finally {
            setRefundSubmitting(false);
        }
    };

    const handleExportCsv = () => {
        downloadCsv(
            `torex-transacoes-usd-${new Date().toISOString().slice(0, 10)}.csv`,
            [
                'ID',
                'Data',
                'Cliente',
                'Email',
                'Plano',
                'Ciclo',
                'Tipo',
                'Valor USD',
                'Valor Local',
                'Moeda Local',
                'Taxa Cambio',
                'Metodo',
                'Gateway',
                'Referencia',
                'Status',
            ],
            items.map((r) => [
                r.id,
                r.createdAt,
                r.customerName,
                r.customerEmail,
                r.tier,
                r.cycle,
                r.transactionType,
                r.amountUsd.toFixed(2),
                r.localAmount ?? '',
                r.localCurrency ?? '',
                r.fxRate ?? '',
                r.paymentMethod,
                r.paymentGateway,
                r.paymentReference ?? '',
                r.status,
            ]),
        );
    };

    return (
        <div className="space-y-5">
            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            {/* Ledger Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                            Pagamentos Sucedidos (Filtro)
                        </div>
                        <div className="text-xl font-bold text-fg font-mono mt-1">
                            {formatUsd(summary.totalPaidUsd)}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            {summary.paidCount} transações confirmadas
                        </div>
                    </div>
                    <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                </div>

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                            Pendentes / Aguardando
                        </div>
                        <div className="text-xl font-bold text-fg font-mono mt-1">
                            {formatUsd(summary.totalPendingUsd)}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            {summary.pendingCount} cobranças em aberto
                        </div>
                    </div>
                    <Clock className="h-6 w-6 text-amber-500" />
                </div>

                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                            Falhados / Cancelados
                        </div>
                        <div className="text-xl font-bold text-fg font-mono mt-1">
                            {formatUsd(summary.totalFailedUsd)}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            {summary.failedCount} tentativas não concluídas
                        </div>
                    </div>
                    <AlertTriangle className="h-6 w-6 text-rose-500" />
                </div>
            </div>

            <AdminSectionCard
                title="Livro-Razão de Transações (USD)"
                subtitle="Assinaturas, faturas e gateways"
                actions={
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleExportCsv}
                            icon={<Download className="h-3.5 w-3.5" />}
                        >
                            CSV
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={fetchTransactions}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </div>
                }
                noPadding
            >
                {/* Filters Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-4 border-b border-line bg-surface-2/30">
                    <div className="lg:col-span-2 relative">
                        <Search className="h-4 w-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setPage(1);
                                setSearch(e.target.value);
                            }}
                            placeholder="Buscar email, nome ou referência..."
                            className="w-full rounded-lg border border-line bg-canvas pl-9 pr-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                    </div>
                    <select
                        value={status}
                        onChange={(e) => {
                            setPage(1);
                            setStatus(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="ALL">Todos os Status</option>
                        <option value="PAID">Pagos (Sucedidos)</option>
                        <option value="SCHEDULED">Agendados (Próx. Ciclo)</option>
                        <option value="PENDING">Pendentes</option>
                        <option value="FAILED">Falhados</option>
                        <option value="CANCELLED">Cancelados</option>
                        <option value="EXPIRED">Expirados</option>
                        <option value="TRIAL">Trials ($0)</option>
                        <option value="FREE_TIER">Free Tier / Manual ($0)</option>
                    </select>
                    <select
                        value={method}
                        onChange={(e) => {
                            setPage(1);
                            setMethod(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="all">Todos os Métodos</option>
                        <option value="mpesa">M-Pesa</option>
                        <option value="emola">e-Mola</option>
                        <option value="card">Visa / Mastercard</option>
                        <option value="pix">PIX (BRL)</option>
                        <option value="mb_way">MB WAY (PT)</option>
                        <option value="satispay">Satispay (IT)</option>
                        <option value="bancontact">Bancontact (BE)</option>
                        <option value="eps">EPS (AT)</option>
                        <option value="amazon_pay">Amazon Pay</option>
                        <option value="payfast">PayFast (ZAR)</option>
                        <option value="crypto">Cripto (USDT)</option>
                        <option value="admin_manual">Manual / CRM</option>
                    </select>
                    <select
                        value={gateway}
                        onChange={(e) => {
                            setPage(1);
                            setGateway(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="all">Todos os Gateways</option>
                        <option value="stripe">Stripe</option>
                        <option value="epay">ePay (M-Pesa/e-Mola)</option>
                        <option value="nowpayments">NOWPayments (Crypto)</option>
                        <option value="debitopay">DebitoPay</option>
                        <option value="hubbly">Hubbly (PIX Legado)</option>
                        <option value="internal">Interno / Manual</option>
                        <option value="legacy">Legado</option>
                    </select>
                    <select
                        value={tier}
                        onChange={(e) => {
                            setPage(1);
                            setTier(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="ALL">Todos os Planos</option>
                        <option value="BASIC">BASIC</option>
                        <option value="PRO">PRO</option>
                        <option value="PREMIUM">PREMIUM</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => {
                                setPage(1);
                                setStartDate(e.target.value);
                            }}
                            className="w-full rounded-lg border border-line bg-canvas px-2 py-2 text-xs text-fg"
                            title="Data inicial"
                        />
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => {
                                setPage(1);
                                setEndDate(e.target.value);
                            }}
                            className="w-full rounded-lg border border-line bg-canvas px-2 py-2 text-xs text-fg"
                            title="Data final"
                        />
                    </div>
                </div>

                {isLoading ? (
                    <div className="p-6">
                        <AdminLoadingState label="Carregando transações financeiras..." />
                    </div>
                ) : items.length === 0 ? (
                    <div className="p-6">
                        <AdminEmptyState
                            title="Nenhuma transação encontrada"
                            description="Ajuste os filtros de status, método ou período para visualizar lançamentos."
                        />
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                        <th className="px-4 py-3">Data</th>
                                        <th className="px-4 py-3">Cliente</th>
                                        <th className="px-4 py-3">Plano & Tipo</th>
                                        <th className="px-4 py-3">Valor USD</th>
                                        <th className="px-4 py-3">Método / Ref</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line text-xs">
                                    {items.map((tx) => {
                                        const st = STATUS_BADGE[tx.status] || STATUS_BADGE.PENDING;
                                        return (
                                            <tr
                                                key={tx.id}
                                                className="hover:bg-surface-2/40 transition-colors"
                                            >
                                                <td className="px-4 py-3 whitespace-nowrap text-fg-muted">
                                                    {formatDateTime(tx.createdAt)}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-fg truncate max-w-[180px]">
                                                        {tx.customerName}
                                                    </div>
                                                    <div className="text-[11px] text-fg-subtle truncate max-w-[200px]">
                                                        {tx.customerEmail}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-fg">
                                                        {tx.tier}{' '}
                                                        <span className="text-[10px] font-normal text-fg-muted">
                                                            ({tx.cycle})
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] text-fg-subtle">
                                                        {TYPE_LABEL[tx.transactionType] || tx.transactionType}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="font-mono font-bold text-fg text-sm">
                                                        {tx.isTrial || tx.isFreeTier ? '$0.00' : formatUsd(tx.amountUsd)}
                                                    </div>
                                                    {tx.localAmount !== null && tx.localCurrency && !tx.isTrial && !tx.isFreeTier && (
                                                        <div className="text-[10px] font-mono text-fg-subtle">
                                                            {formatCurrencyAmount(tx.localAmount, tx.localCurrency)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="uppercase font-semibold text-[11px] text-fg">
                                                            {tx.paymentMethod}
                                                        </span>
                                                        <AdminBadge
                                                            tone={
                                                                GATEWAY_BADGE[tx.paymentGateway]?.tone ||
                                                                'neutral'
                                                            }
                                                        >
                                                            {GATEWAY_BADGE[tx.paymentGateway]?.label ||
                                                                tx.paymentGateway}
                                                        </AdminBadge>
                                                    </div>
                                                    <div className="font-mono text-[10px] text-fg-subtle truncate max-w-[160px]">
                                                        {tx.paymentReference || '—'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <AdminBadge tone={st.tone} dot>
                                                        {tx.metadata?.refund?.refunded
                                                            ? 'Reembolsado'
                                                            : st.label}
                                                    </AdminBadge>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedTx(tx)}
                                                            className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg hover:bg-surface-2"
                                                            title="Detalhes"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                        </button>
                                                        {isSuperAdmin && isRefundEligible7d(tx) && (
                                                            <button
                                                                type="button"
                                                                disabled={actionLoadingId === tx.id}
                                                                onClick={() => {
                                                                    setRefundReason('');
                                                                    setRefundTargetTx(tx);
                                                                }}
                                                                className="p-1.5 rounded-lg border border-amber-500/30 text-amber-400 hover:bg-amber-500/10"
                                                                title="Reembolsar e Remover Acesso (7d)"
                                                            >
                                                                <RotateCcw className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        {isSuperAdmin &&
                                                            tx.sourceType === 'SUBSCRIPTION' &&
                                                            tx.status === 'PENDING' &&
                                                            tx.subscriptionId && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        disabled={actionLoadingId === tx.id}
                                                                        onClick={() => handleVerifyGateway(tx)}
                                                                        className="p-1.5 rounded-lg border border-sky-500/30 text-sky-400 hover:bg-sky-500/10"
                                                                        title="Verificar no Gateway"
                                                                    >
                                                                        <RefreshCw className="h-3.5 w-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={actionLoadingId === tx.id}
                                                                        onClick={() => handleReconcile(tx)}
                                                                        className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                                                                        title="Aprovar Manualmente (Free Tier · $0.00)"
                                                                    >
                                                                        <ShieldCheck className="h-3.5 w-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={actionLoadingId === tx.id}
                                                                        onClick={() => handleCancelTx(tx)}
                                                                        className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                                                                        title="Cancelar Transação"
                                                                    >
                                                                        <XCircle className="h-3.5 w-3.5" />
                                                                    </button>
                                                                </>
                                                            )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="flex items-center justify-between px-4 py-3 border-t border-line bg-surface-2/20 text-xs text-fg-muted">
                            <span>
                                Página {page} de {totalPages} ({summary.totalCount} registros)
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    icon={<ChevronLeft className="h-3.5 w-3.5" />}
                                >
                                    Anterior
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={page >= totalPages}
                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                >
                                    Próxima <ChevronRight className="h-3.5 w-3.5 ml-1" />
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </AdminSectionCard>

            <Modal
                isOpen={Boolean(selectedTx)}
                onClose={() => setSelectedTx(null)}
                title="Detalhes da Transação (USD)"
                size="lg"
            >
                {selectedTx && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            <div className="rounded-xl border border-line bg-canvas p-3">
                                <div className="text-fg-subtle">Valor USD</div>
                                <div className="text-lg font-mono font-bold text-fg mt-0.5">
                                    {formatUsd(selectedTx.amountUsd)}
                                </div>
                            </div>
                            <div className="rounded-xl border border-line bg-canvas p-3">
                                <div className="text-fg-subtle">Equivalente Local</div>
                                <div className="text-lg font-mono font-bold text-fg mt-0.5">
                                    {selectedTx.localAmount !== null && selectedTx.localCurrency
                                        ? formatCurrencyAmount(selectedTx.localAmount, selectedTx.localCurrency)
                                        : '—'}
                                </div>
                            </div>
                            <div className="rounded-xl border border-line bg-canvas p-3">
                                <div className="text-fg-subtle">Status</div>
                                <div className="mt-1">
                                    <AdminBadge
                                        tone={STATUS_BADGE[selectedTx.status]?.tone || 'neutral'}
                                        dot
                                    >
                                        {STATUS_BADGE[selectedTx.status]?.label || selectedTx.status}
                                    </AdminBadge>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-line bg-surface-2/40 p-4 space-y-2">
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Cliente:</span>
                                <span className="font-semibold text-fg">{selectedTx.customerName}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">E-mail:</span>
                                <span className="font-mono text-fg">{selectedTx.customerEmail}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Plano / Ciclo:</span>
                                <span className="font-semibold text-fg">
                                    {selectedTx.tier} · {selectedTx.cycle}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Método:</span>
                                <span className="uppercase font-semibold text-fg">
                                    {selectedTx.paymentMethod}
                                </span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-fg-muted">Gateway Processador:</span>
                                <div className="flex items-center gap-1.5">
                                    {selectedTx.ledgerImmutable && (
                                        <AdminBadge tone="success">Imutável</AdminBadge>
                                    )}
                                    <AdminBadge
                                        tone={
                                            GATEWAY_BADGE[selectedTx.paymentGateway]?.tone || 'neutral'
                                        }
                                    >
                                        {GATEWAY_BADGE[selectedTx.paymentGateway]?.label ||
                                            selectedTx.paymentGateway}
                                    </AdminBadge>
                                </div>
                            </div>
                            {selectedTx.fxRate != null && (
                                <div className="flex justify-between">
                                    <span className="text-fg-muted">Câmbio Aplicado (FX):</span>
                                    <span className="font-mono text-fg">{selectedTx.fxRate}</span>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Referência Interna:</span>
                                <span className="font-mono text-fg">{selectedTx.paymentReference || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">ID Gateway Externo:</span>
                                <span className="font-mono text-fg">
                                    {selectedTx.externalTransactionId || '—'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Criada em:</span>
                                <span className="text-fg">{formatDateTime(selectedTx.createdAt)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-fg-muted">Vigência até:</span>
                                <span className="text-fg">{formatDateTime(selectedTx.expiresAt)}</span>
                            </div>
                        </div>

                        {selectedTx.metadata && (
                            <div className="rounded-xl border border-line bg-canvas p-3">
                                <div className="text-[11px] font-bold uppercase text-fg-subtle mb-1">
                                    Metadados do Gateway / Fatura
                                </div>
                                <pre className="text-[11px] font-mono text-fg-muted overflow-x-auto">
                                    {JSON.stringify(selectedTx.metadata, null, 2)}
                                </pre>
                            </div>
                        )}
                        {isSuperAdmin && isRefundEligible7d(selectedTx) && (
                            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
                                <span className="text-[11px] text-fg-muted">
                                    Elegível para reembolso e revogação de acesso (janela de 7 dias).
                                </span>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                        setRefundReason('');
                                        setRefundTargetTx(selectedTx);
                                    }}
                                    icon={<RotateCcw className="h-3.5 w-3.5 text-amber-400" />}
                                >
                                    Reembolsar (7d)
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                isOpen={Boolean(refundTargetTx)}
                onClose={() => !refundSubmitting && setRefundTargetTx(null)}
                title="Confirmar Reembolso e Revogação de Acesso"
                size="md"
            >
                {refundTargetTx && (
                    <div className="space-y-4 text-xs">
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200 leading-relaxed">
                            Esta ação cancela imediatamente o acesso do usuário{' '}
                            <strong>{refundTargetTx.customerEmail}</strong> ao plano{' '}
                            <strong>{refundTargetTx.tier}</strong> e remove o valor de{' '}
                            <strong>{formatUsd(refundTargetTx.amountUsd)}</strong> da receita realizada.
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-fg-muted mb-1">
                                Motivo do Reembolso (Auditável)
                            </label>
                            <textarea
                                value={refundReason}
                                onChange={(e) => setRefundReason(e.target.value)}
                                rows={3}
                                placeholder="Ex.: Pedido de reembolso dentro dos 7 dias após ativação..."
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                            />
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={refundSubmitting}
                                onClick={() => setRefundTargetTx(null)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                variant="primary"
                                size="sm"
                                isLoading={refundSubmitting}
                                onClick={handleConfirmRefund}
                                icon={<RotateCcw className="h-3.5 w-3.5" />}
                            >
                                Confirmar Reembolso e Revogar Acesso
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};
