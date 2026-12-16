import { useState } from 'react';
import { Calculator, CheckCircle2, Edit3, RefreshCw } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import {
    AdminBadge,
    AdminEmptyState,
    AdminSectionCard,
} from '../components/AdminPrimitives';
import { formatCurrencyAmount, formatUsd } from '../../../lib/adminFinanceFormat';

interface MonthlyPayrollSectionProps {
    monthKey: string;
    payouts: any[];
    onRefresh: () => void;
    onNotify: (msg: string) => void;
}

export const MonthlyPayrollSection = ({
    monthKey,
    payouts,
    onRefresh,
    onNotify,
}: MonthlyPayrollSectionProps) => {
    const [generating, setGenerating] = useState(false);
    const [editing, setEditing] = useState<any | null>(null);
    const [bonusUsd, setBonusUsd] = useState('0');
    const [deductionUsd, setDeductionUsd] = useState('0');
    const [status, setStatus] = useState<'DRAFT' | 'APPROVED' | 'PAID'>('DRAFT');
    const [paymentReference, setPaymentReference] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    const handleGenerate = async () => {
        setGenerating(true);
        try {
            const { data } = await api.post('/admin/company/payouts/generate', { monthKey });
            onNotify(
                `Folha mensal ${monthKey} gerada: ${data.payouts?.length || 0} lançamentos (${formatUsd(data.totalPayrollUsd)}).`,
            );
            onRefresh();
        } finally {
            setGenerating(false);
        }
    };

    const handleQuickPay = async (p: any) => {
        await api.patch(`/admin/company/payouts/${p.id}`, {
            status: 'PAID',
        });
        onNotify(`Pagamento de ${p.memberName} marcado como PAGO.`);
        onRefresh();
    };

    const openEdit = (p: any) => {
        setEditing(p);
        setBonusUsd(String(p.bonusUsd ?? 0));
        setDeductionUsd(String(p.deductionUsd ?? 0));
        setStatus(p.status || 'DRAFT');
        setPaymentReference(p.paymentReference || '');
        setNotes(p.notes || '');
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        try {
            await api.patch(`/admin/company/payouts/${editing.id}`, {
                bonusUsd: Number(bonusUsd || 0),
                deductionUsd: Number(deductionUsd || 0),
                status,
                paymentReference: paymentReference.trim() || null,
                notes: notes.trim() || null,
            });
            setEditing(null);
            onNotify(`Folha de ${editing.memberName} atualizada.`);
            onRefresh();
        } finally {
            setSaving(false);
        }
    };

    const totalPayrollUsd = payouts.reduce((s, p) => s + Number(p.totalUsd || 0), 0);
    const totalPaidUsd = payouts
        .filter((p) => p.status === 'PAID')
        .reduce((s, p) => s + Number(p.totalUsd || 0), 0);

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-[11px] font-bold uppercase text-fg-muted">
                        Total Folha ({monthKey})
                    </div>
                    <div className="text-xl font-mono font-black text-fg mt-1">
                        {formatUsd(totalPayrollUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                    <div className="text-[11px] font-bold uppercase text-emerald-400">
                        Já Pago (USD)
                    </div>
                    <div className="text-xl font-mono font-black text-emerald-400 mt-1">
                        {formatUsd(totalPaidUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                    <div className="text-[11px] font-bold uppercase text-amber-400">
                        Pendente Liquidação
                    </div>
                    <div className="text-xl font-mono font-black text-amber-400 mt-1">
                        {formatUsd(Math.max(0, totalPayrollUsd - totalPaidUsd))}
                    </div>
                </div>
            </div>

            <AdminSectionCard
                title={`Folha & Repasses de ${monthKey}`}
                subtitle="Salário fixo + participação percentual calculada em USD (e convertida na moeda do colaborador)."
                icon={<Calculator className="h-4 w-4" />}
                actions={
                    <Button
                        variant="brand"
                        size="sm"
                        isLoading={generating}
                        onClick={handleGenerate}
                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                        Gerar / Recalcular Folha
                    </Button>
                }
                noPadding
            >
                {payouts.length === 0 ? (
                    <div className="p-6">
                        <AdminEmptyState
                            title={`Folha de ${monthKey} ainda não gerada`}
                            description="Clique em 'Gerar / Recalcular Folha' para calcular os salários e percentagens dos sócios e funcionários ativos."
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-line bg-surface-2/40 text-[11px] font-bold uppercase text-fg-subtle">
                                    <th className="px-4 py-3">Membro &amp; Função</th>
                                    <th className="px-4 py-3">Fixo USD</th>
                                    <th className="px-4 py-3">Participação %</th>
                                    <th className="px-4 py-3">Bônus / Desc.</th>
                                    <th className="px-4 py-3">Total USD</th>
                                    <th className="px-4 py-3">Equivalente</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {payouts.map((p) => (
                                    <tr key={p.id} className="hover:bg-surface-2/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-fg">{p.memberName}</div>
                                            <div className="text-[11px] text-fg-subtle">
                                                {p.roleTitle} · {p.memberType}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-fg">
                                            {formatUsd(p.fixedSalaryUsd)}
                                        </td>
                                        <td className="px-4 py-3 font-mono">
                                            <div className="text-fg">
                                                {formatUsd(p.shareAmountUsd)}
                                            </div>
                                            <div className="text-[10px] text-fg-subtle">
                                                {p.percentageApplied}% ({p.shareBase})
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[11px]">
                                            <span className="text-emerald-400">
                                                +{formatUsd(p.bonusUsd)}
                                            </span>{' '}
                                            /{' '}
                                            <span className="text-rose-400">
                                                -{formatUsd(p.deductionUsd)}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-mono font-black text-fg text-sm">
                                            {formatUsd(p.totalUsd)}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-fg-muted">
                                            {formatCurrencyAmount(p.totalLocal, p.localCurrency)}
                                        </td>
                                        <td className="px-4 py-3">
                                            <AdminBadge
                                                tone={
                                                    p.status === 'PAID'
                                                        ? 'success'
                                                        : p.status === 'APPROVED'
                                                          ? 'info'
                                                          : 'warning'
                                                }
                                                dot
                                            >
                                                {p.status}
                                            </AdminBadge>
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(p)}
                                                    className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg"
                                                    title="Ajustar Bônus / Referência"
                                                >
                                                    <Edit3 className="h-3.5 w-3.5" />
                                                </button>
                                                {p.status !== 'PAID' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleQuickPay(p)}
                                                        className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                                                        title="Marcar como Pago"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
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

            <Modal
                isOpen={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing ? `Ajustar Repasse · ${editing.memberName}` : ''}
            >
                {editing && (
                    <form onSubmit={handleSave} className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block font-semibold text-fg-muted mb-1">
                                    Bônus (USD)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={bonusUsd}
                                    onChange={(e) => setBonusUsd(e.target.value)}
                                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                />
                            </div>
                            <div>
                                <label className="block font-semibold text-fg-muted mb-1">
                                    Desconto (USD)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={deductionUsd}
                                    onChange={(e) => setDeductionUsd(e.target.value)}
                                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Status</label>
                            <select
                                value={status}
                                onChange={(e) => setStatus(e.target.value as any)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="DRAFT">DRAFT (Rascunho)</option>
                                <option value="APPROVED">APPROVED (Aprovado)</option>
                                <option value="PAID">PAID (Pago / Liquidado)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Referência / Hash USDT / Comprovativo
                            </label>
                            <input
                                type="text"
                                value={paymentReference}
                                onChange={(e) => setPaymentReference(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Notas</label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                rows={2}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setEditing(null)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" variant="brand" isLoading={saving}>
                                Salvar Lançamento
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};
