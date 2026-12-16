import { useCallback, useEffect, useState } from 'react';
import { Edit3, Globe, RefreshCw, ArrowRightLeft } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminSectionCard,
} from '../components/AdminPrimitives';
import { formatDateTime, formatUsd } from '../../../lib/adminFinanceFormat';

interface ExchangeRateRow {
    code: string;
    name: string;
    symbol: string;
    mode: 'AUTO' | 'MANUAL';
    manualRate: number | null;
    marketRate: number | null;
    spreadPercent: number;
    effectiveRate: number;
    source: string;
    notes: string | null;
    isActive: boolean;
    lastSyncedAt: string | null;
}

interface ExchangeRatesPanelProps {
    onRatesUpdated?: () => void;
}

export const ExchangeRatesPanel = ({ onRatesUpdated }: ExchangeRatesPanelProps) => {
    const [rates, setRates] = useState<ExchangeRateRow[]>([]);
    const [matrix, setMatrix] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSyncing, setIsSyncing] = useState(false);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info';
        message: string;
    } | null>(null);

    const [editing, setEditing] = useState<ExchangeRateRow | null>(null);
    const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
    const [manualRate, setManualRate] = useState('');
    const [spreadPercent, setSpreadPercent] = useState('0');
    const [notes, setNotes] = useState('');
    const [syncPlansMzn, setSyncPlansMzn] = useState(true);
    const [saving, setSaving] = useState(false);

    const fetchRates = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data } = await api.get('/admin/finance/exchange-rates');
            setRates(data.rates || []);
            setMatrix(data.planPricingMatrix || []);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchRates();
    }, [fetchRates]);

    const handleSyncMarket = async () => {
        setIsSyncing(true);
        setBanner(null);
        try {
            const { data } = await api.post('/admin/finance/exchange-rates/sync');
            setRates(data.rates || []);
            setMatrix(data.planPricingMatrix || []);
            setBanner({
                tone: 'success',
                message: `Cotações sincronizadas via ${data.provider || 'mercado FX'} às ${formatDateTime(data.syncedAt)}.`,
            });
            onRatesUpdated?.();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao sincronizar cotações.',
            });
        } finally {
            setIsSyncing(false);
        }
    };

    const openEdit = (row: ExchangeRateRow) => {
        setEditing(row);
        setMode(row.mode);
        setManualRate(String(row.manualRate ?? row.effectiveRate ?? ''));
        setSpreadPercent(String(row.spreadPercent ?? 0));
        setNotes(row.notes || '');
        setSyncPlansMzn(row.code === 'MZN');
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        try {
            const { data } = await api.patch(`/admin/finance/exchange-rates/${editing.code}`, {
                mode,
                manualRate: mode === 'MANUAL' ? Number(manualRate) : null,
                spreadPercent: Number(spreadPercent || 0),
                notes: notes.trim() || undefined,
                syncPlansMzn: editing.code === 'MZN' ? syncPlansMzn : false,
            });
            setRates(data.rates || []);
            setMatrix(data.planPricingMatrix || []);
            setEditing(null);
            setBanner({
                tone: 'success',
                message: `Cotação USD → ${editing.code} atualizada com sucesso.`,
            });
            onRatesUpdated?.();
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao salvar cotação.',
            });
        } finally {
            setSaving(false);
        }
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

            <AdminSectionCard
                title="Central de Cotações por Moeda (Base 1.00 USD / USDT)"
                subtitle="Configure taxas manuais ou automáticas com spread. Impacta checkout M-Pesa, e-Mola, PayFast, PIX e folha de equipe."
                icon={<ArrowRightLeft className="h-4 w-4" />}
                actions={
                    <Button
                        variant="brand"
                        size="sm"
                        isLoading={isSyncing}
                        onClick={handleSyncMarket}
                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                        Sincronizar Mercado Agora
                    </Button>
                }
            >
                {isLoading ? (
                    <div className="text-xs text-fg-muted py-4">Carregando cotações...</div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {rates.map((r) => (
                            <div
                                key={r.code}
                                className="rounded-xl border border-line bg-canvas p-4 space-y-2.5"
                            >
                                <div className="flex items-start justify-between">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-black text-fg">
                                                USD → {r.code}
                                            </span>
                                            <AdminBadge
                                                tone={r.mode === 'MANUAL' ? 'warning' : 'success'}
                                            >
                                                {r.mode}
                                            </AdminBadge>
                                        </div>
                                        <div className="text-[11px] text-fg-subtle">{r.name}</div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => openEdit(r)}
                                        className="p-1.5 rounded-lg border border-line text-fg-muted hover:text-fg hover:bg-surface-2"
                                        title={`Editar ${r.code}`}
                                    >
                                        <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                </div>

                                <div className="text-2xl font-mono font-black text-accent-fg">
                                    {Number(r.effectiveRate).toFixed(r.code === 'MZN' ? 2 : 4)}{' '}
                                    <span className="text-xs font-bold text-fg-muted">{r.symbol}</span>
                                </div>

                                <div className="text-[11px] text-fg-muted space-y-0.5 pt-2 border-t border-line">
                                    <div className="flex justify-between">
                                        <span>Mercado:</span>
                                        <span className="font-mono">
                                            {r.marketRate ? Number(r.marketRate).toFixed(4) : '—'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Spread:</span>
                                        <span className="font-mono">{Number(r.spreadPercent || 0)}%</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Últ. Sync:</span>
                                        <span>
                                            {r.lastSyncedAt ? formatDateTime(r.lastSyncedAt) : 'Manual/Seed'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </AdminSectionCard>

            {/* Multi-currency Pricing Matrix */}
            {matrix.length > 0 && (
                <AdminSectionCard
                    title="Matriz Organizada de Preços Multi-Moeda"
                    subtitle="Valores exatos aplicados ao usuário em USD (base) e equivalentes locais pelas cotações acima."
                    icon={<Globe className="h-4 w-4" />}
                    noPadding
                >
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-line bg-surface-2/40 text-[11px] font-bold uppercase text-fg-subtle">
                                    <th className="px-4 py-3">Plano</th>
                                    <th className="px-4 py-3">Ciclo</th>
                                    <th className="px-4 py-3">Total USD (Oficial)</th>
                                    <th className="px-4 py-3">USD / Mês</th>
                                    <th className="px-4 py-3">MZN (MT)</th>
                                    <th className="px-4 py-3">BRL (R$)</th>
                                    <th className="px-4 py-3">ZAR (R)</th>
                                    <th className="px-4 py-3">EUR (€)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {matrix.flatMap((plan: any) =>
                                    (plan.cycles || []).map((c: any, idx: number) => (
                                        <tr
                                            key={`${plan.planId}-${c.cycle}`}
                                            className="hover:bg-surface-2/40"
                                        >
                                            <td className="px-4 py-2.5 font-bold text-fg">
                                                {idx === 0 ? plan.tier : ''}
                                            </td>
                                            <td className="px-4 py-2.5 text-fg-muted">{c.label}</td>
                                            <td className="px-4 py-2.5 font-mono font-bold text-emerald-400">
                                                {formatUsd(c.totalUsd)}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-fg">
                                                {formatUsd(c.effectiveMonthlyUsd)}/m
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-fg">
                                                {Number(c.totalMzn).toLocaleString('pt-PT', {
                                                    minimumFractionDigits: 2,
                                                })}{' '}
                                                MT
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-fg">
                                                R$ {Number(c.totalBrl).toFixed(2)}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-fg">
                                                R {Number(c.totalZar).toFixed(2)}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-fg">
                                                €{Number(c.totalEur).toFixed(2)}
                                            </td>
                                        </tr>
                                    )),
                                )}
                            </tbody>
                        </table>
                    </div>
                </AdminSectionCard>
            )}

            <Modal
                isOpen={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing ? `Editar Cotação USD → ${editing.code}` : ''}
            >
                {editing && (
                    <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Modo de Cotação
                            </label>
                            <select
                                value={mode}
                                onChange={(e) => setMode(e.target.value as 'AUTO' | 'MANUAL')}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            >
                                <option value="AUTO">AUTO (Mercado FX + Spread)</option>
                                <option value="MANUAL">MANUAL (Taxa Fixa Admin)</option>
                            </select>
                        </div>

                        {mode === 'MANUAL' ? (
                            <div>
                                <label className="block font-semibold text-fg-muted mb-1">
                                    Taxa Manual (1 USD = ? {editing.code})
                                </label>
                                <input
                                    type="number"
                                    step="0.0001"
                                    min="0.01"
                                    value={manualRate}
                                    onChange={(e) => setManualRate(e.target.value)}
                                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                    required
                                />
                            </div>
                        ) : (
                            <div>
                                <label className="block font-semibold text-fg-muted mb-1">
                                    Spread Comercial (%) sobre taxa de mercado
                                </label>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="-25"
                                    max="50"
                                    value={spreadPercent}
                                    onChange={(e) => setSpreadPercent(e.target.value)}
                                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-fg"
                                />
                            </div>
                        )}

                        <div>
                            <label className="block font-semibold text-fg-muted mb-1">
                                Observação
                            </label>
                            <input
                                type="text"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                                placeholder="Ex: Ajuste câmbio comercial M-Pesa"
                            />
                        </div>

                        {editing.code === 'MZN' && (
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={syncPlansMzn}
                                    onChange={(e) => setSyncPlansMzn(e.target.checked)}
                                />
                                <span className="text-fg-muted">
                                    Sincronizar esta taxa MZN diretamente na tabela de Planos
                                </span>
                            </label>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setEditing(null)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" variant="brand" isLoading={saving}>
                                Salvar Cotação
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};
