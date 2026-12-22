import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm';

export type MailLogStatus =
    | 'QUEUED'
    | 'SENT'
    | 'DELIVERED'
    | 'SUPPRESSED'
    | 'BOUNCED'
    | 'FAILED';

@Entity('mail_logs')
@Index(['category', 'createdAt'])
@Index(['status', 'createdAt'])
@Index(['recipientEmail'])
@Index(['senderAddress'])
@Index(['messageIdHeader'])
export class MailLogEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'account_id', type: 'uuid', nullable: true })
    accountId: string | null;

    @Column({ name: 'sender_address', type: 'varchar', length: 320 })
    senderAddress: string;

    @Column({ name: 'recipient_email', type: 'varchar', length: 320 })
    recipientEmail: string;

    @Column({ type: 'varchar', length: 32, default: 'TRANSACTIONAL_SYSTEM' })
    category: string;

    @Column({ name: 'queue_name', type: 'varchar', length: 64, default: 'mail-transactional' })
    queueName: string;

    @Column({ name: 'template_name', type: 'varchar', length: 120, nullable: true })
    templateName: string | null;

    @Column({ type: 'varchar', length: 320, nullable: true })
    subject: string | null;

    @Column({ name: 'message_id_header', type: 'varchar', length: 512, nullable: true })
    messageIdHeader: string | null;

    @Column({ type: 'varchar', length: 24, default: 'SENT' })
    status: MailLogStatus;

    @Column({ name: 'smtp_code', type: 'int', nullable: true })
    smtpCode: number | null;

    @Column({ name: 'error_message', type: 'text', nullable: true })
    errorMessage: string | null;

    @Column({ name: 'is_sensitive_masked', type: 'boolean', default: false })
    isSensitiveMasked: boolean;

    @Column({ name: 'correlation_id', type: 'varchar', length: 100, nullable: true })
    correlationId: string | null;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any> | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}
