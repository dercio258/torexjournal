import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { MailAccountEntity } from './mail-account.entity';
import { MailThreadEntity } from './mail-thread.entity';

export type MailMessageDirection = 'INBOUND' | 'OUTBOUND';
export type MailDeliveryStatus = 'RECEIVED' | 'QUEUED' | 'SENT' | 'FAILED' | 'BOUNCED';

@Entity('mail_messages')
@Index(['threadId', 'sentAt'])
@Index(['accountId', 'sentAt'])
@Index(['messageIdHeader'])
@Index(['inReplyToHeader'])
export class MailMessageEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'thread_id', type: 'uuid' })
    threadId: string;

    @ManyToOne(() => MailThreadEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'thread_id' })
    thread?: MailThreadEntity;

    @Column({ name: 'account_id', type: 'uuid' })
    accountId: string;

    @ManyToOne(() => MailAccountEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_id' })
    account?: MailAccountEntity;

    @Column({ type: 'varchar', length: 16 })
    direction: MailMessageDirection;

    @Column({ name: 'imap_uid', type: 'int', nullable: true })
    imapUid: number | null;

    @Column({ name: 'imap_folder', type: 'varchar', length: 120, nullable: true })
    imapFolder: string | null;

    @Column({ name: 'message_id_header', type: 'varchar', length: 512, nullable: true })
    messageIdHeader: string | null;

    @Column({ name: 'in_reply_to_header', type: 'varchar', length: 512, nullable: true })
    inReplyToHeader: string | null;

    @Column({ name: 'references_headers', type: 'jsonb', default: () => "'[]'::jsonb" })
    referencesHeaders: string[];

    @Column({ name: 'from_name', type: 'varchar', length: 200, default: '' })
    fromName: string;

    @Column({ name: 'from_email', type: 'varchar', length: 320 })
    fromEmail: string;

    @Column({ name: 'reply_to', type: 'varchar', length: 320, nullable: true })
    replyTo: string | null;

    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    to: string[];

    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    cc: string[];

    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    bcc: string[];

    @Column({ type: 'varchar', length: 500 })
    subject: string;

    @Column({ name: 'body_text', type: 'text', nullable: true })
    bodyText: string | null;

    @Column({ name: 'body_html', type: 'text', nullable: true })
    bodyHtml: string | null;

    @Column({ name: 'is_body_masked', type: 'boolean', default: false })
    isBodyMasked: boolean;

    @Column({ name: 'is_read', type: 'boolean', default: false })
    isRead: boolean;

    @Column({ name: 'sent_by_admin_email', type: 'varchar', length: 180, nullable: true })
    sentByAdminEmail: string | null;

    @Column({ name: 'delivery_status', type: 'varchar', length: 24, default: 'RECEIVED' })
    deliveryStatus: MailDeliveryStatus;

    @Column({ name: 'delivery_error', type: 'text', nullable: true })
    deliveryError: string | null;

    @Column({ name: 'sent_at', type: 'timestamptz', default: () => 'now()' })
    sentAt: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}
