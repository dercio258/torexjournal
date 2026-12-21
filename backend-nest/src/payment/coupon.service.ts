import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import {
    CouponAudienceRule,
    CouponDiscountType,
    CouponStatus,
    DiscountCouponEntity,
} from './entities/discount-coupon.entity';
import {
    CouponRedemptionEntity,
    CouponRedemptionStatus,
} from './entities/coupon-redemption.entity';
import { Subscription, SubscriptionCycle, SubscriptionStatus } from './subscription.entity';
import { UserEntity } from '../users/user.entity';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    isNonPaidRevenueSubscription,
    isTrialSubscription,
} from './subscription-revenue.util';
import {
    AppliedCouponCalculation,
    COUPON_RESERVATION_TTL_MS,
    CouponUserContext,
    MAX_COUPON_INVALID_ATTEMPTS_PER_CHECKOUT,
    MAX_COUPON_INVALID_ATTEMPTS_PER_IP_WINDOW,
    MAX_STACKED_COUPONS_PER_CHECKOUT,
    calculateStackedCouponDiscounts,
    decryptCouponCode,
    encryptCouponCode,
    evaluateCouponEligibility,
    getGenericCouponErrorMessage,
    hashCouponCode,
    isValidCouponCodeFormat,
    maskCouponCode,
    normalizeCouponCode,
} from './coupon-rules.util';

export interface ValidateCheckoutCouponInput {
    userId: string;
    couponCode?: string;
    existingCodes?: string[];
    tier: string;
    cycle: string;
    paymentMethod?: string | null;
    countryCode?: string | null;
    baseUsd: number;
    isUpgrading: boolean;
    checkoutSessionId?: string | null;
    clientIp?: string | null;
    locale?: string;
    isRevalidation?: boolean;
}

export interface PublicCouponValidationResponse {
    valid: boolean;
    locked: boolean;
    message?: string;
    appliedCoupons: Array<{
        code: string;
        discountUsd: number;
    }>;
    pricing: {
        baseUsd: number;
        totalDiscountUsd: number;
        finalUsd: number;
    };
}

export interface AuthoritativeCheckoutCouponResult {
    originalUsd: number;
    totalDiscountUsd: number;
    finalUsd: number;
    appliedCoupons: Array<AppliedCouponCalculation & { normalizedCode: string }>;
    ignoredInvalidCount: number;
}

export interface UpsertAdminCouponDto {
    code?: string;
    name?: string | null;
    status?: CouponStatus;
    discountType: CouponDiscountType;
    discountValue: number;
    maxDiscountUsd?: number | null;
    minOrderUsd?: number | null;
    maxTotalRedemptions?: number | null;
    allowedAudiences?: CouponAudienceRule[];
    minAccountAgeDays?: number | null;
    maxUsesPerUser?: number;
    isStackable?: boolean;
    stackGroup?: string | null;
    allowedBillingCycles?: string[];
    allowedPlanTiers?: string[];
    allowedPaymentMethods?: string[];
    allowedCountries?: string[];
    allowedHourStartUtc?: number | null;
    allowedHourEndUtc?: number | null;
    allowedDaysOfWeekUtc?: number[];
    startsAt?: string | null;
    expiresAt?: string | null;
}

const VALID_AUDIENCES = new Set<CouponAudienceRule>([
    'ALL',
    'REGISTERED_30D_PLUS',
    'NEW_USERS_30D',
    'ACTIVE_PLAN',
    'EXPIRED_PLAN',
    'UPGRADING',
    'FIRST_PURCHASE',
]);

@Injectable()
export class CouponService {
    private readonly logger = new Logger(CouponService.name);
    private readonly fallbackInvalidAttempts = new Map<string, { count: number; expiresAt: number }>();

    constructor(
        @InjectRepository(DiscountCouponEntity)
        private readonly couponRepo: Repository<DiscountCouponEntity>,
        @InjectRepository(CouponRedemptionEntity)
        private readonly redemptionRepo: Repository<CouponRedemptionEntity>,
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
        @InjectRepository(UserEntity)
        private readonly userRepo: Repository<UserEntity>,
        private readonly configService: ConfigService,
        @Optional()
        private readonly redisSecurity?: RedisSecurityService,
    ) {}

    async onModuleInit() {
        try {
            await this.couponRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "discount_coupons" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "code_hash" varchar(64) NOT NULL,
                    "code_encrypted" text NOT NULL,
                    "code_masked" varchar(32) NOT NULL,
                    "name" varchar(120),
                    "status" varchar(24) NOT NULL DEFAULT 'ACTIVE',
                    "discount_type" varchar(24) NOT NULL DEFAULT 'PERCENTAGE',
                    "discount_value" numeric(10,2) NOT NULL,
                    "max_discount_usd" numeric(10,2),
                    "min_order_usd" numeric(10,2),
                    "max_total_redemptions" integer,
                    "confirmed_redemptions_count" integer NOT NULL DEFAULT 0,
                    "allowed_audiences" jsonb NOT NULL DEFAULT '["ALL"]',
                    "min_account_age_days" integer,
                    "max_uses_per_user" integer NOT NULL DEFAULT 1,
                    "is_stackable" boolean NOT NULL DEFAULT false,
                    "stack_group" varchar(48),
                    "allowed_billing_cycles" jsonb NOT NULL DEFAULT '[]',
                    "allowed_plan_tiers" jsonb NOT NULL DEFAULT '[]',
                    "allowed_payment_methods" jsonb NOT NULL DEFAULT '[]',
                    "allowed_countries" jsonb NOT NULL DEFAULT '[]',
                    "allowed_hour_start_utc" integer,
                    "allowed_hour_end_utc" integer,
                    "allowed_days_of_week_utc" jsonb NOT NULL DEFAULT '[]',
                    "starts_at" TIMESTAMP,
                    "expires_at" TIMESTAMP,
                    "created_by_admin_email" varchar(160),
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_discount_coupons_id" PRIMARY KEY ("id"),
                    CONSTRAINT "UQ_discount_coupons_code_hash" UNIQUE ("code_hash")
                );
                CREATE INDEX IF NOT EXISTS "IDX_discount_coupons_status_expires"
                    ON "discount_coupons" ("status", "expires_at");
                CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "coupon_id" uuid NOT NULL,
                    "user_id" uuid NOT NULL,
                    "subscription_id" uuid,
                    "payment_reference" varchar(128),
                    "status" varchar(24) NOT NULL DEFAULT 'RESERVED',
                    "original_amount_usd" numeric(10,2) NOT NULL,
                    "discount_amount_usd" numeric(10,2) NOT NULL,
                    "final_amount_usd" numeric(10,2) NOT NULL,
                    "billing_cycle" varchar(24),
                    "plan_tier" varchar(24),
                    "payment_method" varchar(32),
                    "country_code" varchar(8),
                    "client_ip" varchar(64),
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "confirmed_at" TIMESTAMP,
                    "released_at" TIMESTAMP,
                    CONSTRAINT "PK_coupon_redemptions_id" PRIMARY KEY ("id"),
                    CONSTRAINT "FK_coupon_redemptions_coupon" FOREIGN KEY ("coupon_id") REFERENCES "discount_coupons"("id") ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_coupon_user_status"
                    ON "coupon_redemptions" ("coupon_id", "user_id", "status");
                CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_subscription_id"
                    ON "coupon_redemptions" ("subscription_id");
                CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_payment_ref"
                    ON "coupon_redemptions" ("payment_reference");
            `);
        } catch (err: any) {
            this.logger.warn(`Coupon schema bootstrap check skipped: ${err?.message || err}`);
        }
    }

    private getCouponSecret(): string {
        return (
            String(this.configService.get<string>('COUPON_HMAC_SECRET') || '').trim() ||
            String(this.configService.get<string>('JWT_SECRET') || '').trim() ||
            'torex-coupon-internal-secret'
        );
    }

    private sanitizeCheckoutKey(raw?: string | null): string {
        const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
        return clean || 'default';
    }

    private async getAttemptCount(key: string): Promise<number> {
        const now = Date.now();
        if (this.redisSecurity) {
            try {
                const raw = await this.redisSecurity.getValue(key);
                if (raw !== null && raw !== undefined) {
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) return parsed;
                }
            } catch {
                // fallback below
            }
        }
        const entry = this.fallbackInvalidAttempts.get(key);
        if (!entry || entry.expiresAt <= now) {
            this.fallbackInvalidAttempts.delete(key);
            return 0;
        }
        return entry.count;
    }

    private async incrementAttemptCount(key: string, ttlMs: number): Promise<number> {
        const now = Date.now();
        if (this.redisSecurity) {
            try {
                const res = await this.redisSecurity.incrementWithWindow(key, ttlMs);
                this.fallbackInvalidAttempts.set(key, {
                    count: res.count,
                    expiresAt: now + Math.max(1000, res.ttlMs || ttlMs),
                });
                return res.count;
            } catch {
                // fallback below
            }
        }
        const existing = this.fallbackInvalidAttempts.get(key);
        const nextCount = existing && existing.expiresAt > now ? existing.count + 1 : 1;
        this.fallbackInvalidAttempts.set(key, { count: nextCount, expiresAt: now + ttlMs });
        return nextCount;
    }

    private async isCheckoutAttemptLocked(
        userId: string,
        checkoutSessionId?: string | null,
        clientIp?: string | null,
    ): Promise<boolean> {
        const sessionKey = `coupon_fail:session:${userId}:${this.sanitizeCheckoutKey(checkoutSessionId)}`;
        const ipKey = `coupon_fail:ip:${userId}:${this.sanitizeCheckoutKey(clientIp || 'unknown')}`;
        const [sessionFails, ipFails] = await Promise.all([
            this.getAttemptCount(sessionKey),
            this.getAttemptCount(ipKey),
        ]);
        return (
            sessionFails >= MAX_COUPON_INVALID_ATTEMPTS_PER_CHECKOUT ||
            ipFails >= MAX_COUPON_INVALID_ATTEMPTS_PER_IP_WINDOW
        );
    }

    private async recordInvalidAttempt(
        userId: string,
        checkoutSessionId?: string | null,
        clientIp?: string | null,
    ): Promise<boolean> {
        const ttlMs = 30 * 60 * 1000; // 30 minutes
        const sessionKey = `coupon_fail:session:${userId}:${this.sanitizeCheckoutKey(checkoutSessionId)}`;
        const ipKey = `coupon_fail:ip:${userId}:${this.sanitizeCheckoutKey(clientIp || 'unknown')}`;
        const [sessionFails, ipFails] = await Promise.all([
            this.incrementAttemptCount(sessionKey, ttlMs),
            this.incrementAttemptCount(ipKey, ttlMs),
        ]);
        return (
            sessionFails >= MAX_COUPON_INVALID_ATTEMPTS_PER_CHECKOUT ||
            ipFails >= MAX_COUPON_INVALID_ATTEMPTS_PER_IP_WINDOW
        );
    }

    private async buildUserContext(
        userId: string,
        isUpgrading: boolean,
    ): Promise<CouponUserContext> {
        const [userRow, userSubs] = await Promise.all([
            this.userRepo.findOne({ where: { id: userId }, select: ['id', 'createdAt'] }),
            this.subscriptionRepo.find({
                where: { userId },
                relations: ['planConfig'],
                order: { createdAt: 'DESC' },
                take: 50,
            }),
        ]);

        const nowMs = Date.now();
        const createdMs = userRow?.createdAt ? new Date(userRow.createdAt).getTime() : nowMs;
        const accountAgeDays = Math.max(0, (nowMs - createdMs) / (24 * 60 * 60 * 1000));

        const paidSubs = userSubs.filter(
            (sub) =>
                !isTrialSubscription(sub) &&
                !isNonPaidRevenueSubscription(sub) &&
                [
                    SubscriptionStatus.ACTIVE,
                    SubscriptionStatus.EXPIRED,
                    SubscriptionStatus.CANCELLED,
                    SubscriptionStatus.SUSPENDED,
                    SubscriptionStatus.SCHEDULED,
                ].includes(sub.status) &&
                Number(sub.amountUsd || 0) > 0,
        );

        const activePaid = paidSubs.some(
            (sub) =>
                sub.status === SubscriptionStatus.ACTIVE &&
                (!sub.currentPeriodEnd || new Date(sub.currentPeriodEnd).getTime() > nowMs),
        );

        const expiredPaid =
            !activePaid &&
            paidSubs.some(
                (sub) =>
                    sub.status === SubscriptionStatus.EXPIRED ||
                    sub.status === SubscriptionStatus.CANCELLED ||
                    (sub.status === SubscriptionStatus.ACTIVE &&
                        sub.currentPeriodEnd &&
                        new Date(sub.currentPeriodEnd).getTime() <= nowMs),
            );

        return {
            userId,
            accountAgeDays,
            hasActivePaidPlan: activePaid,
            hasExpiredPaidPlan: expiredPaid,
            hasAnyPastPaidPlan: paidSubs.length > 0,
            isUpgrading,
        };
    }

    private async countActiveRedemptionsForCoupon(
        couponId: string,
        userId: string,
    ): Promise<{ activeGlobal: number; activeUser: number }> {
        const reservationCutoff = new Date(Date.now() - COUPON_RESERVATION_TTL_MS);
        const [globalConfirmed, globalReserved, userConfirmed, userReserved] = await Promise.all([
            this.redemptionRepo.count({
                where: { couponId, status: CouponRedemptionStatus.CONFIRMED },
            }),
            this.redemptionRepo.count({
                where: {
                    couponId,
                    status: CouponRedemptionStatus.RESERVED,
                    createdAt: MoreThan(reservationCutoff),
                },
            }),
            this.redemptionRepo.count({
                where: { couponId, userId, status: CouponRedemptionStatus.CONFIRMED },
            }),
            this.redemptionRepo.count({
                where: {
                    couponId,
                    userId,
                    status: CouponRedemptionStatus.RESERVED,
                    createdAt: MoreThan(reservationCutoff),
                },
            }),
        ]);

        return {
            activeGlobal: globalConfirmed + globalReserved,
            activeUser: userConfirmed + userReserved,
        };
    }

    private async evaluateOrderedCodes(params: {
        codes: string[];
        userId: string;
        tier: string;
        cycle: string;
        paymentMethod?: string | null;
        countryCode?: string | null;
        baseUsd: number;
        isUpgrading: boolean;
        minPayableUsd?: number;
    }): Promise<{
        validCoupons: Array<{ entity: DiscountCouponEntity; normalizedCode: string }>;
        invalidCodes: string[];
        pricing: ReturnType<typeof calculateStackedCouponDiscounts>;
    }> {
        const uniqueNormalized: string[] = [];
        for (const raw of params.codes || []) {
            const norm = normalizeCouponCode(raw);
            if (!norm) continue;
            if (!uniqueNormalized.includes(norm)) {
                uniqueNormalized.push(norm);
            }
            if (uniqueNormalized.length >= MAX_STACKED_COUPONS_PER_CHECKOUT + 2) break;
        }

        if (uniqueNormalized.length === 0) {
            return {
                validCoupons: [],
                invalidCodes: [],
                pricing: calculateStackedCouponDiscounts(params.baseUsd, [], params.minPayableUsd ?? 0.5),
            };
        }

        const secret = this.getCouponSecret();
        const userCtx = await this.buildUserContext(params.userId, params.isUpgrading);
        const now = new Date();

        const hashes = uniqueNormalized
            .filter((c) => isValidCouponCodeFormat(c))
            .map((c) => hashCouponCode(c, secret));

        const foundEntities = hashes.length
            ? await this.couponRepo.find({ where: { codeHash: In(hashes) } })
            : [];
        const byHash = new Map(foundEntities.map((e) => [e.codeHash, e]));

        const validCoupons: Array<{ entity: DiscountCouponEntity; normalizedCode: string }> = [];
        const invalidCodes: string[] = [];

        for (const code of uniqueNormalized) {
            if (!isValidCouponCodeFormat(code)) {
                invalidCodes.push(code);
                continue;
            }
            const entity = byHash.get(hashCouponCode(code, secret));
            if (!entity) {
                invalidCodes.push(code);
                continue;
            }

            const counts = await this.countActiveRedemptionsForCoupon(entity.id, params.userId);
            const check = evaluateCouponEligibility({
                coupon: entity,
                activeGlobalRedemptions: Math.max(
                    Number(entity.confirmedRedemptionsCount || 0),
                    counts.activeGlobal,
                ),
                userRedemptionsCount: counts.activeUser,
                alreadyAppliedCoupons: validCoupons.map((v) => ({
                    id: v.entity.id,
                    isStackable: v.entity.isStackable,
                    stackGroup: v.entity.stackGroup,
                })),
                user: userCtx,
                checkout: {
                    tier: params.tier,
                    cycle: params.cycle,
                    paymentMethod: params.paymentMethod,
                    countryCode: params.countryCode,
                    baseUsd: params.baseUsd,
                    now,
                },
            });

            if (!check.eligible) {
                this.logger.debug(
                    `Coupon rejected (masked=${entity.codeMasked}, user=${params.userId}, reason=${check.internalReason})`,
                );
                invalidCodes.push(code);
                continue;
            }

            validCoupons.push({ entity, normalizedCode: code });
        }

        const pricing = calculateStackedCouponDiscounts(
            params.baseUsd,
            validCoupons.map((v) => v.entity),
            params.minPayableUsd ?? 0.5,
        );

        return { validCoupons, invalidCodes, pricing };
    }

    /**
     * Public checkout real-time validation endpoint handler.
     * Enforces per-checkout + per-IP anti-brute-force lockout and NEVER reveals any internal rules.
     */
    async validateForCheckout(
        input: ValidateCheckoutCouponInput,
    ): Promise<PublicCouponValidationResponse> {
        const genericErr = getGenericCouponErrorMessage(input.locale);
        const existingClean = Array.isArray(input.existingCodes)
            ? input.existingCodes.map((c) => normalizeCouponCode(c)).filter(Boolean)
            : [];
        const incomingCode = normalizeCouponCode(input.couponCode);

        // If user is trying a new coupon code (not silent re-validation on cycle/method switch), check lockout
        if (!input.isRevalidation && incomingCode) {
            const locked = await this.isCheckoutAttemptLocked(
                input.userId,
                input.checkoutSessionId,
                input.clientIp,
            );
            if (locked) {
                const existingEval = await this.evaluateOrderedCodes({
                    codes: existingClean,
                    userId: input.userId,
                    tier: input.tier,
                    cycle: input.cycle,
                    paymentMethod: input.paymentMethod,
                    countryCode: input.countryCode,
                    baseUsd: input.baseUsd,
                    isUpgrading: input.isUpgrading,
                });
                return {
                    valid: false,
                    locked: true,
                    message: genericErr,
                    appliedCoupons: existingEval.validCoupons.map((v, i) => ({
                        code: v.normalizedCode,
                        discountUsd: existingEval.pricing.breakdown[i]?.discountUsd ?? 0,
                    })),
                    pricing: {
                        baseUsd: existingEval.pricing.originalUsd,
                        totalDiscountUsd: existingEval.pricing.totalDiscountUsd,
                        finalUsd: existingEval.pricing.finalUsd,
                    },
                };
            }
        }

        const candidateCodes = incomingCode
            ? [...existingClean, incomingCode]
            : [...existingClean];

        const evaluated = await this.evaluateOrderedCodes({
            codes: candidateCodes,
            userId: input.userId,
            tier: input.tier,
            cycle: input.cycle,
            paymentMethod: input.paymentMethod,
            countryCode: input.countryCode,
            baseUsd: input.baseUsd,
            isUpgrading: input.isUpgrading,
        });

        const incomingFailed =
            Boolean(incomingCode) && evaluated.invalidCodes.includes(incomingCode);
        const anyRevalidationDropped =
            Boolean(input.isRevalidation) && evaluated.invalidCodes.length > 0;

        let locked = false;
        if (!input.isRevalidation && incomingFailed) {
            locked = await this.recordInvalidAttempt(
                input.userId,
                input.checkoutSessionId,
                input.clientIp,
            );
        } else {
            locked = await this.isCheckoutAttemptLocked(
                input.userId,
                input.checkoutSessionId,
                input.clientIp,
            );
        }

        const appliedCoupons = evaluated.validCoupons.map((v) => {
            const b = evaluated.pricing.breakdown.find((item) => item.couponId === v.entity.id);
            return {
                code: v.normalizedCode,
                discountUsd: b?.discountUsd ?? 0,
            };
        });

        if (incomingFailed || anyRevalidationDropped) {
            return {
                valid: false,
                locked,
                message: genericErr,
                appliedCoupons,
                pricing: {
                    baseUsd: evaluated.pricing.originalUsd,
                    totalDiscountUsd: evaluated.pricing.totalDiscountUsd,
                    finalUsd: evaluated.pricing.finalUsd,
                },
            };
        }

        return {
            valid: true,
            locked,
            appliedCoupons,
            pricing: {
                baseUsd: evaluated.pricing.originalUsd,
                totalDiscountUsd: evaluated.pricing.totalDiscountUsd,
                finalUsd: evaluated.pricing.finalUsd,
            },
        };
    }

    /**
     * Authoritative server-side pricing resolution during payment initiation.
     * NEVER blocks payment on invalid coupons — silently keeps the audited initial price.
     */
    async resolveCouponsForPayment(params: {
        userId: string;
        couponCodes?: string[] | null;
        tier: string;
        cycle: SubscriptionCycle | string;
        paymentMethod: string;
        countryCode?: string | null;
        baseUsd: number;
        isUpgrading: boolean;
        minPayableUsd?: number;
    }): Promise<AuthoritativeCheckoutCouponResult> {
        const codes = Array.isArray(params.couponCodes) ? params.couponCodes : [];
        if (codes.length === 0) {
            const safeBase = Math.max(0, Number(Number(params.baseUsd || 0).toFixed(2)));
            return {
                originalUsd: safeBase,
                totalDiscountUsd: 0,
                finalUsd: safeBase,
                appliedCoupons: [],
                ignoredInvalidCount: 0,
            };
        }

        const evaluated = await this.evaluateOrderedCodes({
            codes,
            userId: params.userId,
            tier: params.tier,
            cycle: String(params.cycle),
            paymentMethod: params.paymentMethod,
            countryCode: params.countryCode,
            baseUsd: params.baseUsd,
            isUpgrading: params.isUpgrading,
            minPayableUsd: params.minPayableUsd ?? 0.5,
        });

        const appliedCoupons = evaluated.pricing.breakdown.map((b) => {
            const match = evaluated.validCoupons.find((v) => v.entity.id === b.couponId);
            return {
                ...b,
                normalizedCode: match?.normalizedCode || b.codeMasked,
            };
        });

        return {
            originalUsd: evaluated.pricing.originalUsd,
            totalDiscountUsd: evaluated.pricing.totalDiscountUsd,
            finalUsd: evaluated.pricing.finalUsd,
            appliedCoupons,
            ignoredInvalidCount: evaluated.invalidCodes.length,
        };
    }

    async reserveRedemptionsForSubscription(params: {
        subscriptionId: string;
        paymentReference: string;
        userId: string;
        tier: string;
        cycle: string;
        paymentMethod: string;
        countryCode?: string | null;
        clientIp?: string | null;
        resolution: AuthoritativeCheckoutCouponResult;
    }): Promise<void> {
        if (!params.resolution?.appliedCoupons?.length) return;
        let runningOriginal = params.resolution.originalUsd;
        const rows = params.resolution.appliedCoupons.map((applied) => {
            const after = Number(Math.max(0, runningOriginal - applied.discountUsd).toFixed(2));
            const row = this.redemptionRepo.create({
                couponId: applied.couponId,
                userId: params.userId,
                subscriptionId: params.subscriptionId,
                paymentReference: params.paymentReference,
                status: CouponRedemptionStatus.RESERVED,
                originalAmountUsd: runningOriginal,
                discountAmountUsd: applied.discountUsd,
                finalAmountUsd: after,
                billingCycle: String(params.cycle || '').toUpperCase(),
                planTier: String(params.tier || '').toUpperCase(),
                paymentMethod: String(params.paymentMethod || '').toLowerCase(),
                countryCode: params.countryCode ? String(params.countryCode).toUpperCase().slice(0, 8) : null,
                clientIp: params.clientIp ? String(params.clientIp).slice(0, 64) : null,
            });
            runningOriginal = after;
            return row;
        });

        await this.redemptionRepo.save(rows);
    }

    /**
     * Atomically confirms reserved coupon redemptions on successful payment activation
     * and auto-exhausts coupons whose global redemption limit has been reached.
     */
    async confirmRedemptionsForSubscription(subscriptionId: string): Promise<void> {
        if (!subscriptionId) return;
        await this.couponRepo.manager.transaction(async (manager) => {
            const reserved = await manager.find(CouponRedemptionEntity, {
                where: { subscriptionId, status: CouponRedemptionStatus.RESERVED },
                lock: { mode: 'pessimistic_write' },
            });
            if (reserved.length === 0) return;

            const now = new Date();
            for (const row of reserved) {
                row.status = CouponRedemptionStatus.CONFIRMED;
                row.confirmedAt = now;
                await manager.save(CouponRedemptionEntity, row);

                const coupon = await manager.findOne(DiscountCouponEntity, {
                    where: { id: row.couponId },
                    lock: { mode: 'pessimistic_write' },
                });
                if (!coupon) continue;

                coupon.confirmedRedemptionsCount = Number(coupon.confirmedRedemptionsCount || 0) + 1;
                if (
                    coupon.maxTotalRedemptions !== null &&
                    coupon.maxTotalRedemptions !== undefined &&
                    coupon.confirmedRedemptionsCount >= Number(coupon.maxTotalRedemptions)
                ) {
                    coupon.status = CouponStatus.EXHAUSTED;
                }
                await manager.save(DiscountCouponEntity, coupon);
            }
        });
    }

    /**
     * Releases reserved redemptions when a pending payment fails, expires, or is cancelled.
     */
    async releaseRedemptionsForSubscription(subscriptionId: string): Promise<void> {
        if (!subscriptionId) return;
        await this.redemptionRepo
            .createQueryBuilder()
            .update(CouponRedemptionEntity)
            .set({
                status: CouponRedemptionStatus.RELEASED,
                releasedAt: new Date(),
            })
            .where('subscription_id = :subscriptionId', { subscriptionId })
            .andWhere('status = :status', { status: CouponRedemptionStatus.RESERVED })
            .execute()
            .catch(() => {});
    }

    // ==================== ADMIN MANAGEMENT ====================

    generateRandomCode(prefix = 'TOREX'): string {
        const cleanPrefix = normalizeCouponCode(prefix).slice(0, 8) || 'TOREX';
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const bytes = randomBytes(6);
        let suffix = '';
        for (let i = 0; i < 6; i++) {
            suffix += alphabet[bytes[i] % alphabet.length];
        }
        return `${cleanPrefix}-${suffix}`;
    }

    private sanitizeAdminCouponInput(dto: UpsertAdminCouponDto, isUpdate = false) {
        const discountType =
            dto.discountType === CouponDiscountType.FIXED_USD
                ? CouponDiscountType.FIXED_USD
                : CouponDiscountType.PERCENTAGE;
        const discountValue = Number(dto.discountValue);
        if (!Number.isFinite(discountValue) || discountValue <= 0) {
            throw new BadRequestException('Valor do desconto deve ser maior que zero.');
        }
        if (discountType === CouponDiscountType.PERCENTAGE && discountValue > 99) {
            throw new BadRequestException('Desconto percentual deve estar entre 1% e 99%.');
        }
        if (discountType === CouponDiscountType.FIXED_USD && discountValue > 5000) {
            throw new BadRequestException('Valor fixo máximo permitido é $5000 USD.');
        }

        const audiences = Array.isArray(dto.allowedAudiences)
            ? dto.allowedAudiences.filter((a) => VALID_AUDIENCES.has(a))
            : [];
        const resolvedAudiences: CouponAudienceRule[] =
            audiences.length > 0 ? Array.from(new Set(audiences)) : ['ALL'];

        const maxUsesPerUser = Math.max(
            1,
            Math.min(100, Math.floor(Number(dto.maxUsesPerUser ?? 1) || 1)),
        );
        const maxTotalRedemptions =
            dto.maxTotalRedemptions !== null &&
            dto.maxTotalRedemptions !== undefined &&
            Number(dto.maxTotalRedemptions) > 0
                ? Math.floor(Number(dto.maxTotalRedemptions))
                : null;

        const maxDiscountUsd =
            dto.maxDiscountUsd !== null &&
            dto.maxDiscountUsd !== undefined &&
            Number(dto.maxDiscountUsd) > 0
                ? Number(Number(dto.maxDiscountUsd).toFixed(2))
                : null;
        const minOrderUsd =
            dto.minOrderUsd !== null &&
            dto.minOrderUsd !== undefined &&
            Number(dto.minOrderUsd) > 0
                ? Number(Number(dto.minOrderUsd).toFixed(2))
                : null;

        const minAccountAgeDays =
            dto.minAccountAgeDays !== null &&
            dto.minAccountAgeDays !== undefined &&
            Number(dto.minAccountAgeDays) > 0
                ? Math.floor(Number(dto.minAccountAgeDays))
                : null;

        const allowedBillingCycles = Array.isArray(dto.allowedBillingCycles)
            ? Array.from(
                  new Set(
                      dto.allowedBillingCycles
                          .map((c) => String(c).trim().toUpperCase())
                          .filter((c) => ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'].includes(c)),
                  ),
              )
            : [];

        const allowedPlanTiers = Array.isArray(dto.allowedPlanTiers)
            ? Array.from(
                  new Set(
                      dto.allowedPlanTiers
                          .map((t) => String(t).trim().toUpperCase())
                          .filter((t) => ['BASIC', 'PRO', 'PREMIUM'].includes(t)),
                  ),
              )
            : [];

        const allowedPaymentMethods = Array.isArray(dto.allowedPaymentMethods)
            ? Array.from(
                  new Set(
                      dto.allowedPaymentMethods
                          .map((m) => String(m).trim().toLowerCase())
                          .filter(Boolean),
                  ),
              )
            : [];

        const allowedCountries = Array.isArray(dto.allowedCountries)
            ? Array.from(
                  new Set(
                      dto.allowedCountries
                          .map((c) => String(c).trim().toUpperCase())
                          .filter((c) => /^[A-Z]{2}$/.test(c)),
                  ),
              )
            : [];

        const allowedHourStartUtc =
            dto.allowedHourStartUtc !== null &&
            dto.allowedHourStartUtc !== undefined &&
            String(dto.allowedHourStartUtc) !== ''
                ? Math.max(0, Math.min(23, Math.floor(Number(dto.allowedHourStartUtc))))
                : null;
        const allowedHourEndUtc =
            dto.allowedHourEndUtc !== null &&
            dto.allowedHourEndUtc !== undefined &&
            String(dto.allowedHourEndUtc) !== ''
                ? Math.max(0, Math.min(23, Math.floor(Number(dto.allowedHourEndUtc))))
                : null;

        const allowedDaysOfWeekUtc = Array.isArray(dto.allowedDaysOfWeekUtc)
            ? Array.from(
                  new Set(
                      dto.allowedDaysOfWeekUtc
                          .map((d) => Number(d))
                          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
                  ),
              ).sort()
            : [];

        const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
        const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
        if (startsAt && Number.isNaN(startsAt.getTime())) {
            throw new BadRequestException('Data de início inválida.');
        }
        if (expiresAt && Number.isNaN(expiresAt.getTime())) {
            throw new BadRequestException('Data de expiração inválida.');
        }
        if (startsAt && expiresAt && startsAt.getTime() >= expiresAt.getTime()) {
            throw new BadRequestException('A data de expiração deve ser posterior à data de início.');
        }

        const stackGroup = dto.stackGroup ? String(dto.stackGroup).trim().slice(0, 48) : null;
        const name = dto.name ? String(dto.name).trim().slice(0, 120) : null;

        const result: Partial<DiscountCouponEntity> = {
            name,
            discountType,
            discountValue: Number(discountValue.toFixed(2)),
            maxDiscountUsd,
            minOrderUsd,
            maxTotalRedemptions,
            allowedAudiences: resolvedAudiences,
            minAccountAgeDays,
            maxUsesPerUser,
            isStackable: Boolean(dto.isStackable),
            stackGroup,
            allowedBillingCycles,
            allowedPlanTiers,
            allowedPaymentMethods,
            allowedCountries,
            allowedHourStartUtc,
            allowedHourEndUtc,
            allowedDaysOfWeekUtc,
            startsAt,
            expiresAt,
        };

        if (!isUpdate || dto.status) {
            result.status = dto.status || CouponStatus.ACTIVE;
        }
        return result;
    }

    private formatAdminCoupon(entity: DiscountCouponEntity, revealCode: boolean, stats?: {
        totalDiscountUsd: number;
        totalRevenueUsd: number;
        reservedCount: number;
    }) {
        const secret = this.getCouponSecret();
        const now = Date.now();
        let effectiveStatus = entity.status;
        if (
            effectiveStatus === CouponStatus.ACTIVE &&
            entity.expiresAt &&
            new Date(entity.expiresAt).getTime() <= now
        ) {
            effectiveStatus = CouponStatus.EXPIRED;
        }
        if (
            effectiveStatus === CouponStatus.ACTIVE &&
            entity.maxTotalRedemptions !== null &&
            entity.maxTotalRedemptions !== undefined &&
            Number(entity.confirmedRedemptionsCount || 0) >= Number(entity.maxTotalRedemptions)
        ) {
            effectiveStatus = CouponStatus.EXHAUSTED;
        }

        return {
            id: entity.id,
            code: revealCode ? decryptCouponCode(entity.codeEncrypted, secret) || entity.codeMasked : entity.codeMasked,
            codeMasked: entity.codeMasked,
            name: entity.name,
            status: effectiveStatus,
            rawStatus: entity.status,
            discountType: entity.discountType,
            discountValue: Number(entity.discountValue),
            maxDiscountUsd: entity.maxDiscountUsd !== null ? Number(entity.maxDiscountUsd) : null,
            minOrderUsd: entity.minOrderUsd !== null ? Number(entity.minOrderUsd) : null,
            maxTotalRedemptions: entity.maxTotalRedemptions,
            confirmedRedemptionsCount: Number(entity.confirmedRedemptionsCount || 0),
            reservedCount: stats?.reservedCount ?? 0,
            totalDiscountGivenUsd: stats?.totalDiscountUsd ?? 0,
            totalRevenueGeneratedUsd: stats?.totalRevenueUsd ?? 0,
            allowedAudiences: entity.allowedAudiences || ['ALL'],
            minAccountAgeDays: entity.minAccountAgeDays,
            maxUsesPerUser: entity.maxUsesPerUser,
            isStackable: entity.isStackable,
            stackGroup: entity.stackGroup,
            allowedBillingCycles: entity.allowedBillingCycles || [],
            allowedPlanTiers: entity.allowedPlanTiers || [],
            allowedPaymentMethods: entity.allowedPaymentMethods || [],
            allowedCountries: entity.allowedCountries || [],
            allowedHourStartUtc: entity.allowedHourStartUtc,
            allowedHourEndUtc: entity.allowedHourEndUtc,
            allowedDaysOfWeekUtc: entity.allowedDaysOfWeekUtc || [],
            startsAt: entity.startsAt,
            expiresAt: entity.expiresAt,
            createdByAdminEmail: entity.createdByAdminEmail,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }

    async listAdminCoupons(revealCodes = true) {
        const coupons = await this.couponRepo.find({ order: { createdAt: 'DESC' }, take: 200 });
        const reservationCutoff = new Date(Date.now() - COUPON_RESERVATION_TTL_MS);

        const aggRows = await this.redemptionRepo
            .createQueryBuilder('r')
            .select('r.coupon_id', 'couponId')
            .addSelect(
                `COALESCE(SUM(CASE WHEN r.status = 'CONFIRMED' THEN r.discount_amount_usd ELSE 0 END), 0)`,
                'totalDiscountUsd',
            )
            .addSelect(
                `COALESCE(SUM(CASE WHEN r.status = 'CONFIRMED' THEN r.final_amount_usd ELSE 0 END), 0)`,
                'totalRevenueUsd',
            )
            .addSelect(
                `COUNT(CASE WHEN r.status = 'RESERVED' AND r.created_at > :cutoff THEN 1 END)`,
                'reservedCount',
            )
            .setParameter('cutoff', reservationCutoff)
            .groupBy('r.coupon_id')
            .getRawMany();

        const statsByCoupon = new Map<
            string,
            { totalDiscountUsd: number; totalRevenueUsd: number; reservedCount: number }
        >();
        for (const row of aggRows) {
            statsByCoupon.set(row.couponId, {
                totalDiscountUsd: Number(Number(row.totalDiscountUsd || 0).toFixed(2)),
                totalRevenueUsd: Number(Number(row.totalRevenueUsd || 0).toFixed(2)),
                reservedCount: Number(row.reservedCount || 0),
            });
        }

        const formatted = coupons.map((c) =>
            this.formatAdminCoupon(c, revealCodes, statsByCoupon.get(c.id)),
        );

        const summary = {
            totalCoupons: formatted.length,
            activeCoupons: formatted.filter((c) => c.status === CouponStatus.ACTIVE).length,
            exhaustedOrExpired: formatted.filter(
                (c) => c.status === CouponStatus.EXHAUSTED || c.status === CouponStatus.EXPIRED,
            ).length,
            totalConfirmedRedemptions: formatted.reduce((s, c) => s + c.confirmedRedemptionsCount, 0),
            totalDiscountGivenUsd: Number(
                formatted.reduce((s, c) => s + c.totalDiscountGivenUsd, 0).toFixed(2),
            ),
            totalRevenueGeneratedUsd: Number(
                formatted.reduce((s, c) => s + c.totalRevenueGeneratedUsd, 0).toFixed(2),
            ),
        };

        return { summary, coupons: formatted };
    }

    async createAdminCoupon(dto: UpsertAdminCouponDto, adminEmail?: string) {
        const normalizedCode = normalizeCouponCode(dto.code || this.generateRandomCode());
        if (!isValidCouponCodeFormat(normalizedCode)) {
            throw new BadRequestException(
                'Código do cupom inválido. Use 3 a 32 caracteres (A-Z, 0-9, _ ou -).',
            );
        }

        const secret = this.getCouponSecret();
        const codeHash = hashCouponCode(normalizedCode, secret);
        const existing = await this.couponRepo.findOne({ where: { codeHash } });
        if (existing) {
            throw new ConflictException('Já existe um cupom cadastrado com este código.');
        }

        const fields = this.sanitizeAdminCouponInput(dto, false);
        const entity = this.couponRepo.create({
            ...fields,
            codeHash,
            codeEncrypted: encryptCouponCode(normalizedCode, secret),
            codeMasked: maskCouponCode(normalizedCode),
            confirmedRedemptionsCount: 0,
            createdByAdminEmail: adminEmail || null,
        });

        const saved = await this.couponRepo.save(entity);
        return this.formatAdminCoupon(saved, true);
    }

    async updateAdminCoupon(id: string, dto: Partial<UpsertAdminCouponDto>) {
        const existing = await this.couponRepo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException('Cupom não encontrado.');
        }

        const mergedDto: UpsertAdminCouponDto = {
            name: dto.name !== undefined ? dto.name : existing.name,
            status: dto.status ?? existing.status,
            discountType: dto.discountType ?? existing.discountType,
            discountValue: dto.discountValue ?? Number(existing.discountValue),
            maxDiscountUsd: dto.maxDiscountUsd !== undefined ? dto.maxDiscountUsd : existing.maxDiscountUsd,
            minOrderUsd: dto.minOrderUsd !== undefined ? dto.minOrderUsd : existing.minOrderUsd,
            maxTotalRedemptions:
                dto.maxTotalRedemptions !== undefined
                    ? dto.maxTotalRedemptions
                    : existing.maxTotalRedemptions,
            allowedAudiences: dto.allowedAudiences ?? existing.allowedAudiences,
            minAccountAgeDays:
                dto.minAccountAgeDays !== undefined
                    ? dto.minAccountAgeDays
                    : existing.minAccountAgeDays,
            maxUsesPerUser: dto.maxUsesPerUser ?? existing.maxUsesPerUser,
            isStackable: dto.isStackable ?? existing.isStackable,
            stackGroup: dto.stackGroup !== undefined ? dto.stackGroup : existing.stackGroup,
            allowedBillingCycles: dto.allowedBillingCycles ?? existing.allowedBillingCycles,
            allowedPlanTiers: dto.allowedPlanTiers ?? existing.allowedPlanTiers,
            allowedPaymentMethods: dto.allowedPaymentMethods ?? existing.allowedPaymentMethods,
            allowedCountries: dto.allowedCountries ?? existing.allowedCountries,
            allowedHourStartUtc:
                dto.allowedHourStartUtc !== undefined
                    ? dto.allowedHourStartUtc
                    : existing.allowedHourStartUtc,
            allowedHourEndUtc:
                dto.allowedHourEndUtc !== undefined
                    ? dto.allowedHourEndUtc
                    : existing.allowedHourEndUtc,
            allowedDaysOfWeekUtc: dto.allowedDaysOfWeekUtc ?? existing.allowedDaysOfWeekUtc,
            startsAt:
                dto.startsAt !== undefined
                    ? dto.startsAt
                    : existing.startsAt
                      ? existing.startsAt.toISOString()
                      : null,
            expiresAt:
                dto.expiresAt !== undefined
                    ? dto.expiresAt
                    : existing.expiresAt
                      ? existing.expiresAt.toISOString()
                      : null,
        };

        const fields = this.sanitizeAdminCouponInput(mergedDto, true);
        Object.assign(existing, fields);

        // If admin increased maxTotalRedemptions above confirmed count and resumed coupon, ensure ACTIVE
        if (
            existing.status === CouponStatus.EXHAUSTED &&
            (existing.maxTotalRedemptions === null ||
                existing.confirmedRedemptionsCount < existing.maxTotalRedemptions)
        ) {
            existing.status = dto.status || CouponStatus.ACTIVE;
        }

        const saved = await this.couponRepo.save(existing);
        return this.formatAdminCoupon(saved, true);
    }

    async deleteOrArchiveAdminCoupon(id: string) {
        const existing = await this.couponRepo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException('Cupom não encontrado.');
        }

        const confirmedCount = await this.redemptionRepo.count({
            where: { couponId: id, status: CouponRedemptionStatus.CONFIRMED },
        });
        if (confirmedCount > 0) {
            existing.status = CouponStatus.PAUSED;
            await this.couponRepo.save(existing);
            return {
                archived: true,
                deleted: false,
                message: 'Cupom pausado para preservar auditoria financeira de resgates confirmados.',
            };
        }

        await this.couponRepo.remove(existing);
        return { archived: false, deleted: true, message: 'Cupom removido com sucesso.' };
    }

    async getCouponRedemptions(couponId: string) {
        const existing = await this.couponRepo.findOne({ where: { id: couponId } });
        if (!existing) {
            throw new NotFoundException('Cupom não encontrado.');
        }

        const redemptions = await this.redemptionRepo.find({
            where: { couponId },
            order: { createdAt: 'DESC' },
            take: 150,
        });

        const userIds = Array.from(new Set(redemptions.map((r) => r.userId).filter(Boolean)));
        const users = userIds.length
            ? await this.userRepo.find({
                  where: { id: In(userIds) },
                  select: ['id', 'email', 'name', 'username'],
              })
            : [];
        const userMap = new Map(users.map((u) => [u.id, u]));

        return {
            couponId: existing.id,
            codeMasked: existing.codeMasked,
            redemptions: redemptions.map((r) => {
                const u = userMap.get(r.userId);
                return {
                    id: r.id,
                    userId: r.userId,
                    userEmail: u?.email || '-',
                    userName: u?.name || u?.username || 'Cliente',
                    subscriptionId: r.subscriptionId,
                    paymentReference: r.paymentReference,
                    status: r.status,
                    originalAmountUsd: Number(r.originalAmountUsd),
                    discountAmountUsd: Number(r.discountAmountUsd),
                    finalAmountUsd: Number(r.finalAmountUsd),
                    billingCycle: r.billingCycle,
                    planTier: r.planTier,
                    paymentMethod: r.paymentMethod,
                    countryCode: r.countryCode,
                    createdAt: r.createdAt,
                    confirmedAt: r.confirmedAt,
                    releasedAt: r.releasedAt,
                };
            }),
        };
    }
}
