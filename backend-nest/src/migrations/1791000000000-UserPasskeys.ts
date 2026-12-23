import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserPasskeys1791000000000 implements MigrationInterface {
    name = 'UserPasskeys1791000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "user_passkeys" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "user_id" uuid NOT NULL,
                "credential_id" character varying(512) NOT NULL,
                "public_key" text NOT NULL,
                "counter" bigint NOT NULL DEFAULT 0,
                "transports" jsonb,
                "device_type" character varying(32),
                "backed_up" boolean NOT NULL DEFAULT false,
                "name" character varying(120) NOT NULL DEFAULT 'Passkey',
                "user_agent" text,
                "last_used_at" TIMESTAMP,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_user_passkeys_id" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_user_passkeys_credential_id" UNIQUE ("credential_id"),
                CONSTRAINT "FK_user_passkeys_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_user_passkeys_user_id" ON "user_passkeys" ("user_id")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_passkeys_user_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "user_passkeys"`);
    }
}
