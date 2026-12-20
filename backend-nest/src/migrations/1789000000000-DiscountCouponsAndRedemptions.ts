import { MigrationInterface, QueryRunner } from 'typeorm';

export class DiscountCouponsAndRedemptions1789000000000 implements MigrationInterface {
    name = 'DiscountCouponsAndRedemptions1789000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        const statements = [
            `CREATE TABLE IF NOT EXISTS "discount_coupons" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code_hash" varchar(64) NOT NULL,
                "code_encrypted" text NOT NULL,
                "code_masked" varchar(32) NOT NULL,
                "name" varchar(120),
                "status" varchar(24) NOT NULL DEFAULT 'ACTIVE',
                "discount_type" varchar(24) NOT NULL DEFAULT 'PERCENTAGE',
                "discount_value" numeric(10,2) NOT NULL,
                "max_discount_usd" numeric(10,2),
                "min_order_usd" numeric(10,2),
                "max_total_redemptions" integer,
                "confirmed_redemptions_count" integer NOT NULL DEFAULT 0,
                "allowed_audiences" jsonb NOT NULL DEFAULT '["ALL"]',
                "min_account_age_days" integer,
                "max_uses_per_user" integer NOT NULL DEFAULT 1,
                "is_stackable" boolean NOT NULL DEFAULT false,
                "stack_group" varchar(48),
                "allowed_billing_cycles" jsonb NOT NULL DEFAULT '[]',
                "allowed_plan_tiers" jsonb NOT NULL DEFAULT '[]',
                "allowed_payment_methods" jsonb NOT NULL DEFAULT '[]',
                "allowed_countries" jsonb NOT NULL DEFAULT '[]',
                "allowed_hour_start_utc" integer,
                "allowed_hour_end_utc" integer,
                "allowed_days_of_week_utc" jsonb NOT NULL DEFAULT '[]',
                "starts_at" TIMESTAMP,
                "expires_at" TIMESTAMP,
                "created_by_admin_email" varchar(160),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_discount_coupons_id" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_discount_coupons_code_hash" UNIQUE ("code_hash")
            )`,
            `CREATE INDEX IF NOT EXISTS "IDX_discount_coupons_status_expires" ON "discount_coupons" ("status", "expires_at")`,
            `CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "coupon_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "subscription_id" uuid,
                "payment_reference" varchar(128),
                "status" varchar(24) NOT NULL DEFAULT 'RESERVED',
                "original_amount_usd" numeric(10,2) NOT NULL,
                "discount_amount_usd" numeric(10,2) NOT NULL,
                "final_amount_usd" numeric(10,2) NOT NULL,
                "billing_cycle" varchar(24),
                "plan_tier" varchar(24),
                "payment_method" varchar(32),
                "country_code" varchar(8),
                "client_ip" varchar(64),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "confirmed_at" TIMESTAMP,
                "released_at" TIMESTAMP,
                CONSTRAINT "PK_coupon_redemptions_id" PRIMARY KEY ("id"),
                CONSTRAINT "FK_coupon_redemptions_coupon" FOREIGN KEY ("coupon_id") REFERENCES "discount_coupons"("id") ON DELETE CASCADE
            )`,
            `CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_coupon_user_status" ON "coupon_redemptions" ("coupon_id", "user_id", "status")`,
            `CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_subscription_id" ON "coupon_redemptions" ("subscription_id")`,
            `CREATE INDEX IF NOT EXISTS "IDX_coupon_redemptions_payment_ref" ON "coupon_redemptions" ("payment_reference")`,
        ];

        for (const sql of statements) {
            await queryRunner.query(sql);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "coupon_redemptions"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "discount_coupons"`);
    }
}
