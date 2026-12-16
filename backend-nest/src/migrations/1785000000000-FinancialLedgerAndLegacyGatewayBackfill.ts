import { MigrationInterface, QueryRunner } from 'typeorm';

export class FinancialLedgerAndLegacyGatewayBackfill1785000000000
    implements MigrationInterface
{
    name = 'FinancialLedgerAndLegacyGatewayBackfill1785000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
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

        await queryRunner.query(
            `ALTER TABLE "financial_ledger_entries" ADD COLUMN IF NOT EXISTS "sequence_no" BIGSERIAL`,
        );

        await queryRunner.query(
            `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_fin_ledger_entry_key" ON "financial_ledger_entries" ("entry_key") WHERE "entry_key" IS NOT NULL`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_subscription_id" ON "financial_ledger_entries" ("subscription_id")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_user_id" ON "financial_ledger_entries" ("user_id")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_payment_ref" ON "financial_ledger_entries" ("payment_reference")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_gateway" ON "financial_ledger_entries" ("payment_gateway")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_billing_cat" ON "financial_ledger_entries" ("billing_category")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_occurred_at" ON "financial_ledger_entries" ("occurred_at")`,
        );

        await queryRunner.query(`
            CREATE OR REPLACE FUNCTION prevent_financial_ledger_mutation()
            RETURNS TRIGGER AS $$
            BEGIN
                RAISE EXCEPTION 'financial_ledger_entries is append-only and immutable';
            END;
            $$ LANGUAGE plpgsql;
        `);
        await queryRunner.query(
            `DROP TRIGGER IF EXISTS "trg_financial_ledger_immutable" ON "financial_ledger_entries"`,
        );
        await queryRunner.query(`
            CREATE TRIGGER "trg_financial_ledger_immutable"
            BEFORE UPDATE OR DELETE ON "financial_ledger_entries"
            FOR EACH ROW
            EXECUTE FUNCTION prevent_financial_ledger_mutation();
        `);

        // One-time safe legacy gateway stamp ONLY where payment_gateway is NULL
        await queryRunner.query(`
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
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `DROP TRIGGER IF EXISTS "trg_financial_ledger_immutable" ON "financial_ledger_entries"`,
        );
        await queryRunner.query(`DROP FUNCTION IF EXISTS prevent_financial_ledger_mutation()`);
        await queryRunner.query(`DROP TABLE IF EXISTS "financial_ledger_entries"`);
    }
}
