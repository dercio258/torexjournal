import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

export enum CouponDiscountType {
    PERCENTAGE = 'PERCENTAGE',
    FIXED_USD = 'FIXED_USD',
}

export enum CouponStatus {
    ACTIVE = 'ACTIVE',
    PAUSED = 'PAUSED',
    EXHAUSTED = 'EXHAUSTED',
    EXPIRED = 'EXPIRED',
}

export type CouponAudienceRule =
    | 'ALL'
    | 'REGISTERED_30D_PLUS'
    | 'NEW_USERS_30D'
    | 'ACTIVE_PLAN'
    | 'EXPIRED_PLAN'
    | 'UPGRADING'
    | 'FIRST_PURCHASE';

@Entity('discount_coupons')
@Index(['codeHash'], { unique: true })
@Index(['status', 'expiresAt'])
export class DiscountCouponEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /**
     * HMAC-SHA256 hex digest of the normalized uppercase coupon code.
     * Used for constant-time secure lookups without storing plaintext codes in indexes.
     */
    @Column({ name: 'code_hash', type: 'varchar', length: 64, unique: true })
    codeHash: string;

    /**
     * AES-256-GCM encrypted coupon code (readable only by backend for Super Admin display).
     */
    @Column({ name: 'code_encrypted', type: 'text' })
    codeEncrypted: string;

    /**
     * Safe masked preview for audit logs and read-only Auditor role (e.g., "TOR***25").
     */
    @Column({ name: 'code_masked', type: 'varchar', length: 32 })
    codeMasked: string;

    @Column({ type: 'varchar', length: 120, nullable: true })
    name: string | null;

    @Column({ type: 'varchar', length: 24, default: CouponStatus.ACTIVE })
    status: CouponStatus;

    @Column({ name: 'discount_type', type: 'varchar', length: 24, default: CouponDiscountType.PERCENTAGE })
    discountType: CouponDiscountType;

    @Column({ name: 'discount_value', type: 'decimal', precision: 10, scale: 2 })
    discountValue: number;

    @Column({ name: 'max_discount_usd', type: 'decimal', precision: 10, scale: 2, nullable: true })
    maxDiscountUsd: number | null;

    @Column({ name: 'min_order_usd', type: 'decimal', precision: 10, scale: 2, nullable: true })
    minOrderUsd: number | null;

    /** Rule 1: Global confirmed payment redemption cap (null = unlimited). */
    @Column({ name: 'max_total_redemptions', type: 'int', nullable: true })
    maxTotalRedemptions: number | null;

    @Column({ name: 'confirmed_redemptions_count', type: 'int', default: 0 })
    confirmedRedemptionsCount: number;

    /** Rule 2: Eligible user audiences (empty or ['ALL'] allows everyone). */
    @Column({ name: 'allowed_audiences', type: 'jsonb', default: () => `'["ALL"]'` })
    allowedAudiences: CouponAudienceRule[];

    @Column({ name: 'min_account_age_days', type: 'int', nullable: true })
    minAccountAgeDays: number | null;

    /** Rule 3: Maximum redemptions allowed per individual user. */
    @Column({ name: 'max_uses_per_user', type: 'int', default: 1 })
    maxUsesPerUser: number;

    /** Rule 4: Whether this coupon can stack/cumulate with other stackable coupons. */
    @Column({ name: 'is_stackable', type: 'boolean', default: false })
    isStackable: boolean;

    @Column({ name: 'stack_group', type: 'varchar', length: 48, nullable: true })
    stackGroup: string | null;

    /** Rule 5: Billing cycle, plan tier, payment method, country & time-window segmentation. */
    @Column({ name: 'allowed_billing_cycles', type: 'jsonb', default: () => `'[]'` })
    allowedBillingCycles: string[];

    @Column({ name: 'allowed_plan_tiers', type: 'jsonb', default: () => `'[]'` })
    allowedPlanTiers: string[];

    @Column({ name: 'allowed_payment_methods', type: 'jsonb', default: () => `'[]'` })
    allowedPaymentMethods: string[];

    @Column({ name: 'allowed_countries', type: 'jsonb', default: () => `'[]'` })
    allowedCountries: string[];

    @Column({ name: 'allowed_hour_start_utc', type: 'int', nullable: true })
    allowedHourStartUtc: number | null;

    @Column({ name: 'allowed_hour_end_utc', type: 'int', nullable: true })
    allowedHourEndUtc: number | null;

    @Column({ name: 'allowed_days_of_week_utc', type: 'jsonb', default: () => `'[]'` })
    allowedDaysOfWeekUtc: number[];

    @Column({ name: 'starts_at', type: 'timestamp', nullable: true })
    startsAt: Date | null;

    @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
    expiresAt: Date | null;

    @Column({ name: 'created_by_admin_email', type: 'varchar', length: 160, nullable: true })
    createdByAdminEmail: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
