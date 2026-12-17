import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('admin_inbound_emails')
@Index(['folder', 'createdAt'])
@Index(['isRead'])
@Index(['fromEmail'])
export class AdminInboundEmailEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'from_name', type: 'varchar', length: 160, default: 'Visitante' })
    fromName: string;

    @Column({ name: 'from_email', type: 'varchar', length: 320 })
    fromEmail: string;

    @Column({ name: 'to_email', type: 'varchar', length: 320, default: 'info@torexjournal.com' })
    toEmail: string;

    @Column({ type: 'varchar', length: 320 })
    subject: string;

    @Column({ name: 'body_text', type: 'text' })
    bodyText: string;

    @Column({ name: 'body_html', type: 'text', nullable: true })
    bodyHtml: string | null;

    @Column({ type: 'varchar', length: 120, nullable: true })
    topic: string | null;

    @Column({ type: 'varchar', length: 32, default: 'CONTACT_FORM' })
    source: 'CONTACT_FORM' | 'INBOUND_WEBHOOK' | 'IMAP' | 'MANUAL' | string;

    @Column({ type: 'varchar', length: 24, default: 'INBOX' })
    folder: 'INBOX' | 'ARCHIVE' | 'TRASH' | string;

    @Column({ name: 'is_read', type: 'boolean', default: false })
    isRead: boolean;

    @Column({ name: 'is_starred', type: 'boolean', default: false })
    isStarred: boolean;

    @Column({ name: 'replied_at', type: 'timestamptz', nullable: true })
    repliedAt: Date | null;

    @Column({ name: 'replied_by', type: 'varchar', length: 180, nullable: true })
    repliedBy: string | null;

    @Column({ name: 'reply_count', type: 'int', default: 0 })
    replyCount: number;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any> | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
