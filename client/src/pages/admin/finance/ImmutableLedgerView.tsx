import { useCallback, useEffect, useState } from 'react';
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    Download,
    Lock,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldCheck,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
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

interface LedgerEntryItem {
    id: string;
    entryKey: string | null;
    eventType: string;
    billingCategory: 'PAID' | 'FREE_TIER' | 'TRIAL' | 'REFUND';
    countsAsRevenue: boolean;
    sourceType: string;
    subscriptionId: string | null;
    invoiceId: string | null;
    userId: string | null;
    customerName: string;
    customerEmail: string;
    tier: string;
    cycle: string;
    paymentMethod: string;
    paymentGateway: string;
    paymentReference: string | null;
    externalTransactionId: string | null;
    nominalAmountUsd: number;
    recognizedRevenueUsd: number;
    localAmount: number | null;
    localCurrency: string | null;
    fxRateUsed: number | null;
    actorType: string;
    actorEmail: string | null;
    notes: string | null;
    prevHash: string;
    entryHash: string;
    occurredAt: string;
    createdAt: string;
}

const GATEWAY_BADGE: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    stripe: { label: 'Stripe', tone: 'info' },
    txipay: { label: 'TxiPay', tone: 'success' },
    epay: { label: 'ePay', tone: 'success' },
    nowpayments: { label: 'NOWPayments', tone: 'warning' },
    debitopay: { label: 'DebitoPay', tone: 'neutral' },
    hubbly: { label: 'Hubbly (PIX)', tone: 'neutral' },
    internal: { label: 'Interno', tone: 'neutral' },
    legacy: { label: 'Legado', tone: 'neutral' },
};

const CATEGORY_BADGE: Record<
    string,
    { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
    PAID: { label: 'Pago (Receita)', tone: 'success' },
    FREE_TIER: { label: 'Free Tier ($0)', tone: 'info' },
    TRIAL: { label: 'Trial ($0)', tone: 'neutral' },
    REFUND: { label: 'Reembolso', tone: 'danger' },
};

const EVENT_LABEL: Record<string, string> = {
    CHECKOUT_INITIATED: 'Checkout Iniciado',
    PAYMENT_CONFIRMED: 'Pagamento Confirmado',
    PAYMENT_FAILED: 'Pagamento Falhou',
    PAYMENT_EXPIRED: 'Expirado',
    MANUAL_GRANT: 'Atribuição Manual',
    MANUAL_APPROVAL: 'Aprovação Manual',
    TRIAL_GRANT: 'Concessão Trial',
    REFUND: 'Reembolso / Estorno',
    CANCELLATION: 'Cancelamento',
    LEGACY_IMPORT: 'Importação Legado',
};

export const ImmutableLedgerView = () => {
    const [items, setItems] = useState<LedgerEntryItem[]>([]);
    const [summary, setSummary] = useState({
        totalEntries: 0,
        paidRevenueUsd: 0,
        refundedUsd: 0,
        freeTierEvents: 0,
        trialEvents: 0,
    });
    const [chainIntegrity, setChainIntegrity] = useState<{
        valid: boolean;
        checked: number;
        brokenAtId?: string;
    }>({ valid: true, checked: 0 });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [search, setSearch] = useState('');
    const [eventType, setEventType] = useState('ALL');
    const [billingCategory, setBillingCategory] = useState('ALL');
    const [gateway, setGateway] = useState('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const fetchLedger = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const { data } = await api.get('/admin/finance/ledger', {
                params: {
                    page,
                    limit: 25,
                    search: search.trim() || undefined,
                    eventType,
                    billingCategory,
                    gateway,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                },
            });
            setItems(data.items || []);
            setSummary(
                data.summary || {
                    totalEntries: 0,
                    paidRevenueUsd: 0,
                    refundedUsd: 0,
                    freeTierEvents: 0,
                    trialEvents: 0,
                },
            );
            setChainIntegrity(data.chainIntegrity || { valid: true, checked: 0 });
            setTotalPages(data.totalPages || 1);
        } catch (err: any) {
            setError(
                err?.response?.data?.message || 'Falha ao carregar o Ledger Financeiro Imutável.',
            );
        } finally {
            setIsLoading(false);
        }
    }, [page, search, eventType, billingCategory, gateway, startDate, endDate]);

    useEffect(() => {
        void fetchLedger();
    }, [fetchLedger]);

    const handleExportCsv = () => {
        downloadCsv(
            `torex-ledger-imutavel-${new Date().toISOString().slice(0, 10)}.csv`,
            [
                'ID',
                'Ocorrido_Em',
                'Evento',
                'Categoria',
                'Conta_Receita',
                'Cliente',
                'Email',
                'Plano',
                'Ciclo',
                'Gateway_Congelado',
                'Metodo',
                'Nominal_USD',
                'Reconhecido_USD',
                'Valor_Local',
                'Moeda_Local',
                'Referencia',
                'Ator',
                'Hash_SHA256',
            ],
            items.map((r) => [
                r.id,
                r.occurredAt,
                r.eventType,
                r.billingCategory,
                r.countsAsRevenue ? 'SIM' : 'NAO',
                r.customerName,
                r.customerEmail,
                r.tier,
                r.cycle,
                r.paymentGateway,
                r.paymentMethod,
                r.nominalAmountUsd.toFixed(2),
                r.recognizedRevenueUsd.toFixed(2),
                r.localAmount ?? '',
                r.localCurrency ?? '',
                r.paymentReference ?? '',
                r.actorEmail || r.actorType,
                r.entryHash,
            ]),
        );
    };

    return (
        <div className="space-y-5">
            {error && (
                <AdminBanner tone="danger" message={error} onDismiss={() => setError(null)} />
            )}

            {/* Chain integrity + Summary strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                    className={`rounded-xl border p-4 flex items-center justify-between ${
                        chainIntegrity.valid
                            ? 'border-emerald-500/25 bg-emerald-500/5'
                            : 'border-rose-500/30 bg-rose-500/10'
                    }`}
                >
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                            Integridade SHA-256
                        </div>
                        <div className="text-base font-bold text-fg mt-1">
                            {chainIntegrity.valid ? 'Cadeia Verificada' : 'Quebra Detetada'}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            {chainIntegrity.checked} registo(s) selados
                        </div>
                    </div>
                    {chainIntegrity.valid ? (
                        <ShieldCheck className="h-6 w-6 text-emerald-500" />
                    ) : (
                        <AlertTriangle className="h-6 w-6 text-rose-500" />
                    )}
                </div>

                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                            Receita Reconhecida (Filtro)
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {formatUsd(summary.paidRevenueUsd)}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            Exclui Free Tier e Trials ($0)
                        </div>
                    </div>
                    <DollarSign className="h-6 w-6 text-emerald-500" />
                </div>

                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                            Reembolsos Selados
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {formatUsd(summary.refundedUsd)}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            Estornos e revogações
                        </div>
                    </div>
                    <RotateCcw className="h-6 w-6 text-rose-500" />
                </div>

                <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-4 flex items-center justify-between">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                            Eventos Free Tier / Trial ($0)
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {summary.freeTierEvents} / {summary.trialEvents}
                        </div>
                        <div className="text-xs text-fg-muted mt-0.5">
                            Manual ($0) · Trial ($0)
                        </div>
                    </div>
                    <Lock className="h-6 w-6 text-sky-400" />
                </div>
            </div>

            <AdminSectionCard
                title="Ledger Financeiro Imutável (Append-Only)"
                subtitle="Registo cronológico com gateway congelado na origem e cadeia SHA-256"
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
                            onClick={() => void fetchLedger()}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </div>
                }
                noPadding
            >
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
                            placeholder="Buscar email, referência, hash, ator..."
                            className="w-full rounded-lg border border-line bg-canvas pl-9 pr-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                    </div>
                    <select
                        value={billingCategory}
                        onChange={(e) => {
                            setPage(1);
                            setBillingCategory(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="ALL">Todas Categorias</option>
                        <option value="PAID">Pago (Receita Real)</option>
                        <option value="FREE_TIER">Free Tier ($0)</option>
                        <option value="TRIAL">Trial ($0)</option>
                        <option value="REFUND">Reembolso</option>
                    </select>
                    <select
                        value={eventType}
                        onChange={(e) => {
                            setPage(1);
                            setEventType(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="ALL">Todos Eventos</option>
                        <option value="CHECKOUT_INITIATED">Checkout Iniciado</option>
                        <option value="PAYMENT_CONFIRMED">Pagamento Confirmado</option>
                        <option value="MANUAL_GRANT">Atribuição Manual</option>
                        <option value="MANUAL_APPROVAL">Aprovação Manual</option>
                        <option value="TRIAL_GRANT">Trial</option>
                        <option value="REFUND">Reembolso</option>
                        <option value="PAYMENT_FAILED">Falhou</option>
                        <option value="PAYMENT_EXPIRED">Expirado</option>
                        <option value="CANCELLATION">Cancelamento</option>
                        <option value="LEGACY_IMPORT">Importação Legado</option>
                    </select>
                    <select
                        value={gateway}
                        onChange={(e) => {
                            setPage(1);
                            setGateway(e.target.value);
                        }}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    >
                        <option value="all">Todos Gateways</option>
                        <option value="txipay">TxiPay</option>
                        <option value="epay">ePay</option>
                        <option value="debitopay">DebitoPay</option>
                        <option value="stripe">Stripe</option>
                        <option value="nowpayments">NOWPayments</option>
                        <option value="hubbly">Hubbly (PIX)</option>
                        <option value="internal">Interno / Manual</option>
                        <option value="legacy">Legado</option>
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
                        <AdminLoadingState label="Verificando e carregando registos do ledger..." />
                    </div>
                ) : items.length === 0 ? (
                    <div className="p-6">
                        <AdminEmptyState
                            title="Nenhum evento no ledger"
                            description="Ajuste os filtros ou execute a normalização para selar lançamentos históricos."
                        />
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-fg-subtle bg-surface-2/40">
                                        <th className="px-4 py-3">Data</th>
                                        <th className="px-4 py-3">Evento &amp; Categoria</th>
                                        <th className="px-4 py-3">Cliente &amp; Plano</th>
                                        <th className="px-4 py-3">Gateway Congelado</th>
                                        <th className="px-4 py-3">Nominal / Reconhecido</th>
                                        <th className="px-4 py-3">Ator &amp; Hash SHA-256</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line text-xs">
                                    {items.map((row) => {
                                        const cat =
                                            CATEGORY_BADGE[row.billingCategory] ||
                                            CATEGORY_BADGE.PAID;
                                        const gw = GATEWAY_BADGE[row.paymentGateway] || {
                                            label: row.paymentGateway,
                                            tone: 'neutral' as const,
                                        };
                                        return (
                                            <tr
                                                key={row.id}
                                                className="hover:bg-surface-2/40 transition-colors"
                                            >
                                                <td className="px-4 py-3 whitespace-nowrap text-fg-muted">
                                                    {formatDateTime(row.occurredAt)}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-fg">
                                                        {EVENT_LABEL[row.eventType] || row.eventType}
                                                    </div>
                                                    <div className="mt-1">
                                                        <AdminBadge tone={cat.tone} dot>
                                                            {cat.label}
                                                        </AdminBadge>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-fg truncate max-w-[170px]">
                                                        {row.customerName}
                                                    </div>
                                                    <div className="text-[11px] text-fg-subtle truncate max-w-[180px]">
                                                        {row.customerEmail}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-fg-muted mt-0.5">
                                                        {row.tier} · {row.cycle}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <AdminBadge tone={gw.tone}>
                                                            {gw.label}
                                                        </AdminBadge>
                                                        <span className="uppercase text-[10px] font-semibold text-fg-muted">
                                                            {row.paymentMethod}
                                                        </span>
                                                    </div>
                                                    <div className="font-mono text-[10px] text-fg-subtle truncate max-w-[150px] mt-1">
                                                        {row.paymentReference || '—'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="font-mono font-bold text-fg text-sm">
                                                        {formatUsd(row.recognizedRevenueUsd)}
                                                    </div>
                                                    {row.nominalAmountUsd !==
                                                        row.recognizedRevenueUsd && (
                                                        <div className="text-[10px] font-mono text-fg-subtle">
                                                            Nominal: {formatUsd(row.nominalAmountUsd)}
                                                        </div>
                                                    )}
                                                    {row.localAmount !== null &&
                                                        row.localCurrency &&
                                                        row.countsAsRevenue && (
                                                            <div className="text-[10px] font-mono text-fg-subtle">
                                                                {formatCurrencyAmount(
                                                                    row.localAmount,
                                                                    row.localCurrency,
                                                                )}
                                                            </div>
                                                        )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="text-[11px] font-semibold text-fg">
                                                        {row.actorEmail || row.actorType}
                                                    </div>
                                                    <div
                                                        className="font-mono text-[10px] text-fg-subtle truncate max-w-[140px]"
                                                        title={`Hash: ${row.entryHash}\nPrev: ${row.prevHash}`}
                                                    >
                                                        #{row.entryHash.slice(0, 12)}…
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex items-center justify-between px-4 py-3 border-t border-line bg-surface-2/20 text-xs text-fg-muted">
                            <span>
                                Página {page} de {totalPages} ({summary.totalEntries} registos)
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
        </div>
    );
};
