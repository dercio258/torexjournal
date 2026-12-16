import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminFinanceCrmCompany1783000000000 implements MigrationInterface {
    name = 'AdminFinanceCrmCompany1783000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "finance_exchange_rates" (
                "code" character varying(10) NOT NULL,
                "name" character varying(80) NOT NULL,
                "symbol" character varying(12) NOT NULL DEFAULT '',
                "mode" character varying(16) NOT NULL DEFAULT 'AUTO',
                "manual_rate" numeric(12,4),
                "market_rate" numeric(12,4),
                "spread_percent" numeric(6,2) NOT NULL DEFAULT 0,
                "effective_rate" numeric(12,4) NOT NULL,
                "source" character varying(32) NOT NULL DEFAULT 'fallback',
                "notes" character varying(255),
                "is_active" boolean NOT NULL DEFAULT true,
                "last_synced_at" TIMESTAMPTZ,
                "updated_by" character varying(160),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_finance_exchange_rates" PRIMARY KEY ("code")
            )
        `);

        await queryRunner.query(`
            ALTER TABLE "subscription_renewal_invoices"
                ALTER COLUMN "subscription_id" DROP NOT NULL,
                ADD COLUMN IF NOT EXISTS "source" character varying(24) NOT NULL DEFAULT 'AUTO',
                ADD COLUMN IF NOT EXISTS "notes" text,
                ADD COLUMN IF NOT EXISTS "created_by_admin" character varying(160),
                ADD COLUMN IF NOT EXISTS "last_reminded_at" TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS "reminder_count" integer NOT NULL DEFAULT 0
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "finance_monthly_settings" (
                "month_key" character varying(10) NOT NULL,
                "monthly_goal_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "gateway_fee_percent" numeric(5,2) NOT NULL DEFAULT 3.5,
                "opening_cash_balance_usd" numeric(14,2) NOT NULL DEFAULT 0,
                "executive_note" text,
                "updated_by" character varying(160),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_finance_monthly_settings" PRIMARY KEY ("month_key")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "admin_crm_activities" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "user_id" uuid NOT NULL,
                "invoice_id" uuid,
                "subscription_id" uuid,
                "activity_type" character varying(32) NOT NULL DEFAULT 'NOTE',
                "crm_stage" character varying(32),
                "summary" character varying(240) NOT NULL,
                "details" text,
                "next_follow_up_at" TIMESTAMPTZ,
                "assigned_member_id" uuid,
                "admin_email" character varying(160) NOT NULL DEFAULT 'admin',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_admin_crm_activities" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_admin_crm_activities_user_created" ON "admin_crm_activities" ("user_id", "created_at")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_admin_crm_activities_invoice" ON "admin_crm_activities" ("invoice_id")`,
        );

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "company_members" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(140) NOT NULL,
                "email" character varying(180),
                "phone" character varying(40),
                "member_type" character varying(24) NOT NULL DEFAULT 'EMPLOYEE',
                "role_title" character varying(120) NOT NULL,
                "department" character varying(80),
                "fixed_salary_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "profit_share_percent" numeric(6,2) NOT NULL DEFAULT 0,
                "share_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                "payout_day" integer NOT NULL DEFAULT 5,
                "preferred_currency" character varying(10) NOT NULL DEFAULT 'USD',
                "payment_method_label" character varying(80),
                "payment_details" character varying(255),
                "is_active" boolean NOT NULL DEFAULT true,
                "joined_at" date,
                "notes" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_company_members" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "company_profit_allocations" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(120) NOT NULL,
                "category" character varying(32) NOT NULL DEFAULT 'RESERVE',
                "percentage" numeric(6,2) NOT NULL DEFAULT 0,
                "calculation_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                "color" character varying(24) NOT NULL DEFAULT '#10b981',
                "description" character varying(255),
                "is_active" boolean NOT NULL DEFAULT true,
                "sort_order" integer NOT NULL DEFAULT 0,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_company_profit_allocations" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "company_expenses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "title" character varying(160) NOT NULL,
                "category" character varying(40) NOT NULL DEFAULT 'INFRASTRUCTURE',
                "amount_usd" numeric(12,2) NOT NULL,
                "recurrence" character varying(16) NOT NULL DEFAULT 'MONTHLY',
                "month_key" character varying(7),
                "due_day" integer NOT NULL DEFAULT 10,
                "status" character varying(16) NOT NULL DEFAULT 'PLANNED',
                "notes" text,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_company_expenses" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "company_monthly_payouts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "month_key" character varying(7) NOT NULL,
                "member_id" uuid NOT NULL,
                "member_name" character varying(140) NOT NULL,
                "member_type" character varying(24) NOT NULL,
                "role_title" character varying(120) NOT NULL,
                "base_revenue_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "net_profit_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "fixed_salary_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "percentage_applied" numeric(6,2) NOT NULL DEFAULT 0,
                "share_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                "share_amount_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "bonus_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "deduction_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "total_usd" numeric(12,2) NOT NULL DEFAULT 0,
                "local_currency" character varying(10) NOT NULL DEFAULT 'USD',
                "fx_rate_used" numeric(12,4) NOT NULL DEFAULT 1,
                "total_local" numeric(14,2) NOT NULL DEFAULT 0,
                "status" character varying(16) NOT NULL DEFAULT 'DRAFT',
                "paid_at" TIMESTAMPTZ,
                "payment_reference" character varying(120),
                "notes" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_company_monthly_payouts" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(
            `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_monthly_payouts_month_member" ON "company_monthly_payouts" ("month_key", "member_id")`,
        );

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "company_monthly_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "month_key" character varying(7) NOT NULL,
                "category" character varying(32) NOT NULL DEFAULT 'NOTE',
                "action_type" character varying(64) NOT NULL DEFAULT 'MANUAL_NOTE',
                "title" character varying(200) NOT NULL,
                "description" text,
                "author_email" character varying(160) NOT NULL DEFAULT 'admin',
                "related_member_id" uuid,
                "metadata" jsonb,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_company_monthly_logs" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_company_monthly_logs_month_created" ON "company_monthly_logs" ("month_key", "created_at")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "company_monthly_logs"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "company_monthly_payouts"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "company_expenses"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "company_profit_allocations"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "company_members"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "admin_crm_activities"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "finance_monthly_settings"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "finance_exchange_rates"`);
    }
}
