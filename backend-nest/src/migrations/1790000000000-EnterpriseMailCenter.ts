import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnterpriseMailCenter1790000000000 implements MigrationInterface {
    name = 'EnterpriseMailCenter1790000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_accounts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "address" character varying(320) NOT NULL,
                "display_name" character varying(160) NOT NULL,
                "category" character varying(32) NOT NULL,
                "owner_admin_email" character varying(180),
                "department_role" character varying(64),
                "can_receive_imap" boolean NOT NULL DEFAULT false,
                "can_send_smtp" boolean NOT NULL DEFAULT true,
                "is_send_only" boolean NOT NULL DEFAULT false,
                "mask_sensitive_body" boolean NOT NULL DEFAULT false,
                "imap_host" character varying(255) NOT NULL DEFAULT 'mail.torexjournal.com',
                "imap_port" integer NOT NULL DEFAULT 993,
                "imap_secure" boolean NOT NULL DEFAULT true,
                "imap_user" character varying(320),
                "imap_pass_encrypted" text,
                "smtp_host" character varying(255) NOT NULL DEFAULT 'mail.torexjournal.com',
                "smtp_port" integer NOT NULL DEFAULT 587,
                "smtp_secure" boolean NOT NULL DEFAULT false,
                "smtp_user" character varying(320),
                "smtp_pass_encrypted" text,
                "return_path" character varying(320),
                "dkim_domain" character varying(255),
                "rate_limit_per_minute" integer NOT NULL DEFAULT 30,
                "last_synced_uid" bigint NOT NULL DEFAULT 0,
                "uid_validity" character varying(64),
                "last_synced_at" TIMESTAMPTZ,
                "last_sync_error" text,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_accounts" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_mail_accounts_address" UNIQUE ("address")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_accounts_category" ON "mail_accounts" ("category")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_accounts_owner" ON "mail_accounts" ("owner_admin_email")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_account_permissions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "account_id" uuid NOT NULL,
                "admin_email" character varying(180) NOT NULL,
                "role" character varying(32) NOT NULL DEFAULT 'AGENT',
                "can_read" boolean NOT NULL DEFAULT true,
                "can_send" boolean NOT NULL DEFAULT false,
                "can_assign" boolean NOT NULL DEFAULT false,
                "can_manage" boolean NOT NULL DEFAULT false,
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_account_permissions" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_mail_account_perm_acc_email" UNIQUE ("account_id", "admin_email"),
                CONSTRAINT "FK_mail_account_perm_account" FOREIGN KEY ("account_id") REFERENCES "mail_accounts"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_account_perm_email" ON "mail_account_permissions" ("admin_email")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_threads" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "account_id" uuid NOT NULL,
                "subject" character varying(500) NOT NULL,
                "normalized_subject" character varying(500) NOT NULL,
                "snippet" character varying(500) NOT NULL DEFAULT '',
                "participants" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "folder" character varying(24) NOT NULL DEFAULT 'INBOX',
                "status" character varying(24) NOT NULL DEFAULT 'OPEN',
                "assigned_to_email" character varying(180),
                "is_starred" boolean NOT NULL DEFAULT false,
                "unread_count" integer NOT NULL DEFAULT 0,
                "message_count" integer NOT NULL DEFAULT 0,
                "has_attachments" boolean NOT NULL DEFAULT false,
                "source" character varying(32) NOT NULL DEFAULT 'IMAP',
                "tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "last_message_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_threads" PRIMARY KEY ("id"),
                CONSTRAINT "FK_mail_threads_account" FOREIGN KEY ("account_id") REFERENCES "mail_accounts"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_threads_acc_folder_last" ON "mail_threads" ("account_id", "folder", "last_message_at" DESC)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_threads_acc_status" ON "mail_threads" ("account_id", "status")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_threads_assigned" ON "mail_threads" ("assigned_to_email")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_threads_norm_subj" ON "mail_threads" ("normalized_subject")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_messages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "thread_id" uuid NOT NULL,
                "account_id" uuid NOT NULL,
                "direction" character varying(16) NOT NULL,
                "imap_uid" integer,
                "imap_folder" character varying(120),
                "message_id_header" character varying(512),
                "in_reply_to_header" character varying(512),
                "references_headers" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "from_name" character varying(200) NOT NULL DEFAULT '',
                "from_email" character varying(320) NOT NULL,
                "reply_to" character varying(320),
                "to" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "cc" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "bcc" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "subject" character varying(500) NOT NULL,
                "body_text" text,
                "body_html" text,
                "is_body_masked" boolean NOT NULL DEFAULT false,
                "is_read" boolean NOT NULL DEFAULT false,
                "sent_by_admin_email" character varying(180),
                "delivery_status" character varying(24) NOT NULL DEFAULT 'RECEIVED',
                "delivery_error" text,
                "sent_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_messages" PRIMARY KEY ("id"),
                CONSTRAINT "FK_mail_messages_thread" FOREIGN KEY ("thread_id") REFERENCES "mail_threads"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_mail_messages_account" FOREIGN KEY ("account_id") REFERENCES "mail_accounts"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_messages_thread_sent" ON "mail_messages" ("thread_id", "sent_at" ASC)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_messages_account_sent" ON "mail_messages" ("account_id", "sent_at" DESC)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_messages_in_reply_to" ON "mail_messages" ("in_reply_to_header")`);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mail_messages_acc_msgid" ON "mail_messages" ("account_id", "message_id_header") WHERE "message_id_header" IS NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mail_messages_acc_folder_uid" ON "mail_messages" ("account_id", "imap_folder", "imap_uid") WHERE "imap_uid" IS NOT NULL AND "imap_folder" IS NOT NULL`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_attachments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "message_id" uuid,
                "account_id" uuid NOT NULL,
                "filename" character varying(255) NOT NULL,
                "mime_type" character varying(180) NOT NULL,
                "size" integer NOT NULL,
                "storage_key" character varying(512) NOT NULL,
                "storage_provider" character varying(32) NOT NULL DEFAULT 'local-signed',
                "content_id" character varying(255),
                "is_inline" boolean NOT NULL DEFAULT false,
                "sha256" character varying(64),
                "uploaded_by_admin_email" character varying(180),
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_attachments" PRIMARY KEY ("id"),
                CONSTRAINT "FK_mail_attachments_message" FOREIGN KEY ("message_id") REFERENCES "mail_messages"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_mail_attachments_account" FOREIGN KEY ("account_id") REFERENCES "mail_accounts"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_attachments_message" ON "mail_attachments" ("message_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_attachments_account" ON "mail_attachments" ("account_id")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "account_id" uuid,
                "sender_address" character varying(320) NOT NULL,
                "recipient_email" character varying(320) NOT NULL,
                "category" character varying(32) NOT NULL DEFAULT 'TRANSACTIONAL_SYSTEM',
                "queue_name" character varying(64) NOT NULL DEFAULT 'mail-transactional',
                "template_name" character varying(120),
                "subject" character varying(320),
                "message_id_header" character varying(512),
                "status" character varying(24) NOT NULL DEFAULT 'SENT',
                "smtp_code" integer,
                "error_message" text,
                "is_sensitive_masked" boolean NOT NULL DEFAULT false,
                "correlation_id" character varying(100),
                "metadata" jsonb,
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_logs" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_logs_cat_created" ON "mail_logs" ("category", "created_at" DESC)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_logs_status_created" ON "mail_logs" ("status", "created_at" DESC)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_logs_recipient" ON "mail_logs" ("recipient_email")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_logs_sender" ON "mail_logs" ("sender_address")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_logs_msgid" ON "mail_logs" ("message_id_header")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "email_suppressions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "email" character varying(320) NOT NULL,
                "reason" character varying(32) NOT NULL,
                "scope" character varying(24) NOT NULL DEFAULT 'MARKETING',
                "source" character varying(64) NOT NULL DEFAULT 'SYSTEM',
                "smtp_code" integer,
                "diagnostic_message" text,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_by" character varying(180),
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_email_suppressions" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_email_suppressions_email" UNIQUE ("email")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_email_suppressions_reason_active" ON "email_suppressions" ("reason", "is_active")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mail_quick_replies" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "title" character varying(140) NOT NULL,
                "shortcut" character varying(64),
                "category" character varying(64) NOT NULL DEFAULT 'GENERAL',
                "body" text NOT NULL,
                "account_id" uuid,
                "created_by" character varying(180),
                "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                CONSTRAINT "PK_mail_quick_replies" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_mail_quick_replies_category" ON "mail_quick_replies" ("category")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_quick_replies"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "email_suppressions"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_logs"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_attachments"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_messages"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_threads"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_account_permissions"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mail_accounts"`);
    }
}
