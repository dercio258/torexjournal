import { useState } from 'react';
import { Calculator, Edit3, Plus, Trash2 } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { AdminBadge, AdminSectionCard } from '../components/AdminPrimitives';
import { formatUsd } from '../../../lib/adminFinanceFormat';

interface ProfitSplitSectionProps {
    waterfall: any;
    allocations: any[];
    totalAllocationPct: number;
    members: any[];
    onRefresh: () => void;
}

export const ProfitSplitSection = ({
    waterfall,
    allocations,
    totalAllocationPct,
    members,
    onRefresh,
}: ProfitSplitSectionProps) => {
    const [simRevenueUsd, setSimRevenueUsd] = useState<string>('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editing, setEditing] = useState<any | null>(null);
    const [name, setName] = useState('');
    const [category, setCategory] = useState('RESERVE');
    const [percentage, setPercentage] = useState('10');
    const [calculationBase, setCalculationBase] = useState('NET_PROFIT');
    const [color, setColor] = useState('#10b981');
    const [description, setDescription] = useState('');
    const [saving, setSaving] = useState(false);

    const openCreate = () => {
        setEditing(null);
        setName('');
        setCategory('RESERVE');
        setPercentage('10');
        setCalculationBase('NET_PROFIT');
        setColor('#10b981');
        setDescription('');
        setIsModalOpen(true);
    };

    const openEdit = (alloc: any) => {
        setEditing(alloc);
        setName(alloc.name);
        setCategory(alloc.category);
        setPercentage(String(alloc.percentage));
        setCalculationBase(alloc.calculationBase);
        setColor(alloc.color || '#10b981');
        setDescription(alloc.description || '');
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                name: name.trim(),
                category,
                percentage: Number(percentage || 0),
                calculationBase,
                color,
                description: description.trim() || null,
                isActive: true,
            };
            if (editing?.id) {
                await api.patch(`/admin/company/allocations/${editing.id}`, payload);
            } else {
                await api.post('/admin/company/allocations', payload);
            }
            setIsModalOpen(false);
            onRefresh();
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        await api.delete(`/admin/company/allocations/${id}`);
        onRefresh();
    };

    // Simulator calculations
    const effectiveGross =
        simRevenueUsd !== '' && Number.isFinite(Number(simRevenueUsd))
            ? Math.max(0, Number(simRevenueUsd))
            : Number(waterfall?.grossRevenueUsd || 0);
    const simFees = Number((effectiveGross * ((waterfall?.gatewayFeePercent || 3.5) / 100)).toFixed(2));
    const simNet = Math.max(
        0,
        Number(
            (
                effectiveGross -
                simFees -
                Number(waterfall?.operatingExpensesUsd || 0) -
                Number(waterfall?.totalFixedSalariesUsd || 0)
            ).toFixed(2),
        ),
    );
    const simPartnerPool = allocations
        .filter((a) => a.isActive && a.category === 'PARTNER_POOL')
        .reduce(
            (s, a) =>
                s +
                ((a.calculationBase === 'GROSS_REVENUE' ? effectiveGross : simNet) *
                    Number(a.percentage || 0)) /
                    100,
            0,
        );

    return (
        <div className="space-y-6">
            {/* Waterfall Card */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                    <div className="text-[11px] font-bold uppercase text-emerald-400">
                        1. Receita Bruta USD
                    </div>
                    <div className="text-xl font-mono font-black text-fg mt-1">
                        {formatUsd(waterfall?.grossRevenueUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-[11px] font-bold uppercase text-fg-muted">
                        2. − Taxas Gateway ({waterfall?.gatewayFeePercent}%)
                    </div>
                    <div className="text-xl font-mono font-bold text-rose-400 mt-1">
                        -{formatUsd(waterfall?.gatewayFeesUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-[11px] font-bold uppercase text-fg-muted">
                        3. − Custos &amp; Infra
                    </div>
                    <div className="text-xl font-mono font-bold text-rose-400 mt-1">
                        -{formatUsd(waterfall?.operatingExpensesUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-[11px] font-bold uppercase text-fg-muted">
                        4. − Salários Fixos
                    </div>
                    <div className="text-xl font-mono font-bold text-amber-400 mt-1">
                        -{formatUsd(waterfall?.totalFixedSalariesUsd)}
                    </div>
                </div>
                <div className="rounded-xl border border-accent/30 bg-accent/10 p-4">
                    <div className="text-[11px] font-bold uppercase text-accent-fg">
                        5. = Lucro Líquido Distribuível
                    </div>
                    <div className="text-xl font-mono font-black text-fg mt-1">
                        {formatUsd(waterfall?.netProfitUsd)}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Company Allocation Buckets */}
                <AdminSectionCard
                    title="Divisão Estratégica da Empresa (%)"
                    subtitle={`Soma configurada: ${totalAllocationPct}% ${totalAllocationPct === 100 ? '(Equilibrado)' : '(Ajuste para 100%)'}`}
                    actions={
                        <Button
                            size="sm"
                            variant="brand"
                            onClick={openCreate}
                            icon={<Plus className="h-3.5 w-3.5" />}
                        >
                            Nova Regra %
                        </Button>
                    }
                >
                    <div className="space-y-3 text-xs">
                        {/* Stacked Percentage Bar */}
                        <div className="h-3 w-full rounded-full overflow-hidden bg-surface-2 flex">
                            {allocations
                                .filter((a) => a.isActive)
                                .map((a) => (
                                    <div
                                        key={a.id}
                                        style={{
                                            width: `${Math.min(100, Number(a.percentage || 0))}%`,
                                            backgroundColor: a.color || '#10b981',
                                        }}
                                        title={`${a.name}: ${a.percentage}%`}
                                    />
                                ))}
                        </div>

                        <div className="space-y-2 pt-2">
                            {allocations.map((a) => (
                                <div
                                    key={a.id}
                                    className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span
                                            className="h-3 w-3 rounded-full shrink-0"
                                            style={{ backgroundColor: a.color || '#10b981' }}
                                        />
                                        <div className="min-w-0">
                                            <div className="font-bold text-fg truncate">
                                                {a.name}
                                            </div>
                                            <div className="text-[11px] text-fg-subtle">
                                                {a.category} · Base:{' '}
                                                {a.calculationBase === 'GROSS_REVENUE'
                                                    ? 'Receita Bruta'
                                                    : 'Lucro Líquido'}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="text-right">
                                            <div className="font-mono font-bold text-fg">
                                                {Number(a.percentage)}%
                                            </div>
                                            <div className="font-mono text-[11px] text-emerald-400">
                                                {formatUsd(a.amountUsd)}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openEdit(a)}
                                            className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(a.id)}
                                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </AdminSectionCard>

                {/* Live USD Revenue Split Simulator */}
                <AdminSectionCard
                    title="Simulador de Divisão & Repasses (USD)"
                    subtitle="Simule qualquer faturamento mensal em USD para visualizar a distribuição exata por sócio e colaborador."
                    icon={<Calculator className="h-4 w-4" />}
                >
                    <div className="space-y-4 text-xs">
                        <div className="flex items-center gap-3">
                            <div className="flex-1">
                                <label className="block font-semibold text-fg-muted mb-1">
                                    Simular Receita Bruta Mensal (USD)
                                </label>
                                <input
                                    type="number"
                                    step="100"
                                    min="0"
                                    value={simRevenueUsd}
                                    onChange={(e) => setSimRevenueUsd(e.target.value)}
                                    placeholder={`Atual do mês: ${Number(waterfall?.grossRevenueUsd || 0).toFixed(2)}`}
                                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                />
                            </div>
                            {simRevenueUsd !== '' && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="mt-5"
                                    onClick={() => setSimRevenueUsd('')}
                                >
                                    Usar Real
                                </Button>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface-2/40 p-3">
                            <div>
                                <div className="text-[10px] text-fg-subtle">Receita Simulada</div>
                                <div className="font-mono font-bold text-fg">
                                    {formatUsd(effectiveGross)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-fg-subtle">Lucro Líquido</div>
                                <div className="font-mono font-bold text-emerald-400">
                                    {formatUsd(simNet)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-fg-subtle">Pool Sócios</div>
                                <div className="font-mono font-bold text-accent-fg">
                                    {formatUsd(simPartnerPool || simNet)}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {members
                                .filter((m) => m.isActive)
                                .map((m) => {
                                    const base =
                                        m.shareBase === 'GROSS_REVENUE'
                                            ? effectiveGross
                                            : m.shareBase === 'PARTNER_POOL'
                                              ? simPartnerPool || simNet
                                              : simNet;
                                    const varUsd = (base * Number(m.profitSharePercent || 0)) / 100;
                                    const totalUsd = Number(m.fixedSalaryUsd || 0) + varUsd;
                                    return (
                                        <div
                                            key={m.id}
                                            className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">
                                                    {m.name}{' '}
                                                    <AdminBadge tone="neutral">
                                                        {m.roleTitle}
                                                    </AdminBadge>
                                                </div>
                                                <div className="text-[10px] text-fg-subtle">
                                                    Fixo {formatUsd(m.fixedSalaryUsd)} +{' '}
                                                    {m.profitSharePercent}% ({m.shareBase})
                                                </div>
                                            </div>
                                            <div className="text-right font-mono">
                                                <div className="font-bold text-emerald-400">
                                                    {formatUsd(totalUsd)}
                                                </div>
                                                <div className="text-[10px] text-fg-subtle">
                                                    Var: {formatUsd(varUsd)}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                        </div>
                    </div>
                </AdminSectionCard>
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editing ? 'Editar Regra de Divisão' : 'Nova Regra de Divisão'}
            >
                <form onSubmit={handleSave} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Nome da Regra</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Categoria</label>
                            <select
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="PARTNER_POOL">Pool dos Sócios</option>
                                <option value="RESERVE">Reserva de Caixa</option>
                                <option value="REINVESTMENT">Reinvestimento</option>
                                <option value="MARKETING">Marketing</option>
                                <option value="TAX">Impostos</option>
                                <option value="OTHER">Outro</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Percentagem (%)</label>
                            <input
                                type="number"
                                step="0.1"
                                min="0"
                                max="100"
                                value={percentage}
                                onChange={(e) => setPercentage(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                required
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Base de Cálculo</label>
                            <select
                                value={calculationBase}
                                onChange={(e) => setCalculationBase(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="NET_PROFIT">Lucro Líquido</option>
                                <option value="GROSS_REVENUE">Receita Bruta</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Cor</label>
                            <input
                                type="color"
                                value={color}
                                onChange={(e) => setColor(e.target.value)}
                                className="h-9 w-full rounded-lg border border-line bg-canvas p-1"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Descrição</label>
                        <input
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsModalOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="brand" isLoading={saving}>
                            Salvar Regra
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
