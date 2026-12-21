export type WorkspacePlanTier = 'BASIC' | 'PRO' | 'PREMIUM';
export type WorkspaceBillingCycle = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export const WORKSPACE_BILLING_CYCLES: WorkspaceBillingCycle[] = [
    'WEEKLY',
    'BIWEEKLY',
    'MONTHLY',
    'QUARTERLY',
    'YEARLY',
];

export interface WorkspacePlanConfig {
    id: string;
    tier: WorkspacePlanTier | string;
    weeklyPrice?: number | null;
    biweeklyPrice?: number | null;
    monthlyPrice: number;
    quarterlyPrice?: number | null;
    annualPrice?: number | null;
    annualMonthlyPrice?: number | null;
    compareAtPrice?: number | null;
    promoDiscountPercent?: number;
    biweeklyDiscountPercent?: number;
    monthlyDiscountPercent: number;
    quarterlyDiscountPercent: number;
    annualDiscountPercent: number;
    biennialDiscountPercent?: number;
    maxTradingAccounts?: number;
    monthlyBacktestsLimit?: number;
    trialEnabled: boolean;
    trialDays: number;
    aiDailyCredits: number;
    description?: string;
    features?: string[];
}

export interface CyclePricingBreakdown {
    cycle: WorkspaceBillingCycle;
    days: number;
    months: number;
    baseMonthlyUsd: number;
    effectiveMonthlyUsd: number;
    subtotalUsd: number;
    totalUsd: number;
    discountUsd: number;
    discountPercent: number;
}

export function normalizeWorkspaceTierClient(rawTier?: string | null): WorkspacePlanTier | null {
    const clean = String(rawTier || '').trim().toUpperCase();
    if (clean === 'BASIC' || clean === 'BASICO') return 'BASIC';
    if (clean === 'PRO') return 'PRO';
    if (clean === 'PREMIUM') return 'PREMIUM';
    return null;
}

export function normalizeBillingCycle(
    rawCycle?: string | null,
    fallback: WorkspaceBillingCycle = 'MONTHLY',
): WorkspaceBillingCycle {
    const clean = String(rawCycle || '').trim().toUpperCase();
    if (
        clean === 'WEEKLY' ||
        clean === 'BIWEEKLY' ||
        clean === 'MONTHLY' ||
        clean === 'QUARTERLY' ||
        clean === 'YEARLY'
    ) {
        return clean;
    }
    if (clean === 'ANNUAL') return 'YEARLY';
    if (clean === '7D' || clean === 'SEMANAL') return 'WEEKLY';
    if (clean === '14D' || clean === 'BISEMANAL' || clean === 'BISSEMANAL') return 'BIWEEKLY';
    return fallback;
}

export function getCycleDays(cycle: WorkspaceBillingCycle | string): number {
    const normalized = normalizeBillingCycle(cycle);
    if (normalized === 'WEEKLY') return 7;
    if (normalized === 'BIWEEKLY') return 14;
    if (normalized === 'QUARTERLY') return 90;
    if (normalized === 'YEARLY') return 365;
    return 30;
}

export function getCycleMonths(cycle: WorkspaceBillingCycle | string): number {
    const normalized = normalizeBillingCycle(cycle);
    if (normalized === 'WEEKLY') return 7 / 30;
    if (normalized === 'BIWEEKLY') return 14 / 30;
    if (normalized === 'YEARLY') return 12;
    if (normalized === 'QUARTERLY') return 3;
    return 1;
}

export function getCycleUnitLabel(
    cycle: WorkspaceBillingCycle | string,
    isEn: boolean,
): string {
    const normalized = normalizeBillingCycle(cycle);
    if (isEn) {
        if (normalized === 'WEEKLY') return '/ 7 days';
        if (normalized === 'BIWEEKLY') return '/ 14 days';
        if (normalized === 'QUARTERLY') return '/ 3 mo';
        if (normalized === 'YEARLY') return '/ yr';
        return '/ mo';
    }
    if (normalized === 'WEEKLY') return '/ 7 dias';
    if (normalized === 'BIWEEKLY') return '/ 14 dias';
    if (normalized === 'QUARTERLY') return '/ 3 meses';
    if (normalized === 'YEARLY') return '/ ano';
    return '/ mês';
}

export function getCycleDisplayLabel(
    cycle: WorkspaceBillingCycle | string,
    isEn: boolean,
    compact = false,
): string {
    const normalized = normalizeBillingCycle(cycle);
    if (compact) {
        if (isEn) {
            if (normalized === 'WEEKLY') return '7 days';
            if (normalized === 'BIWEEKLY') return '14 days';
            if (normalized === 'YEARLY') return 'Annual';
            if (normalized === 'QUARTERLY') return 'Quarterly';
            return 'Monthly';
        }
        if (normalized === 'WEEKLY') return '7 dias';
        if (normalized === 'BIWEEKLY') return '14 dias';
        if (normalized === 'YEARLY') return 'Anual';
        if (normalized === 'QUARTERLY') return 'Trimestral';
        return 'Mensal';
    }
    if (isEn) {
        if (normalized === 'WEEKLY') return 'Weekly Access (7 days)';
        if (normalized === 'BIWEEKLY') return 'Biweekly Access (14 days)';
        if (normalized === 'YEARLY') return 'Annual Billing (12m)';
        if (normalized === 'QUARTERLY') return 'Quarterly Billing (3m)';
        return 'Monthly Billing (30 days)';
    }
    if (normalized === 'WEEKLY') return 'Acesso Semanal (7 dias)';
    if (normalized === 'BIWEEKLY') return 'Acesso Bissemanal (14 dias)';
    if (normalized === 'YEARLY') return 'Cobrança Anual (12 meses)';
    if (normalized === 'QUARTERLY') return 'Cobrança Trimestral (3 meses)';
    return 'Cobrança Mensal (30 dias)';
}

export function getDefaultCreditsForTier(tier: string): number {
    const normalized = normalizeWorkspaceTierClient(tier);
    if (normalized === 'PREMIUM') return 4000;
    if (normalized === 'PRO') return 1500;
    return 100;
}

export function getPlanSubtitleForTier(tier: string, isEn: boolean): string {
    const normalized = normalizeWorkspaceTierClient(tier) ?? 'BASIC';
    if (isEn) {
        if (normalized === 'BASIC') return 'For traders building consistency';
        if (normalized === 'PRO') return 'For active, disciplined traders';
        return 'Maximum performance with AI & backtesting';
    }
    if (normalized === 'BASIC') return 'Para quem está começando no trading';
    if (normalized === 'PRO') return 'Para traders ativos e consistentes';
    return 'Performance máxima com IA e backteste';
}

export function getDefaultFeaturesForTier(
    tier: string,
    credits: number,
    isEn: boolean,
): string[] {
    const resolvedCredits =
        Number.isFinite(credits) && credits > 0 ? credits : getDefaultCreditsForTier(tier);
    const formattedCredits = resolvedCredits.toLocaleString(isEn ? 'en-US' : 'pt-BR');
    const normalized = normalizeWorkspaceTierClient(tier) ?? 'BASIC';

    if (isEn) {
        if (normalized === 'BASIC') {
            return [
                '3 Active Trading Accounts',
                `${formattedCredits} AI Credits / month`,
                'Backtest (1 replay)',
                'Torex AI',
                'Automated Journal',
                'Community',
                'Complete operational reports',
            ];
        }
        if (normalized === 'PRO') {
            return [
                'Unlimited Trading Accounts',
                `${formattedCredits} AI Credits / month`,
                'AI Coach',
                '10 Backtesting Sessions / month',
                'Unlimited Strategy Testing',
                'Trade Replay',
                'Mentor Mode',
                'Monthly reports',
                'Offline Mode',
            ];
        }
        return [
            'Everything in Pro',
            `${formattedCredits} AI Credits / month`,
            'AI Coach',
            '100 Backtesting Sessions / month',
            'Mentor Mode with unlimited invites',
            'Weekly reports',
            'Priority Support',
            'Full Offline Mode',
        ];
    }

    if (normalized === 'BASIC') {
        return [
            '3 Contas de Trading ativas',
            `${formattedCredits} Créditos IA / mês`,
            'Backtest (1 replay)',
            'Torex AI',
            'Diário Automatizado',
            'Comunidade',
            'Relatórios operacionais completos',
        ];
    }
    if (normalized === 'PRO') {
        return [
            'Contas de Trading ilimitadas',
            `${formattedCredits} Créditos IA / mês`,
            'AI Coach',
            '10 Sessões de Backteste / mês',
            'Teste de Estratégias ilimitado',
            'Replay de Mercado',
            'Modo Mentor',
            'Relatórios mensais',
            'Modo Offline',
        ];
    }
    return [
        'Tudo do Plano Pro',
        `${formattedCredits} Créditos IA / mês`,
        'AI Coach',
        '100 Sessões de Backteste / mês',
        'Modo Mentor com convites ilimitados',
        'Relatórios semanais',
        'Suporte Prioritário',
        'Modo Offline completo',
    ];
}

export const FALLBACK_WORKSPACE_PLANS: WorkspacePlanConfig[] = [
    {
        id: 'fallback-basic',
        tier: 'BASIC',
        weeklyPrice: 4.99,
        biweeklyPrice: 7.99,
        monthlyPrice: 11.99,
        quarterlyPrice: 29.99,
        annualPrice: 99.99,
        annualMonthlyPrice: 8.33,
        compareAtPrice: 14.8,
        promoDiscountPercent: 31,
        biweeklyDiscountPercent: 2,
        monthlyDiscountPercent: 19,
        quarterlyDiscountPercent: 17,
        annualDiscountPercent: 31,
        biennialDiscountPercent: 31,
        maxTradingAccounts: 3,
        monthlyBacktestsLimit: 1,
        trialEnabled: true,
        trialDays: 30,
        aiDailyCredits: 100,
    },
    {
        id: 'fallback-pro',
        tier: 'PRO',
        weeklyPrice: 7.99,
        biweeklyPrice: 12.99,
        monthlyPrice: 19.99,
        quarterlyPrice: 53.99,
        annualPrice: 199.99,
        annualMonthlyPrice: 16.67,
        compareAtPrice: 24.68,
        promoDiscountPercent: 19,
        biweeklyDiscountPercent: 2,
        monthlyDiscountPercent: 19,
        quarterlyDiscountPercent: 10,
        annualDiscountPercent: 17,
        biennialDiscountPercent: 17,
        maxTradingAccounts: -1,
        monthlyBacktestsLimit: 10,
        trialEnabled: true,
        trialDays: 14,
        aiDailyCredits: 1500,
    },
    {
        id: 'fallback-premium',
        tier: 'PREMIUM',
        weeklyPrice: 12.99,
        biweeklyPrice: 19.99,
        monthlyPrice: 29.99,
        quarterlyPrice: 74.99,
        annualPrice: 259.99,
        annualMonthlyPrice: 21.67,
        compareAtPrice: 37.02,
        promoDiscountPercent: 28,
        biweeklyDiscountPercent: 2,
        monthlyDiscountPercent: 19,
        quarterlyDiscountPercent: 17,
        annualDiscountPercent: 28,
        biennialDiscountPercent: 28,
        maxTradingAccounts: -1,
        monthlyBacktestsLimit: 100,
        trialEnabled: true,
        trialDays: 7,
        aiDailyCredits: 4000,
    },
];

const FALLBACK_BY_TIER: Record<WorkspacePlanTier, WorkspacePlanConfig> = {
    BASIC: FALLBACK_WORKSPACE_PLANS[0],
    PRO: FALLBACK_WORKSPACE_PLANS[1],
    PREMIUM: FALLBACK_WORKSPACE_PLANS[2],
};

const CANONICAL_ORDER: WorkspacePlanTier[] = ['BASIC', 'PRO', 'PREMIUM'];

/**
 * Resolves the configured anchor discount percentage for a plan & billing cycle.
 * NOTE: stated plan prices are ALREADY the final discounted payable prices.
 */
export function getCycleDiscountPercent(
    plan: Partial<WorkspacePlanConfig> | null | undefined,
    rawCycle: WorkspaceBillingCycle | string,
): number {
    const cycle = normalizeBillingCycle(rawCycle);
    const tier = normalizeWorkspaceTierClient(plan?.tier) ?? 'BASIC';
    const fallback = FALLBACK_BY_TIER[tier];

    const pickNumeric = (val: unknown, fb: number): number => {
        if (val === null || val === undefined || val === '') return fb;
        const parsed = Number(val);
        return Number.isFinite(parsed) ? Math.max(0, Math.min(90, parsed)) : fb;
    };

    if (cycle === 'WEEKLY') return 0;
    if (cycle === 'BIWEEKLY') {
        return Math.min(2, pickNumeric(plan?.biweeklyDiscountPercent, fallback.biweeklyDiscountPercent ?? 2));
    }
    if (cycle === 'MONTHLY') {
        return pickNumeric(plan?.monthlyDiscountPercent, fallback.monthlyDiscountPercent);
    }
    if (cycle === 'QUARTERLY') {
        return pickNumeric(plan?.quarterlyDiscountPercent, fallback.quarterlyDiscountPercent);
    }
    return pickNumeric(plan?.annualDiscountPercent, fallback.annualDiscountPercent);
}

/**
 * Single source of truth mirroring backend `SubscriptionService.getAmountUsd`.
 * All listed cycle prices are FINAL payable totals; discountPercent & subtotalUsd
 * represent the strikethrough price-reduction anchor without double-discounting.
 */
export function calculatePlanCyclePricing(
    plan: Partial<WorkspacePlanConfig> | null | undefined,
    rawCycle: WorkspaceBillingCycle | string,
): CyclePricingBreakdown {
    const cycle = normalizeBillingCycle(rawCycle);
    const days = getCycleDays(cycle);
    const months = getCycleMonths(cycle);
    const tier = normalizeWorkspaceTierClient(plan?.tier) ?? 'BASIC';
    const fallback = FALLBACK_BY_TIER[tier];

    const round2 = (v: number) => Number(v.toFixed(2));

    const rawMonthly = Number(plan?.monthlyPrice);
    const monthlyPrice = round2(
        Number.isFinite(rawMonthly) && rawMonthly > 0 ? rawMonthly : fallback.monthlyPrice,
    );

    if (cycle === 'WEEKLY') {
        const rawWeekly = Number(plan?.weeklyPrice);
        const totalUsd = round2(
            Number.isFinite(rawWeekly) && rawWeekly > 0
                ? rawWeekly
                : (fallback.weeklyPrice ?? monthlyPrice * 0.42),
        );
        return {
            cycle,
            days,
            months,
            baseMonthlyUsd: monthlyPrice,
            effectiveMonthlyUsd: totalUsd,
            subtotalUsd: totalUsd,
            totalUsd,
            discountUsd: 0,
            discountPercent: 0,
        };
    }

    if (cycle === 'BIWEEKLY') {
        const rawBiweekly = Number(plan?.biweeklyPrice);
        const totalUsd = round2(
            Number.isFinite(rawBiweekly) && rawBiweekly > 0
                ? rawBiweekly
                : (fallback.biweeklyPrice ?? monthlyPrice * 0.67),
        );
        const discountPercent = Math.min(2, getCycleDiscountPercent(plan, 'BIWEEKLY'));
        const subtotalUsd =
            discountPercent > 0 ? round2(totalUsd / (1 - discountPercent / 100)) : totalUsd;
        const discountUsd = Math.max(0, round2(subtotalUsd - totalUsd));
        return {
            cycle,
            days,
            months,
            baseMonthlyUsd: monthlyPrice,
            effectiveMonthlyUsd: totalUsd,
            subtotalUsd,
            totalUsd,
            discountUsd,
            discountPercent,
        };
    }

    if (cycle === 'MONTHLY') {
        const totalUsd = monthlyPrice;
        const discountPercent = getCycleDiscountPercent(plan, 'MONTHLY');
        const subtotalUsd =
            discountPercent > 0 ? round2(totalUsd / (1 - discountPercent / 100)) : totalUsd;
        const discountUsd = Math.max(0, round2(subtotalUsd - totalUsd));
        return {
            cycle,
            days,
            months,
            baseMonthlyUsd: monthlyPrice,
            effectiveMonthlyUsd: totalUsd,
            subtotalUsd,
            totalUsd,
            discountUsd,
            discountPercent,
        };
    }

    if (cycle === 'QUARTERLY') {
        const rawQuarterly = Number(plan?.quarterlyPrice);
        const totalUsd = round2(
            Number.isFinite(rawQuarterly) && rawQuarterly > 0
                ? rawQuarterly
                : (fallback.quarterlyPrice ?? monthlyPrice * 3 * (1 - getCycleDiscountPercent(plan, 'QUARTERLY') / 100)),
        );
        const subtotalUsd = round2(Math.ceil(monthlyPrice) * 3);
        const discountUsd = Math.max(0, round2(subtotalUsd - totalUsd));
        const discountPercent =
            subtotalUsd > totalUsd
                ? Math.round(((subtotalUsd - totalUsd) / subtotalUsd) * 100)
                : 0;
        const effectiveMonthlyUsd = round2(totalUsd / 3);
        return {
            cycle,
            days,
            months,
            baseMonthlyUsd: monthlyPrice,
            effectiveMonthlyUsd,
            subtotalUsd,
            totalUsd,
            discountUsd,
            discountPercent,
        };
    }

    // YEARLY (12 months) — anchor is ceil(monthlyPrice) * 12 ($144, $240, $360)
    const rawAnnual = Number(plan?.annualPrice);
    const totalUsd = round2(
        Number.isFinite(rawAnnual) && rawAnnual > 0
            ? rawAnnual
            : (fallback.annualPrice ?? monthlyPrice * 12 * (1 - getCycleDiscountPercent(plan, 'YEARLY') / 100)),
    );
    const subtotalUsd = round2(Math.ceil(monthlyPrice) * 12);
    const discountUsd = Math.max(0, round2(subtotalUsd - totalUsd));
    const discountPercent =
        subtotalUsd > totalUsd
            ? Math.round(((subtotalUsd - totalUsd) / subtotalUsd) * 100)
            : 0;
    const effectiveMonthlyUsd = round2(totalUsd / 12);

    return {
        cycle,
        days,
        months,
        baseMonthlyUsd: monthlyPrice,
        effectiveMonthlyUsd,
        subtotalUsd,
        totalUsd,
        discountUsd,
        discountPercent,
    };
}

export function getMaxDiscountForCycle(
    plans: WorkspacePlanConfig[],
    cycle: WorkspaceBillingCycle,
): { max: number; uniform: boolean } {
    const list = plans.length > 0 ? plans : FALLBACK_WORKSPACE_PLANS;
    const values = list.map((p) => calculatePlanCyclePricing(p, cycle).discountPercent);
    const max = values.length > 0 ? Math.max(...values) : 0;
    const min = values.length > 0 ? Math.min(...values) : 0;
    return { max, uniform: max === min };
}

function buildNormalizedTierPlan(
    tier: WorkspacePlanTier,
    source: any,
    isEn: boolean,
): WorkspacePlanConfig {
    const fallback = FALLBACK_BY_TIER[tier];
    const rawCredits =
        source.aiDailyCredits !== null && source.aiDailyCredits !== undefined
            ? Number(source.aiDailyCredits)
            : fallback.aiDailyCredits;
    const aiCredits =
        tier === 'BASIC' && (!Number.isFinite(rawCredits) || rawCredits <= 0)
            ? 100
            : rawCredits;

    const hasExplicitMultiCycle =
        source.weeklyPrice !== null &&
        source.weeklyPrice !== undefined &&
        Number(source.weeklyPrice) > 0 &&
        source.biweeklyPrice !== null &&
        source.biweeklyPrice !== undefined &&
        Number(source.biweeklyPrice) > 0 &&
        source.quarterlyPrice !== null &&
        source.quarterlyPrice !== undefined &&
        Number(source.quarterlyPrice) > 0 &&
        source.annualPrice !== null &&
        source.annualPrice !== undefined &&
        Number(source.annualPrice) > 0;

    const weeklyPrice = hasExplicitMultiCycle ? Number(source.weeklyPrice) : fallback.weeklyPrice;
    const biweeklyPrice = hasExplicitMultiCycle
        ? Number(source.biweeklyPrice)
        : fallback.biweeklyPrice;
    const monthlyPrice = hasExplicitMultiCycle
        ? Number(source.monthlyPrice || fallback.monthlyPrice)
        : fallback.monthlyPrice;
    const quarterlyPrice = hasExplicitMultiCycle
        ? Number(source.quarterlyPrice)
        : fallback.quarterlyPrice;
    const annualPrice = hasExplicitMultiCycle ? Number(source.annualPrice) : fallback.annualPrice;

    const maxAccounts =
        tier === 'BASIC'
            ? Math.max(3, Number(source.maxTradingAccounts ?? 3))
            : Number(source.maxTradingAccounts ?? fallback.maxTradingAccounts ?? -1);

    const biweeklyDiscountPercent = hasExplicitMultiCycle
        ? Math.min(2, Number(source.biweeklyDiscountPercent ?? fallback.biweeklyDiscountPercent ?? 2))
        : (fallback.biweeklyDiscountPercent ?? 2);
    const monthlyDiscountPercent = hasExplicitMultiCycle
        ? Number(source.monthlyDiscountPercent ?? fallback.monthlyDiscountPercent)
        : fallback.monthlyDiscountPercent;
    const quarterlyDiscountPercent = hasExplicitMultiCycle
        ? Number(source.quarterlyDiscountPercent ?? fallback.quarterlyDiscountPercent)
        : fallback.quarterlyDiscountPercent;
    const annualDiscountPercent = hasExplicitMultiCycle
        ? Number(source.annualDiscountPercent ?? fallback.annualDiscountPercent)
        : fallback.annualDiscountPercent;

    return {
        id: String(source.id || fallback.id),
        tier,
        weeklyPrice,
        biweeklyPrice,
        monthlyPrice,
        quarterlyPrice,
        annualPrice,
        annualMonthlyPrice: Number(((annualPrice ?? fallback.annualPrice ?? 0) / 12).toFixed(2)),
        compareAtPrice: hasExplicitMultiCycle
            ? source.compareAtPrice !== null && source.compareAtPrice !== undefined
                ? Number(source.compareAtPrice)
                : fallback.compareAtPrice
            : fallback.compareAtPrice,
        promoDiscountPercent: Number(
            hasExplicitMultiCycle
                ? (source.promoDiscountPercent ?? fallback.promoDiscountPercent ?? 0)
                : (fallback.promoDiscountPercent ?? 0),
        ),
        biweeklyDiscountPercent,
        monthlyDiscountPercent,
        quarterlyDiscountPercent,
        annualDiscountPercent,
        biennialDiscountPercent: annualDiscountPercent,
        maxTradingAccounts: maxAccounts,
        monthlyBacktestsLimit: Number(
            source.monthlyBacktestsLimit ?? fallback.monthlyBacktestsLimit ?? 0,
        ),
        trialEnabled: Boolean(source.trialEnabled),
        trialDays: Number(source.trialDays || 0),
        aiDailyCredits: aiCredits,
        description: getPlanSubtitleForTier(tier, isEn),
        features: getDefaultFeaturesForTier(tier, aiCredits, isEn),
    };
}

/**
 * Normalizes a SINGLE selected plan without collapsing PRO or PREMIUM into BASIC.
 */
export function normalizeSingleWorkspacePlan(
    rawPlan: any,
    isEn: boolean,
): WorkspacePlanConfig | null {
    if (!rawPlan) return null;
    const tier = normalizeWorkspaceTierClient(rawPlan?.tier);
    if (!tier) return rawPlan as WorkspacePlanConfig;
    return buildNormalizedTierPlan(tier, rawPlan, isEn);
}

/**
 * Deduplicates legacy tiers so only one BASIC, PRO, and PREMIUM plan exist,
 * with locale-strict descriptions and feature labels.
 */
export function normalizeWorkspacePlansCatalog(
    rawPlans: any[] | null | undefined,
    isEn: boolean,
): WorkspacePlanConfig[] {
    const grouped = new Map<WorkspacePlanTier, any[]>();
    for (const plan of rawPlans || []) {
        const tier = normalizeWorkspaceTierClient(plan?.tier);
        if (!tier) continue;
        const list = grouped.get(tier) || [];
        list.push(plan);
        grouped.set(tier, list);
    }

    const result: WorkspacePlanConfig[] = [];
    for (const tier of CANONICAL_ORDER) {
        const candidates = grouped.get(tier) || [];
        const fallback = FALLBACK_BY_TIER[tier];

        let chosen: any = null;
        if (candidates.length > 0) {
            const ranked = [...candidates].sort((a, b) => {
                const aExact = String(a?.tier || '').trim().toUpperCase() === tier ? 0 : 1;
                const bExact = String(b?.tier || '').trim().toUpperCase() === tier ? 0 : 1;
                if (aExact !== bExact) return aExact - bExact;

                const aPriceMatch =
                    Math.abs(Number(a?.monthlyPrice || 0) - fallback.monthlyPrice) < 0.05 ? 0 : 1;
                const bPriceMatch =
                    Math.abs(Number(b?.monthlyPrice || 0) - fallback.monthlyPrice) < 0.05 ? 0 : 1;
                if (aPriceMatch !== bPriceMatch) return aPriceMatch - bPriceMatch;

                return Number(a?.monthlyPrice || 0) - Number(b?.monthlyPrice || 0);
            });
            chosen = ranked[0];
        }

        result.push(buildNormalizedTierPlan(tier, chosen || fallback, isEn));
    }

    return result;
}
