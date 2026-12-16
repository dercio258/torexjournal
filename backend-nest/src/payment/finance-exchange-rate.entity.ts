import {
    Entity,
    PrimaryColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';

export type ExchangeRateMode = 'AUTO' | 'MANUAL';

@Entity('finance_exchange_rates')
export class FinanceExchangeRateEntity {
    @PrimaryColumn({ type: 'varchar', length: 10 })
    code: string;

    @Column({ type: 'varchar', length: 80 })
    name: string;

    @Column({ type: 'varchar', length: 12, default: '' })
    symbol: string;

    @Column({ type: 'varchar', length: 16, default: 'AUTO' })
    mode: ExchangeRateMode;

    @Column({ name: 'manual_rate', type: 'decimal', precision: 12, scale: 4, nullable: true })
    manualRate: number | null;

    @Column({ name: 'market_rate', type: 'decimal', precision: 12, scale: 4, nullable: true })
    marketRate: number | null;

    @Column({ name: 'spread_percent', type: 'decimal', precision: 6, scale: 2, default: 0 })
    spreadPercent: number;

    @Column({ name: 'effective_rate', type: 'decimal', precision: 12, scale: 4 })
    effectiveRate: number;

    @Column({ type: 'varchar', length: 32, default: 'fallback' })
    source: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    notes: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
    lastSyncedAt: Date | null;

    @Column({ name: 'updated_by', type: 'varchar', length: 160, nullable: true })
    updatedBy: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
