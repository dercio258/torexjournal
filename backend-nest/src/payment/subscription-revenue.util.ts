import { Subscription } from './subscription.entity';

export type SubscriptionRevenueLike = Omit<Partial<Subscription>, 'planConfig'> & {
    planConfig?: any;
};

const TRIAL_PAYMENT_METHODS = new Set(['trial', 'free_trial']);
const NON_CASH_PAYMENT_METHODS = new Set([
    'trial',
    'free_trial',
    'referral_credits',
]);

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
 * Returns true when a subscription must contribute $0.00 to financial revenue / MRR:
 * - Any trial subscription
 * - Referral credit redemptions (no new cash inflow)
 * - Complimentary / $0 explicit amount subscriptions
 */
export function isNonPaidRevenueSubscription(
    sub: SubscriptionRevenueLike | null | undefined,
): boolean {
    if (!sub) return true;
    if ((sub.gatewayMetadata as any)?.refund?.refunded === true) return true;
    if (isTrialSubscription(sub)) return true;

    const method = String(sub.paymentMethod || '')
        .trim()
        .toLowerCase();
    if (NON_CASH_PAYMENT_METHODS.has(method)) {
        return true;
    }

    if (sub.amountUsd !== null && sub.amountUsd !== undefined) {
        const numeric = Number(sub.amountUsd);
        if (Number.isFinite(numeric) && numeric <= 0) {
            return true;
        }
    }

    // Manual admin grants without explicit cash amount ($0) must not inflate MRR/revenue
    if (method === 'admin_manual') {
        const numeric =
            sub.amountUsd !== null && sub.amountUsd !== undefined
                ? Number(sub.amountUsd)
                : 0;
        if (!Number.isFinite(numeric) || numeric <= 0) {
            return true;
        }
    }

    return false;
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
 * for any trial or non-paid subscription.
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
