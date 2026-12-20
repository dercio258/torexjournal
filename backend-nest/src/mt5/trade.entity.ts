import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ValueTransformer } from 'typeorm';

export class ColumnNumericTransformer implements ValueTransformer {
    to(data?: number | null): number | null | undefined {
        // Keep `undefined` as-is so TypeORM emits DEFAULT for omitted columns
        // (e.g. commission/swap/fees default 0). Mapping it to null forced an
        // explicit NULL and violated NOT NULL constraints on partial upserts.
        if (data === undefined) return undefined;
        if (data === null) return null;
        const num = Number(data);
        return Number.isNaN(num) ? null : num;
    }
    from(data?: string | number | null): number | null {
        if (data === null || data === undefined) return null;
        const parsed = parseFloat(String(data));
        return isNaN(parsed) ? null : parsed;
    }
}

const numericTransformer = new ColumnNumericTransformer();

@Entity('trades')
@Index(['accountId', 'contractId'], { unique: true })
@Index(['accountId', 'status', 'closeTime'])
@Index(['accountId', 'ticket'])
@Index(['accountId', 'symbol'])
@Index(['accountId', 'closeTime'])
@Index(['accountId', 'status'])
@Index(['closeTime'])
@Index(['importLogId'])
export class TradeEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'account_id' })
    accountId: string;

    @Column({ nullable: true })
    ticket: string;

    @Column({ nullable: true })
    contractId: string; // Deriv contract_id or MT5 positionId/ticket

    @Column({ nullable: true })
    buyTransactionId: string;

    @Column({ nullable: true })
    sellTransactionId: string;

    @Column()
    symbol: string;

    @Column()
    type: string;

    @Column('decimal', { precision: 18, scale: 4, transformer: numericTransformer })
    volume: number;

    @Column('decimal', { precision: 18, scale: 5, name: 'open_price', transformer: numericTransformer })
    openPrice: number;

    @Column('decimal', { precision: 18, scale: 5, name: 'close_price', transformer: numericTransformer })
    closePrice: number;

    @Column('decimal', { precision: 18, scale: 2, transformer: numericTransformer })
    profit: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: numericTransformer })
    sl: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: numericTransformer })
    tp: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'initial_sl', transformer: numericTransformer })
    initialSl: number | null;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'initial_tp', transformer: numericTransformer })
    initialTp: number | null;

    @Column({ type: 'varchar', length: 32, nullable: true, name: 'close_reason' })
    closeReason: string | null;

    @Column({ type: 'varchar', length: 32, nullable: true, name: 'order_type' })
    orderType: string | null;

    @Column('decimal', { precision: 15, scale: 2, nullable: true, name: 'balance_at_open', transformer: numericTransformer })
    balanceAtOpen: number | null;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, name: 'planned_risk_usd', transformer: numericTransformer })
    plannedRiskUsd: number | null;

    @Column('decimal', { precision: 10, scale: 4, nullable: true, name: 'planned_risk_pct', transformer: numericTransformer })
    plannedRiskPct: number | null;

    @Column('decimal', { precision: 10, scale: 3, nullable: true, name: 'r_multiple', transformer: numericTransformer })
    rMultiple: number | null;

    @Column('decimal', { precision: 12, scale: 4, nullable: true, name: 'spread_at_open', transformer: numericTransformer })
    spreadAtOpen: number | null;

    @Column('decimal', { precision: 12, scale: 4, nullable: true, name: 'slippage_pips', transformer: numericTransformer })
    slippagePips: number | null;

    @Column({ type: 'varchar', length: 24, nullable: true, name: 'trend_alignment' })
    trendAlignment: string | null;

    @Column({ type: 'varchar', length: 24, nullable: true, name: 'volatility_regime' })
    volatilityRegime: string | null;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'atr_at_open', transformer: numericTransformer })
    atrAtOpen: number | null;

    @Column('decimal', { precision: 10, scale: 3, nullable: true, name: 'sl_to_atr_ratio', transformer: numericTransformer })
    slToAtrRatio: number | null;

    @Column('decimal', { precision: 18, scale: 2, default: 0, transformer: numericTransformer })
    commission: number;

    @Column('decimal', { precision: 18, scale: 2, default: 0, transformer: numericTransformer })
    swap: number;

    @Column('decimal', { precision: 20, scale: 2, nullable: true, transformer: numericTransformer })
    grossResult: number;

    @Column('decimal', { precision: 20, scale: 2, nullable: true, transformer: numericTransformer })
    netPnl: number;

    @Column('decimal', { precision: 18, scale: 2, default: 0, transformer: numericTransformer })
    fees: number;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: numericTransformer })
    mfe: number | null;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: numericTransformer })
    mae: number | null;

    @Column({ length: 10, nullable: true })
    currency: string;

    @Column({ type: 'timestamp', name: 'open_time', nullable: true })
    openTime: Date;

    @Column({ type: 'timestamp', name: 'close_time', nullable: true })
    closeTime: Date;

    @Column({ default: 'CLOSED' })
    status: string;

    @Column({ nullable: true })
    magic: number;

    @Column({ nullable: true })
    comment: string;

    @Column({ nullable: true })
    session: string;

    @Column({ nullable: true })
    mood: string;

    @Column({ nullable: true, type: 'int' })
    rating: number;

    @Column({ nullable: true })
    setup: string;

    @Column({ nullable: true, type: 'text' })
    lesson: string;

    @Column('text', { array: true, nullable: true })
    tags: string[];

    @Column({ type: 'jsonb', nullable: true })
    qualityFlags: any;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: numericTransformer })
    entrySpot: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: numericTransformer })
    exitSpot: number;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: numericTransformer })
    buyPrice: number;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: numericTransformer })
    sellPrice: number;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: numericTransformer })
    payout: number;

    @Column({ type: 'enum', enum: ['ok', 'partial', 'broken'], default: 'ok' })
    dataQuality: string;

    @Column({ default: false })
    syntheticTxid: boolean;

    @Column({ type: 'int', nullable: true, name: 'import_log_id' })
    importLogId: number | null;

    @CreateDateColumn()
    created_at: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
