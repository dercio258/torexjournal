import { useEffect, useState } from 'react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';

interface CompanyMemberModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSaved: () => void;
    member?: any | null;
}

const EMPTY_FORM = {
    name: '',
    email: '',
    phone: '',
    memberType: 'EMPLOYEE',
    roleTitle: '',
    department: '',
    fixedSalaryUsd: '0',
    profitSharePercent: '0',
    shareBase: 'NET_PROFIT',
    payoutDay: '5',
    preferredCurrency: 'USD',
    paymentMethodLabel: '',
    paymentDetails: '',
    isActive: true,
    joinedAt: '',
    notes: '',
};

export const CompanyMemberModal = ({
    isOpen,
    onClose,
    onSaved,
    member = null,
}: CompanyMemberModalProps) => {
    const [form, setForm] = useState({ ...EMPTY_FORM });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setError(null);
        if (member) {
            setForm({
                name: member.name || '',
                email: member.email || '',
                phone: member.phone || '',
                memberType: member.memberType || 'EMPLOYEE',
                roleTitle: member.roleTitle || '',
                department: member.department || '',
                fixedSalaryUsd: String(member.fixedSalaryUsd ?? 0),
                profitSharePercent: String(member.profitSharePercent ?? 0),
                shareBase: member.shareBase || 'NET_PROFIT',
                payoutDay: String(member.payoutDay ?? 5),
                preferredCurrency: member.preferredCurrency || 'USD',
                paymentMethodLabel: member.paymentMethodLabel || '',
                paymentDetails: member.paymentDetails || '',
                isActive: member.isActive !== false,
                joinedAt: member.joinedAt ? String(member.joinedAt).slice(0, 10) : '',
                notes: member.notes || '',
            });
        } else {
            setForm({ ...EMPTY_FORM });
        }
    }, [isOpen, member]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
            const payload = {
                name: form.name.trim(),
                email: form.email.trim() || null,
                phone: form.phone.trim() || null,
                memberType: form.memberType,
                roleTitle: form.roleTitle.trim(),
                department: form.department.trim() || null,
                fixedSalaryUsd: Number(form.fixedSalaryUsd || 0),
                profitSharePercent: Number(form.profitSharePercent || 0),
                shareBase: form.shareBase,
                payoutDay: Number(form.payoutDay || 5),
                preferredCurrency: form.preferredCurrency,
                paymentMethodLabel: form.paymentMethodLabel.trim() || null,
                paymentDetails: form.paymentDetails.trim() || null,
                isActive: form.isActive,
                joinedAt: form.joinedAt || null,
                notes: form.notes.trim() || null,
            };

            if (member?.id) {
                await api.patch(`/admin/company/members/${member.id}`, payload);
            } else {
                await api.post('/admin/company/members', payload);
            }
            onSaved();
            onClose();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Erro ao salvar sócio/funcionário.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={member ? `Editar: ${member.name}` : 'Adicionar Sócio ou Funcionário'}
            subtitle="Toda alteração de função, salário USD ou percentagem é registrada automaticamente no log mensal."
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {error && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-400">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Nome Completo</label>
                        <input
                            type="text"
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Tipo / Vínculo</label>
                        <select
                            value={form.memberType}
                            onChange={(e) => setForm({ ...form, memberType: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        >
                            <option value="PARTNER">Sócio (Partner)</option>
                            <option value="EMPLOYEE">Funcionário Fixo</option>
                            <option value="CONTRACTOR">Prestador / Freelancer</option>
                            <option value="COMMISSION">Comissionado / Afiliado</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Função / Cargo</label>
                        <input
                            type="text"
                            value={form.roleTitle}
                            onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                            placeholder="Ex: CEO, CTO, Suporte, Comercial, Dev..."
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Departamento</label>
                        <input
                            type="text"
                            value={form.department}
                            onChange={(e) => setForm({ ...form, department: e.target.value })}
                            placeholder="Ex: Engenharia, Operações, Marketing"
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Salário Fixo (USD)</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.fixedSalaryUsd}
                            onChange={(e) => setForm({ ...form, fixedSalaryUsd: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                            required
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Percentagem (%)</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={form.profitSharePercent}
                            onChange={(e) => setForm({ ...form, profitSharePercent: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                            required
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Base da Percentagem</label>
                        <select
                            value={form.shareBase}
                            onChange={(e) => setForm({ ...form, shareBase: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        >
                            <option value="NET_PROFIT">Lucro Líquido (USD)</option>
                            <option value="PARTNER_POOL">Pool dos Sócios (USD)</option>
                            <option value="GROSS_REVENUE">Receita Bruta (USD)</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Dia Pagamento (1-28)</label>
                        <input
                            type="number"
                            min="1"
                            max="28"
                            value={form.payoutDay}
                            onChange={(e) => setForm({ ...form, payoutDay: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Moeda Recebimento</label>
                        <select
                            value={form.preferredCurrency}
                            onChange={(e) => setForm({ ...form, preferredCurrency: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        >
                            <option value="USD">USD / USDT</option>
                            <option value="MZN">MZN (Metical)</option>
                            <option value="BRL">BRL (Real)</option>
                            <option value="ZAR">ZAR (Rand)</option>
                            <option value="EUR">EUR (Euro)</option>
                        </select>
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Data Entrada</label>
                        <input
                            type="date"
                            value={form.joinedAt}
                            onChange={(e) => setForm({ ...form, joinedAt: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">E-mail</label>
                        <input
                            type="email"
                            value={form.email}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Telefone / WhatsApp</label>
                        <input
                            type="text"
                            value={form.phone}
                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Meio de Pagamento</label>
                        <input
                            type="text"
                            value={form.paymentMethodLabel}
                            onChange={(e) => setForm({ ...form, paymentMethodLabel: e.target.value })}
                            placeholder="Ex: USDT TRC20 / M-Pesa / Banco Millennium"
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Dados / Carteira / NIB</label>
                        <input
                            type="text"
                            value={form.paymentDetails}
                            onChange={(e) => setForm({ ...form, paymentDetails: e.target.value })}
                            placeholder="Ex: TQx... ou +258 84..."
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                        />
                    </div>
                </div>

                <div>
                    <label className="block font-semibold text-fg-muted mb-1">Observações / Acordo</label>
                    <textarea
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        rows={2}
                        className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                    />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    />
                    <span className="text-fg-muted">Membro ativo na folha mensal</span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant="brand" isLoading={saving}>
                        {member ? 'Salvar Alterações' : 'Cadastrar Membro'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
