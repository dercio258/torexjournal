import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('company_monthly_payouts')
@Index(['monthKey', 'memberId'], { unique: true })
export class CompanyMonthlyPayoutEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'month_key', type: 'varchar', length: 7 })
    monthKey: string;

    @Column({ name: 'member_id', type: 'uuid' })
    memberId: string;

    @Column({ name: 'member_name', type: 'varchar', length: 140 })
    memberName: string;

    @Column({ name: 'member_type', type: 'varchar', length: 24 })
    memberType: string;

    @Column({ name: 'role_title', type: 'varchar', length: 120 })
    roleTitle: string;

    @Column({ name: 'base_revenue_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    baseRevenueUsd: number;

    @Column({ name: 'net_profit_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    netProfitUsd: number;

    @Column({ name: 'fixed_salary_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    fixedSalaryUsd: number;

    @Column({ name: 'percentage_applied', type: 'decimal', precision: 6, scale: 2, default: 0 })
    percentageApplied: number;

    @Column({ name: 'share_base', type: 'varchar', length: 24, default: 'NET_PROFIT' })
    shareBase: string;

    @Column({ name: 'share_amount_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    shareAmountUsd: number;

    @Column({ name: 'bonus_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    bonusUsd: number;

    @Column({ name: 'deduction_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    deductionUsd: number;

    @Column({ name: 'total_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    totalUsd: number;

    @Column({ name: 'local_currency', type: 'varchar', length: 10, default: 'USD' })
    localCurrency: string;

    @Column({ name: 'fx_rate_used', type: 'decimal', precision: 12, scale: 4, default: 1 })
    fxRateUsed: number;

    @Column({ name: 'total_local', type: 'decimal', precision: 14, scale: 2, default: 0 })
    totalLocal: number;

    @Column({ type: 'varchar', length: 16, default: 'DRAFT' })
    status: 'DRAFT' | 'APPROVED' | 'PAID' | string;

    @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
    paidAt: Date | null;

    @Column({ name: 'payment_reference', type: 'varchar', length: 120, nullable: true })
    paymentReference: string | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
