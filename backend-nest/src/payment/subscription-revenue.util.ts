import { Subscription } from './subscription.entity';

export type SubscriptionRevenueLike = Omit<Partial<Subscription>, 'planConfig'> & {
    planConfig?: any;
};

export type SubscriptionBillingCategory = 'PAID' | 'FREE_TIER' | 'TRIAL' | 'REFUND';

const TRIAL_PAYMENT_METHODS = new Set(['trial', 'free_trial']);
const FREE_TIER_MANUAL_METHODS = new Set([
    'admin_manual',
    'manual',
    'manual_approval',
    'free_tier',
    'free',
    'complimentary',
    'cortesia',
    'comp',
    'referral_credits',
    'bonus',
]);
const FREE_TIER_REF_PREFIXES = [
    'admin_',
    'admin_rec_',
    'crm_paid_',
    'free_',
    'comp_',
    'manual_',
    'bonus_',
    'ref_',
];

/**
 * Returns true if the subscription represents a free trial campaign grant
 * (never real cash revenue or paid MRR).
 */
export function isTrialSubscription(
    sub: SubscriptionRevenueLike | null | undefined,
): boolean {
    if (!sub) return false;
    const method = String(sub.paymentMethod || '')
        .trim()
        .toLowerCase();
    const ref = String(sub.paymentReference || '')
        .trim()
        .toLowerCase();

    if (TRIAL_PAYMENT_METHODS.has(method) || method.includes('trial')) {
        return true;
    }
    if (
        ref.startsWith('trial') ||
        ref.includes('trial_') ||
        ref.includes('trial-') ||
        ref.includes('trial_campaign') ||
        ref.includes('free_trial')
    ) {
        return true;
    }
    return false;
}

/**
 * Returns true when a subscription is a non-trial Free Tier / manual admin grant /
 * manual approval / referral credit redemption ($0.00 recognized financial revenue).
 */
export function isManualOrFreeTierSubscription(
    sub: SubscriptionRevenueLike | null | undefined,
): boolean {
    if (!sub || isTrialSubscription(sub)) return false;

    const method = String(sub.paymentMethod || '')
        .trim()
        .toLowerCase();
    const ref = String(sub.paymentReference || '')
        .trim()
        .toLowerCase();
    const gateway = String(sub.paymentGateway || '')
        .trim()
        .toLowerCase();
    const meta = (sub.gatewayMetadata as Record<string, any> | null | undefined) || null;

    if (!method && !ref && !gateway && !meta) {
        return false;
    }

    if (method && FREE_TIER_MANUAL_METHODS.has(method)) {
        return true;
    }
    if (ref && FREE_TIER_REF_PREFIXES.some((prefix) => ref.startsWith(prefix))) {
        return true;
    }
    if (meta) {
        if (
            meta.manualGrant === true ||
            meta.manualApproval === true ||
            meta.reconciledManually === true ||
            String(meta.billingCategory || '')
                .trim()
                .toUpperCase() === 'FREE_TIER'
        ) {
            return true;
        }
    }
    if (gateway === 'internal' || gateway === 'manual') {
        return true;
    }

    return false;
}

/**
 * Classifies a subscription into an authoritative billing category.
 */
export function getSubscriptionBillingCategory(
    sub: SubscriptionRevenueLike | null | undefined,
): SubscriptionBillingCategory {
    if ((sub?.gatewayMetadata as any)?.refund?.refunded === true) {
        return 'REFUND';
    }
    if (isTrialSubscription(sub)) {
        return 'TRIAL';
    }
    if (isManualOrFreeTierSubscription(sub)) {
        return 'FREE_TIER';
    }
    if (sub?.amountUsd !== null && sub?.amountUsd !== undefined) {
        const numeric = Number(sub.amountUsd);
        if (Number.isFinite(numeric) && numeric <= 0) {
            return 'FREE_TIER';
        }
    }
    return 'PAID';
}

/**
 * Returns true when a subscription must contribute $0.00 to financial revenue / MRR:
 * - Refunded subscriptions
 * - Any trial subscription
 * - Manual admin grants / manual approvals / Free Tier / referral credits
 * - Explicit $0 amount subscriptions
 */
export function isNonPaidRevenueSubscription(
    sub: SubscriptionRevenueLike | null | undefined,
): boolean {
    if (!sub) return true;
    if ((sub.gatewayMetadata as any)?.refund?.refunded === true) return true;
    if (isTrialSubscription(sub)) return true;
    if (isManualOrFreeTierSubscription(sub)) return true;

    if (sub.amountUsd !== null && sub.amountUsd !== undefined) {
        const numeric = Number(sub.amountUsd);
        if (Number.isFinite(numeric) && numeric <= 0) {
            return true;
        }
    }

    return false;
}

/**
 * Resolves the authoritative gateway for a subscription without ever overwriting
 * an explicit stored gateway or misattributing historical DebitoPay transactions to ePay/Stripe.
 */
export function resolveAuthoritativeGateway(
    sub: SubscriptionRevenueLike | null | undefined,
    inferredMethod?: string | null,
): string {
    const explicit = String(sub?.paymentGateway || '')
        .trim()
        .toLowerCase();
    if (explicit) {
        return explicit;
    }

    const meta = (sub?.gatewayMetadata as Record<string, any> | null | undefined) || null;
    if (meta) {
        const metaGateway = String(meta.originalGateway || meta.gateway || '')
            .trim()
            .toLowerCase();
        if (metaGateway) {
            return metaGateway;
        }
        if (meta.paysuiteCheckoutId || meta.channel === 'paysuite_playwright') {
            return 'paysuite';
        }
        if (meta.epayTransactionId || meta.epayChannel) {
            return 'epay';
        }
    }

    const extId = String(sub?.externalTransactionId || '').trim();
    if (
        extId.startsWith('cs_') ||
        extId.startsWith('pi_') ||
        extId.startsWith('seti_') ||
        extId.startsWith('in_') ||
        extId.startsWith('ch_')
    ) {
        return 'stripe';
    }

    if (isTrialSubscription(sub) || isManualOrFreeTierSubscription(sub)) {
        return 'internal';
    }

    const m = String(inferredMethod ?? sub?.paymentMethod ?? '')
        .trim()
        .toLowerCase();
    if (m === 'crypto') return 'nowpayments';
    if (['mb_way', 'satispay', 'bancontact', 'eps', 'amazon_pay'].includes(m)) {
        return 'stripe';
    }
    if (m === 'pix') return 'hubbly';
    if (['mpesa', 'emola', 'payfast', 'card'].includes(m)) {
        return 'debitopay';
    }

    return 'legacy';
}

/**
 * Filters out legacy `payments` rows that belong to free trials or $0 transactions.
 */
export function isTrialOrFreeLegacyPayment(p: {
    produto?: string | null;
    vendaId?: string | null;
    preco?: number | string | null;
}): boolean {
    const amount = Number(p?.preco || 0);
    if (!Number.isFinite(amount) || amount <= 0) return true;
    const text = `${String(p?.produto || '')} ${String(p?.vendaId || '')}`
        .trim()
        .toLowerCase();
    return /\b(trial|free|gratuito|teste)\b|trial_/i.test(text);
}

/**
 * Resolves the authoritative USD amount paid for a subscription, returning 0 unconditionally
 * for any trial, manual grant / manual approval (Free Tier), or non-paid subscription.
 */
export function resolveSubscriptionPaidAmountUsd(
    sub: SubscriptionRevenueLike | null | undefined,
    fallbackCalc?: (cfg: any, cycle: any) => number,
): number {
    if (!sub || isNonPaidRevenueSubscription(sub)) {
        return 0;
    }

    const explicitUsd =
        sub.amountUsd !== null && sub.amountUsd !== undefined
            ? Number(sub.amountUsd)
            : NaN;
    if (Number.isFinite(explicitUsd) && explicitUsd > 0) {
        return Number(explicitUsd.toFixed(2));
    }

    if (sub.planConfig && fallbackCalc) {
        const computed = Number(fallbackCalc(sub.planConfig, sub.cycle) || 0);
        return Number.isFinite(computed) && computed > 0
            ? Number(computed.toFixed(2))
            : 0;
    }

    return 0;
}
