import { useState, useEffect } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Edit, Check, Gift, Sparkles, Power, Users, Clock, ShieldCheck, CreditCard, Plus, TrendingUp, Lock, Globe, RefreshCw } from 'lucide-react';
import {
    AdminBadge,
    AdminBanner,
    AdminLoadingState,
    AdminPageHeader,
    AdminSectionCard,
    AdminStatCard,
    AdminTabBar,
} from './components/AdminPrimitives';
import api from '../../api';
import { calculatePlanCyclePricing } from '../../lib/pricingPlans';
import { ExchangeRatesPanel } from './plans/ExchangeRatesPanel';

type PlansTab = 'plans' | 'fx' | 'trials';

const EMPTY_PLAN_FORM = {
    tier: '',
    description: '',
    features: '',
    weeklyPrice: '',
    biweeklyPrice: '',
    monthlyPrice: '',
    quarterlyPrice: '',
    annualPrice: '',
    annualMonthlyPrice: '',
    compareAtPrice: '',
    promoDiscountPercent: '31',
    biweeklyDiscountPercent: '2',
    monthlyDiscountPercent: '19',
    quarterlyDiscountPercent: '17',
    annualDiscountPercent: '31',
    usdToMznRate: '74',
    monthlyPriceMzn: '',
    maxTradingAccounts: '3',
    monthlyBacktestsLimit: '0',
    trialDays: '0',
    aiDailyCredits: '100',
};

function parseSafeInt(raw: unknown, fallback: number): number {
    if (raw === '' || raw === null || raw === undefined) return fallback;
    const parsed = parseInt(String(raw), 10);
    return Number.isFinite(parsed) ? parsed : fallback;
}

export const AdminPlans = () => {
    const [plans, setPlans] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<PlansTab>('plans');
    const [isLoading, setIsLoading] = useState(true);

    // Trial Campaign Global State
    const [trialCampaign, setTrialCampaign] = useState<{
        active: boolean;
        trialDays: number;
        tier: string;
        totalTrialsGranted: number;
    } | null>(null);
    const [conversionInsights, setConversionInsights] = useState<{
        windowDays: number;
        funnel: {
            totalUsers: number;
            trialUsedUsers: number;
            activeTrialSubs: number;
            activePaidSubs: number;
            estimatedMrrUsd: number;
            totalTrialsActivated: number;
            totalTrialsConverted: number;
            trialToPaidRatePct: number;
            recurringRenewedUsers: number;
            paidUsersTotal: number;
            renewalRatePct: number;
            expiringSoonTotal: number;
            expiringSoonPaid: number;
            expiringSoonTrial: number;
            trialStartEvents: number;
            checkoutStartEvents: number;
            purchaseEvents: number;
        };
        trialBreakdown: Array<{
            tier: string;
            trialDays: number;
            activated: number;
            convertedToPaid: number;
            conversionRatePct: number;
        }>;
        modalBehavior: {
            pricingModalOpens: number;
            renewalModalImpressions: number;
            renewalModalClicks: number;
            renewalModalDismisses: number;
            renewalBannerClicks: number;
            headerExpiryClicks: number;
            renewalCtrPct: number;
        };
        lockedFeatureDemand: Array<{
            feature: string;
            clicks: number;
            uniqueUsers: number;
        }>;
    } | null>(null);
    const [isLoadingInsights, setIsLoadingInsights] = useState(false);
    const [isTogglingTrial, setIsTogglingTrial] = useState(false);
    const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; message: string } | null>(null);

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newPlan, setNewPlan] = useState<any>({ ...EMPTY_PLAN_FORM });
    const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        fetchPlans();
        fetchTrialCampaign();
        fetchConversionInsights();
    }, []);

    const fetchConversionInsights = async () => {
        setIsLoadingInsights(true);
        try {
            const { data } = await api.get('/admin/subscription-conversion-insights?days=30');
            setConversionInsights(data);
        } catch (error) {
            console.error('Failed to load conversion insights:', error);
        } finally {
            setIsLoadingInsights(false);
        }
    };

    const fetchPlans = async () => {
        try {
            const { data } = await api.get('/admin/plans');
            setPlans(data);
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchTrialCampaign = async () => {
        try {
            const { data } = await api.get('/admin/trial-campaign');
            setTrialCampaign(data);
        } catch (error) {
            console.error('Failed to load trial campaign status:', error);
        }
    };

    const handleToggleTrial = async () => {
        if (!trialCampaign) return;
        setIsTogglingTrial(true);
        setBanner(null);
        try {
            const nextState = !trialCampaign.active;
            const { data } = await api.post('/admin/trial-campaign/toggle', {
                enabled: nextState,
                days: 30
            });
            setTrialCampaign(data);
            setBanner({
                tone: nextState ? 'success' : 'info',
                message: nextState
                    ? 'Campanha de Trial ATIVADA com sucesso! Novos traders recebem 30 dias de Plano Premium grátis ao acessar o painel.'
                    : 'Campanha de Trial PAUSADA. Novos trials não serão concedidos automaticamente.',
            });
            fetchPlans();
        } catch (error) {
            console.error('Error toggling trial:', error);
            setBanner({ tone: 'danger', message: 'Falha ao alternar status do período de teste.' });
        } finally {
            setIsTogglingTrial(false);
        }
    };

    const handleCreateOrUpdatePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsCreating(true);
        setBanner(null);
        try {
            const planData = {
                tier: newPlan.tier.toUpperCase(),
                description: newPlan.description,
                features: newPlan.features.split(',').map((f: string) => f.trim()).filter((f: string) => f),
                weeklyPrice: newPlan.weeklyPrice ? parseFloat(newPlan.weeklyPrice) : null,
                biweeklyPrice: newPlan.biweeklyPrice ? parseFloat(newPlan.biweeklyPrice) : null,
                monthlyPrice: parseFloat(newPlan.monthlyPrice),
                quarterlyPrice: newPlan.quarterlyPrice ? parseFloat(newPlan.quarterlyPrice) : null,
                annualPrice: newPlan.annualPrice ? parseFloat(newPlan.annualPrice) : null,
                annualMonthlyPrice: newPlan.annualMonthlyPrice ? parseFloat(newPlan.annualMonthlyPrice) : null,
                compareAtPrice: newPlan.compareAtPrice ? parseFloat(newPlan.compareAtPrice) : null,
                promoDiscountPercent: Math.max(0, Math.min(90, parseSafeInt(newPlan.promoDiscountPercent, 0))),
                biweeklyDiscountPercent: Math.max(0, Math.min(2, parseSafeInt(newPlan.biweeklyDiscountPercent, 2))),
                monthlyDiscountPercent: Math.max(0, Math.min(90, parseSafeInt(newPlan.monthlyDiscountPercent, 19))),
                quarterlyDiscountPercent: Math.max(0, Math.min(90, parseSafeInt(newPlan.quarterlyDiscountPercent, 17))),
                annualDiscountPercent: Math.max(0, Math.min(90, parseSafeInt(newPlan.annualDiscountPercent, 31))),
                usdToMznRate: parseFloat(newPlan.usdToMznRate) || 74,
                monthlyPriceMzn: newPlan.monthlyPriceMzn ? parseFloat(newPlan.monthlyPriceMzn) : null,
                maxTradingAccounts: parseSafeInt(newPlan.maxTradingAccounts, 1),
                monthlyBacktestsLimit: Math.max(0, parseSafeInt(newPlan.monthlyBacktestsLimit, 0)),
                trialEnabled: parseSafeInt(newPlan.trialDays, 0) > 0,
                trialDays: Math.max(0, parseSafeInt(newPlan.trialDays, 0)),
                aiDailyCredits: Math.max(0, parseSafeInt(newPlan.aiDailyCredits, 0)),
                isActive: true
            };

            if (editingPlanId) {
                await api.patch(`/admin/plans/${editingPlanId}`, planData);
                setBanner({ tone: 'success', message: `Plano ${planData.tier} atualizado com sucesso.` });
            } else {
                await api.post('/admin/plans', planData);
                setBanner({ tone: 'success', message: `Plano ${planData.tier} criado com sucesso.` });
            }

            setIsModalOpen(false);
            setEditingPlanId(null);
            setNewPlan({ ...EMPTY_PLAN_FORM });
            fetchPlans();
        } catch (error: any) {
            console.error(error);
            setBanner({
                tone: 'danger',
                message: error.response?.data?.message || `Erro ao ${editingPlanId ? 'atualizar' : 'criar'} plano.`,
            });
        } finally {
            setIsCreating(false);
        }
    };

    const openEditModal = (plan: any) => {
        const defaultCredits =
            plan.tier === 'PREMIUM' ? 4000 : plan.tier === 'PRO' ? 1500 : 100;
        setEditingPlanId(plan.id);
        setNewPlan({
            tier: plan.tier,
            description: plan.description || '',
            features: plan.features?.join(', ') || '',
            weeklyPrice: plan.weeklyPrice?.toString() || '',
            biweeklyPrice: plan.biweeklyPrice?.toString() || '',
            monthlyPrice: plan.monthlyPrice?.toString() || '',
            quarterlyPrice: plan.quarterlyPrice?.toString() || '',
            annualPrice: plan.annualPrice?.toString() || '',
            annualMonthlyPrice: plan.annualMonthlyPrice?.toString() || '',
            compareAtPrice: plan.compareAtPrice?.toString() || '',
            promoDiscountPercent: (plan.promoDiscountPercent ?? 31).toString(),
            biweeklyDiscountPercent: (plan.biweeklyDiscountPercent ?? 2).toString(),
            monthlyDiscountPercent: (plan.monthlyDiscountPercent ?? 19).toString(),
            quarterlyDiscountPercent: (plan.quarterlyDiscountPercent ?? 17).toString(),
            annualDiscountPercent: (plan.annualDiscountPercent ?? 31).toString(),
            usdToMznRate: (plan.usdToMznRate ?? 74).toString(),
            monthlyPriceMzn: plan.monthlyPriceMzn?.toString() || '',
            maxTradingAccounts: (plan.maxTradingAccounts ?? (plan.tier === 'BASIC' ? 3 : -1)).toString(),
            monthlyBacktestsLimit: (plan.monthlyBacktestsLimit ?? (plan.tier === 'PREMIUM' ? 100 : plan.tier === 'PRO' ? 10 : 0)).toString(),
            trialDays: (plan.trialDays ?? 0).toString(),
            aiDailyCredits: (plan.aiDailyCredits ?? defaultCredits).toString()
        });
        setIsModalOpen(true);
    };

    if (isLoading) return <AdminLoadingState label="A carregar planos e câmbio..." />;

    const activePlansCount = plans.filter((p) => p.isActive !== false).length;

    return (
        <div className="space-y-6 pb-10">
            <AdminPageHeader
                breadcrumb={['Finance', 'Planos & Câmbio']}
                title="Planos & Câmbio"
                subtitle="Preços USD, moedas locais, política de trials e demanda."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                void fetchPlans();
                                void fetchConversionInsights();
                            }}
                            isLoading={isLoadingInsights}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                        <Button
                            variant="brand"
                            size="sm"
                            onClick={() => {
                                setEditingPlanId(null);
                                setNewPlan({ ...EMPTY_PLAN_FORM });
                                setIsModalOpen(true);
                            }}
                            icon={<Plus className="h-3.5 w-3.5" />}
                        >
                            Novo Plano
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

            {/* Single Clean 4-Card KPI Strip (Zero Duplication) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                <AdminStatCard
                    label="Planos Ativos"
                    value={`${activePlansCount} / ${plans.length}`}
                    delta={{ value: 'Checkout USD + Local', neutral: true }}
                    icon={<CreditCard className="h-5 w-5" />}
                    tone="accent"
                />
                <AdminStatCard
                    label="Trials Ativados (30d)"
                    value={conversionInsights?.funnel?.totalTrialsActivated ?? trialCampaign?.totalTrialsGranted ?? 0}
                    delta={{ value: 'Básico 30d · Pro 14d · Prem 7d', neutral: true }}
                    icon={<Gift className="h-5 w-5" />}
                    tone="info"
                />
                <AdminStatCard
                    label="Conversão Trial → Pago"
                    value={`${conversionInsights?.funnel?.trialToPaidRatePct ?? 0}%`}
                    delta={{
                        value: `${conversionInsights?.funnel?.totalTrialsConverted ?? 0} convertidos`,
                        positive: Number(conversionInsights?.funnel?.trialToPaidRatePct || 0) > 0,
                    }}
                    icon={<TrendingUp className="h-5 w-5" />}
                    tone="cyan"
                />
                <AdminStatCard
                    label="Renovação Recorrente"
                    value={`${conversionInsights?.funnel?.renewalRatePct ?? 0}%`}
                    delta={{
                        value: `${conversionInsights?.funnel?.expiringSoonTotal ?? 0} expiram ≤ 5d`,
                        neutral: true,
                    }}
                    icon={<Users className="h-5 w-5" />}
                    tone="warning"
                />
            </div>

            <AdminTabBar
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'plans', label: 'Planos & Preços', icon: <CreditCard className="h-3.5 w-3.5" /> },
                    { id: 'fx', label: 'Câmbio & Moedas', icon: <Globe className="h-3.5 w-3.5" /> },
                    { id: 'trials', label: 'Trials & Demanda', icon: <Sparkles className="h-3.5 w-3.5" /> },
                ]}
            />

            {activeTab === 'plans' && (
                <div className="space-y-6">
                    {/* Política de Trials (Compact Apex Card) */}
                    <div className="rounded-2xl border border-line/15 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <Gift className="h-4 w-4 text-amber-500 shrink-0" />
                                <h2 className="text-sm font-semibold text-fg">
                                    Política de Trials (1ª ativação por conta)
                                </h2>
                                <AdminBadge tone={trialCampaign?.active ? 'success' : 'neutral'} dot>
                                    {trialCampaign?.active ? 'Auto-Onboarding Ativo' : 'Manual no Checkout'}
                                </AdminBadge>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-surface-2/60 px-2.5 py-1">
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                    <span>Básico 30d · Pro 14d · Premium 7d</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-surface-2/60 px-2.5 py-1">
                                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                                    <span>Alertas últimos 5 dias</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-surface-2/60 px-2.5 py-1">
                                    <Users className="h-3.5 w-3.5 text-sky-500" />
                                    <span>Usados: <strong className="text-fg font-mono">{conversionInsights?.funnel?.trialUsedUsers ?? trialCampaign?.totalTrialsGranted ?? 0}</strong></span>
                                </span>
                            </div>
                        </div>

                        <Button
                            variant={trialCampaign?.active ? 'danger' : 'brand'}
                            size="sm"
                            onClick={handleToggleTrial}
                            isLoading={isTogglingTrial}
                            icon={trialCampaign?.active ? <Power size={14} /> : <Sparkles size={14} />}
                            className="shrink-0"
                        >
                            {trialCampaign?.active ? 'Pausar Auto-Trial' : 'Ativar Auto-Trial'}
                        </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {plans.map((plan) => (
                            <div
                                key={plan.id}
                                className="rounded-2xl border border-line/15 bg-surface p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="text-xl font-bold text-fg">{plan.tier}</h3>
                                            <p className="text-fg-subtle text-xs font-mono">...{plan.id.slice(-6)}</p>
                                        </div>
                                        {plan.isActive && (
                                            <span className="bg-emerald-500/10 text-emerald-600 p-1.5 rounded-full">
                                                <Check size={15} />
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-2.5 mb-6">
                                        <p className="text-xs text-fg-muted">{plan.description}</p>

                                        {plan.features && plan.features.length > 0 && (
                                            <ul className="text-xs text-fg/85 space-y-1.5 pb-1">
                                                {plan.features.map((f: string, i: number) => (
                                                    <li key={i} className="flex gap-2">
                                                        <Check size={13} className="text-emerald-600 shrink-0 mt-0.5" /> {f}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}

                                        {(() => {
                                            const weekly = calculatePlanCyclePricing(plan, 'WEEKLY');
                                            const biweekly = calculatePlanCyclePricing(plan, 'BIWEEKLY');
                                            const monthly = calculatePlanCyclePricing(plan, 'MONTHLY');
                                            const quarterly = calculatePlanCyclePricing(plan, 'QUARTERLY');
                                            const yearly = calculatePlanCyclePricing(plan, 'YEARLY');
                                            const fxRate = Number(plan.usdToMznRate || 74);
                                            return (
                                                <div className="space-y-2 pt-3 border-t border-line/12 text-xs">
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Semanal (7d)</span>
                                                        <span className="text-fg font-mono">
                                                            ${weekly.totalUsd.toFixed(2)} USD
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Bissemanal (14d)</span>
                                                        <span className="text-fg font-mono">
                                                            ${biweekly.totalUsd.toFixed(2)} USD (-{biweekly.discountPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Mensal (30d) ★</span>
                                                        <span className="text-emerald-600 font-mono font-semibold">
                                                            ${monthly.totalUsd.toFixed(2)} USD (-{monthly.discountPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Trimestral (3m)</span>
                                                        <span className="text-fg font-mono">
                                                            ${quarterly.effectiveMonthlyUsd.toFixed(2)}/m · ${quarterly.totalUsd.toFixed(2)} (-{quarterly.discountPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Anual (12m)</span>
                                                        <span className="text-emerald-600 font-mono font-semibold">
                                                            ${yearly.effectiveMonthlyUsd.toFixed(2)}/m · ${yearly.totalUsd.toFixed(2)} (-{yearly.discountPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-fg-muted">Câmbio DB (MZN)</span>
                                                        <span className="text-fg font-mono">
                                                            1 USD = {fxRate} MZN ({Math.round(monthly.totalUsd * fxRate)} MZN)
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        <div className="flex justify-between text-xs pt-2 border-t border-line/10">
                                            <span className="text-fg-muted">Dias de Teste</span>
                                            <span className="text-fg font-medium">{plan.trialDays} dias</span>
                                        </div>
                                        <div className="flex justify-between text-xs">
                                            <span className="text-fg-muted">Créditos IA / Dia</span>
                                            <span className="text-emerald-600 font-bold">
                                                {(
                                                    plan.aiDailyCredits ??
                                                    (plan.tier === 'PREMIUM'
                                                        ? 4000
                                                        : plan.tier === 'PRO'
                                                          ? 1500
                                                          : 100)
                                                ).toLocaleString('pt-BR')}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => openEditModal(plan)}
                                >
                                    <Edit className="w-3.5 h-3.5 mr-2" />
                                    Editar Plano
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === 'fx' && <ExchangeRatesPanel onRatesUpdated={fetchPlans} />}

            {activeTab === 'trials' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {conversionInsights ? (
                        <>
                            <AdminSectionCard
                                title="Performance por Plano"
                                subtitle="Taxa de conversão de trials nos últimos 30 dias"
                            >
                                <div className="space-y-2.5">
                                    {conversionInsights.trialBreakdown.map((row) => (
                                        <div
                                            key={row.tier}
                                            className="flex items-center justify-between rounded-xl border border-line/15 bg-surface-2/40 px-3.5 py-2.5 text-xs"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">
                                                    {row.tier}{' '}
                                                    <span className="text-[11px] font-normal text-fg-muted">
                                                        ({row.trialDays}d)
                                                    </span>
                                                </div>
                                                <div className="text-[11px] text-fg-subtle">
                                                    {row.activated} ativados · {row.convertedToPaid} pagos
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-emerald-600">
                                                {row.conversionRatePct}%
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </AdminSectionCard>

                            <AdminSectionCard
                                title="Alertas & Funil de Renovação"
                                subtitle={`CTR ${conversionInsights.modalBehavior.renewalCtrPct}% nos avisos 5d`}
                            >
                                <div className="grid grid-cols-2 gap-2.5 text-xs">
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Impressões 5d</div>
                                        <div className="font-bold text-fg text-lg tabular-nums mt-0.5">
                                            {conversionInsights.modalBehavior.renewalModalImpressions}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Cliques Modal</div>
                                        <div className="font-bold text-emerald-600 text-lg tabular-nums mt-0.5">
                                            {conversionInsights.modalBehavior.renewalModalClicks}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Card Dashboard</div>
                                        <div className="font-bold text-fg text-lg tabular-nums mt-0.5">
                                            {conversionInsights.modalBehavior.renewalBannerClicks}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Pill Header</div>
                                        <div className="font-bold text-fg text-lg tabular-nums mt-0.5">
                                            {conversionInsights.modalBehavior.headerExpiryClicks}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Checkouts</div>
                                        <div className="font-bold text-fg text-lg tabular-nums mt-0.5">
                                            {conversionInsights.funnel.checkoutStartEvents}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-surface-2/40 border border-line/15 p-3">
                                        <div className="text-fg-subtle text-[11px]">Compras</div>
                                        <div className="font-bold text-emerald-600 text-lg tabular-nums mt-0.5">
                                            {conversionInsights.funnel.purchaseEvents}
                                        </div>
                                    </div>
                                </div>
                            </AdminSectionCard>

                            <AdminSectionCard
                                title="Demanda por Recursos PRO"
                                subtitle="Cliques em cadeados de funcionalidades (30d)"
                            >
                                {conversionInsights.lockedFeatureDemand.length === 0 ? (
                                    <div className="py-8 text-center text-xs text-fg-muted">
                                        <Lock className="h-5 w-5 mx-auto mb-2 text-fg-subtle" />
                                        Ainda sem cliques registados em cadeados nos últimos 30 dias.
                                    </div>
                                ) : (
                                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                        {conversionInsights.lockedFeatureDemand.map((item) => (
                                            <div
                                                key={item.feature}
                                                className="flex items-center justify-between rounded-xl border border-line/15 bg-surface-2/40 px-3 py-2 text-xs"
                                            >
                                                <span
                                                    className="font-mono text-[11px] text-fg truncate max-w-[160px]"
                                                    title={item.feature}
                                                >
                                                    {item.feature}
                                                </span>
                                                <span className="text-[11px] font-semibold text-amber-600 tabular-nums shrink-0">
                                                    {item.clicks} cliques ({item.uniqueUsers} u.)
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </AdminSectionCard>
                        </>
                    ) : (
                        <div className="lg:col-span-3">
                            <AdminLoadingState label="A carregar telemetria de trials e renovação..." />
                        </div>
                    )}
                </div>
            )}

            <Modal
                isOpen={isModalOpen}
                onClose={() => {
                    setIsModalOpen(false);
                    setEditingPlanId(null);
                    setNewPlan({ ...EMPTY_PLAN_FORM });
                }}
                title={editingPlanId ? "Editar Plano" : "Novo Plano de Assinatura"}
            >
                <form onSubmit={handleCreateOrUpdatePlan} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-fg-muted mb-1">Nome do Plano (Tier)</label>
                        <input
                            type="text"
                            value={newPlan.tier}
                            onChange={(e) => setNewPlan({ ...newPlan, tier: e.target.value })}
                            className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                            placeholder="Ex: GOLD, VIP, ENTERPRISE"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-fg-muted mb-1">Descrição</label>
                        <input
                            type="text"
                            value={newPlan.description}
                            onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })}
                            className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                            placeholder="Descrição curta (ex: Para iniciantes)"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-fg-muted mb-1">Funcionalidades (separadas por vírgula)</label>
                        <textarea
                            value={newPlan.features}
                            onChange={(e) => setNewPlan({ ...newPlan, features: e.target.value })}
                            className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors h-20"
                            placeholder="Ex: Acesso VIP, Sinais Diários, Suporte 24h"
                        />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">7 dias (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.weeklyPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, weeklyPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="4.99 / 7.99 / 12.99"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">14 dias (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.biweeklyPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, biweeklyPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="7.99 / 12.99 / 19.99"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Mensal 30d (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.monthlyPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, monthlyPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="11.99 / 19.99 / 29.99"
                                required
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Trimestral Total 3m (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.quarterlyPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, quarterlyPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="29.99 / 53.99 / 74.99"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Anual Total 12m (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.annualPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, annualPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="99.99 / 199.99 / 259.99"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Preço Antigo (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.compareAtPrice}
                                onChange={(e) => setNewPlan({ ...newPlan, compareAtPrice: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="Ex: 10 / 29 / 49.99"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Desconto Badge (%)</label>
                            <input
                                type="number"
                                value={newPlan.promoDiscountPercent}
                                onChange={(e) => setNewPlan({ ...newPlan, promoDiscountPercent: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="35 / 51 / 59"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Câmbio DB (MZN por $1)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={newPlan.usdToMznRate}
                                onChange={(e) => setNewPlan({ ...newPlan, usdToMznRate: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="74"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Desc. 14d (máx 2%)</label>
                            <input
                                type="number"
                                min={0}
                                max={2}
                                value={newPlan.biweeklyDiscountPercent}
                                onChange={(e) => setNewPlan({ ...newPlan, biweeklyDiscountPercent: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Desc. Mensal (%)</label>
                            <input
                                type="number"
                                min={0}
                                max={90}
                                value={newPlan.monthlyDiscountPercent}
                                onChange={(e) => setNewPlan({ ...newPlan, monthlyDiscountPercent: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Trimestre (%)</label>
                            <input
                                type="number"
                                value={newPlan.quarterlyDiscountPercent}
                                onChange={(e) => setNewPlan({ ...newPlan, quarterlyDiscountPercent: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-fg-muted mb-1">Anual (%)</label>
                            <input
                                type="number"
                                value={newPlan.annualDiscountPercent}
                                onChange={(e) => setNewPlan({ ...newPlan, annualDiscountPercent: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Contas Trading</label>
                            <input
                                type="number"
                                value={newPlan.maxTradingAccounts}
                                onChange={(e) => setNewPlan({ ...newPlan, maxTradingAccounts: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="1 ou -1 (ilimitado)"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Backtests / mês</label>
                            <input
                                type="number"
                                min={0}
                                value={newPlan.monthlyBacktestsLimit}
                                onChange={(e) => setNewPlan({ ...newPlan, monthlyBacktestsLimit: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="0 / 10 / 100"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1">Dias de Teste</label>
                            <input
                                type="number"
                                value={newPlan.trialDays}
                                onChange={(e) => setNewPlan({ ...newPlan, trialDays: e.target.value })}
                                className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                                placeholder="0"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-fg-muted mb-1">
                            Créditos AI Mensais
                        </label>
                        <input
                            type="number"
                            min={0}
                            value={newPlan.aiDailyCredits}
                            onChange={(e) => setNewPlan({ ...newPlan, aiDailyCredits: e.target.value })}
                            className="w-full bg-canvas border border-line rounded-lg px-4 py-2.5 text-fg focus:outline-none focus:border-indigo-500 transition-colors"
                            placeholder="Ex: 100 (BASIC), 1500 (PRO), 4000 (PREMIUM)"
                            required
                        />
                    </div>

                    <Button
                        variant="primary"
                        type="submit"
                        isLoading={isCreating}
                        className="w-full mt-4"
                    >
                        {editingPlanId ? "Salvar Alterações" : "Criar Plano"}
                    </Button>
                </form>
            </Modal>
        </div>
    );
};
