import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiInsightRichDashboardFields1786000000000 implements MigrationInterface {
    name = 'AiInsightRichDashboardFields1786000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "user_id" character varying(64)`,
        );
        await queryRunner.query(
            `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "trigger_type" character varying(32) DEFAULT 'MANUAL'`,
        );
        await queryRunner.query(
            `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "locale" character varying(8) DEFAULT 'pt'`,
        );
        await queryRunner.query(
            `ALTER TABLE "ai_insights" ADD COLUMN IF NOT EXISTS "metadata" jsonb`,
        );

        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "idx_ai_insights_user_created" ON "ai_insights" ("user_id", "created_at" DESC)`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "idx_ai_insights_account_created" ON "ai_insights" ("account_id", "created_at" DESC)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_insights_account_created"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_insights_user_created"`);
        await queryRunner.query(`ALTER TABLE "ai_insights" DROP COLUMN IF EXISTS "metadata"`);
        await queryRunner.query(`ALTER TABLE "ai_insights" DROP COLUMN IF EXISTS "locale"`);
        await queryRunner.query(`ALTER TABLE "ai_insights" DROP COLUMN IF EXISTS "trigger_type"`);
        await queryRunner.query(`ALTER TABLE "ai_insights" DROP COLUMN IF EXISTS "user_id"`);
    }
}
