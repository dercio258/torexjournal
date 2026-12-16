import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm';

export type FinancialLedgerEventType =
    | 'CHECKOUT_INITIATED'
    | 'PAYMENT_CONFIRMED'
    | 'PAYMENT_FAILED'
    | 'PAYMENT_EXPIRED'
    | 'MANUAL_GRANT'
    | 'MANUAL_APPROVAL'
    | 'TRIAL_GRANT'
    | 'REFUND'
    | 'CANCELLATION'
    | 'LEGACY_IMPORT';

export type FinancialLedgerBillingCategory = 'PAID' | 'FREE_TIER' | 'TRIAL' | 'REFUND';

export type FinancialLedgerSourceType = 'SUBSCRIPTION' | 'INVOICE' | 'LEGACY_PAYMENT';

export type FinancialLedgerActorType =
    | 'GATEWAY_WEBHOOK'
    | 'GATEWAY_POLL'
    | 'CUSTOMER_CHECKOUT'
    | 'ADMIN'
    | 'SYSTEM'
    | 'BACKFILL';

@Entity('financial_ledger_entries')
@Index(['subscriptionId'])
@Index(['userId'])
@Index(['paymentReference'])
@Index(['paymentGateway'])
@Index(['billingCategory'])
@Index(['occurredAt'])
export class FinancialLedgerEntryEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'sequence_no', type: 'bigint', generated: 'increment', nullable: true })
    sequenceNo?: string | null;

    @Column({ name: 'entry_key', type: 'varchar', length: 160, unique: true, nullable: true })
    entryKey: string | null;

    @Column({ name: 'event_type', type: 'varchar', length: 32 })
    eventType: FinancialLedgerEventType;

    @Column({ name: 'billing_category', type: 'varchar', length: 24 })
    billingCategory: FinancialLedgerBillingCategory;

    @Column({ name: 'counts_as_revenue', type: 'boolean', default: false })
    countsAsRevenue: boolean;

    @Column({ name: 'source_type', type: 'varchar', length: 24, default: 'SUBSCRIPTION' })
    sourceType: FinancialLedgerSourceType;

    @Column({ name: 'subscription_id', type: 'uuid', nullable: true })
    subscriptionId: string | null;

    @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
    invoiceId: string | null;

    @Column({ name: 'user_id', type: 'uuid', nullable: true })
    userId: string | null;

    @Column({ name: 'customer_name', type: 'varchar', length: 160, default: 'Cliente' })
    customerName: string;

    @Column({ name: 'customer_email', type: 'varchar', length: 180, default: '-' })
    customerEmail: string;

    @Column({ type: 'varchar', length: 40, default: 'BASIC' })
    tier: string;

    @Column({ type: 'varchar', length: 24, default: 'MONTHLY' })
    cycle: string;

    @Column({ name: 'payment_method', type: 'varchar', length: 40 })
    paymentMethod: string;

    @Column({ name: 'payment_gateway', type: 'varchar', length: 32 })
    paymentGateway: string;

    @Column({ name: 'payment_reference', type: 'varchar', length: 120, nullable: true })
    paymentReference: string | null;

    @Column({ name: 'external_transaction_id', type: 'varchar', length: 160, nullable: true })
    externalTransactionId: string | null;

    @Column({ name: 'nominal_amount_usd', type: 'decimal', precision: 10, scale: 2, default: 0 })
    nominalAmountUsd: number;

    @Column({ name: 'recognized_revenue_usd', type: 'decimal', precision: 10, scale: 2, default: 0 })
    recognizedRevenueUsd: number;

    @Column({ name: 'local_amount', type: 'decimal', precision: 14, scale: 4, nullable: true })
    localAmount: number | null;

    @Column({ name: 'local_currency', type: 'varchar', length: 16, nullable: true })
    localCurrency: string | null;

    @Column({ name: 'fx_rate_used', type: 'decimal', precision: 12, scale: 4, nullable: true })
    fxRateUsed: number | null;

    @Column({ name: 'actor_type', type: 'varchar', length: 32, default: 'SYSTEM' })
    actorType: FinancialLedgerActorType;

    @Column({ name: 'actor_email', type: 'varchar', length: 160, nullable: true })
    actorEmail: string | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @Column({ name: 'snapshot_metadata', type: 'jsonb', nullable: true })
    snapshotMetadata: Record<string, any> | null;

    @Column({ name: 'prev_hash', type: 'varchar', length: 64 })
    prevHash: string;

    @Column({ name: 'entry_hash', type: 'varchar', length: 64 })
    entryHash: string;

    @Column({ name: 'occurred_at', type: 'timestamptz' })
    occurredAt: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}
