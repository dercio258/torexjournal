import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminInboundEmails1787000000000 implements MigrationInterface {
    name = 'AdminInboundEmails1787000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "admin_inbound_emails" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "from_name" character varying(160) NOT NULL DEFAULT 'Visitante',
                "from_email" character varying(320) NOT NULL,
                "to_email" character varying(320) NOT NULL DEFAULT 'info@torexjournal.com',
                "subject" character varying(320) NOT NULL,
                "body_text" text NOT NULL,
                "body_html" text,
                "topic" character varying(120),
                "source" character varying(32) NOT NULL DEFAULT 'CONTACT_FORM',
                "folder" character varying(24) NOT NULL DEFAULT 'INBOX',
                "is_read" boolean NOT NULL DEFAULT false,
                "is_starred" boolean NOT NULL DEFAULT false,
                "replied_at" TIMESTAMPTZ,
                "replied_by" character varying(180),
                "reply_count" integer NOT NULL DEFAULT 0,
                "metadata" jsonb,
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_admin_inbound_emails" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_folder_created" ON "admin_inbound_emails" ("folder", "created_at" DESC)`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_is_read" ON "admin_inbound_emails" ("is_read")`,
        );
        await queryRunner.query(
            `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_from_email" ON "admin_inbound_emails" ("from_email")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_admin_inbound_from_email"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_admin_inbound_is_read"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_admin_inbound_folder_created"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "admin_inbound_emails"`);
    }
}
