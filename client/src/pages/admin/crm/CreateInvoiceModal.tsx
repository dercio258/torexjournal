import { useEffect, useState } from 'react';
import { Search, FilePlus2, Check } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { formatUsd } from '../../../lib/adminFinanceFormat';

interface UserOption {
    id: string;
    name: string;
    email: string;
    whatsapp: string | null;
}

interface CreateInvoiceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCreated: (res: any) => void;
    preselectedUser?: UserOption | null;
    preselectedTier?: string | null;
    preselectedCycle?: string | null;
}

export const CreateInvoiceModal = ({
    isOpen,
    onClose,
    onCreated,
    preselectedUser = null,
    preselectedTier = null,
    preselectedCycle = null,
}: CreateInvoiceModalProps) => {
    const [userQuery, setUserQuery] = useState('');
    const [userResults, setUserResults] = useState<UserOption[]>([]);
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(preselectedUser);
    const [plans, setPlans] = useState<any[]>([]);
    const [tier, setTier] = useState(preselectedTier || 'PRO');
    const [cycle, setCycle] = useState<'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'BIENNIAL'>(
        (preselectedCycle as any) || 'MONTHLY',
    );
    const [amountUsd, setAmountUsd] = useState('');
    const [dueDate, setDueDate] = useState(() => {
        const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
        return d.toISOString().slice(0, 10);
    });
    const [validDays, setValidDays] = useState('7');
    const [notes, setNotes] = useState('');
    const [sendEmailNow, setSendEmailNow] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setSelectedUser(preselectedUser || null);
        if (preselectedTier) setTier(preselectedTier);
        if (preselectedCycle) setCycle(preselectedCycle as any);
        setError(null);
        api.get('/admin/plans')
            .then((r) => setPlans(Array.isArray(r.data) ? r.data : []))
            .catch(() => {});
    }, [isOpen, preselectedUser, preselectedTier, preselectedCycle]);

    useEffect(() => {
        if (!isOpen) return;
        const timer = setTimeout(() => {
            api.get('/admin/crm/users/search', { params: { q: userQuery } })
                .then((r) => setUserResults(Array.isArray(r.data) ? r.data : []))
                .catch(() => {});
        }, 200);
        return () => clearTimeout(timer);
    }, [isOpen, userQuery]);

    // Auto-calculate default USD amount when tier/cycle/plans change
    useEffect(() => {
        const matched = plans.find(
            (p) => String(p.tier || '').toUpperCase() === String(tier || '').toUpperCase(),
        );
        if (!matched) return;
        const base = Number(matched.monthlyPrice || 0);
        let months = 1;
        let disc = Number(matched.monthlyDiscountPercent || 0);
        if (cycle === 'QUARTERLY') {
            months = 3;
            disc = Number(matched.quarterlyDiscountPercent || 0);
        } else if (cycle === 'YEARLY') {
            months = 12;
            disc = Number(matched.annualDiscountPercent || 0);
        } else if (cycle === 'BIENNIAL') {
            months = 24;
            disc = Number(matched.biennialDiscountPercent || 0);
        }
        const perMo = Number((base * (1 - disc / 100)).toFixed(2));
        setAmountUsd((perMo * months).toFixed(2));
    }, [plans, tier, cycle]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUser) {
            setError('Selecione um cliente para emitir a fatura.');
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const { data } = await api.post('/admin/crm/invoices', {
                userId: selectedUser.id,
                tier,
                cycle,
                amountUsd: amountUsd ? Number(amountUsd) : undefined,
                dueDate: dueDate ? `${dueDate}T23:59:59.000Z` : undefined,
                validDays: Number(validDays || 7),
                notes: notes.trim() || undefined,
                sendEmailNow,
            });
            onCreated(data);
            onClose();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Falha ao gerar fatura.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Gerar Fatura & Link de Cobrança (USD)"
            subtitle="Emite um link público /subscription/payment/:token compatível com M-Pesa, e-Mola, Cartão, PayFast, PIX e USDT."
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {error && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-400">
                        {error}
                    </div>
                )}

                {/* User picker */}
                <div>
                    <label className="block font-semibold text-fg-muted mb-1">
                        Cliente
                    </label>
                    {selectedUser ? (
                        <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2">
                            <div>
                                <div className="font-bold text-fg flex items-center gap-1.5">
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    {selectedUser.name}
                                </div>
                                <div className="text-[11px] text-fg-muted">
                                    {selectedUser.email}{' '}
                                    {selectedUser.whatsapp ? `· ${selectedUser.whatsapp}` : ''}
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedUser(null)}
                            >
                                Trocar
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="relative">
                                <Search className="h-3.5 w-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={userQuery}
                                    onChange={(e) => setUserQuery(e.target.value)}
                                    placeholder="Pesquisar cliente por nome, email ou WhatsApp..."
                                    className="w-full rounded-lg border border-line bg-canvas pl-8 pr-3 py-2 text-xs text-fg"
                                />
                            </div>
                            <div className="max-h-36 overflow-y-auto rounded-lg border border-line bg-canvas divide-y divide-line">
                                {userResults.map((u) => (
                                    <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => setSelectedUser(u)}
                                        className="w-full text-left px-3 py-2 hover:bg-surface-2 transition-colors flex items-center justify-between"
                                    >
                                        <div>
                                            <div className="font-semibold text-fg">{u.name}</div>
                                            <div className="text-[11px] text-fg-subtle">
                                                {u.email}
                                            </div>
                                        </div>
                                        {u.whatsapp && (
                                            <span className="text-[10px] font-mono text-fg-muted">
                                                {u.whatsapp}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Plano</label>
                        <select
                            value={tier}
                            onChange={(e) => setTier(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                        >
                            {plans.length > 0 ? (
                                plans
                                    .filter((p) => p.isActive !== false)
                                    .map((p) => (
                                        <option key={p.id} value={p.tier}>
                                            {p.tier} ({formatUsd(p.monthlyPrice)}/mês)
                                        </option>
                                    ))
                            ) : (
                                <>
                                    <option value="BASIC">BASIC</option>
                                    <option value="PRO">PRO</option>
                                    <option value="PREMIUM">PREMIUM</option>
                                </>
                            )}
                        </select>
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Ciclo</label>
                        <select
                            value={cycle}
                            onChange={(e) => setCycle(e.target.value as any)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                        >
                            <option value="MONTHLY">Mensal (1m)</option>
                            <option value="QUARTERLY">Trimestral (3m)</option>
                            <option value="YEARLY">Anual (12m)</option>
                            <option value="BIENNIAL">Bianual (24m)</option>
                        </select>
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">
                            Valor da Fatura (USD)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.1"
                            value={amountUsd}
                            onChange={(e) => setAmountUsd(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-mono text-fg"
                            required
                        />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">
                            Data de Vencimento
                        </label>
                        <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">
                            Validade do Link (dias)
                        </label>
                        <input
                            type="number"
                            min="1"
                            max="90"
                            value={validDays}
                            onChange={(e) => setValidDays(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                        />
                    </div>
                </div>

                <div>
                    <label className="block font-semibold text-fg-muted mb-1">
                        Notas Internas / Condição Comercial
                    </label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        placeholder="Ex: Renovação negociada via WhatsApp, vencimento dia 20..."
                        className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg"
                    />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={sendEmailNow}
                        onChange={(e) => setSendEmailNow(e.target.checked)}
                        className="rounded border-line"
                    />
                    <span className="text-fg-muted">
                        Enviar e-mail e notificação in-app imediatamente com o link de pagamento
                    </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        variant="brand"
                        isLoading={submitting}
                        icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                        Gerar Fatura USD
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
