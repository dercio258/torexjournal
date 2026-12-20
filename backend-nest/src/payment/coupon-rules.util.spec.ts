import {
    CouponDiscountType,
    CouponStatus,
} from './entities/discount-coupon.entity';
import {
    calculateStackedCouponDiscounts,
    decryptCouponCode,
    encryptCouponCode,
    evaluateCouponEligibility,
    getGenericCouponErrorMessage,
    hashCouponCode,
    isUtcHourWithinWindow,
    maskCouponCode,
    normalizeCouponCode,
} from './coupon-rules.util';

const makeCoupon = (overrides: Record<string, any> = {}) => ({
    id: 'coupon-1',
    codeMasked: 'TOR***25',
    status: CouponStatus.ACTIVE,
    discountType: CouponDiscountType.PERCENTAGE,
    discountValue: 20,
    maxDiscountUsd: null,
    minOrderUsd: null,
    maxTotalRedemptions: 10,
    confirmedRedemptionsCount: 0,
    allowedAudiences: ['ALL'] as any,
    minAccountAgeDays: null,
    maxUsesPerUser: 1,
    isStackable: false,
    stackGroup: null,
    allowedBillingCycles: [] as string[],
    allowedPlanTiers: [] as string[],
    allowedPaymentMethods: [] as string[],
    allowedCountries: [] as string[],
    allowedHourStartUtc: null,
    allowedHourEndUtc: null,
    allowedDaysOfWeekUtc: [] as number[],
    startsAt: null,
    expiresAt: null,
    ...overrides,
});

const baseUser = {
    userId: 'user-1',
    accountAgeDays: 45,
    hasActivePaidPlan: false,
    hasExpiredPaidPlan: true,
    hasAnyPastPaidPlan: true,
    isUpgrading: false,
};

const baseCheckout = {
    tier: 'PRO',
    cycle: 'YEARLY',
    paymentMethod: 'mpesa',
    countryCode: 'MZ',
    baseUsd: 100,
    now: new Date('2026-12-20T14:00:00Z'), // Sunday, 14:00 UTC
};

describe('Coupon Rules & Crypto Engine', () => {
    it('normalizes, masks, HMAC-hashes, and AES-GCM encrypts/decrypts coupon codes securely', () => {
        const secret = 'test-secret-key-2026';
        expect(normalizeCouponCode('  torex 25  ')).toBe('TOREX25');
        expect(maskCouponCode('TOREX25')).toBe('TO***5');
        expect(maskCouponCode('TOREXPRO25')).toBe('TOR***25');

        const h1 = hashCouponCode('torex25', secret);
        const h2 = hashCouponCode(' TOREX25 ', secret);
        expect(h1).toHaveLength(64);
        expect(h1).toBe(h2);

        const encrypted = encryptCouponCode('TOREX25', secret);
        expect(encrypted).not.toContain('TOREX25');
        expect(decryptCouponCode(encrypted, secret)).toBe('TOREX25');
        expect(decryptCouponCode(encrypted, 'wrong-secret')).toBeNull();
    });

    it('enforces Rule 1 (global redemption cap) and date bounds', () => {
        const exhausted = evaluateCouponEligibility({
            coupon: makeCoupon({ maxTotalRedemptions: 5, confirmedRedemptionsCount: 5 }),
            activeGlobalRedemptions: 5,
            userRedemptionsCount: 0,
            alreadyAppliedCoupons: [],
            user: baseUser,
            checkout: baseCheckout,
        });
        expect(exhausted.eligible).toBe(false);
        expect(exhausted.internalReason).toBe('global_cap_reached');

        const expired = evaluateCouponEligibility({
            coupon: makeCoupon({ expiresAt: new Date('2026-12-19T00:00:00Z') }),
            activeGlobalRedemptions: 0,
            userRedemptionsCount: 0,
            alreadyAppliedCoupons: [],
            user: baseUser,
            checkout: baseCheckout,
        });
        expect(expired.eligible).toBe(false);
        expect(expired.internalReason).toBe('expired_date');
    });

    it('enforces Rule 2 (audience segmentation: 30d+, active, expired, upgrading)', () => {
        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ allowedAudiences: ['REGISTERED_30D_PLUS'] }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: { ...baseUser, accountAgeDays: 10 },
                checkout: baseCheckout,
            }).eligible,
        ).toBe(false);

        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ allowedAudiences: ['REGISTERED_30D_PLUS'] }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: { ...baseUser, accountAgeDays: 35 },
                checkout: baseCheckout,
            }).eligible,
        ).toBe(true);

        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ allowedAudiences: ['EXPIRED_PLAN'] }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: { ...baseUser, hasActivePaidPlan: false, hasExpiredPaidPlan: true },
                checkout: baseCheckout,
            }).eligible,
        ).toBe(true);

        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ allowedAudiences: ['UPGRADING'] }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: { ...baseUser, isUpgrading: true },
                checkout: baseCheckout,
            }).eligible,
        ).toBe(true);
    });

    it('enforces Rule 3 (per-user limit) and Rule 4 (stacking / cumulativity)', () => {
        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ maxUsesPerUser: 1 }),
                activeGlobalRedemptions: 1,
                userRedemptionsCount: 1,
                alreadyAppliedCoupons: [],
                user: baseUser,
                checkout: baseCheckout,
            }).eligible,
        ).toBe(false);

        // Non-stackable rejected when another coupon is already applied
        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ id: 'c2', isStackable: false }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [{ id: 'c1', isStackable: true, stackGroup: null }],
                user: baseUser,
                checkout: baseCheckout,
            }).eligible,
        ).toBe(false);

        // Two stackable coupons in different stack groups allowed
        expect(
            evaluateCouponEligibility({
                coupon: makeCoupon({ id: 'c2', isStackable: true, stackGroup: 'B' }),
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [{ id: 'c1', isStackable: true, stackGroup: 'A' }],
                user: baseUser,
                checkout: baseCheckout,
            }).eligible,
        ).toBe(true);
    });

    it('enforces Rule 5 (billing cycles, payment methods, countries, and UTC hours incl. overnight)', () => {
        expect(isUtcHourWithinWindow(23, 22, 6)).toBe(true);
        expect(isUtcHourWithinWindow(3, 22, 6)).toBe(true);
        expect(isUtcHourWithinWindow(12, 22, 6)).toBe(false);

        const segmented = makeCoupon({
            allowedBillingCycles: ['YEARLY'],
            allowedPaymentMethods: ['mpesa'],
            allowedCountries: ['MZ'],
            allowedHourStartUtc: 10,
            allowedHourEndUtc: 18,
            allowedDaysOfWeekUtc: [0], // Sunday
        });

        expect(
            evaluateCouponEligibility({
                coupon: segmented,
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: baseUser,
                checkout: baseCheckout,
            }).eligible,
        ).toBe(true);

        expect(
            evaluateCouponEligibility({
                coupon: segmented,
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: baseUser,
                checkout: { ...baseCheckout, paymentMethod: 'card' },
            }).eligible,
        ).toBe(false);

        expect(
            evaluateCouponEligibility({
                coupon: segmented,
                activeGlobalRedemptions: 0,
                userRedemptionsCount: 0,
                alreadyAppliedCoupons: [],
                user: baseUser,
                checkout: { ...baseCheckout, countryCode: 'PT' },
            }).eligible,
        ).toBe(false);
    });

    it('calculates stacked discounts accurately with gateway floor and returns generic error messages', () => {
        const calc = calculateStackedCouponDiscounts(
            100,
            [
                makeCoupon({
                    id: 'c1',
                    discountType: CouponDiscountType.PERCENTAGE,
                    discountValue: 20,
                    maxDiscountUsd: 15,
                }),
                makeCoupon({
                    id: 'c2',
                    discountType: CouponDiscountType.FIXED_USD,
                    discountValue: 10,
                }),
            ],
            0.5,
        );
        expect(calc.originalUsd).toBe(100);
        expect(calc.totalDiscountUsd).toBe(25); // 15 (capped) + 10
        expect(calc.finalUsd).toBe(75);
        expect(getGenericCouponErrorMessage('pt')).toBe('Cupom expirado ou inválido.');
        expect(getGenericCouponErrorMessage('en')).toBe('Coupon expired or invalid.');
    });
});
