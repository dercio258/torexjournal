import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'crypto';
import {
    CouponAudienceRule,
    CouponDiscountType,
    CouponStatus,
    DiscountCouponEntity,
} from './entities/discount-coupon.entity';

export const GENERIC_COUPON_ERROR_PT = 'Cupom expirado ou inválido.';
export const GENERIC_COUPON_ERROR_EN = 'Coupon expired or invalid.';

export const MAX_COUPON_INVALID_ATTEMPTS_PER_CHECKOUT = 3;
export const MAX_COUPON_INVALID_ATTEMPTS_PER_IP_WINDOW = 6;
export const MAX_STACKED_COUPONS_PER_CHECKOUT = 3;
export const COUPON_RESERVATION_TTL_MS = 45 * 60 * 1000;

export function getGenericCouponErrorMessage(locale?: string): string {
    return String(locale || '').toLowerCase().startsWith('en')
        ? GENERIC_COUPON_ERROR_EN
        : GENERIC_COUPON_ERROR_PT;
}

export function normalizeCouponCode(raw?: string | null): string {
    return String(raw || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');
}

export function isValidCouponCodeFormat(code: string): boolean {
    return /^[A-Z0-9_-]{3,32}$/.test(code);
}

export function maskCouponCode(code: string): string {
    const clean = normalizeCouponCode(code);
    if (clean.length <= 4) {
        return `${clean.slice(0, 1)}***`;
    }
    if (clean.length <= 7) {
        return `${clean.slice(0, 2)}***${clean.slice(-1)}`;
    }
    return `${clean.slice(0, 3)}***${clean.slice(-2)}`;
}

export function hashCouponCode(rawCode: string, secret: string): string {
    const normalized = normalizeCouponCode(rawCode);
    return createHmac('sha256', secret || 'torex-coupon-fallback-secret')
        .update(`torex-coupon-v1:${normalized}`)
        .digest('hex');
}

function deriveAesKey(secret: string): Buffer {
    return createHash('sha256')
        .update(`torex-coupon-aes-v1:${secret || 'torex-coupon-fallback-secret'}`)
        .digest();
}

export function encryptCouponCode(rawCode: string, secret: string): string {
    const normalized = normalizeCouponCode(rawCode);
    const key = deriveAesKey(secret);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptCouponCode(cipherPayload: string, secret: string): string | null {
    try {
        const parts = String(cipherPayload || '').split('.');
        if (parts.length !== 3) return null;
        const [ivB64, tagB64, dataB64] = parts;
        const key = deriveAesKey(secret);
        const decipher = createDecipheriv(
            'aes-256-gcm',
            key,
            Buffer.from(ivB64, 'base64url'),
        );
        decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(dataB64, 'base64url')),
            decipher.final(),
        ]);
        return decrypted.toString('utf8');
    } catch {
        return null;
    }
}

export interface CouponUserContext {
    userId: string;
    accountAgeDays: number;
    hasActivePaidPlan: boolean;
    hasExpiredPaidPlan: boolean;
    hasAnyPastPaidPlan: boolean;
    isUpgrading: boolean;
}

export interface CouponCheckoutContext {
    tier: string;
    cycle: string;
    paymentMethod?: string | null;
    countryCode?: string | null;
    baseUsd: number;
    now?: Date;
}

export interface CouponEligibilityCheckInput {
    coupon: Pick<
        DiscountCouponEntity,
        | 'id'
        | 'status'
        | 'discountType'
        | 'discountValue'
        | 'maxDiscountUsd'
        | 'minOrderUsd'
        | 'maxTotalRedemptions'
        | 'confirmedRedemptionsCount'
        | 'allowedAudiences'
        | 'minAccountAgeDays'
        | 'maxUsesPerUser'
        | 'isStackable'
        | 'stackGroup'
        | 'allowedBillingCycles'
        | 'allowedPlanTiers'
        | 'allowedPaymentMethods'
        | 'allowedCountries'
        | 'allowedHourStartUtc'
        | 'allowedHourEndUtc'
        | 'allowedDaysOfWeekUtc'
        | 'startsAt'
        | 'expiresAt'
    >;
    activeGlobalRedemptions: number;
    userRedemptionsCount: number;
    alreadyAppliedCoupons: Array<{
        id: string;
        isStackable: boolean;
        stackGroup: string | null;
    }>;
    user: CouponUserContext;
    checkout: CouponCheckoutContext;
}

export interface CouponEligibilityResult {
    eligible: boolean;
    internalReason?: string;
}

export function isUtcHourWithinWindow(
    currentHourUtc: number,
    startHourUtc?: number | null,
    endHourUtc?: number | null,
): boolean {
    if (startHourUtc === null || startHourUtc === undefined || endHourUtc === null || endHourUtc === undefined) {
        return true;
    }
    const start = Math.max(0, Math.min(23, Math.floor(Number(startHourUtc))));
    const end = Math.max(0, Math.min(23, Math.floor(Number(endHourUtc))));
    if (start <= end) {
        return currentHourUtc >= start && currentHourUtc <= end;
    }
    // Overnight window (e.g., 22:00 -> 06:00 UTC)
    return currentHourUtc >= start || currentHourUtc <= end;
}

export function matchesCouponAudiences(
    allowedAudiences: CouponAudienceRule[] | null | undefined,
    user: CouponUserContext,
    minAccountAgeDays?: number | null,
): boolean {
    const rules = Array.isArray(allowedAudiences) ? allowedAudiences.filter(Boolean) : [];
    if (rules.length === 0 || rules.includes('ALL')) {
        return true;
    }

    const ageThreshold =
        minAccountAgeDays !== null && minAccountAgeDays !== undefined && Number(minAccountAgeDays) > 0
            ? Number(minAccountAgeDays)
            : 30;

    return rules.some((rule) => {
        switch (rule) {
            case 'REGISTERED_30D_PLUS':
                return user.accountAgeDays >= ageThreshold;
            case 'NEW_USERS_30D':
                return user.accountAgeDays <= ageThreshold;
            case 'ACTIVE_PLAN':
                return user.hasActivePaidPlan;
            case 'EXPIRED_PLAN':
                return user.hasExpiredPaidPlan && !user.hasActivePaidPlan;
            case 'UPGRADING':
                return user.isUpgrading;
            case 'FIRST_PURCHASE':
                return !user.hasAnyPastPaidPlan;
            default:
                return false;
        }
    });
}

export function evaluateCouponEligibility(
    input: CouponEligibilityCheckInput,
): CouponEligibilityResult {
    const { coupon, activeGlobalRedemptions, userRedemptionsCount, alreadyAppliedCoupons, user, checkout } =
        input;
    const now = checkout.now ?? new Date();

    if (coupon.status !== CouponStatus.ACTIVE) {
        return { eligible: false, internalReason: `status:${coupon.status}` };
    }

    if (coupon.startsAt && now.getTime() < new Date(coupon.startsAt).getTime()) {
        return { eligible: false, internalReason: 'not_started' };
    }

    if (coupon.expiresAt && now.getTime() > new Date(coupon.expiresAt).getTime()) {
        return { eligible: false, internalReason: 'expired_date' };
    }

    // Rule 1: Global redemption cap
    if (
        coupon.maxTotalRedemptions !== null &&
        coupon.maxTotalRedemptions !== undefined &&
        Number(coupon.maxTotalRedemptions) > 0
    ) {
        const cap = Number(coupon.maxTotalRedemptions);
        if (Math.max(Number(coupon.confirmedRedemptionsCount || 0), activeGlobalRedemptions) >= cap) {
            return { eligible: false, internalReason: 'global_cap_reached' };
        }
    }

    // Rule 3: Per-user redemption cap
    const perUserCap = Math.max(1, Number(coupon.maxUsesPerUser || 1));
    if (userRedemptionsCount >= perUserCap) {
        return { eligible: false, internalReason: 'per_user_cap_reached' };
    }

    // Rule 4: Stacking / Concurrency
    if (alreadyAppliedCoupons.some((c) => c.id === coupon.id)) {
        return { eligible: false, internalReason: 'duplicate_coupon' };
    }
    if (alreadyAppliedCoupons.length >= MAX_STACKED_COUPONS_PER_CHECKOUT) {
        return { eligible: false, internalReason: 'max_stacked_limit' };
    }
    if (alreadyAppliedCoupons.length > 0) {
        if (!coupon.isStackable || alreadyAppliedCoupons.some((c) => !c.isStackable)) {
            return { eligible: false, internalReason: 'not_stackable' };
        }
        if (
            coupon.stackGroup &&
            alreadyAppliedCoupons.some(
                (c) => c.stackGroup && c.stackGroup.toLowerCase() === coupon.stackGroup!.toLowerCase(),
            )
        ) {
            return { eligible: false, internalReason: 'stack_group_conflict' };
        }
    }

    // Min order check
    if (
        coupon.minOrderUsd !== null &&
        coupon.minOrderUsd !== undefined &&
        Number(coupon.minOrderUsd) > 0 &&
        checkout.baseUsd < Number(coupon.minOrderUsd)
    ) {
        return { eligible: false, internalReason: 'below_min_order' };
    }

    // Rule 2: User audience segmentation
    if (!matchesCouponAudiences(coupon.allowedAudiences, user, coupon.minAccountAgeDays)) {
        return { eligible: false, internalReason: 'audience_mismatch' };
    }

    // Rule 5a: Billing cycles
    const cycles = Array.isArray(coupon.allowedBillingCycles)
        ? coupon.allowedBillingCycles.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
        : [];
    if (cycles.length > 0 && !cycles.includes(String(checkout.cycle || '').trim().toUpperCase())) {
        return { eligible: false, internalReason: 'cycle_mismatch' };
    }

    // Rule 5b: Plan tiers
    const tiers = Array.isArray(coupon.allowedPlanTiers)
        ? coupon.allowedPlanTiers.map((t) => String(t).trim().toUpperCase()).filter(Boolean)
        : [];
    if (tiers.length > 0 && !tiers.includes(String(checkout.tier || '').trim().toUpperCase())) {
        return { eligible: false, internalReason: 'tier_mismatch' };
    }

    // Rule 5c: Payment methods
    const methods = Array.isArray(coupon.allowedPaymentMethods)
        ? coupon.allowedPaymentMethods.map((m) => String(m).trim().toLowerCase()).filter(Boolean)
        : [];
    if (methods.length > 0) {
        const currentMethod = String(checkout.paymentMethod || '').trim().toLowerCase();
        if (!currentMethod || !methods.includes(currentMethod)) {
            return { eligible: false, internalReason: 'method_mismatch' };
        }
    }

    // Rule 5d: Countries (ISO2)
    const countries = Array.isArray(coupon.allowedCountries)
        ? coupon.allowedCountries.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
        : [];
    if (countries.length > 0) {
        const currentCountry = String(checkout.countryCode || '').trim().toUpperCase();
        if (!currentCountry || !countries.includes(currentCountry)) {
            return { eligible: false, internalReason: 'country_mismatch' };
        }
    }

    // Rule 5e: Time window (UTC hours & days of week)
    if (!isUtcHourWithinWindow(now.getUTCHours(), coupon.allowedHourStartUtc, coupon.allowedHourEndUtc)) {
        return { eligible: false, internalReason: 'hour_window_mismatch' };
    }

    const days = Array.isArray(coupon.allowedDaysOfWeekUtc)
        ? coupon.allowedDaysOfWeekUtc.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        : [];
    if (days.length > 0 && !days.includes(now.getUTCDay())) {
        return { eligible: false, internalReason: 'day_of_week_mismatch' };
    }

    return { eligible: true };
}

export interface AppliedCouponCalculation {
    couponId: string;
    codeMasked: string;
    discountType: CouponDiscountType;
    discountValue: number;
    discountUsd: number;
}

export function calculateStackedCouponDiscounts(
    baseUsd: number,
    coupons: Array<
        Pick<
            DiscountCouponEntity,
            'id' | 'codeMasked' | 'discountType' | 'discountValue' | 'maxDiscountUsd'
        >
    >,
    minPayableUsd: number = 0.5,
): {
    originalUsd: number;
    totalDiscountUsd: number;
    finalUsd: number;
    breakdown: AppliedCouponCalculation[];
} {
    const safeBase = Math.max(0, Number(Number(baseUsd || 0).toFixed(2)));
    const safeFloor = Math.min(safeBase, Math.max(0, Number(minPayableUsd || 0)));
    let remaining = safeBase;
    const breakdown: AppliedCouponCalculation[] = [];

    for (const coupon of coupons) {
        const maxReducible = Math.max(0, Number((remaining - safeFloor).toFixed(2)));
        if (maxReducible <= 0) break;

        const val = Math.max(0, Number(coupon.discountValue || 0));
        let rawDiscount = 0;

        if (coupon.discountType === CouponDiscountType.PERCENTAGE) {
            const clampedPct = Math.min(99, val);
            rawDiscount = Number(((remaining * clampedPct) / 100).toFixed(2));
            if (
                coupon.maxDiscountUsd !== null &&
                coupon.maxDiscountUsd !== undefined &&
                Number(coupon.maxDiscountUsd) > 0
            ) {
                rawDiscount = Math.min(rawDiscount, Number(coupon.maxDiscountUsd));
            }
        } else {
            rawDiscount = Number(val.toFixed(2));
        }

        const appliedDiscount = Number(Math.min(maxReducible, Math.max(0, rawDiscount)).toFixed(2));
        if (appliedDiscount <= 0) continue;

        remaining = Number((remaining - appliedDiscount).toFixed(2));
        breakdown.push({
            couponId: coupon.id,
            codeMasked: coupon.codeMasked,
            discountType: coupon.discountType,
            discountValue: val,
            discountUsd: appliedDiscount,
        });
    }

    const totalDiscountUsd = Number(Math.max(0, safeBase - remaining).toFixed(2));
    return {
        originalUsd: safeBase,
        totalDiscountUsd,
        finalUsd: remaining,
        breakdown,
    };
}
