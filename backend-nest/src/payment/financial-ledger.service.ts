import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import {
    FinancialLedgerActorType,
    FinancialLedgerBillingCategory,
    FinancialLedgerEntryEntity,
    FinancialLedgerEventType,
    FinancialLedgerSourceType,
} from './financial-ledger-entry.entity';
import { Subscription, SubscriptionCycle, SubscriptionStatus } from './subscription.entity';
import { SubscriptionPlanConfig } from './subscription-plan.entity';
import { PaymentEntity } from './payment.entity';
import {
    getSubscriptionBillingCategory,
    isNonPaidRevenueSubscription,
    isTrialOrFreeLegacyPayment,
    isTrialSubscription,
    resolveAuthoritativeGateway,
    resolveSubscriptionPaidAmountUsd,
    SubscriptionBillingCategory,
} from './subscription-revenue.util';

const GENESIS_HASH = '0'.repeat(64);
const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));

export interface FinancialLedgerHashParts {
    prevHash: string;
    occurredAt: string | Date;
    eventType: string;
    billingCategory: string;
    sourceType: string;
    subscriptionId?: string | null;
    invoiceId?: string | null;
    userId?: string | null;
    paymentMethod: string;
    paymentGateway: string;
    paymentReference?: string | null;
    nominalAmountUsd: number | string;
    recognizedRevenueUsd: number | string;
    localAmount?: number | string | null;
    localCurrency?: string | null;
}

export function computeFinancialLedgerEntryHash(parts: FinancialLedgerHashParts): string {
    const occurredIso = new Date(parts.occurredAt).toISOString();
    const nominalStr = Number(parts.nominalAmountUsd || 0).toFixed(2);
    const recognizedStr = Number(parts.recognizedRevenueUsd || 0).toFixed(2);
    const localStr =
        parts.localAmount !== null && parts.localAmount !== undefined && parts.localAmount !== ''
            ? Number(parts.localAmount).toFixed(4)
            : '';

    const canonical = [
        String(parts.prevHash || GENESIS_HASH),
        occurredIso,
        String(parts.eventType || '').trim().toUpperCase(),
        String(parts.billingCategory || '').trim().toUpperCase(),
        String(parts.sourceType || '').trim().toUpperCase(),
        parts.subscriptionId || '',
        parts.invoiceId || '',
        parts.userId || '',
        String(parts.paymentMethod || '').trim().toLowerCase(),
        String(parts.paymentGateway || '').trim().toLowerCase(),
        parts.paymentReference || '',
        nominalStr,
        recognizedStr,
        localStr,
        parts.localCurrency ? String(parts.localCurrency).trim().toUpperCase() : '',
    ].join('|');

    return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export interface LedgerChainVerificationResult {
    valid: boolean;
    checked: number;
    brokenAtId?: string;
}

export function verifyLedgerChain(
    entries: Array<{
        id: string;
        sequenceNo?: number | string | null;
        prevHash: string;
        entryHash: string;
        occurredAt: string | Date;
        createdAt?: string | Date;
        eventType: string;
        billingCategory: string;
        sourceType: string;
        subscriptionId?: string | null;
        invoiceId?: string | null;
        userId?: string | null;
        paymentMethod: string;
        paymentGateway: string;
        paymentReference?: string | null;
        nominalAmountUsd: number | string;
        recognizedRevenueUsd: number | string;
        localAmount?: number | string | null;
        localCurrency?: string | null;
    }>,
): LedgerChainVerificationResult {
    if (!Array.isArray(entries) || entries.length === 0) {
        return { valid: true, checked: 0 };
    }

    const ascending = [...entries].sort((a, b) => {
        const sa =
            a.sequenceNo !== undefined && a.sequenceNo !== null && a.sequenceNo !== ''
                ? Number(a.sequenceNo)
                : NaN;
        const sb =
            b.sequenceNo !== undefined && b.sequenceNo !== null && b.sequenceNo !== ''
                ? Number(b.sequenceNo)
                : NaN;
        if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) {
            return sa - sb;
        }
        const ta = new Date(a.createdAt || a.occurredAt).getTime();
        const tb = new Date(b.createdAt || b.occurredAt).getTime();
        if (ta !== tb) return ta - tb;
        return String(a.id).localeCompare(String(b.id));
    });

    let expectedPrev = GENESIS_HASH;
    for (const e of ascending) {
        if (e.prevHash !== expectedPrev) {
            return { valid: false, checked: ascending.length, brokenAtId: e.id };
        }
        const recomputed = computeFinancialLedgerEntryHash({
            prevHash: e.prevHash,
            occurredAt: e.occurredAt,
            eventType: e.eventType,
            billingCategory: e.billingCategory,
            sourceType: e.sourceType,
            subscriptionId: e.subscriptionId,
            invoiceId: e.invoiceId,
            userId: e.userId,
            paymentMethod: e.paymentMethod,
            paymentGateway: e.paymentGateway,
            paymentReference: e.paymentReference,
            nominalAmountUsd: e.nominalAmountUsd,
            recognizedRevenueUsd: e.recognizedRevenueUsd,
            localAmount: e.localAmount,
            localCurrency: e.localCurrency,
        });
        if (recomputed !== e.entryHash) {
            return { valid: false, checked: ascending.length, brokenAtId: e.id };
        }
        expectedPrev = e.entryHash;
    }

    return { valid: true, checked: ascending.length };
}

export interface AppendFinancialLedgerInput {
    entryKey?: string | null;
    eventType: FinancialLedgerEventType;
    billingCategory: FinancialLedgerBillingCategory;
    countsAsRevenue?: boolean;
    sourceType?: FinancialLedgerSourceType;
    subscriptionId?: string | null;
    invoiceId?: string | null;
    userId?: string | null;
    customerName?: string | null;
    customerEmail?: string | null;
    tier?: string | null;
    cycle?: string | null;
    paymentMethod: string;
    paymentGateway: string;
    paymentReference?: string | null;
    externalTransactionId?: string | null;
    nominalAmountUsd?: number | null;
    recognizedRevenueUsd?: number | null;
    localAmount?: number | null;
    localCurrency?: string | null;
    fxRateUsed?: number | null;
    actorType?: FinancialLedgerActorType;
    actorEmail?: string | null;
    notes?: string | null;
    snapshotMetadata?: Record<string, any> | null;
    occurredAt?: Date | string;
}

export interface FrozenSubscriptionLedgerSnapshot {
    paymentGateway: string;
    paymentMethod: string;
    billingCategory: SubscriptionBillingCategory;
    recognizedRevenueUsd: number;
    localAmount: number | null;
    localCurrency: string | null;
    fxRateUsed: number | null;
    ledgerEntryId: string;
    eventType: string;
}

@Injectable()
export class FinancialLedgerService implements OnModuleInit {
    private readonly logger = new Logger(FinancialLedgerService.name);

    constructor(
        @InjectRepository(FinancialLedgerEntryEntity)
        private readonly ledgerRepo: Repository<FinancialLedgerEntryEntity>,
        @Optional()
        @InjectRepository(Subscription)
        private readonly subscriptionRepo?: Repository<Subscription>,
        @Optional()
        @InjectRepository(PaymentEntity)
        private readonly paymentRepo?: Repository<PaymentEntity>,
    ) {}

    async onModuleInit() {
        try {
            await this.ensureSchemaAndTrigger();
            await this.stampLegacyGatewaysWhereNull();
            await this.backfillMissingEntries();
        } catch (err: any) {
            this.logger.warn(
                `FinancialLedgerService init warning: ${err?.message || err}`,
            );
        }
    }

    private async ensureSchemaAndTrigger(): Promise<void> {
        if (!this.ledgerRepo?.manager) return;
        await this.ledgerRepo.manager.query(`
            CREATE TABLE IF NOT EXISTS "financial_ledger_entries" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "sequence_no" BIGSERIAL NOT NULL,
                "entry_key" character varying(160),
                "event_type" character varying(32) NOT NULL,
                "billing_category" character varying(24) NOT NULL,
                "counts_as_revenue" boolean NOT NULL DEFAULT false,
                "source_type" character varying(24) NOT NULL DEFAULT 'SUBSCRIPTION',
                "subscription_id" uuid,
                "invoice_id" uuid,
                "user_id" uuid,
                "customer_name" character varying(160) NOT NULL DEFAULT 'Cliente',
                "customer_email" character varying(180) NOT NULL DEFAULT '-',
                "tier" character varying(40) NOT NULL DEFAULT 'BASIC',
                "cycle" character varying(24) NOT NULL DEFAULT 'MONTHLY',
                "payment_method" character varying(40) NOT NULL,
                "payment_gateway" character varying(32) NOT NULL,
                "payment_reference" character varying(120),
                "external_transaction_id" character varying(160),
                "nominal_amount_usd" numeric(10,2) NOT NULL DEFAULT 0,
                "recognized_revenue_usd" numeric(10,2) NOT NULL DEFAULT 0,
                "local_amount" numeric(14,4),
                "local_currency" character varying(16),
                "fx_rate_used" numeric(12,4),
                "actor_type" character varying(32) NOT NULL DEFAULT 'SYSTEM',
                "actor_email" character varying(160),
                "notes" text,
                "snapshot_metadata" jsonb,
                "prev_hash" character varying(64) NOT NULL,
                "entry_hash" character varying(64) NOT NULL,
                "occurred_at" TIMESTAMPTZ NOT NULL,
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_financial_ledger_entries" PRIMARY KEY ("id")
            )
        `);
        await this.ledgerRepo.manager.query(
            `ALTER TABLE "financial_ledger_entries" ADD COLUMN IF NOT EXISTS "sequence_no" BIGSERIAL`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_fin_ledger_entry_key" ON "financial_ledger_entries" ("entry_key") WHERE "entry_key" IS NOT NULL`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_subscription_id" ON "financial_ledger_entries" ("subscription_id")`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_user_id" ON "financial_ledger_entries" ("user_id")`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_payment_ref" ON "financial_ledger_entries" ("payment_reference")`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_gateway" ON "financial_ledger_entries" ("payment_gateway")`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_billing_cat" ON "financial_ledger_entries" ("billing_category")`,
        );
        await this.ledgerRepo.manager.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_occurred_at" ON "financial_ledger_entries" ("occurred_at")`,
        );
        await this.ledgerRepo.manager.query(`
            CREATE OR REPLACE FUNCTION prevent_financial_ledger_mutation()
            RETURNS TRIGGER AS $$
            BEGIN
                RAISE EXCEPTION 'financial_ledger_entries is append-only and immutable';
            END;
            $$ LANGUAGE plpgsql;
        `);
        await this.ledgerRepo.manager.query(
            `DROP TRIGGER IF EXISTS "trg_financial_ledger_immutable" ON "financial_ledger_entries"`,
        );
        await this.ledgerRepo.manager.query(`
            CREATE TRIGGER "trg_financial_ledger_immutable"
            BEFORE UPDATE OR DELETE ON "financial_ledger_entries"
            FOR EACH ROW
            EXECUTE FUNCTION prevent_financial_ledger_mutation();
        `);
    }

    async stampLegacyGatewaysWhereNull(): Promise<number> {
        if (!this.ledgerRepo?.manager) return 0;
        const result = await this.ledgerRepo.manager.query(`
            UPDATE "subscriptions"
            SET "payment_gateway" = CASE
                WHEN LOWER(COALESCE("paymentMethod", '')) IN ('trial', 'free_trial', 'admin_manual', 'manual', 'manual_approval', 'free_tier', 'free', 'complimentary', 'cortesia', 'comp', 'referral_credits', 'bonus')
                  OR LOWER(COALESCE("paymentMethod", '')) LIKE '%trial%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'trial%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'admin_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'crm_paid_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'free_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'comp_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'manual_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'bonus_%'
                  OR LOWER(COALESCE("paymentReference", '')) LIKE 'ref_%'
                    THEN 'internal'
                WHEN COALESCE("debitoTransactionId", '') LIKE 'cs\\_%' ESCAPE '\\'
                  OR COALESCE("debitoTransactionId", '') LIKE 'pi\\_%' ESCAPE '\\'
                  OR COALESCE("debitoTransactionId", '') LIKE 'seti\\_%' ESCAPE '\\'
                  OR COALESCE("debitoTransactionId", '') LIKE 'in\\_%' ESCAPE '\\'
                  OR COALESCE("debitoTransactionId", '') LIKE 'ch\\_%' ESCAPE '\\'
                    THEN 'stripe'
                WHEN ("gateway_metadata"->>'epayTransactionId') IS NOT NULL
                  OR ("gateway_metadata"->>'epayChannel') IS NOT NULL
                    THEN 'epay'
                WHEN LOWER(COALESCE("paymentMethod", '')) = 'crypto'
                    THEN 'nowpayments'
                WHEN LOWER(COALESCE("paymentMethod", '')) IN ('mb_way', 'satispay', 'bancontact', 'eps', 'amazon_pay')
                    THEN 'stripe'
                WHEN LOWER(COALESCE("paymentMethod", '')) = 'pix'
                    THEN 'hubbly'
                WHEN LOWER(COALESCE("paymentMethod", '')) IN ('mpesa', 'emola', 'payfast', 'card')
                    THEN 'debitopay'
                ELSE 'legacy'
            END
            WHERE "payment_gateway" IS NULL
        `);
        return Number(result?.[1] ?? 0);
    }

    private computeFallbackPlanUsd(cfg: SubscriptionPlanConfig | null | undefined, cycle: SubscriptionCycle | string): number {
        if (!cfg) return 0;
        const baseMonthly = Number(cfg.monthlyPrice || 0);
        if (!Number.isFinite(baseMonthly) || baseMonthly <= 0) return 0;
        const c = String(cycle || 'MONTHLY').toUpperCase();
        if (c === 'WEEKLY') {
            const w = Number(cfg.weeklyPrice || 0);
            return w > 0 ? round2(w) : round2(baseMonthly * 0.42);
        }
        if (c === 'BIWEEKLY') {
            const bw = Number(cfg.biweeklyPrice || 0);
            return bw > 0 ? round2(bw) : round2(baseMonthly * 0.67);
        }
        if (c === 'BIENNIAL') {
            const disc = Number(cfg.biennialDiscountPercent || 0);
            return round2(baseMonthly * 24 * (1 - disc / 100));
        }
        if (c === 'YEARLY' || c === 'ANNUAL') {
            const annual = Number(cfg.annualPrice || 0);
            if (annual > 0) return round2(annual);
            const disc = Number(cfg.annualDiscountPercent || 0);
            return round2(baseMonthly * 12 * (1 - disc / 100));
        }
        if (c === 'QUARTERLY') {
            const quarterly = Number(cfg.quarterlyPrice || 0);
            if (quarterly > 0) return round2(quarterly);
            const disc = Number(cfg.quarterlyDiscountPercent || 0);
            return round2(baseMonthly * 3 * (1 - disc / 100));
        }
        return round2(baseMonthly);
    }

    async appendEntry(
        input: AppendFinancialLedgerInput,
    ): Promise<FinancialLedgerEntryEntity | null> {
        const cleanKey = input.entryKey ? String(input.entryKey).trim().slice(0, 160) : null;
        if (cleanKey) {
            const existing = await this.ledgerRepo.findOne({ where: { entryKey: cleanKey } });
            if (existing) {
                return existing;
            }
        }

        const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
        const nominalAmountUsd = round2(Number(input.nominalAmountUsd ?? 0));
        const recognizedRevenueUsd = round2(Number(input.recognizedRevenueUsd ?? 0));
        const billingCategory = input.billingCategory;
        const countsAsRevenue =
            billingCategory === 'FREE_TIER' || billingCategory === 'TRIAL'
                ? false
                : Boolean(input.countsAsRevenue);
        const sourceType: FinancialLedgerSourceType = input.sourceType || 'SUBSCRIPTION';
        const paymentMethod = String(input.paymentMethod || 'unknown').trim().toLowerCase().slice(0, 40);
        const paymentGateway = String(input.paymentGateway || 'legacy').trim().toLowerCase().slice(0, 32);

        return this.ledgerRepo.manager.transaction(async (manager) => {
            if (cleanKey) {
                const existingInTx = await manager.findOne(FinancialLedgerEntryEntity, {
                    where: { entryKey: cleanKey },
                });
                if (existingInTx) return existingInTx;
            }

            const tailRows = await manager.query(
                `SELECT "entry_hash" FROM "financial_ledger_entries" ORDER BY "sequence_no" DESC NULLS LAST, "created_at" DESC, "id" DESC LIMIT 1`,
            );
            const prevHash = String(tailRows?.[0]?.entry_hash || GENESIS_HASH);

            const entryHash = computeFinancialLedgerEntryHash({
                prevHash,
                occurredAt,
                eventType: input.eventType,
                billingCategory,
                sourceType,
                subscriptionId: input.subscriptionId || null,
                invoiceId: input.invoiceId || null,
                userId: input.userId || null,
                paymentMethod,
                paymentGateway,
                paymentReference: input.paymentReference || null,
                nominalAmountUsd,
                recognizedRevenueUsd: countsAsRevenue || billingCategory === 'REFUND' ? recognizedRevenueUsd : 0,
                localAmount: input.localAmount ?? null,
                localCurrency: input.localCurrency ?? null,
            });

            const entity = manager.create(FinancialLedgerEntryEntity, {
                entryKey: cleanKey,
                eventType: input.eventType,
                billingCategory,
                countsAsRevenue,
                sourceType,
                subscriptionId: input.subscriptionId || null,
                invoiceId: input.invoiceId || null,
                userId: input.userId || null,
                customerName: String(input.customerName || 'Cliente').slice(0, 160),
                customerEmail: String(input.customerEmail || '-').slice(0, 180),
                tier: String(input.tier || 'BASIC').toUpperCase().slice(0, 40),
                cycle: String(input.cycle || 'MONTHLY').toUpperCase().slice(0, 24),
                paymentMethod,
                paymentGateway,
                paymentReference: input.paymentReference ? String(input.paymentReference).slice(0, 120) : null,
                externalTransactionId: input.externalTransactionId
                    ? String(input.externalTransactionId).slice(0, 160)
                    : null,
                nominalAmountUsd,
                recognizedRevenueUsd:
                    countsAsRevenue || billingCategory === 'REFUND' ? recognizedRevenueUsd : 0,
                localAmount:
                    input.localAmount !== null && input.localAmount !== undefined
                        ? Number(input.localAmount)
                        : null,
                localCurrency: input.localCurrency
                    ? String(input.localCurrency).toUpperCase().slice(0, 16)
                    : null,
                fxRateUsed:
                    input.fxRateUsed !== null && input.fxRateUsed !== undefined
                        ? Number(input.fxRateUsed)
                        : null,
                actorType: input.actorType || 'SYSTEM',
                actorEmail: input.actorEmail ? String(input.actorEmail).slice(0, 160) : null,
                notes: input.notes || null,
                snapshotMetadata: input.snapshotMetadata || null,
                prevHash,
                entryHash,
                occurredAt,
            });

            return manager.save(FinancialLedgerEntryEntity, entity);
        });
    }

    async backfillMissingEntries(): Promise<{
        stampedLegacyGateways: number;
        backfilledEntries: number;
    }> {
        const stampedLegacyGateways = await this.stampLegacyGatewaysWhereNull();
        let backfilledEntries = 0;

        if (!this.subscriptionRepo) {
            return { stampedLegacyGateways, backfilledEntries };
        }

        const existingKeyRows = await this.ledgerRepo.query(
            `SELECT "entry_key" FROM "financial_ledger_entries" WHERE "entry_key" IS NOT NULL`,
        );
        const existingKeys = new Set<string>(
            (existingKeyRows || []).map((r: any) => String(r.entry_key)),
        );

        const subscriptions = await this.subscriptionRepo.find({
            relations: ['user', 'planConfig'],
            order: { createdAt: 'ASC' },
        });

        for (const sub of subscriptions) {
            const entryKey = `backfill:sub:${sub.id}`;
            if (existingKeys.has(entryKey)) continue;

            const isTrial = isTrialSubscription(sub);
            const billingCategory = getSubscriptionBillingCategory(sub);
            const isRefunded = billingCategory === 'REFUND';
            const isNonPaid = isNonPaidRevenueSubscription(sub);

            const method = isTrial
                ? 'trial'
                : String(sub.paymentMethod || 'card').trim().toLowerCase();
            const gateway = resolveAuthoritativeGateway(sub, method);

            const isTerminalPaidStatus =
                sub.status === SubscriptionStatus.ACTIVE ||
                sub.status === SubscriptionStatus.APPROVED ||
                sub.status === SubscriptionStatus.SCHEDULED ||
                sub.status === SubscriptionStatus.EXPIRED;

            const paidAmountUsd =
                !isNonPaid && isTerminalPaidStatus
                    ? resolveSubscriptionPaidAmountUsd(sub, (cfg, cycle) =>
                          this.computeFallbackPlanUsd(cfg, cycle),
                      )
                    : 0;
            const nominalUsd =
                sub.amountUsd !== null && sub.amountUsd !== undefined && Number(sub.amountUsd) > 0
                    ? round2(Number(sub.amountUsd))
                    : this.computeFallbackPlanUsd(sub.planConfig, sub.cycle);

            let eventType: FinancialLedgerEventType = 'LEGACY_IMPORT';
            if (isRefunded) eventType = 'REFUND';
            else if (isTrial) eventType = 'TRIAL_GRANT';
            else if (billingCategory === 'FREE_TIER') {
                eventType = (sub.gatewayMetadata as any)?.manualApproval || (sub.gatewayMetadata as any)?.reconciledManually
                    ? 'MANUAL_APPROVAL'
                    : 'MANUAL_GRANT';
            } else if (isTerminalPaidStatus && paidAmountUsd > 0) {
                eventType = 'PAYMENT_CONFIRMED';
            } else if (sub.status === SubscriptionStatus.APPROVAL_PENDING) {
                eventType = 'CHECKOUT_INITIATED';
            } else if (sub.status === SubscriptionStatus.CANCELLED) {
                eventType = 'CANCELLATION';
            } else if (sub.status === SubscriptionStatus.EXPIRED) {
                eventType = 'PAYMENT_EXPIRED';
            }

            const countsAsRevenue = billingCategory === 'PAID' && isTerminalPaidStatus && paidAmountUsd > 0;
            const recognizedRevenueUsd = countsAsRevenue ? paidAmountUsd : 0;

            await this.appendEntry({
                entryKey,
                eventType,
                billingCategory,
                countsAsRevenue,
                sourceType: 'SUBSCRIPTION',
                subscriptionId: sub.id,
                userId: sub.userId,
                customerName: sub.user?.name || sub.user?.username || 'Cliente',
                customerEmail: sub.user?.email || '-',
                tier: sub.planConfig?.tier || 'BASIC',
                cycle: sub.cycle,
                paymentMethod: method,
                paymentGateway: gateway,
                paymentReference: sub.paymentReference || null,
                externalTransactionId: sub.externalTransactionId || null,
                nominalAmountUsd: nominalUsd,
                recognizedRevenueUsd,
                localAmount:
                    countsAsRevenue && sub.chargedAmount !== null && sub.chargedAmount !== undefined
                        ? Number(sub.chargedAmount)
                        : null,
                localCurrency: countsAsRevenue ? sub.chargedCurrency || null : null,
                fxRateUsed:
                    countsAsRevenue && sub.fxRateUsed !== null && sub.fxRateUsed !== undefined
                        ? Number(sub.fxRateUsed)
                        : null,
                actorType: 'BACKFILL',
                notes: `Backfill histórico imutável (status=${sub.status})`,
                snapshotMetadata: {
                    originalStatus: sub.status,
                    gatewayMetadata: sub.gatewayMetadata || null,
                },
                occurredAt: sub.createdAt || new Date(),
            });
            existingKeys.add(entryKey);
            backfilledEntries += 1;
        }

        if (this.paymentRepo) {
            const legacyPayments = await this.paymentRepo.find({
                order: { dataHora: 'ASC' },
            });
            for (const p of legacyPayments) {
                if (isTrialOrFreeLegacyPayment(p)) continue;
                const entryKey = `backfill:pay:${p.id}`;
                if (existingKeys.has(entryKey)) continue;

                const statusLower = String(p.status || '').trim().toLowerCase();
                const isPaid = ['aprovada', 'approved', 'paid', 'completed', 'active'].includes(
                    statusLower,
                );
                const amountUsd = round2(Number(p.preco || 0));

                await this.appendEntry({
                    entryKey,
                    eventType: 'LEGACY_IMPORT',
                    billingCategory: 'PAID',
                    countsAsRevenue: isPaid && amountUsd > 0,
                    sourceType: 'LEGACY_PAYMENT',
                    customerName: p.nomeCliente || 'Cliente',
                    customerEmail: p.email || '-',
                    tier: p.produto || 'PRO',
                    cycle: 'MONTHLY',
                    paymentMethod: 'card',
                    paymentGateway: 'legacy',
                    paymentReference: p.vendaId || null,
                    nominalAmountUsd: amountUsd,
                    recognizedRevenueUsd: isPaid ? amountUsd : 0,
                    actorType: 'BACKFILL',
                    notes: `Pagamento legado importado (status=${p.status})`,
                    occurredAt: p.dataHora || p.createdAt || new Date(),
                });
                existingKeys.add(entryKey);
                backfilledEntries += 1;
            }
        }

        return { stampedLegacyGateways, backfilledEntries };
    }

    async getFrozenSnapshotsBySubscriptionIds(): Promise<
        Map<string, FrozenSubscriptionLedgerSnapshot>
    > {
        const entries = await this.ledgerRepo.find({
            order: { sequenceNo: 'ASC', createdAt: 'ASC', occurredAt: 'ASC' },
        });
        const map = new Map<string, FrozenSubscriptionLedgerSnapshot>();

        for (const e of entries) {
            if (!e.subscriptionId) continue;
            const prev = map.get(e.subscriptionId);
            // Earliest entry freezes the authoritative gateway & paymentMethod forever.
            // Later terminal events update billingCategory & recognizedRevenueUsd.
            if (!prev) {
                map.set(e.subscriptionId, {
                    paymentGateway: e.paymentGateway,
                    paymentMethod: e.paymentMethod,
                    billingCategory: e.billingCategory,
                    recognizedRevenueUsd: Number(e.recognizedRevenueUsd || 0),
                    localAmount:
                        e.localAmount !== null && e.localAmount !== undefined
                            ? Number(e.localAmount)
                            : null,
                    localCurrency: e.localCurrency || null,
                    fxRateUsed:
                        e.fxRateUsed !== null && e.fxRateUsed !== undefined
                            ? Number(e.fxRateUsed)
                            : null,
                    ledgerEntryId: e.id,
                    eventType: e.eventType,
                });
            } else {
                const isTerminalOrAdjustment = [
                    'PAYMENT_CONFIRMED',
                    'MANUAL_APPROVAL',
                    'MANUAL_GRANT',
                    'TRIAL_GRANT',
                    'REFUND',
                    'PAYMENT_FAILED',
                    'PAYMENT_EXPIRED',
                    'CANCELLATION',
                ].includes(e.eventType);

                if (isTerminalOrAdjustment) {
                    map.set(e.subscriptionId, {
                        ...prev,
                        // Gateway never changes once recorded at initiation unless initial was 'internal'/'legacy'
                        paymentGateway:
                            prev.paymentGateway &&
                            !['legacy', 'unknown'].includes(prev.paymentGateway)
                                ? prev.paymentGateway
                                : e.paymentGateway,
                        billingCategory: e.billingCategory,
                        recognizedRevenueUsd:
                            e.billingCategory === 'FREE_TIER' ||
                            e.billingCategory === 'TRIAL' ||
                            e.billingCategory === 'REFUND'
                                ? 0
                                : Number(e.recognizedRevenueUsd || 0),
                        ledgerEntryId: e.id,
                        eventType: e.eventType,
                    });
                }
            }
        }

        return map;
    }

    async getSummary() {
        const all = await this.ledgerRepo.find({
            order: { sequenceNo: 'ASC', createdAt: 'ASC', occurredAt: 'ASC' },
        });
        const chainIntegrity = verifyLedgerChain(all);

        let paidRevenueUsd = 0;
        let refundedUsd = 0;
        let freeTierEvents = 0;
        let trialEvents = 0;
        for (const e of all) {
            if (e.billingCategory === 'PAID' && e.countsAsRevenue) {
                paidRevenueUsd = round2(paidRevenueUsd + Number(e.recognizedRevenueUsd || 0));
            } else if (e.billingCategory === 'REFUND') {
                refundedUsd = round2(refundedUsd + Math.abs(Number(e.recognizedRevenueUsd || 0)));
            } else if (e.billingCategory === 'FREE_TIER') {
                freeTierEvents += 1;
            } else if (e.billingCategory === 'TRIAL') {
                trialEvents += 1;
            }
        }

        return {
            totalEntries: all.length,
            paidRevenueUsd,
            refundedUsd,
            freeTierEvents,
            trialEvents,
            chainIntegrity,
        };
    }

    async listEntries(query: {
        page?: number;
        limit?: number;
        search?: string;
        eventType?: string;
        billingCategory?: string;
        gateway?: string;
        startDate?: string;
        endDate?: string;
    }) {
        const all = await this.ledgerRepo.find({
            order: { occurredAt: 'DESC', sequenceNo: 'DESC', createdAt: 'DESC' },
        });
        const chainIntegrity = verifyLedgerChain(all);

        const search = String(query.search || '').trim().toLowerCase();
        const eventType = String(query.eventType || '').trim().toUpperCase();
        const billingCategory = String(query.billingCategory || '').trim().toUpperCase();
        const gateway = String(query.gateway || '').trim().toLowerCase();
        const startTs = query.startDate
            ? new Date(`${query.startDate}T00:00:00.000Z`).getTime()
            : null;
        const endTs = query.endDate
            ? new Date(`${query.endDate}T23:59:59.999Z`).getTime()
            : null;

        const filtered = all.filter((e) => {
            if (eventType && eventType !== 'ALL' && e.eventType !== eventType) return false;
            if (
                billingCategory &&
                billingCategory !== 'ALL' &&
                e.billingCategory !== billingCategory
            ) {
                return false;
            }
            if (gateway && gateway !== 'all' && e.paymentGateway !== gateway) return false;
            if (startTs || endTs) {
                const ts = new Date(e.occurredAt).getTime();
                if (startTs && ts < startTs) return false;
                if (endTs && ts > endTs) return false;
            }
            if (search) {
                const hay = [
                    e.customerName,
                    e.customerEmail,
                    e.paymentReference || '',
                    e.externalTransactionId || '',
                    e.tier,
                    e.paymentMethod,
                    e.paymentGateway,
                    e.eventType,
                    e.billingCategory,
                    e.actorEmail || '',
                    e.entryHash,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        let paidRevenueUsd = 0;
        let refundedUsd = 0;
        let freeTierEvents = 0;
        let trialEvents = 0;
        for (const e of filtered) {
            if (e.billingCategory === 'PAID' && e.countsAsRevenue) {
                paidRevenueUsd = round2(paidRevenueUsd + Number(e.recognizedRevenueUsd || 0));
            } else if (e.billingCategory === 'REFUND') {
                refundedUsd = round2(refundedUsd + Math.abs(Number(e.recognizedRevenueUsd || 0)));
            } else if (e.billingCategory === 'FREE_TIER') {
                freeTierEvents += 1;
            } else if (e.billingCategory === 'TRIAL') {
                trialEvents += 1;
            }
        }

        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(5, Number(query.limit) || 25));
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const items = filtered.slice((page - 1) * limit, page * limit).map((e) => ({
            ...e,
            nominalAmountUsd: Number(e.nominalAmountUsd || 0),
            recognizedRevenueUsd: Number(e.recognizedRevenueUsd || 0),
            localAmount:
                e.localAmount !== null && e.localAmount !== undefined
                    ? Number(e.localAmount)
                    : null,
            fxRateUsed:
                e.fxRateUsed !== null && e.fxRateUsed !== undefined
                    ? Number(e.fxRateUsed)
                    : null,
        }));

        return {
            items,
            total,
            page,
            limit,
            totalPages,
            summary: {
                totalEntries: total,
                paidRevenueUsd,
                refundedUsd,
                freeTierEvents,
                trialEvents,
            },
            chainIntegrity,
        };
    }
}
