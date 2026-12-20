import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
    ManyToOne,
    JoinColumn,
} from 'typeorm';
import { DiscountCouponEntity } from './discount-coupon.entity';

export enum CouponRedemptionStatus {
    RESERVED = 'RESERVED',
    CONFIRMED = 'CONFIRMED',
    RELEASED = 'RELEASED',
}

@Entity('coupon_redemptions')
@Index(['couponId', 'userId', 'status'])
@Index(['subscriptionId'])
@Index(['paymentReference'])
export class CouponRedemptionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => DiscountCouponEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'coupon_id' })
    coupon: DiscountCouponEntity;

    @Column({ name: 'coupon_id', type: 'uuid' })
    couponId: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @Column({ name: 'subscription_id', type: 'uuid', nullable: true })
    subscriptionId: string | null;

    @Column({ name: 'payment_reference', type: 'varchar', length: 128, nullable: true })
    paymentReference: string | null;

    @Column({ type: 'varchar', length: 24, default: CouponRedemptionStatus.RESERVED })
    status: CouponRedemptionStatus;

    @Column({ name: 'original_amount_usd', type: 'decimal', precision: 10, scale: 2 })
    originalAmountUsd: number;

    @Column({ name: 'discount_amount_usd', type: 'decimal', precision: 10, scale: 2 })
    discountAmountUsd: number;

    @Column({ name: 'final_amount_usd', type: 'decimal', precision: 10, scale: 2 })
    finalAmountUsd: number;

    @Column({ name: 'billing_cycle', type: 'varchar', length: 24, nullable: true })
    billingCycle: string | null;

    @Column({ name: 'plan_tier', type: 'varchar', length: 24, nullable: true })
    planTier: string | null;

    @Column({ name: 'payment_method', type: 'varchar', length: 32, nullable: true })
    paymentMethod: string | null;

    @Column({ name: 'country_code', type: 'varchar', length: 8, nullable: true })
    countryCode: string | null;

    @Column({ name: 'client_ip', type: 'varchar', length: 64, nullable: true })
    clientIp: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @Column({ name: 'confirmed_at', type: 'timestamp', nullable: true })
    confirmedAt: Date | null;

    @Column({ name: 'released_at', type: 'timestamp', nullable: true })
    releasedAt: Date | null;
}
