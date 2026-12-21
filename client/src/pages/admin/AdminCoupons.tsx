import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Check,
    Clock,
    Copy,
    Edit,
    Eye,
    Globe,
    Layers,
    Pause,
    Percent,
    Play,
    Plus,
    RefreshCw,
    Search,
    Sparkles,
    Tag,
    Trash2,
    TrendingUp,
    Users,
} from 'lucide-react';
import api from '../../api';
import { getAdminSession } from '../../lib/adminAuth';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
} from './components/AdminPrimitives';

type CouponStatus = 'ACTIVE' | 'PAUSED' | 'EXHAUSTED' | 'EXPIRED';
type CouponDiscountType = 'PERCENTAGE' | 'FIXED_USD';
type CouponAudienceRule =
    | 'ALL'
    | 'REGISTERED_30D_PLUS'
    | 'NEW_USERS_30D'
    | 'ACTIVE_PLAN'
    | 'EXPIRED_PLAN'
    | 'UPGRADING'
    | 'FIRST_PURCHASE';

interface AdminCouponItem {
    id: string;
    code: string;
    codeMasked: string;
    name: string | null;
    status: CouponStatus;
    rawStatus: CouponStatus;
    discountType: CouponDiscountType;
    discountValue: number;
    maxDiscountUsd: number | null;
    minOrderUsd: number | null;
    maxTotalRedemptions: number | null;
    confirmedRedemptionsCount: number;
    reservedCount: number;
    totalDiscountGivenUsd: number;
    totalRevenueGeneratedUsd: number;
    allowedAudiences: CouponAudienceRule[];
    minAccountAgeDays: number | null;
    maxUsesPerUser: number;
    isStackable: boolean;
    stackGroup: string | null;
    allowedBillingCycles: string[];
    allowedPlanTiers: string[];
    allowedPaymentMethods: string[];
    allowedCountries: string[];
    allowedHourStartUtc: number | null;
    allowedHourEndUtc: number | null;
    allowedDaysOfWeekUtc: number[];
    startsAt: string | null;
    expiresAt: string | null;
    createdByAdminEmail: string | null;
    createdAt: string;
}

interface AdminCouponsSummary {
    totalCoupons: number;
    activeCoupons: number;
    exhaustedOrExpired: number;
    totalConfirmedRedemptions: number;
    totalDiscountGivenUsd: number;
    totalRevenueGeneratedUsd: number;
}

interface CouponRedemptionItem {
    id: string;
    userEmail: string;
    userName: string;
    paymentReference: string | null;
    status: 'RESERVED' | 'CONFIRMED' | 'RELEASED';
    originalAmountUsd: number;
    discountAmountUsd: number;
    finalAmountUsd: number;
    billingCycle: string | null;
    planTier: string | null;
    paymentMethod: string | null;
    countryCode: string | null;
    createdAt: string;
    confirmedAt: string | null;
}

const AUDIENCE_OPTIONS: Array<{ value: CouponAudienceRule; label: string }> = [
    { value: 'ALL', label: 'Todos' },
    { value: 'REGISTERED_30D_PLUS', label: 'Cadastrados há 30+ dias' },
    { value: 'NEW_USERS_30D', label: 'Novos (até 30 dias)' },
    { value: 'ACTIVE_PLAN', label: 'Plano Ativo' },
    { value: 'EXPIRED_PLAN', label: 'Plano Expirado' },
    { value: 'UPGRADING', label: 'Fazendo Upgrade' },
    { value: 'FIRST_PURCHASE', label: '1.ª Compra' },
];

const CYCLE_OPTIONS = [
    { value: 'WEEKLY', label: 'Semanal (7d)' },
    { value: 'BIWEEKLY', label: 'Bissemanal (14d)' },
    { value: 'MONTHLY', label: 'Mensal (30d)' },
    { value: 'QUARTERLY', label: 'Trimestral (3m)' },
    { value: 'YEARLY', label: 'Anual (12m)' },
];

const TIER_OPTIONS = ['BASIC', 'PRO', 'PREMIUM'];

const METHOD_OPTIONS = [
    { value: 'mpesa', label: 'M-Pesa' },
    { value: 'emola', label: 'e-Mola' },
    { value: 'card', label: 'Cartão' },
    { value: 'pix', label: 'PIX' },
    { value: 'crypto', label: 'Cripto' },
    { value: 'mb_way', label: 'MB WAY' },
    { value: 'payfast', label: 'PayFast' },
    { value: 'satispay', label: 'Satispay' },
    { value: 'bancontact', label: 'Bancontact' },
    { value: 'eps', label: 'EPS' },
    { value: 'amazon_pay', label: 'Amazon Pay' },
];

const COUNTRY_PRESETS = ['MZ', 'PT', 'BR', 'AO', 'ZA', 'IT', 'BE', 'AT', 'ES', 'FR', 'US', 'GB'];

const WEEKDAY_OPTIONS = [
    { value: 0, label: 'Dom' },
    { value: 1, label: 'Seg' },
    { value: 2, label: 'Ter' },
    { value: 3, label: 'Qua' },
    { value: 4, label: 'Qui' },
    { value: 5, label: 'Sex' },
    { value: 6, label: 'Sáb' },
];

interface CouponFormState {
    code: string;
    name: string;
    status: CouponStatus;
    discountType: CouponDiscountType;
    discountValue: string;
    maxDiscountUsd: string;
    minOrderUsd: string;
    maxTotalRedemptions: string;
    allowedAudiences: CouponAudienceRule[];
    minAccountAgeDays: string;
    maxUsesPerUser: string;
    isStackable: boolean;
    stackGroup: string;
    allowedBillingCycles: string[];
    allowedPlanTiers: string[];
    allowedPaymentMethods: string[];
    allowedCountries: string[];
    customCountryInput: string;
    allowedHourStartUtc: string;
    allowedHourEndUtc: string;
    allowedDaysOfWeekUtc: number[];
    startsAt: string;
    expiresAt: string;
}

const EMPTY_FORM: CouponFormState = {
    code: '',
    name: '',
    status: 'ACTIVE',
    discountType: 'PERCENTAGE',
    discountValue: '15',
    maxDiscountUsd: '',
    minOrderUsd: '',
    maxTotalRedemptions: '50',
    allowedAudiences: ['ALL'],
    minAccountAgeDays: '30',
    maxUsesPerUser: '1',
    isStackable: false,
    stackGroup: '',
    allowedBillingCycles: [],
    allowedPlanTiers: [],
    allowedPaymentMethods: [],
    allowedCountries: [],
    customCountryInput: '',
    allowedHourStartUtc: '',
    allowedHourEndUtc: '',
    allowedDaysOfWeekUtc: [],
    startsAt: '',
    expiresAt: '',
};

function toDateTimeLocalValue(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminCoupons = () => {
    const adminSession = getAdminSession();
    const isSuperAdmin = adminSession?.adminType === 'SUPER_ADMIN';

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [coupons, setCoupons] = useState<AdminCouponItem[]>([]);
    const [summary, setSummary] = useState<AdminCouponsSummary>({
        totalCoupons: 0,
        activeCoupons: 0,
        exhaustedOrExpired: 0,
        totalConfirmedRedemptions: 0,
        totalDiscountGivenUsd: 0,
        totalRevenueGeneratedUsd: 0,
    });
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingCoupon, setEditingCoupon] = useState<AdminCouponItem | null>(null);
    const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);

    const [redemptionsModal, setRedemptionsModal] = useState<{
        open: boolean;
        coupon: AdminCouponItem | null;
        loading: boolean;
        items: CouponRedemptionItem[];
    }>({ open: false, coupon: null, loading: false, items: [] });

    const loadCoupons = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/admin/coupons');
            setCoupons(Array.isArray(res.data?.coupons) ? res.data.coupons : []);
            if (res.data?.summary) {
                setSummary(res.data.summary);
            }
        } catch (err: any) {
            setFeedback({
                type: 'danger',
                text: err?.response?.data?.message || 'Erro ao carregar cupons.',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadCoupons();
    }, [loadCoupons]);

    const filteredCoupons = useMemo(() => {
        const q = search.trim().toLowerCase();
        return coupons.filter((c) => {
            if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
            if (!q) return true;
            return (
                c.code.toLowerCase().includes(q) ||
                c.codeMasked.toLowerCase().includes(q) ||
                String(c.name || '').toLowerCase().includes(q)
            );
        });
    }, [coupons, search, statusFilter]);

    const openCreateModal = () => {
        setEditingCoupon(null);
        setForm(EMPTY_FORM);
        setModalOpen(true);
    };

    const openEditModal = (coupon: AdminCouponItem) => {
        setEditingCoupon(coupon);
        setForm({
            code: coupon.code,
            name: coupon.name || '',
            status: coupon.rawStatus || coupon.status,
            discountType: coupon.discountType,
            discountValue: String(coupon.discountValue),
            maxDiscountUsd: coupon.maxDiscountUsd != null ? String(coupon.maxDiscountUsd) : '',
            minOrderUsd: coupon.minOrderUsd != null ? String(coupon.minOrderUsd) : '',
            maxTotalRedemptions: coupon.maxTotalRedemptions != null ? String(coupon.maxTotalRedemptions) : '',
            allowedAudiences: coupon.allowedAudiences?.length ? coupon.allowedAudiences : ['ALL'],
            minAccountAgeDays: coupon.minAccountAgeDays != null ? String(coupon.minAccountAgeDays) : '30',
            maxUsesPerUser: String(coupon.maxUsesPerUser || 1),
            isStackable: Boolean(coupon.isStackable),
            stackGroup: coupon.stackGroup || '',
            allowedBillingCycles: coupon.allowedBillingCycles || [],
            allowedPlanTiers: coupon.allowedPlanTiers || [],
            allowedPaymentMethods: coupon.allowedPaymentMethods || [],
            allowedCountries: coupon.allowedCountries || [],
            customCountryInput: '',
            allowedHourStartUtc: coupon.allowedHourStartUtc != null ? String(coupon.allowedHourStartUtc) : '',
            allowedHourEndUtc: coupon.allowedHourEndUtc != null ? String(coupon.allowedHourEndUtc) : '',
            allowedDaysOfWeekUtc: coupon.allowedDaysOfWeekUtc || [],
            startsAt: toDateTimeLocalValue(coupon.startsAt),
            expiresAt: toDateTimeLocalValue(coupon.expiresAt),
        });
        setModalOpen(true);
    };

    const handleGenerateCode = async () => {
        try {
            const res = await api.get('/admin/coupons/generate-code');
            if (res.data?.code) {
                setForm((prev) => ({ ...prev, code: String(res.data.code) }));
            }
        } catch {
            // fallback random
            const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
            setForm((prev) => ({ ...prev, code: `TOREX-${rand}` }));
        }
    };

    const toggleListItem = <T extends string | number>(list: T[], val: T): T[] =>
        list.includes(val) ? list.filter((item) => item !== val) : [...list, val];

    const toggleAudience = (aud: CouponAudienceRule) => {
        setForm((prev) => {
            if (aud === 'ALL') return { ...prev, allowedAudiences: ['ALL'] };
            const withoutAll = prev.allowedAudiences.filter((a) => a !== 'ALL');
            const next = withoutAll.includes(aud)
                ? withoutAll.filter((a) => a !== aud)
                : [...withoutAll, aud];
            return { ...prev, allowedAudiences: next.length ? next : ['ALL'] };
        });
    };

    const addCustomCountry = () => {
        const clean = form.customCountryInput.trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(clean)) return;
        setForm((prev) => ({
            ...prev,
            allowedCountries: prev.allowedCountries.includes(clean)
                ? prev.allowedCountries
                : [...prev.allowedCountries, clean],
            customCountryInput: '',
        }));
    };

    const handleSave = async () => {
        setSaving(true);
        setFeedback(null);
        try {
            const payload = {
                code: editingCoupon ? undefined : form.code.trim().toUpperCase() || undefined,
                name: form.name.trim() || null,
                status: form.status,
                discountType: form.discountType,
                discountValue: Number(form.discountValue),
                maxDiscountUsd: form.maxDiscountUsd.trim() ? Number(form.maxDiscountUsd) : null,
                minOrderUsd: form.minOrderUsd.trim() ? Number(form.minOrderUsd) : null,
                maxTotalRedemptions: form.maxTotalRedemptions.trim()
                    ? Number(form.maxTotalRedemptions)
                    : null,
                allowedAudiences: form.allowedAudiences,
                minAccountAgeDays: form.minAccountAgeDays.trim() ? Number(form.minAccountAgeDays) : null,
                maxUsesPerUser: Math.max(1, Number(form.maxUsesPerUser) || 1),
                isStackable: form.isStackable,
                stackGroup: form.stackGroup.trim() || null,
                allowedBillingCycles: form.allowedBillingCycles,
                allowedPlanTiers: form.allowedPlanTiers,
                allowedPaymentMethods: form.allowedPaymentMethods,
                allowedCountries: form.allowedCountries,
                allowedHourStartUtc: form.allowedHourStartUtc.trim()
                    ? Number(form.allowedHourStartUtc)
                    : null,
                allowedHourEndUtc: form.allowedHourEndUtc.trim()
                    ? Number(form.allowedHourEndUtc)
                    : null,
                allowedDaysOfWeekUtc: form.allowedDaysOfWeekUtc,
                startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
                expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
            };

            if (editingCoupon) {
                await api.patch(`/admin/coupons/${editingCoupon.id}`, payload);
                setFeedback({ type: 'success', text: 'Cupom atualizado com sucesso.' });
            } else {
                await api.post('/admin/coupons', payload);
                setFeedback({ type: 'success', text: 'Cupom criado e encriptado com sucesso.' });
            }
            setModalOpen(false);
            await loadCoupons();
        } catch (err: any) {
            setFeedback({
                type: 'danger',
                text: err?.response?.data?.message || 'Erro ao salvar cupom.',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleTogglePause = async (coupon: AdminCouponItem) => {
        if (!isSuperAdmin) return;
        const nextStatus: CouponStatus = coupon.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        try {
            await api.patch(`/admin/coupons/${coupon.id}`, { status: nextStatus });
            await loadCoupons();
        } catch (err: any) {
            setFeedback({
                type: 'danger',
                text: err?.response?.data?.message || 'Não foi possível alterar o estado do cupom.',
            });
        }
    };

    const handleDelete = async (coupon: AdminCouponItem) => {
        if (!isSuperAdmin) return;
        const ok = window.confirm(
            `Deseja remover/arquivar o cupom ${coupon.code}? Cupons com pagamentos confirmados são pausados para preservar a auditoria.`,
        );
        if (!ok) return;
        try {
            const res = await api.delete(`/admin/coupons/${coupon.id}`);
            setFeedback({ type: 'success', text: res.data?.message || 'Cupom atualizado.' });
            await loadCoupons();
        } catch (err: any) {
            setFeedback({
                type: 'danger',
                text: err?.response?.data?.message || 'Erro ao remover cupom.',
            });
        }
    };

    const openRedemptions = async (coupon: AdminCouponItem) => {
        setRedemptionsModal({ open: true, coupon, loading: true, items: [] });
        try {
            const res = await api.get(`/admin/coupons/${coupon.id}/redemptions`);
            setRedemptionsModal({
                open: true,
                coupon,
                loading: false,
                items: Array.isArray(res.data?.redemptions) ? res.data.redemptions : [],
            });
        } catch {
            setRedemptionsModal((prev) => ({ ...prev, loading: false }));
        }
    };

    const copyCode = (coupon: AdminCouponItem) => {
        navigator.clipboard?.writeText(coupon.code).catch(() => {});
        setCopiedId(coupon.id);
        window.setTimeout(() => setCopiedId((curr) => (curr === coupon.id ? null : curr)), 1600);
    };

    const renderStatusBadge = (status: CouponStatus) => {
        if (status === 'ACTIVE') return <AdminBadge tone="success">Ativo</AdminBadge>;
        if (status === 'PAUSED') return <AdminBadge tone="warning">Pausado</AdminBadge>;
        if (status === 'EXHAUSTED') return <AdminBadge tone="danger">Esgotado</AdminBadge>;
        return <AdminBadge tone="neutral">Expirado</AdminBadge>;
    };

    if (loading) {
        return <AdminLoadingState label="Carregando cupons..." />;
    }

    return (
        <div className="space-y-4">
            <AdminPageHeader
                title="Cupons de Desconto"
                subtitle="Regras server-side, segmentação e auditoria"
                actions={
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            icon={<RefreshCw size={13} />}
                            onClick={() => void loadCoupons()}
                        >
                            Atualizar
                        </Button>
                        {isSuperAdmin && (
                            <Button
                                variant="brand"
                                size="sm"
                                icon={<Plus size={14} />}
                                onClick={openCreateModal}
                            >
                                Novo Cupom
                            </Button>
                        )}
                    </div>
                }
            />

            {feedback && (
                <AdminBanner
                    tone={feedback.type}
                    title={feedback.type === 'success' ? 'Sucesso' : 'Atenção'}
                    message={feedback.text}
                />
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <AdminStatCard
                    label="Cupons Ativos"
                    value={String(summary.activeCoupons)}
                    hint={`${summary.totalCoupons} total`}
                    icon={<Tag size={18} />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Resgates Pagos"
                    value={String(summary.totalConfirmedRedemptions)}
                    hint={`${summary.exhaustedOrExpired} esgotados/expirados`}
                    icon={<Users size={18} />}
                    tone="info"
                />
                <AdminStatCard
                    label="Desconto Concedido"
                    value={`$${summary.totalDiscountGivenUsd.toFixed(2)}`}
                    hint="USD auditado"
                    icon={<Percent size={18} />}
                    tone="warning"
                />
                <AdminStatCard
                    label="Receita com Cupons"
                    value={`$${summary.totalRevenueGeneratedUsd.toFixed(2)}`}
                    hint="Pagamentos confirmados"
                    icon={<TrendingUp size={18} />}
                    tone="accent"
                />
            </div>

            <AdminSectionCard
                title="Catálogo de Cupons"
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search
                                size={13}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar código ou campanha..."
                                className="h-8 pl-8 pr-3 rounded-lg border border-line bg-canvas-subtle text-xs text-fg focus:outline-none focus:border-accent"
                            />
                        </div>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 px-2.5 rounded-lg border border-line bg-canvas-subtle text-xs text-fg"
                        >
                            <option value="ALL">Todos estados</option>
                            <option value="ACTIVE">Ativos</option>
                            <option value="PAUSED">Pausados</option>
                            <option value="EXHAUSTED">Esgotados</option>
                            <option value="EXPIRED">Expirados</option>
                        </select>
                    </div>
                }
            >
                {filteredCoupons.length === 0 ? (
                    <div className="py-10 text-center text-xs text-fg-muted">
                        Nenhum cupom encontrado.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-line text-[10px] uppercase tracking-wider text-fg-subtle">
                                    <th className="py-2.5 px-3">Código / Campanha</th>
                                    <th className="py-2.5 px-3">Desconto</th>
                                    <th className="py-2.5 px-3">Uso / Limite</th>
                                    <th className="py-2.5 px-3">Público & Regras</th>
                                    <th className="py-2.5 px-3">Segmentação</th>
                                    <th className="py-2.5 px-3">Estado</th>
                                    <th className="py-2.5 px-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line-subtle text-xs">
                                {filteredCoupons.map((c) => {
                                    const capPct = c.maxTotalRedemptions
                                        ? Math.min(
                                              100,
                                              Math.round(
                                                  (c.confirmedRedemptionsCount / c.maxTotalRedemptions) *
                                                      100,
                                              ),
                                          )
                                        : null;
                                    return (
                                        <tr key={c.id} className="hover:bg-surface-2/40 transition-colors">
                                            <td className="py-2.5 px-3">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono font-bold text-fg">
                                                        {c.code}
                                                    </span>
                                                    {isSuperAdmin && (
                                                        <button
                                                            type="button"
                                                            onClick={() => copyCode(c)}
                                                            className="p-1 rounded hover:bg-surface-2 text-fg-subtle hover:text-fg cursor-pointer"
                                                            title="Copiar código"
                                                        >
                                                            {copiedId === c.id ? (
                                                                <Check size={12} className="text-emerald-400" />
                                                            ) : (
                                                                <Copy size={12} />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                                {c.name && (
                                                    <div className="text-[11px] text-fg-muted truncate max-w-[180px]">
                                                        {c.name}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                                                {c.discountType === 'PERCENTAGE'
                                                    ? `-${c.discountValue}%`
                                                    : `-$${c.discountValue.toFixed(2)}`}
                                                {c.maxDiscountUsd && (
                                                    <div className="text-[10px] font-normal text-fg-subtle">
                                                        teto ${c.maxDiscountUsd}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 px-3 tabular-nums">
                                                <div className="font-semibold text-fg">
                                                    {c.confirmedRedemptionsCount}
                                                    {c.maxTotalRedemptions
                                                        ? ` / ${c.maxTotalRedemptions}`
                                                        : ' / ∞'}
                                                </div>
                                                {capPct !== null && (
                                                    <div className="mt-1 h-1.5 w-20 rounded-full bg-surface-3 overflow-hidden">
                                                        <div
                                                            className="h-full bg-accent rounded-full"
                                                            style={{ width: `${capPct}%` }}
                                                        />
                                                    </div>
                                                )}
                                                <div className="text-[10px] text-fg-subtle mt-0.5">
                                                    {c.maxUsesPerUser}x/usuário
                                                    {c.isStackable ? ' · Cumulativo' : ''}
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <div className="flex flex-wrap gap-1 max-w-[200px]">
                                                    {(c.allowedAudiences || ['ALL']).map((aud) => (
                                                        <span
                                                            key={aud}
                                                            className="px-1.5 py-0.5 rounded bg-surface-2 border border-line text-[10px] font-medium text-fg-muted"
                                                        >
                                                            {AUDIENCE_OPTIONS.find((a) => a.value === aud)
                                                                ?.label || aud}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-3 text-[11px] text-fg-muted space-y-0.5">
                                                <div>
                                                    Ciclos:{' '}
                                                    <span className="text-fg font-medium">
                                                        {c.allowedBillingCycles.length
                                                            ? c.allowedBillingCycles.join(', ')
                                                            : 'Todos'}
                                                    </span>
                                                </div>
                                                <div>
                                                    Métodos:{' '}
                                                    <span className="text-fg font-medium">
                                                        {c.allowedPaymentMethods.length
                                                            ? c.allowedPaymentMethods.join(', ')
                                                            : 'Todos'}
                                                    </span>
                                                </div>
                                                {(c.allowedCountries.length > 0 ||
                                                    c.allowedHourStartUtc !== null) && (
                                                    <div className="flex items-center gap-2 text-[10px] text-fg-subtle">
                                                        {c.allowedCountries.length > 0 && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <Globe size={10} />
                                                                {c.allowedCountries.join(',')}
                                                            </span>
                                                        )}
                                                        {c.allowedHourStartUtc !== null &&
                                                            c.allowedHourEndUtc !== null && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <Clock size={10} />
                                                                    {c.allowedHourStartUtc}h–
                                                                    {c.allowedHourEndUtc}h UTC
                                                                </span>
                                                            )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 px-3">
                                                {renderStatusBadge(c.status)}
                                                {c.expiresAt && (
                                                    <div className="text-[10px] text-fg-subtle mt-0.5">
                                                        até{' '}
                                                        {new Date(c.expiresAt).toLocaleDateString('pt-PT')}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 px-3 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => void openRedemptions(c)}
                                                        className="p-1.5 rounded-lg hover:bg-surface-2 text-fg-muted hover:text-fg cursor-pointer"
                                                        title="Ver resgates"
                                                    >
                                                        <Eye size={14} />
                                                    </button>
                                                    {isSuperAdmin && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(c)}
                                                                className="p-1.5 rounded-lg hover:bg-surface-2 text-fg-muted hover:text-fg cursor-pointer"
                                                                title="Editar regras"
                                                            >
                                                                <Edit size={14} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleTogglePause(c)}
                                                                className="p-1.5 rounded-lg hover:bg-surface-2 text-fg-muted hover:text-amber-400 cursor-pointer"
                                                                title={
                                                                    c.status === 'ACTIVE'
                                                                        ? 'Pausar'
                                                                        : 'Ativar'
                                                                }
                                                            >
                                                                {c.status === 'ACTIVE' ? (
                                                                    <Pause size={14} />
                                                                ) : (
                                                                    <Play size={14} />
                                                                )}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleDelete(c)}
                                                                className="p-1.5 rounded-lg hover:bg-rose-500/15 text-fg-muted hover:text-rose-400 cursor-pointer"
                                                                title="Remover/Arquivar"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </AdminSectionCard>

            {/* Create / Edit Coupon Modal */}
            <Modal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingCoupon ? `Editar Cupom (${editingCoupon.code})` : 'Novo Cupom de Desconto'}
                size="xl"
            >
                <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
                    {/* Identificação & Desconto */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">
                                Código do Cupom
                            </label>
                            <div className="flex gap-1.5">
                                <input
                                    type="text"
                                    value={form.code}
                                    disabled={Boolean(editingCoupon)}
                                    onChange={(e) =>
                                        setForm((p) => ({
                                            ...p,
                                            code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                                        }))
                                    }
                                    placeholder="EX: TOREX25"
                                    className="flex-1 h-9 px-3 rounded-lg border border-line bg-canvas-subtle font-mono font-bold text-fg uppercase disabled:opacity-60"
                                />
                                {!editingCoupon && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        icon={<Sparkles size={13} />}
                                        onClick={() => void handleGenerateCode()}
                                    >
                                        Gerar
                                    </Button>
                                )}
                            </div>
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">
                                Nome da Campanha (interno)
                            </label>
                            <input
                                type="text"
                                value={form.name}
                                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                placeholder="Ex: Reativação Expirados Q4"
                                className="w-full h-9 px-3 rounded-lg border border-line bg-canvas-subtle text-fg"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">Tipo</label>
                            <select
                                value={form.discountType}
                                onChange={(e) =>
                                    setForm((p) => ({
                                        ...p,
                                        discountType: e.target.value as CouponDiscountType,
                                    }))
                                }
                                className="w-full h-9 px-2.5 rounded-lg border border-line bg-canvas-subtle text-fg"
                            >
                                <option value="PERCENTAGE">Percentual (%)</option>
                                <option value="FIXED_USD">Valor Fixo ($ USD)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">
                                Valor ({form.discountType === 'PERCENTAGE' ? '%' : 'USD'})
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="1"
                                max={form.discountType === 'PERCENTAGE' ? '99' : '5000'}
                                value={form.discountValue}
                                onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                                className="w-full h-9 px-3 rounded-lg border border-line bg-canvas-subtle font-mono text-fg"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">
                                Teto Desconto ($ USD)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.maxDiscountUsd}
                                onChange={(e) => setForm((p) => ({ ...p, maxDiscountUsd: e.target.value }))}
                                placeholder="Opcional"
                                className="w-full h-9 px-3 rounded-lg border border-line bg-canvas-subtle font-mono text-fg"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-fg-muted mb-1">
                                Pedido Mínimo ($ USD)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.minOrderUsd}
                                onChange={(e) => setForm((p) => ({ ...p, minOrderUsd: e.target.value }))}
                                placeholder="Opcional"
                                className="w-full h-9 px-3 rounded-lg border border-line bg-canvas-subtle font-mono text-fg"
                            />
                        </div>
                    </div>

                    {/* Regras 1, 3 e 4: Limites e Cumulatividade */}
                    <div className="rounded-xl border border-line bg-canvas-subtle/60 p-3 space-y-3">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-fg-subtle flex items-center gap-1.5">
                            <Layers size={12} /> Limites de Pagamento, Usuário & Cumulatividade
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold text-fg-muted mb-1">
                                    Máx. Pagamentos Global
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    value={form.maxTotalRedemptions}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, maxTotalRedemptions: e.target.value }))
                                    }
                                    placeholder="Ilimitado"
                                    className="w-full h-8 px-2.5 rounded-lg border border-line bg-surface font-mono text-fg"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-fg-muted mb-1">
                                    Limite por Usuário
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={form.maxUsesPerUser}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, maxUsesPerUser: e.target.value }))
                                    }
                                    className="w-full h-8 px-2.5 rounded-lg border border-line bg-surface font-mono text-fg"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-fg-muted mb-1">
                                    Início (opcional)
                                </label>
                                <input
                                    type="datetime-local"
                                    value={form.startsAt}
                                    onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
                                    className="w-full h-8 px-2 rounded-lg border border-line bg-surface text-fg text-[11px]"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-fg-muted mb-1">
                                    Expiração (opcional)
                                </label>
                                <input
                                    type="datetime-local"
                                    value={form.expiresAt}
                                    onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                                    className="w-full h-8 px-2 rounded-lg border border-line bg-surface text-fg text-[11px]"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pt-1">
                            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-fg">
                                <input
                                    type="checkbox"
                                    checked={form.isStackable}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, isStackable: e.target.checked }))
                                    }
                                    className="rounded border-line"
                                />
                                <span>Permitir cumulativo com outro cupom</span>
                            </label>
                            {form.isStackable && (
                                <input
                                    type="text"
                                    value={form.stackGroup}
                                    onChange={(e) => setForm((p) => ({ ...p, stackGroup: e.target.value }))}
                                    placeholder="Grupo de exclusividade (opcional)"
                                    className="h-8 px-2.5 rounded-lg border border-line bg-surface text-fg text-[11px] w-56"
                                />
                            )}
                        </div>
                    </div>

                    {/* Regra 2: Público Elegível */}
                    <div className="rounded-xl border border-line bg-canvas-subtle/60 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-fg-subtle flex items-center gap-1.5">
                                <Users size={12} /> Público Elegível
                            </span>
                            {(form.allowedAudiences.includes('REGISTERED_30D_PLUS') ||
                                form.allowedAudiences.includes('NEW_USERS_30D')) && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] text-fg-muted">Dias de cadastro:</span>
                                    <input
                                        type="number"
                                        min="1"
                                        value={form.minAccountAgeDays}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, minAccountAgeDays: e.target.value }))
                                        }
                                        className="w-16 h-7 px-2 rounded border border-line bg-surface font-mono text-fg text-[11px]"
                                    />
                                </div>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {AUDIENCE_OPTIONS.map((opt) => {
                                const active = form.allowedAudiences.includes(opt.value);
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => toggleAudience(opt.value)}
                                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                : 'bg-surface border-line text-fg-muted hover:text-fg'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Regra 5: Ciclos, Planos, Métodos, Países & Horário */}
                    <div className="rounded-xl border border-line bg-canvas-subtle/60 p-3 space-y-3">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-fg-subtle flex items-center gap-1.5">
                            <Globe size={12} /> Segmentação (vazio = todos permitidos)
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <div className="text-[11px] font-semibold text-fg-muted mb-1">
                                    Ciclos de Cobrança
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {CYCLE_OPTIONS.map((c) => {
                                        const active = form.allowedBillingCycles.includes(c.value);
                                        return (
                                            <button
                                                key={c.value}
                                                type="button"
                                                onClick={() =>
                                                    setForm((p) => ({
                                                        ...p,
                                                        allowedBillingCycles: toggleListItem(
                                                            p.allowedBillingCycles,
                                                            c.value,
                                                        ),
                                                    }))
                                                }
                                                className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                                    active
                                                        ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                        : 'bg-surface border-line text-fg-muted'
                                                }`}
                                            >
                                                {c.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] font-semibold text-fg-muted mb-1">Planos</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {TIER_OPTIONS.map((t) => {
                                        const active = form.allowedPlanTiers.includes(t);
                                        return (
                                            <button
                                                key={t}
                                                type="button"
                                                onClick={() =>
                                                    setForm((p) => ({
                                                        ...p,
                                                        allowedPlanTiers: toggleListItem(
                                                            p.allowedPlanTiers,
                                                            t,
                                                        ),
                                                    }))
                                                }
                                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                                    active
                                                        ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                        : 'bg-surface border-line text-fg-muted'
                                                }`}
                                            >
                                                {t}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <div>
                            <div className="text-[11px] font-semibold text-fg-muted mb-1">
                                Métodos de Pagamento
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {METHOD_OPTIONS.map((m) => {
                                    const active = form.allowedPaymentMethods.includes(m.value);
                                    return (
                                        <button
                                            key={m.value}
                                            type="button"
                                            onClick={() =>
                                                setForm((p) => ({
                                                    ...p,
                                                    allowedPaymentMethods: toggleListItem(
                                                        p.allowedPaymentMethods,
                                                        m.value,
                                                    ),
                                                }))
                                            }
                                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                                active
                                                    ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                    : 'bg-surface border-line text-fg-muted'
                                            }`}
                                        >
                                            {m.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <div className="text-[11px] font-semibold text-fg-muted mb-1">
                                Países Permitidos (ISO2)
                            </div>
                            <div className="flex flex-wrap gap-1.5 mb-2">
                                {COUNTRY_PRESETS.map((cc) => {
                                    const active = form.allowedCountries.includes(cc);
                                    return (
                                        <button
                                            key={cc}
                                            type="button"
                                            onClick={() =>
                                                setForm((p) => ({
                                                    ...p,
                                                    allowedCountries: toggleListItem(
                                                        p.allowedCountries,
                                                        cc,
                                                    ),
                                                }))
                                            }
                                            className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold cursor-pointer ${
                                                active
                                                    ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                    : 'bg-surface border-line text-fg-muted'
                                            }`}
                                        >
                                            {cc}
                                        </button>
                                    );
                                })}
                                {form.allowedCountries
                                    .filter((cc) => !COUNTRY_PRESETS.includes(cc))
                                    .map((cc) => (
                                        <button
                                            key={cc}
                                            type="button"
                                            onClick={() =>
                                                setForm((p) => ({
                                                    ...p,
                                                    allowedCountries: p.allowedCountries.filter(
                                                        (x) => x !== cc,
                                                    ),
                                                }))
                                            }
                                            className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold bg-accent/15 border-accent/50 text-accent-fg cursor-pointer"
                                        >
                                            {cc} ×
                                        </button>
                                    ))}
                            </div>
                            <div className="flex gap-1.5 max-w-xs">
                                <input
                                    type="text"
                                    maxLength={2}
                                    value={form.customCountryInput}
                                    onChange={(e) =>
                                        setForm((p) => ({
                                            ...p,
                                            customCountryInput: e.target.value.toUpperCase(),
                                        }))
                                    }
                                    placeholder="Outro ISO2 (ex: DE)"
                                    className="flex-1 h-7 px-2 rounded border border-line bg-surface font-mono text-[11px] text-fg uppercase"
                                />
                                <Button type="button" variant="outline" size="sm" onClick={addCustomCountry}>
                                    Adicionar
                                </Button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <div className="text-[11px] font-semibold text-fg-muted mb-1">
                                    Janela Horária (UTC 0–23h)
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        min="0"
                                        max="23"
                                        value={form.allowedHourStartUtc}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, allowedHourStartUtc: e.target.value }))
                                        }
                                        placeholder="Início (ex: 8)"
                                        className="w-28 h-8 px-2.5 rounded-lg border border-line bg-surface font-mono text-fg"
                                    />
                                    <span className="text-fg-subtle">até</span>
                                    <input
                                        type="number"
                                        min="0"
                                        max="23"
                                        value={form.allowedHourEndUtc}
                                        onChange={(e) =>
                                            setForm((p) => ({ ...p, allowedHourEndUtc: e.target.value }))
                                        }
                                        placeholder="Fim (ex: 22)"
                                        className="w-28 h-8 px-2.5 rounded-lg border border-line bg-surface font-mono text-fg"
                                    />
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] font-semibold text-fg-muted mb-1">
                                    Dias da Semana (UTC)
                                </div>
                                <div className="flex flex-wrap gap-1">
                                    {WEEKDAY_OPTIONS.map((d) => {
                                        const active = form.allowedDaysOfWeekUtc.includes(d.value);
                                        return (
                                            <button
                                                key={d.value}
                                                type="button"
                                                onClick={() =>
                                                    setForm((p) => ({
                                                        ...p,
                                                        allowedDaysOfWeekUtc: toggleListItem(
                                                            p.allowedDaysOfWeekUtc,
                                                            d.value,
                                                        ),
                                                    }))
                                                }
                                                className={`px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                                                    active
                                                        ? 'bg-accent/15 border-accent/50 text-accent-fg'
                                                        : 'bg-surface border-line text-fg-muted'
                                                }`}
                                            >
                                                {d.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-line">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="brand"
                            size="sm"
                            isLoading={saving}
                            onClick={() => void handleSave()}
                        >
                            {editingCoupon ? 'Salvar Alterações' : 'Criar Cupom'}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Redemptions Audit Modal */}
            <Modal
                isOpen={redemptionsModal.open}
                onClose={() => setRedemptionsModal((p) => ({ ...p, open: false }))}
                title={`Auditoria de Resgates · ${redemptionsModal.coupon?.code || ''}`}
                size="xl"
            >
                {redemptionsModal.loading ? (
                    <AdminLoadingState label="Carregando resgates..." />
                ) : redemptionsModal.items.length === 0 ? (
                    <div className="py-8 text-center text-xs text-fg-muted">
                        Nenhum resgate registrado para este cupom.
                    </div>
                ) : (
                    <div className="overflow-x-auto max-h-[65vh]">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-line text-[10px] uppercase text-fg-subtle">
                                    <th className="py-2 px-2">Usuário</th>
                                    <th className="py-2 px-2">Plano / Método</th>
                                    <th className="py-2 px-2">Original</th>
                                    <th className="py-2 px-2">Desconto</th>
                                    <th className="py-2 px-2">Final</th>
                                    <th className="py-2 px-2">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line-subtle">
                                {redemptionsModal.items.map((r) => (
                                    <tr key={r.id}>
                                        <td className="py-2 px-2">
                                            <div className="font-semibold text-fg">{r.userName}</div>
                                            <div className="text-[10px] text-fg-muted">{r.userEmail}</div>
                                        </td>
                                        <td className="py-2 px-2 text-fg-muted">
                                            {r.planTier} · {r.billingCycle}
                                            <div className="text-[10px] uppercase">
                                                {r.paymentMethod} {r.countryCode ? `(${r.countryCode})` : ''}
                                            </div>
                                        </td>
                                        <td className="py-2 px-2 font-mono">
                                            ${r.originalAmountUsd.toFixed(2)}
                                        </td>
                                        <td className="py-2 px-2 font-mono text-emerald-400">
                                            -${r.discountAmountUsd.toFixed(2)}
                                        </td>
                                        <td className="py-2 px-2 font-mono font-bold text-fg">
                                            ${r.finalAmountUsd.toFixed(2)}
                                        </td>
                                        <td className="py-2 px-2">
                                            <AdminBadge
                                                tone={
                                                    r.status === 'CONFIRMED'
                                                        ? 'success'
                                                        : r.status === 'RESERVED'
                                                          ? 'warning'
                                                          : 'neutral'
                                                }
                                            >
                                                {r.status}
                                            </AdminBadge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Modal>
        </div>
    );
};
