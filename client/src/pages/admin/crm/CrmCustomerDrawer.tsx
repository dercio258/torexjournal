import { useCallback, useEffect, useState } from 'react';
import {
    CheckCircle2,
    Copy,
    Mail,
    MessageSquarePlus,
    Send,
    Clock,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { AdminBadge, AdminLoadingState } from '../components/AdminPrimitives';
import {
    formatDateTime,
    formatLocalFromUsd,
    formatShortDate,
    formatUsd,
} from '../../../lib/adminFinanceFormat';

interface CrmCustomerDrawerProps {
    userId: string | null;
    onClose: () => void;
    onUpdated: () => void;
    onOpenCreateInvoice: (user: {
        id: string;
        name: string;
        email: string;
        whatsapp: string | null;
    }) => void;
}

export const CrmCustomerDrawer = ({
    userId,
    onClose,
    onUpdated,
    onOpenCreateInvoice,
}: CrmCustomerDrawerProps) => {
    const [data, setData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(false);

    // Add Activity Form
    const [activityType, setActivityType] = useState('NOTE');
    const [crmStage, setCrmStage] = useState('IN_CONTACT');
    const [summary, setSummary] = useState('');
    const [details, setDetails] = useState('');
    const [nextFollowUpAt, setNextFollowUpAt] = useState('');
    const [assignedMemberId, setAssignedMemberId] = useState('');
    const [savingAct, setSavingAct] = useState(false);
    const [copiedToken, setCopiedToken] = useState<string | null>(null);

    const fetch360 = useCallback(async () => {
        if (!userId) return;
        setIsLoading(true);
        try {
            const { data: res } = await api.get(`/admin/crm/customers/${userId}`);
            setData(res);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        fetch360();
    }, [fetch360]);

    const handleAddActivity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId || !summary.trim()) return;
        setSavingAct(true);
        try {
            await api.post(`/admin/crm/customers/${userId}/activities`, {
                activityType,
                crmStage,
                summary: summary.trim(),
                details: details.trim() || undefined,
                nextFollowUpAt: nextFollowUpAt ? `${nextFollowUpAt}T12:00:00.000Z` : undefined,
                assignedMemberId: assignedMemberId || undefined,
            });
            setSummary('');
            setDetails('');
            setNextFollowUpAt('');
            await fetch360();
            onUpdated();
        } finally {
            setSavingAct(false);
        }
    };

    const handleMarkPaid = async (invoiceId: string) => {
        await api.post(`/admin/crm/invoices/${invoiceId}/mark-paid`, {
            paymentMethod: 'admin_manual',
            notes: 'Liquidada no Painel 360 CRM',
        });
        await fetch360();
        onUpdated();
    };

    const handleRemind = async (invoiceId: string) => {
        await api.post(`/admin/crm/invoices/${invoiceId}/remind`, { channel: 'BOTH' });
        await fetch360();
        onUpdated();
    };

    const copyLink = (fullUrl: string, id: string) => {
        navigator.clipboard?.writeText(fullUrl);
        setCopiedToken(id);
        setTimeout(() => setCopiedToken(null), 2000);
    };

    return (
        <Modal
            isOpen={Boolean(userId)}
            onClose={onClose}
            title={data?.user ? `CRM 360° · ${data.user.name}` : 'CRM 360° do Cliente'}
            subtitle={data?.user?.email}
            size="xl"
        >
            {isLoading || !data ? (
                <AdminLoadingState label="Carregando histórico financeiro e timeline CRM..." />
            ) : (
                <div className="space-y-6 text-xs">
                    {/* Customer Header Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-line bg-canvas p-3">
                            <div className="text-fg-subtle">LTV Total (USD)</div>
                            <div className="text-lg font-mono font-bold text-emerald-400 mt-0.5">
                                {formatUsd(data.ltvUsd)}
                            </div>
                            <div className="text-[10px] text-fg-subtle">
                                {formatLocalFromUsd(data.ltvUsd, 'MZN', data.exchangeRates)}
                            </div>
                        </div>
                        <div className="rounded-xl border border-line bg-canvas p-3">
                            <div className="text-fg-subtle">WhatsApp / Telemóvel</div>
                            <div className="font-mono font-semibold text-fg mt-1">
                                {data.user.whatsapp || 'Não informado'}
                            </div>
                        </div>
                        <div className="rounded-xl border border-line bg-canvas p-3">
                            <div className="text-fg-subtle">Assinaturas</div>
                            <div className="text-lg font-bold text-fg mt-0.5">
                                {data.subscriptions?.length || 0}
                            </div>
                        </div>
                        <div className="rounded-xl border border-line bg-canvas p-3 flex items-center justify-between">
                            <div>
                                <div className="text-fg-subtle">Nova Cobrança</div>
                                <div className="text-[11px] text-fg-muted mt-0.5">Link USD</div>
                            </div>
                            <Button
                                size="sm"
                                variant="brand"
                                onClick={() => onOpenCreateInvoice(data.user)}
                            >
                                Gerar Fatura
                            </Button>
                        </div>
                    </div>

                    {/* Invoices List */}
                    <div className="space-y-2">
                        <h4 className="font-bold text-fg uppercase tracking-wider text-[11px]">
                            Faturas &amp; Links de Cobrança ({data.invoices?.length || 0})
                        </h4>
                        {data.invoices?.length === 0 ? (
                            <p className="text-fg-subtle">Nenhuma fatura emitida para este cliente.</p>
                        ) : (
                            <div className="space-y-2">
                                {data.invoices.map((inv: any) => (
                                    <div
                                        key={inv.id}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3"
                                    >
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-fg">
                                                    {inv.tier} ({inv.cycle})
                                                </span>
                                                <span className="font-mono font-bold text-emerald-400">
                                                    {formatUsd(inv.amountUsd)}
                                                </span>
                                                <AdminBadge
                                                    tone={
                                                        inv.status === 'PAID'
                                                            ? 'success'
                                                            : inv.status === 'PENDING'
                                                              ? 'warning'
                                                              : 'danger'
                                                    }
                                                >
                                                    {inv.status}
                                                </AdminBadge>
                                            </div>
                                            <div className="text-[11px] text-fg-subtle">
                                                Vencimento: {formatShortDate(inv.dueDate)} · Lembretes:{' '}
                                                {inv.reminderCount || 0}
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => copyLink(inv.fullUrl, inv.id)}
                                                icon={<Copy className="h-3 w-3" />}
                                            >
                                                {copiedToken === inv.id ? 'Copiado!' : 'Copiar Link'}
                                            </Button>
                                            {inv.status === 'PENDING' && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => handleRemind(inv.id)}
                                                        icon={<Mail className="h-3 w-3" />}
                                                    >
                                                        Lembrar
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="brand"
                                                        onClick={() => handleMarkPaid(inv.id)}
                                                        icon={<CheckCircle2 className="h-3 w-3" />}
                                                    >
                                                        Marcar Pago
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Log CRM Activity Form */}
                    <form
                        onSubmit={handleAddActivity}
                        className="rounded-xl border border-line bg-surface-2/40 p-4 space-y-3"
                    >
                        <div className="flex items-center gap-2 font-bold text-fg">
                            <MessageSquarePlus className="h-4 w-4 text-accent-fg" />
                            Registar Interação / Follow-up no CRM
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                            <select
                                value={activityType}
                                onChange={(e) => setActivityType(e.target.value)}
                                className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-fg"
                            >
                                <option value="NOTE">Nota Interna</option>
                                <option value="WHATSAPP">WhatsApp</option>
                                <option value="EMAIL">E-mail</option>
                                <option value="CALL">Ligação</option>
                            </select>
                            <select
                                value={crmStage}
                                onChange={(e) => setCrmStage(e.target.value)}
                                className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-fg"
                            >
                                <option value="OPEN">Em Aberto</option>
                                <option value="IN_CONTACT">Em Contato</option>
                                <option value="PROMISED_TO_PAY">Prometeu Pagar</option>
                                <option value="RECOVERED">Recuperado</option>
                                <option value="CHURNED">Perdido (Churn)</option>
                                <option value="DO_NOT_CONTACT">Não Contactar</option>
                            </select>
                            <input
                                type="date"
                                value={nextFollowUpAt}
                                onChange={(e) => setNextFollowUpAt(e.target.value)}
                                className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-fg"
                                title="Próximo follow-up"
                            />
                            <select
                                value={assignedMemberId}
                                onChange={(e) => setAssignedMemberId(e.target.value)}
                                className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-fg"
                            >
                                <option value="">Responsável (Opcional)</option>
                                {(data.teamMembers || []).map((m: any) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name} ({m.roleTitle})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <input
                            type="text"
                            value={summary}
                            onChange={(e) => setSummary(e.target.value)}
                            placeholder="Resumo da interação (ex: Prometeu renovar sexta-feira via USDT)"
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                value={details}
                                onChange={(e) => setDetails(e.target.value)}
                                placeholder="Detalhes adicionais (opcional)..."
                                className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            />
                            <Button
                                type="submit"
                                variant="brand"
                                size="sm"
                                isLoading={savingAct}
                                icon={<Send className="h-3.5 w-3.5" />}
                            >
                                Salvar Nota CRM
                            </Button>
                        </div>
                    </form>

                    {/* Timeline */}
                    <div className="space-y-2">
                        <h4 className="font-bold text-fg uppercase tracking-wider text-[11px]">
                            Histórico CRM &amp; Cobranças ({data.activities?.length || 0})
                        </h4>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {(data.activities || []).map((act: any) => (
                                <div
                                    key={act.id}
                                    className="rounded-lg border border-line bg-canvas p-3 space-y-1"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <AdminBadge tone="info">{act.activityType}</AdminBadge>
                                            {act.crmStage && (
                                                <AdminBadge tone="neutral">{act.crmStage}</AdminBadge>
                                            )}
                                            <span className="font-semibold text-fg">
                                                {act.summary}
                                            </span>
                                        </div>
                                        <span className="text-[10px] text-fg-subtle shrink-0">
                                            {formatDateTime(act.createdAt)}
                                        </span>
                                    </div>
                                    {act.details && (
                                        <p className="text-[11px] text-fg-muted">{act.details}</p>
                                    )}
                                    <div className="flex items-center gap-3 text-[10px] text-fg-subtle">
                                        <span>Por: {act.adminEmail}</span>
                                        {act.nextFollowUpAt && (
                                            <span className="flex items-center gap-1 text-amber-400">
                                                <Clock className="h-3 w-3" /> Follow-up:{' '}
                                                {formatShortDate(act.nextFollowUpAt)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Subscriptions History */}
                    <div className="space-y-2">
                        <h4 className="font-bold text-fg uppercase tracking-wider text-[11px]">
                            Histórico de Assinaturas ({data.subscriptions?.length || 0})
                        </h4>
                        <div className="space-y-1.5">
                            {(data.subscriptions || []).map((s: any) => (
                                <div
                                    key={s.id}
                                    className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2"
                                >
                                    <div>
                                        <span className="font-bold text-fg">{s.tier}</span> ·{' '}
                                        <span className="text-fg-muted">{s.cycle}</span> ·{' '}
                                        <span className="uppercase text-fg-subtle">
                                            {s.paymentMethod || '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-mono font-bold text-fg">
                                            {formatUsd(s.amountUsd)}
                                        </span>
                                        <AdminBadge
                                            tone={
                                                s.status === 'ACTIVE'
                                                    ? 'success'
                                                    : s.status === 'APPROVAL_PENDING'
                                                      ? 'warning'
                                                      : 'neutral'
                                            }
                                        >
                                            {s.status}
                                        </AdminBadge>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
};
