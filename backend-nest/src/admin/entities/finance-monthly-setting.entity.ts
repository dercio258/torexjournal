import {
    Entity,
    PrimaryColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity('finance_monthly_settings')
export class FinanceMonthlySettingEntity {
    @PrimaryColumn({ name: 'month_key', type: 'varchar', length: 10 })
    monthKey: string;

    @Column({ name: 'monthly_goal_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    monthlyGoalUsd: number;

    @Column({ name: 'gateway_fee_percent', type: 'decimal', precision: 5, scale: 2, default: 3.5 })
    gatewayFeePercent: number;

    @Column({ name: 'opening_cash_balance_usd', type: 'decimal', precision: 14, scale: 2, default: 0 })
    openingCashBalanceUsd: number;

    @Column({ name: 'executive_note', type: 'text', nullable: true })
    executiveNote: string | null;

    @Column({ name: 'kpi_reset_at', type: 'timestamptz', nullable: true })
    kpiResetAt: Date | null;

    @Column({ name: 'updated_by', type: 'varchar', length: 160, nullable: true })
    updatedBy: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
