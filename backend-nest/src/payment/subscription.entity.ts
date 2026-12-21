import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';
import { UserEntity } from '../users/user.entity';
import { SubscriptionPlanConfig } from './subscription-plan.entity';

export enum SubscriptionStatus {
    APPROVAL_PENDING = 'APPROVAL_PENDING',
    APPROVED = 'APPROVED',
    ACTIVE = 'ACTIVE',
    SCHEDULED = 'SCHEDULED',
    SUSPENDED = 'SUSPENDED',
    CANCELLED = 'CANCELLED',
    EXPIRED = 'EXPIRED',
}

export enum SubscriptionCycle {
    WEEKLY = 'WEEKLY',
    BIWEEKLY = 'BIWEEKLY',
    MONTHLY = 'MONTHLY',
    QUARTERLY = 'QUARTERLY',
    YEARLY = 'YEARLY',
    /** @deprecated Kept strictly for reading historical DB rows. */
    BIENNIAL = 'BIENNIAL',
}

@Entity('subscriptions')
@Index(['userId', 'status', 'currentPeriodEnd'])
@Index(['paymentReference'])
@Index(['externalTransactionId'])
@Index(['paymentGateway', 'status'])
export class Subscription {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => UserEntity, (user) => user.subscriptions)
    @JoinColumn({ name: 'userId' })
    user: UserEntity;

    @Column()
    userId: string;

    @ManyToOne(() => SubscriptionPlanConfig)
    @JoinColumn({ name: 'planConfigId' })
    planConfig: SubscriptionPlanConfig;

    @Column()
    planConfigId: string;

    @Column({ nullable: true })
    paymentReference: string;

    @Column({ name: 'debitoTransactionId', type: 'varchar', nullable: true })
    externalTransactionId: string | null;

    @Column({
        type: 'enum',
        enum: SubscriptionStatus,
        default: SubscriptionStatus.APPROVAL_PENDING,
    })
    status: SubscriptionStatus;

    @Column({
        type: 'enum',
        enum: SubscriptionCycle,
        default: SubscriptionCycle.MONTHLY,
    })
    cycle: SubscriptionCycle;

    @Column({ type: 'timestamp', nullable: true })
    currentPeriodEnd: Date;

    @Column({ name: 'scheduled_start_at', type: 'timestamp', nullable: true })
    scheduledStartAt?: Date | null;
    
    @Column({ default: false })
    followUpSent: boolean;

    @Column({ nullable: true })
    paymentMethod: string;

    @Column({ name: 'payment_gateway', type: 'varchar', length: 32, nullable: true })
    paymentGateway: string | null;

    @Column({ name: 'amount_usd', type: 'decimal', precision: 10, scale: 2, nullable: true })
    amountUsd: number | null;

    @Column({ name: 'charged_amount', type: 'decimal', precision: 14, scale: 4, nullable: true })
    chargedAmount: number | null;

    @Column({ name: 'charged_currency', type: 'varchar', length: 16, nullable: true })
    chargedCurrency: string | null;

    @Column({ name: 'fx_rate_used', type: 'decimal', precision: 12, scale: 4, nullable: true })
    fxRateUsed: number | null;

    @Column({ name: 'gateway_metadata', type: 'jsonb', nullable: true })
    gatewayMetadata: Record<string, any> | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
