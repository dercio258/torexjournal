import { useCallback, useEffect, useState } from 'react';
import {
    Calendar,
    ChevronLeft,
    ChevronRight,
    Target,
    TrendingUp,
    Wallet,
    ArrowUpRight,
    ArrowDownRight,
} from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminSectionCard,
} from '../components/AdminPrimitives';
import {
    formatMonthLabel,
    formatUsd,
    getCurrentMonthKey,
    shiftMonthKey,
} from '../../../lib/adminFinanceFormat';
import { cn } from '../../../lib/cn';

interface CalendarDay {
    date: string;
    day: number;
    dayOfWeek: number;
    realizedUsd: number;
    realizedCount: number;
    realizedItems: Array<{
        id: string;
        customerName: string;
        customerEmail: string;
        tier: string;
        cycle: string;
        amountUsd: number;
        paymentMethod: string;
        type: string;
    }>;
    scheduledRevenueUsd: number;
    scheduledCount: number;
    scheduledItems: Array<{
        id: string;
        kind: 'RENEWAL' | 'INVOICE';
        customerName: string;
        customerEmail: string;
        tier: string;
        amountUsd: number;
        status: string;
    }>;
    expensesUsd: number;
    expensesItems: Array<{
        id: string;
        kind: 'EXPENSE' | 'PAYOUT';
        title: string;
        category: string;
        amountUsd: number;
        status: string;
    }>;
    netDayUsd: number;
}

interface CalendarResponse {
    monthKey: string;
    days: CalendarDay[];
    weeks: Array<{
        weekIndex: number;
        startDate: string;
        endDate: string;
        realizedUsd: number;
        scheduledRevenueUsd: number;
        expensesUsd: number;
        netUsd: number;
    }>;
    summary: {
        totalRealizedUsd: number;
        totalScheduledRemainingUsd: number;
        totalExpensesUsd: number;
        projectedNetUsd: number;
        bestDay: { date: string; amountUsd: number } | null;
        dailyAverageUsd: number;
        monthlyGoalUsd: number;
        goalProgressPct: number;
    };
}

const WEEKDAY_HEADERS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export const EarningsCalendar = () => {
    const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey);
    const [data, setData] = useState<CalendarResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
    const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
    const [goalInput, setGoalInput] = useState('');
    const [savingGoal, setSavingGoal] = useState(false);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger';
        message: string;
    } | null>(null);

    const fetchCalendar = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data: res } = await api.get('/admin/finance/calendar', {
                params: { month: monthKey },
            });
            setData(res);
            setGoalInput(String(res?.summary?.monthlyGoalUsd || ''));
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao carregar calendário financeiro.',
            });
        } finally {
            setIsLoading(false);
        }
    }, [monthKey]);

    useEffect(() => {
        fetchCalendar();
    }, [fetchCalendar]);

    const handleSaveGoal = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingGoal(true);
        try {
            await api.patch('/admin/finance/settings', {
                monthKey,
                monthlyGoalUsd: Number(goalInput || 0),
            });
            setIsGoalModalOpen(false);
            setBanner({ tone: 'success', message: `Meta mensal de ${monthKey} atualizada.` });
            await fetchCalendar();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Falha ao salvar meta mensal.',
            });
        } finally {
            setSavingGoal(false);
        }
    };

    if (isLoading) {
        return <AdminLoadingState label="Montando calendário de ganhos e vencimentos em USD..." />;
    }

    const days = data?.days || [];
    const firstDow = days[0]?.dayOfWeek ?? 1; // 0=Sun..6=Sat
    const leadingBlanks = (firstDow + 6) % 7; // Monday=0

    // Chunk days with leading nulls into rows of 7 for alignment with weekly totals
    const paddedCells: Array<CalendarDay | null> = [
        ...Array.from({ length: leadingBlanks }, () => null),
        ...days,
    ];
    while (paddedCells.length % 7 !== 0) {
        paddedCells.push(null);
    }
    const calendarRows: Array<Array<CalendarDay | null>> = [];
    for (let i = 0; i < paddedCells.length; i += 7) {
        calendarRows.push(paddedCells.slice(i, i + 7));
    }

    const summary = data?.summary;
    const todayKey = new Date().toISOString().slice(0, 10);

    return (
        <div className="space-y-6">
            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            {/* Month Bar + Summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center gap-2">
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                        icon={<ChevronLeft className="h-4 w-4" />}
                    />
                    <div className="min-w-[170px] text-center">
                        <div className="text-sm font-bold text-fg">
                            {formatMonthLabel(monthKey)}
                        </div>
                        <div className="text-[11px] font-mono text-fg-subtle">
                            {monthKey} · Base USD
                        </div>
                    </div>
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                        icon={<ChevronRight className="h-4 w-4" />}
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setMonthKey(getCurrentMonthKey())}
                    >
                        Hoje
                    </Button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {summary && summary.monthlyGoalUsd > 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs">
                            <Target className="h-3.5 w-3.5 text-accent-fg" />
                            <span className="text-fg-muted">Meta:</span>
                            <span className="font-mono font-bold text-fg">
                                {formatUsd(summary.monthlyGoalUsd)}
                            </span>
                            <span className="font-bold text-emerald-400">
                                ({summary.goalProgressPct}%)
                            </span>
                        </div>
                    )}
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsGoalModalOpen(true)}
                        icon={<Target className="h-3.5 w-3.5" />}
                    >
                        Definir Meta USD
                    </Button>
                </div>
            </div>

            {summary && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                        <div className="text-[11px] font-bold uppercase text-emerald-400 flex items-center gap-1">
                            <ArrowUpRight className="h-3.5 w-3.5" /> Realizado no Mês
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {formatUsd(summary.totalRealizedUsd)}
                        </div>
                        <div className="text-[11px] text-fg-subtle mt-0.5">
                            Média {formatUsd(summary.dailyAverageUsd)}/dia
                        </div>
                    </div>

                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                        <div className="text-[11px] font-bold uppercase text-amber-400 flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" /> Previsto a Receber
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {formatUsd(summary.totalScheduledRemainingUsd)}
                        </div>
                        <div className="text-[11px] text-fg-subtle mt-0.5">
                            Renovações & faturas do mês
                        </div>
                    </div>

                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4">
                        <div className="text-[11px] font-bold uppercase text-rose-400 flex items-center gap-1">
                            <ArrowDownRight className="h-3.5 w-3.5" /> Custos & Folha
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {formatUsd(summary.totalExpensesUsd)}
                        </div>
                        <div className="text-[11px] text-fg-subtle mt-0.5">
                            Despesas & salários programados
                        </div>
                    </div>

                    <div className="rounded-xl border border-line bg-surface p-4">
                        <div className="text-[11px] font-bold uppercase text-fg-muted flex items-center gap-1">
                            <Wallet className="h-3.5 w-3.5 text-accent-fg" /> Líquido Projetado
                        </div>
                        <div
                            className={cn(
                                'text-xl font-bold font-mono mt-1',
                                summary.projectedNetUsd >= 0 ? 'text-emerald-400' : 'text-rose-400',
                            )}
                        >
                            {formatUsd(summary.projectedNetUsd)}
                        </div>
                        <div className="text-[11px] text-fg-subtle mt-0.5">
                            Realizado + Previsto − Custos
                        </div>
                    </div>

                    <div className="rounded-xl border border-line bg-surface p-4">
                        <div className="text-[11px] font-bold uppercase text-fg-muted flex items-center gap-1">
                            <TrendingUp className="h-3.5 w-3.5 text-sky-400" /> Melhor Dia
                        </div>
                        <div className="text-xl font-bold font-mono text-fg mt-1">
                            {summary.bestDay ? formatUsd(summary.bestDay.amountUsd) : '$0.00'}
                        </div>
                        <div className="text-[11px] text-fg-subtle mt-0.5">
                            {summary.bestDay ? summary.bestDay.date : 'Sem entradas ainda'}
                        </div>
                    </div>
                </div>
            )}

            {/* Calendar Grid */}
            <AdminSectionCard
                title="Calendário Diário de Ganhos, Renovações & Saídas (USD)"
                subtitle="Clique em qualquer dia para inspecionar os recebimentos, vencimentos e pagamentos da equipe."
                actions={
                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                        <span className="flex items-center gap-1.5 text-emerald-400">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Entradas USD
                        </span>
                        <span className="flex items-center gap-1.5 text-amber-400">
                            <span className="h-2 w-2 rounded-full bg-amber-500" /> A Receber
                        </span>
                        <span className="flex items-center gap-1.5 text-rose-400">
                            <span className="h-2 w-2 rounded-full bg-rose-500" /> Custos / Folha
                        </span>
                    </div>
                }
                noPadding
            >
                <div className="overflow-x-auto">
                    <div className="min-w-[820px]">
                        <div className="grid grid-cols-8 border-b border-line bg-surface-2/40 text-[11px] font-bold uppercase tracking-wider text-fg-subtle">
                            {WEEKDAY_HEADERS.map((h) => (
                                <div key={h} className="px-3 py-2.5 text-center border-r border-line">
                                    {h}
                                </div>
                            ))}
                            <div className="px-3 py-2.5 text-center text-accent-fg">Total Semana</div>
                        </div>

                        {calendarRows.map((row, rIdx) => {
                            const weekDays = row.filter(Boolean) as CalendarDay[];
                            const weekRealized = weekDays.reduce((s, d) => s + d.realizedUsd, 0);
                            const weekScheduled = weekDays.reduce(
                                (s, d) => s + d.scheduledRevenueUsd,
                                0,
                            );
                            const weekExpenses = weekDays.reduce((s, d) => s + d.expensesUsd, 0);

                            return (
                                <div
                                    key={rIdx}
                                    className="grid grid-cols-8 border-b border-line last:border-b-0"
                                >
                                    {row.map((cell, cIdx) => {
                                        if (!cell) {
                                            return (
                                                <div
                                                    key={`empty-${rIdx}-${cIdx}`}
                                                    className="min-h-[96px] bg-canvas/40 border-r border-line"
                                                />
                                            );
                                        }
                                        const isToday = cell.date === todayKey;
                                        const hasActivity =
                                            cell.realizedUsd > 0 ||
                                            cell.scheduledRevenueUsd > 0 ||
                                            cell.expensesUsd > 0;
                                        return (
                                            <button
                                                type="button"
                                                key={cell.date}
                                                onClick={() => setSelectedDay(cell)}
                                                className={cn(
                                                    'min-h-[96px] p-2 text-left border-r border-line transition-colors flex flex-col justify-between hover:bg-surface-2/70',
                                                    isToday && 'bg-accent/5 ring-1 ring-inset ring-accent/40',
                                                )}
                                            >
                                                <div className="flex items-center justify-between w-full">
                                                    <span
                                                        className={cn(
                                                            'text-xs font-bold tabular-nums',
                                                            isToday ? 'text-accent-fg' : 'text-fg-muted',
                                                        )}
                                                    >
                                                        {cell.day}
                                                    </span>
                                                    {cell.realizedCount > 0 && (
                                                        <span className="text-[10px] font-mono rounded px-1 bg-emerald-500/15 text-emerald-400">
                                                            {cell.realizedCount}x
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="space-y-0.5 mt-1 w-full">
                                                    {cell.realizedUsd > 0 && (
                                                        <div className="text-[11px] font-mono font-bold text-emerald-400 truncate">
                                                            +{formatUsd(cell.realizedUsd)}
                                                        </div>
                                                    )}
                                                    {cell.scheduledRevenueUsd > 0 && (
                                                        <div className="text-[10px] font-mono text-amber-400 truncate">
                                                            ~{formatUsd(cell.scheduledRevenueUsd)}
                                                        </div>
                                                    )}
                                                    {cell.expensesUsd > 0 && (
                                                        <div className="text-[10px] font-mono text-rose-400 truncate">
                                                            -{formatUsd(cell.expensesUsd)}
                                                        </div>
                                                    )}
                                                    {!hasActivity && (
                                                        <div className="text-[10px] text-fg-subtle/50">
                                                            —
                                                        </div>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}

                                    {/* Weekly Total Column */}
                                    <div className="min-h-[96px] p-2.5 bg-surface-2/30 flex flex-col justify-center space-y-1 text-right">
                                        <div className="text-[10px] font-bold uppercase text-fg-subtle">
                                            Sem {rIdx + 1}
                                        </div>
                                        <div className="text-xs font-mono font-bold text-emerald-400">
                                            +{formatUsd(weekRealized)}
                                        </div>
                                        {weekScheduled > 0 && (
                                            <div className="text-[10px] font-mono text-amber-400">
                                                ~{formatUsd(weekScheduled)}
                                            </div>
                                        )}
                                        {weekExpenses > 0 && (
                                            <div className="text-[10px] font-mono text-rose-400">
                                                -{formatUsd(weekExpenses)}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </AdminSectionCard>

            {/* Day Inspector Modal */}
            <Modal
                isOpen={Boolean(selectedDay)}
                onClose={() => setSelectedDay(null)}
                title={selectedDay ? `Movimentação do Dia ${selectedDay.date}` : ''}
                size="lg"
            >
                {selectedDay && (
                    <div className="space-y-5 text-xs">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                                <div className="text-fg-subtle">Recebido (USD)</div>
                                <div className="text-lg font-mono font-bold text-emerald-400">
                                    {formatUsd(selectedDay.realizedUsd)}
                                </div>
                            </div>
                            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
                                <div className="text-fg-subtle">Previsto (Renov./Faturas)</div>
                                <div className="text-lg font-mono font-bold text-amber-400">
                                    {formatUsd(selectedDay.scheduledRevenueUsd)}
                                </div>
                            </div>
                            <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
                                <div className="text-fg-subtle">Custos / Folha</div>
                                <div className="text-lg font-mono font-bold text-rose-400">
                                    {formatUsd(selectedDay.expensesUsd)}
                                </div>
                            </div>
                        </div>

                        <div>
                            <h4 className="font-bold text-fg mb-2">Entradas Realizadas</h4>
                            {selectedDay.realizedItems.length === 0 ? (
                                <p className="text-fg-subtle">Nenhum recebimento confirmado nesta data.</p>
                            ) : (
                                <div className="space-y-1.5">
                                    {selectedDay.realizedItems.map((it) => (
                                        <div
                                            key={it.id}
                                            className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">
                                                    {it.customerName}{' '}
                                                    <span className="text-fg-subtle">({it.customerEmail})</span>
                                                </div>
                                                <div className="text-[11px] text-fg-muted">
                                                    {it.tier} · {it.cycle} · {it.paymentMethod.toUpperCase()}
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-emerald-400">
                                                +{formatUsd(it.amountUsd)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {selectedDay.scheduledItems.length > 0 && (
                            <div>
                                <h4 className="font-bold text-fg mb-2">
                                    Renovações & Faturas com Vencimento
                                </h4>
                                <div className="space-y-1.5">
                                    {selectedDay.scheduledItems.map((it) => (
                                        <div
                                            key={it.id}
                                            className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">
                                                    {it.customerName}{' '}
                                                    <AdminBadge tone="warning">{it.kind}</AdminBadge>
                                                </div>
                                                <div className="text-[11px] text-fg-muted">
                                                    {it.customerEmail} · {it.tier}
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-amber-400">
                                                ~{formatUsd(it.amountUsd)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {selectedDay.expensesItems.length > 0 && (
                            <div>
                                <h4 className="font-bold text-fg mb-2">
                                    Despesas & Repasses Programados
                                </h4>
                                <div className="space-y-1.5">
                                    {selectedDay.expensesItems.map((it) => (
                                        <div
                                            key={it.id}
                                            className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">{it.title}</div>
                                                <div className="text-[11px] text-fg-muted">
                                                    {it.kind} · {it.category} · {it.status}
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-rose-400">
                                                -{formatUsd(it.amountUsd)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Monthly Goal Modal */}
            <Modal
                isOpen={isGoalModalOpen}
                onClose={() => setIsGoalModalOpen(false)}
                title={`Definir Meta Mensal (${monthKey})`}
            >
                <form onSubmit={handleSaveGoal} className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-fg-muted mb-1">
                            Meta de Faturamento Mensal (USD)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={goalInput}
                            onChange={(e) => setGoalInput(e.target.value)}
                            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-fg font-mono"
                            placeholder="Ex: 5000.00"
                            required
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsGoalModalOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" variant="brand" isLoading={savingGoal}>
                            Salvar Meta USD
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
