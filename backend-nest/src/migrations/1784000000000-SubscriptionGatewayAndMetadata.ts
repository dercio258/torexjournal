import { MigrationInterface, QueryRunner } from 'typeorm';

export class SubscriptionGatewayAndMetadata1784000000000 implements MigrationInterface {
    name = 'SubscriptionGatewayAndMetadata1784000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "subscriptions"
                ADD COLUMN IF NOT EXISTS "payment_gateway" character varying(32),
                ADD COLUMN IF NOT EXISTS "amount_usd" numeric(10,2),
                ADD COLUMN IF NOT EXISTS "charged_amount" numeric(14,4),
                ADD COLUMN IF NOT EXISTS "charged_currency" character varying(16),
                ADD COLUMN IF NOT EXISTS "fx_rate_used" numeric(12,4),
                ADD COLUMN IF NOT EXISTS "gateway_metadata" jsonb
        `);
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_subscriptions_payment_gateway_status" ON "subscriptions" ("payment_gateway", "status")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_subscriptions_payment_gateway_status"`);
        await queryRunner.query(`
            ALTER TABLE "subscriptions"
                DROP COLUMN IF EXISTS "gateway_metadata",
                DROP COLUMN IF EXISTS "fx_rate_used",
                DROP COLUMN IF EXISTS "charged_currency",
                DROP COLUMN IF EXISTS "charged_amount",
                DROP COLUMN IF EXISTS "amount_usd",
                DROP COLUMN IF EXISTS "payment_gateway"
        `);
    }
}
