import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class MailSchemaBootstrapService implements OnModuleInit {
    private readonly logger = new Logger(MailSchemaBootstrapService.name);

    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    async onModuleInit(): Promise<void> {
        if (!this.dataSource?.isInitialized) return;
        try {
            await this.dataSource.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "mail_accounts" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "address" character varying(320) NOT NULL UNIQUE,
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "mail_account_permissions" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "account_id" uuid NOT NULL REFERENCES "mail_accounts"("id") ON DELETE CASCADE,
                    "admin_email" character varying(180) NOT NULL,
                    "role" character varying(32) NOT NULL DEFAULT 'AGENT',
                    "can_read" boolean NOT NULL DEFAULT true,
                    "can_send" boolean NOT NULL DEFAULT false,
                    "can_assign" boolean NOT NULL DEFAULT false,
                    "can_manage" boolean NOT NULL DEFAULT false,
                    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY ("id"),
                    UNIQUE ("account_id", "admin_email")
                )
            `);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "mail_threads" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "account_id" uuid NOT NULL REFERENCES "mail_accounts"("id") ON DELETE CASCADE,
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "mail_messages" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "thread_id" uuid NOT NULL REFERENCES "mail_threads"("id") ON DELETE CASCADE,
                    "account_id" uuid NOT NULL REFERENCES "mail_accounts"("id") ON DELETE CASCADE,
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "mail_attachments" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "message_id" uuid REFERENCES "mail_messages"("id") ON DELETE CASCADE,
                    "account_id" uuid NOT NULL REFERENCES "mail_accounts"("id") ON DELETE CASCADE,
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "email_suppressions" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "email" character varying(320) NOT NULL UNIQUE,
                    "reason" character varying(32) NOT NULL,
                    "scope" character varying(24) NOT NULL DEFAULT 'MARKETING',
                    "source" character varying(64) NOT NULL DEFAULT 'SYSTEM',
                    "smtp_code" integer,
                    "diagnostic_message" text,
                    "is_active" boolean NOT NULL DEFAULT true,
                    "created_by" character varying(180),
                    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(`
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
                    PRIMARY KEY ("id")
                )
            `);
            await this.dataSource.query(
                `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mail_messages_acc_msgid" ON "mail_messages" ("account_id", "message_id_header") WHERE "message_id_header" IS NOT NULL`,
            );
            await this.dataSource.query(
                `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mail_messages_acc_folder_uid" ON "mail_messages" ("account_id", "imap_folder", "imap_uid") WHERE "imap_uid" IS NOT NULL AND "imap_folder" IS NOT NULL`,
            );
        } catch (err: any) {
            this.logger.warn(
                `Idempotent MailCenter schema bootstrap warning: ${err?.message || err}`,
            );
        }
    }
}
