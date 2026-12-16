import { useCallback, useEffect, useState } from 'react';
import {
    BookOpen,
    Building2,
    Calculator,
    ChevronLeft,
    ChevronRight,
    Edit3,
    PieChart,
    Plus,
    RefreshCw,
    Trash2,
    Users,
    Wallet,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminEmptyState,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
} from './components/AdminPrimitives';
import { CompanyMemberModal } from './company/CompanyMemberModal';
import { ProfitSplitSection } from './company/ProfitSplitSection';
import { MonthlyPayrollSection } from './company/MonthlyPayrollSection';
import { MonthlyLogsSection } from './company/MonthlyLogsSection';
import {
    formatCurrencyAmount,
    formatMonthLabel,
    formatUsd,
    getCurrentMonthKey,
    shiftMonthKey,
} from '../../lib/adminFinanceFormat';
import { cn } from '../../lib/cn';

type CompanyTab = 'split' | 'members' | 'payroll' | 'expenses' | 'logs';

export const AdminCompany = () => {
    const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey);
    const [activeTab, setActiveTab] = useState<CompanyTab>('split');
    const [overview, setOverview] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info';
        message: string;
    } | null>(null);

    // Members modal & filter
    const [memberFilter, setMemberFilter] = useState('ALL');
    const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
    const [editingMember, setEditingMember] = useState<any | null>(null);

    // Expense modal
    const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState<any | null>(null);
    const [expTitle, setExpTitle] = useState('');
    const [expCategory, setExpCategory] = useState('INFRASTRUCTURE');
    const [expAmountUsd, setExpAmountUsd] = useState('');
    const [expRecurrence, setExpRecurrence] = useState<'MONTHLY' | 'ONE_TIME'>('MONTHLY');
    const [expDueDay, setExpDueDay] = useState('10');
    const [expStatus, setExpStatus] = useState<'PLANNED' | 'PAID'>('PLANNED');
    const [expNotes, setExpNotes] = useState('');
    const [savingExpense, setSavingExpense] = useState(false);

    const fetchOverview = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data } = await api.get('/admin/company/overview', {
                params: { month: monthKey },
            });
            setOverview(data);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message ||
                    'Erro ao carregar governança da empresa e equipe.',
            });
        } finally {
            setIsLoading(false);
        }
    }, [monthKey]);

    useEffect(() => {
        fetchOverview();
    }, [fetchOverview]);

    const openExpenseCreate = () => {
        setEditingExpense(null);
        setExpTitle('');
        setExpCategory('INFRASTRUCTURE');
        setExpAmountUsd('');
        setExpRecurrence('MONTHLY');
        setExpDueDay('10');
        setExpStatus('PLANNED');
        setExpNotes('');
        setIsExpenseModalOpen(true);
    };

    const openExpenseEdit = (exp: any) => {
        setEditingExpense(exp);
        setExpTitle(exp.title);
        setExpCategory(exp.category);
        setExpAmountUsd(String(exp.amountUsd));
        setExpRecurrence(exp.recurrence || 'MONTHLY');
        setExpDueDay(String(exp.dueDay ?? 10));
        setExpStatus(exp.status || 'PLANNED');
        setExpNotes(exp.notes || '');
        setIsExpenseModalOpen(true);
    };

    const handleSaveExpense = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingExpense(true);
        try {
            const payload = {
                title: expTitle.trim(),
                category: expCategory,
                amountUsd: Number(expAmountUsd || 0),
                recurrence: expRecurrence,
                monthKey: expRecurrence === 'ONE_TIME' ? monthKey : null,
                dueDay: Number(expDueDay || 10),
                status: expStatus,
                notes: expNotes.trim() || null,
                isActive: true,
            };
            if (editingExpense?.id) {
                await api.patch(`/admin/company/expenses/${editingExpense.id}`, payload);
            } else {
                await api.post('/admin/company/expenses', payload);
            }
            setIsExpenseModalOpen(false);
            setBanner({ tone: 'success', message: 'Despesa salva e registrada no log mensal.' });
            await fetchOverview();
        } finally {
            setSavingExpense(false);
        }
    };

    const handleDeleteExpense = async (id: string) => {
        await api.delete(`/admin/company/expenses/${id}`);
        setBanner({ tone: 'info', message: 'Despesa removida.' });
        await fetchOverview();
    };

    const handleRemoveMember = async (m: any) => {
        await api.delete(`/admin/company/members/${m.id}`);
        setBanner({ tone: 'info', message: `Membro ${m.name} atualizado no registro.` });
        await fetchOverview();
    };

    const wf = overview?.waterfall || {};
    const members: any[] = overview?.members || [];
    const filteredMembers = members.filter((m) =>
        memberFilter === 'ALL' ? true : m.memberType === memberFilter,
    );
    const expenses: any[] = overview?.expenses || [];

    return (
        <div className="space-y-6 pb-12 animate-in fade-in duration-300">
            <AdminPageHeader
                badge="Empresa & Governança · Base USD"
                title="Sócios, Equipe, Divisão % & Folha"
                subtitle="Configure sócios, funções, salários fixos em USD, percentagens, custos operacionais e registre todas as ações e notas de cada mês."
                icon={<Building2 className="h-5 w-5" />}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface px-2 py-1">
                            <button
                                type="button"
                                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                                className="p-1 text-fg-muted hover:text-fg"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                            <span className="min-w-[130px] text-center text-xs font-bold text-fg">
                                {formatMonthLabel(monthKey)}
                            </span>
                            <button
                                type="button"
                                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                                className="p-1 text-fg-muted hover:text-fg"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={fetchOverview}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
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

            {/* Top Summary Strip */}
            {overview && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <AdminStatCard
                        label="Receita Bruta do Mês"
                        value={formatUsd(wf.grossRevenueUsd)}
                        hint={`Mês ${monthKey}`}
                        icon={<Wallet className="h-4 w-4" />}
                        tone="accent"
                    />
                    <AdminStatCard
                        label="Lucro Líquido (USD)"
                        value={formatUsd(wf.netProfitUsd)}
                        hint={`Após taxas, custos e fixos`}
                        icon={<PieChart className="h-4 w-4" />}
                        tone="info"
                    />
                    <AdminStatCard
                        label="Folha Total Estimada"
                        value={formatUsd(wf.totalTeamPayrollUsd)}
                        hint={`Fixos ${formatUsd(wf.totalFixedSalariesUsd)} + % ${formatUsd(wf.totalMemberSharesUsd)}`}
                        icon={<Users className="h-4 w-4" />}
                        tone="warning"
                    />
                    <AdminStatCard
                        label="Participação Sócios"
                        value={`${overview.partnerShareSumPct || 0}%`}
                        hint={`${members.filter((m) => m.isActive).length} membros ativos`}
                        icon={<Calculator className="h-4 w-4" />}
                    />
                </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
                {(
                    [
                        ['split', 'Visão Geral & Divisão %', PieChart],
                        ['members', 'Sócios & Funcionários', Users],
                        ['payroll', 'Folha & Repasses', Calculator],
                        ['expenses', 'Custos & Infraestrutura', Wallet],
                        ['logs', 'Ações & Notas do Mês', BookOpen],
                    ] as Array<[CompanyTab, string, any]>
                ).map(([tabId, label, Icon]) => (
                    <button
                        key={tabId}
                        type="button"
                        onClick={() => setActiveTab(tabId)}
                        className={cn(
                            'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                            activeTab === tabId
                                ? 'bg-accent text-accent-on shadow-sm'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-2',
                        )}
                    >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                    </button>
                ))}
            </div>

            {isLoading || !overview ? (
                <AdminLoadingState label="Carregando dados societários e folha em USD..." />
            ) : (
                <>
                    {activeTab === 'split' && (
                        <ProfitSplitSection
                            waterfall={overview.waterfall}
                            allocations={overview.allocations || []}
                            totalAllocationPct={overview.totalAllocationPct || 0}
                            members={members}
                            onRefresh={fetchOverview}
                        />
                    )}

                    {activeTab === 'members' && (
                        <AdminSectionCard
                            title="Quadro de Sócios, Funcionários & Comissionados"
                            subtitle="Gerencie funções, salários fixos em USD, percentagem de divisão e dados de pagamento."
                            actions={
                                <div className="flex flex-wrap items-center gap-2">
                                    <select
                                        value={memberFilter}
                                        onChange={(e) => setMemberFilter(e.target.value)}
                                        className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-fg"
                                    >
                                        <option value="ALL">Todos</option>
                                        <option value="PARTNER">Sócios</option>
                                        <option value="EMPLOYEE">Funcionários</option>
                                        <option value="CONTRACTOR">Prestadores</option>
                                        <option value="COMMISSION">Comissionados</option>
                                    </select>
                                    <Button
                                        variant="brand"
                                        size="sm"
                                        onClick={() => {
                                            setEditingMember(null);
                                            setIsMemberModalOpen(true);
                                        }}
                                        icon={<Plus className="h-3.5 w-3.5" />}
                                    >
                                        Adicionar Membro
                                    </Button>
                                </div>
                            }
                            noPadding
                        >
                            {filteredMembers.length === 0 ? (
                                <div className="p-6">
                                    <AdminEmptyState
                                        title="Nenhum sócio ou funcionário cadastrado"
                                        description="Cadastre os sócios e colaboradores para calcular salários, percentagens e histórico mensal."
                                    />
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-line bg-surface-2/40 text-[11px] font-bold uppercase text-fg-subtle">
                                                <th className="px-4 py-3">Nome &amp; Vínculo</th>
                                                <th className="px-4 py-3">Função / Depto</th>
                                                <th className="px-4 py-3">Salário Fixo USD</th>
                                                <th className="px-4 py-3">Percentagem %</th>
                                                <th className="px-4 py-3">Est. Mês (USD)</th>
                                                <th className="px-4 py-3">Pgto / Dia</th>
                                                <th className="px-4 py-3 text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line">
                                            {filteredMembers.map((m) => (
                                                <tr key={m.id} className="hover:bg-surface-2/40">
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-bold text-fg">
                                                                {m.name}
                                                            </span>
                                                            <AdminBadge
                                                                tone={
                                                                    m.memberType === 'PARTNER'
                                                                        ? 'accent'
                                                                        : m.memberType === 'EMPLOYEE'
                                                                          ? 'info'
                                                                          : 'neutral'
                                                                }
                                                            >
                                                                {m.memberType}
                                                            </AdminBadge>
                                                            {!m.isActive && (
                                                                <AdminBadge tone="danger">
                                                                    Inativo
                                                                </AdminBadge>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-fg-subtle">
                                                            {m.email || m.phone || '—'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold text-fg">
                                                            {m.roleTitle}
                                                        </div>
                                                        <div className="text-[11px] text-fg-subtle">
                                                            {m.department || 'Geral'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-semibold text-fg">
                                                        {formatUsd(m.fixedSalaryUsd)}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono">
                                                        <div className="font-bold text-accent-fg">
                                                            {Number(m.profitSharePercent)}%
                                                        </div>
                                                        <div className="text-[10px] text-fg-subtle">
                                                            {m.shareBase}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 font-mono">
                                                        <div className="font-bold text-emerald-400">
                                                            {formatUsd(m.previewTotalUsd)}
                                                        </div>
                                                        {m.preferredCurrency !== 'USD' && (
                                                            <div className="text-[10px] text-fg-subtle">
                                                                {formatCurrencyAmount(
                                                                    m.previewLocal,
                                                                    m.preferredCurrency,
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-fg-muted">
                                                        <div>Dia {m.payoutDay} · {m.preferredCurrency}</div>
                                                        <div className="text-[10px] text-fg-subtle truncate max-w-[140px]">
                                                            {m.paymentMethodLabel || '—'}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingMember(m);
                                                                    setIsMemberModalOpen(true);
                                                                }}
                                                                className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg"
                                                            >
                                                                <Edit3 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveMember(m)}
                                                                className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </AdminSectionCard>
                    )}

                    {activeTab === 'payroll' && (
                        <MonthlyPayrollSection
                            monthKey={monthKey}
                            payouts={overview.payouts || []}
                            onRefresh={fetchOverview}
                            onNotify={(message) => setBanner({ tone: 'success', message })}
                        />
                    )}

                    {activeTab === 'expenses' && (
                        <AdminSectionCard
                            title="Custos Operacionais & Infraestrutura (USD)"
                            subtitle="Despesas mensais recorrentes (VPS, IA, domínios, marketing) ou pontuais que compõem o Burn Rate e Calendário."
                            actions={
                                <Button
                                    variant="brand"
                                    size="sm"
                                    onClick={openExpenseCreate}
                                    icon={<Plus className="h-3.5 w-3.5" />}
                                >
                                    Nova Despesa USD
                                </Button>
                            }
                            noPadding
                        >
                            {expenses.length === 0 ? (
                                <div className="p-6">
                                    <AdminEmptyState
                                        title="Nenhuma despesa cadastrada"
                                        description="Adicione custos de servidores, APIs de IA ou marketing para calcular Burn Rate, Runway e Lucro Líquido reais."
                                    />
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-line bg-surface-2/40 text-[11px] font-bold uppercase text-fg-subtle">
                                                <th className="px-4 py-3">Descrição</th>
                                                <th className="px-4 py-3">Categoria</th>
                                                <th className="px-4 py-3">Valor USD</th>
                                                <th className="px-4 py-3">Recorrência / Dia</th>
                                                <th className="px-4 py-3">Status</th>
                                                <th className="px-4 py-3 text-right">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line">
                                            {expenses.map((e) => (
                                                <tr key={e.id} className="hover:bg-surface-2/40">
                                                    <td className="px-4 py-3">
                                                        <div className="font-bold text-fg">
                                                            {e.title}
                                                        </div>
                                                        {e.notes && (
                                                            <div className="text-[11px] text-fg-subtle">
                                                                {e.notes}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <AdminBadge tone="neutral">
                                                            {e.category}
                                                        </AdminBadge>
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-bold text-rose-400">
                                                        {formatUsd(e.amountUsd)}
                                                    </td>
                                                    <td className="px-4 py-3 text-fg-muted">
                                                        {e.recurrence === 'MONTHLY'
                                                            ? `Mensal · Dia ${e.dueDay}`
                                                            : `Única (${e.monthKey}) · Dia ${e.dueDay}`}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <AdminBadge
                                                            tone={
                                                                e.status === 'PAID'
                                                                    ? 'success'
                                                                    : 'warning'
                                                            }
                                                        >
                                                            {e.status}
                                                        </AdminBadge>
                                                    </td>
                                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => openExpenseEdit(e)}
                                                                className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg"
                                                            >
                                                                <Edit3 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteExpense(e.id)}
                                                                className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </AdminSectionCard>
                    )}

                    {activeTab === 'logs' && (
                        <MonthlyLogsSection monthKey={monthKey} members={members} />
                    )}
                </>
            )}

            <CompanyMemberModal
                isOpen={isMemberModalOpen}
                onClose={() => setIsMemberModalOpen(false)}
                member={editingMember}
                onSaved={() => {
                    setBanner({
                        tone: 'success',
                        message: 'Cadastro atualizado e ação registrada no log mensal.',
                    });
                    fetchOverview();
                }}
            />

            <Modal
                isOpen={isExpenseModalOpen}
                onClose={() => setIsExpenseModalOpen(false)}
                title={editingExpense ? 'Editar Despesa (USD)' : 'Nova Despesa da Empresa (USD)'}
            >
                <form onSubmit={handleSaveExpense} className="space-y-4 text-xs">
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Descrição</label>
                        <input
                            type="text"
                            value={expTitle}
                            onChange={(e) => setExpTitle(e.target.value)}
                            placeholder="Ex: Servidor Cloud VPS / OpenAI API / Anúncios"
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Categoria</label>
                            <select
                                value={expCategory}
                                onChange={(e) => setExpCategory(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="INFRASTRUCTURE">Infraestrutura / Servidores</option>
                                <option value="AI_API">APIs de IA</option>
                                <option value="MARKETING">Marketing & Ads</option>
                                <option value="GATEWAY">Taxas / Gateway</option>
                                <option value="SOFTWARE">Software / SaaS</option>
                                <option value="LEGAL">Legal / Contabilidade</option>
                                <option value="OTHER">Outros</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Valor (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={expAmountUsd}
                                onChange={(e) => setExpAmountUsd(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                required
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Recorrência</label>
                            <select
                                value={expRecurrence}
                                onChange={(e) => setExpRecurrence(e.target.value as any)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="MONTHLY">Mensal</option>
                                <option value="ONE_TIME">Pontual ({monthKey})</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Dia Venc.</label>
                            <input
                                type="number"
                                min="1"
                                max="28"
                                value={expDueDay}
                                onChange={(e) => setExpDueDay(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">Status</label>
                            <select
                                value={expStatus}
                                onChange={(e) => setExpStatus(e.target.value as any)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="PLANNED">PLANNED</option>
                                <option value="PAID">PAID (Pago)</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="block font-semibold text-fg-muted mb-1">Notas</label>
                        <textarea
                            value={expNotes}
                            onChange={(e) => setExpNotes(e.target.value)}
                            rows={2}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsExpenseModalOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="brand" isLoading={savingExpense}>
                            Salvar Despesa
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
