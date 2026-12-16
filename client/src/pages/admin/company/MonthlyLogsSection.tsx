import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import api from '../../../api';
import { Button } from '../../../components/ui/Button';
import {
    AdminBadge,
    AdminEmptyState,
    AdminSectionCard,
} from '../components/AdminPrimitives';
import { formatDateTime } from '../../../lib/adminFinanceFormat';

interface MonthlyLogsSectionProps {
    monthKey: string;
    members: any[];
}

const CATEGORY_LABELS: Record<string, string> = {
    ALL: 'Todas',
    NOTE: 'Nota',
    DECISION: 'Decisão',
    MEETING: 'Reunião',
    MEMBER_CHANGE: 'Sócios & Equipe',
    SPLIT_CHANGE: 'Divisão %',
    PAYOUT: 'Folha / Pgto',
    EXPENSE: 'Despesa',
    GOAL: 'Meta',
};

export const MonthlyLogsSection = ({ monthKey, members }: MonthlyLogsSectionProps) => {
    const [logs, setLogs] = useState<any[]>([]);
    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [loading, setLoading] = useState(true);

    // New manual note form
    const [category, setCategory] = useState('NOTE');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [relatedMemberId, setRelatedMemberId] = useState('');
    const [saving, setSaving] = useState(false);

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/admin/company/logs', {
                params: { month: monthKey, category: categoryFilter },
            });
            setLogs(data.items || []);
        } finally {
            setLoading(false);
        }
    }, [monthKey, categoryFilter]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleCreateNote = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        setSaving(true);
        try {
            await api.post('/admin/company/logs', {
                monthKey,
                category,
                title: title.trim(),
                description: description.trim() || null,
                relatedMemberId: relatedMemberId || null,
            });
            setTitle('');
            setDescription('');
            setRelatedMemberId('');
            await fetchLogs();
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteNote = async (id: string) => {
        await api.delete(`/admin/company/logs/${id}`);
        await fetchLogs();
    };

    return (
        <div className="space-y-6">
            {/* Manual Note Form */}
            <AdminSectionCard
                title={`Registrar Nota / Decisão de ${monthKey}`}
                subtitle="Documente atas, acordos de sócios, metas ou observações financeiras do mês."
                icon={<BookOpen className="h-4 w-4" />}
            >
                <form onSubmit={handleCreateNote} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        >
                            <option value="NOTE">Nota Geral</option>
                            <option value="DECISION">Decisão Executiva</option>
                            <option value="MEETING">Ata de Reunião</option>
                            <option value="GOAL">Meta / Planejamento</option>
                        </select>
                        <select
                            value={relatedMemberId}
                            onChange={(e) => setRelatedMemberId(e.target.value)}
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        >
                            <option value="">Relacionado a membro (opcional)</option>
                            {members.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name} ({m.roleTitle})
                                </option>
                            ))}
                        </select>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Título da nota ou decisão..."
                            className="rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                            required
                        />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                            placeholder="Detalhes, valores acordados, próximos passos..."
                            className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-fg"
                        />
                        <Button
                            type="submit"
                            variant="brand"
                            isLoading={saving}
                            className="self-end"
                            icon={<Plus className="h-3.5 w-3.5" />}
                        >
                            Registrar no Mês
                        </Button>
                    </div>
                </form>
            </AdminSectionCard>

            {/* Chronological Feed */}
            <AdminSectionCard
                title={`Diário de Ações & Notas (${monthKey})`}
                subtitle="Inclui notas manuais e todas as ações automáticas de sócios, funções, percentagens, folha e despesas."
                actions={
                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                    >
                        {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                                {v}
                            </option>
                        ))}
                    </select>
                }
            >
                {loading ? (
                    <div className="text-xs text-fg-muted py-4">Carregando histórico mensal...</div>
                ) : logs.length === 0 ? (
                    <AdminEmptyState
                        title={`Nenhum registro em ${monthKey}`}
                        description="Notas manuais e alterações de sócios, percentagens, folha e despesas aparecerão aqui."
                    />
                ) : (
                    <div className="space-y-3 text-xs">
                        {logs.map((log) => (
                            <div
                                key={log.id}
                                className="rounded-xl border border-line bg-canvas p-4 space-y-1.5"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <AdminBadge
                                            tone={
                                                log.actionType === 'MANUAL_NOTE'
                                                    ? 'info'
                                                    : log.category === 'PAYOUT'
                                                      ? 'success'
                                                      : log.category === 'SPLIT_CHANGE'
                                                        ? 'warning'
                                                        : 'neutral'
                                            }
                                        >
                                            {CATEGORY_LABELS[log.category] || log.category}
                                        </AdminBadge>
                                        <span className="font-bold text-fg text-sm">
                                            {log.title}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-[11px] text-fg-subtle">
                                            {formatDateTime(log.createdAt)}
                                        </span>
                                        {log.actionType === 'MANUAL_NOTE' && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteNote(log.id)}
                                                className="p-1 rounded text-rose-400 hover:bg-rose-500/10"
                                                title="Remover nota manual"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {log.description && (
                                    <p className="text-fg-muted leading-relaxed">
                                        {log.description}
                                    </p>
                                )}
                                <div className="text-[10px] text-fg-subtle flex items-center gap-3">
                                    <span>Autor: {log.authorEmail}</span>
                                    <span className="font-mono">{log.actionType}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </AdminSectionCard>
        </div>
    );
};
