import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { MailAccountEntity } from './mail-account.entity';

export type MailThreadFolder = 'INBOX' | 'SENT' | 'ARCHIVE' | 'TRASH' | 'SPAM';
export type MailThreadStatus = 'OPEN' | 'PENDING' | 'RESOLVED';

@Entity('mail_threads')
@Index(['accountId', 'folder', 'lastMessageAt'])
@Index(['accountId', 'status'])
@Index(['assignedToEmail'])
@Index(['normalizedSubject'])
export class MailThreadEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'account_id', type: 'uuid' })
    accountId: string;

    @ManyToOne(() => MailAccountEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_id' })
    account?: MailAccountEntity;

    @Column({ type: 'varchar', length: 500 })
    subject: string;

    @Column({ name: 'normalized_subject', type: 'varchar', length: 500 })
    normalizedSubject: string;

    @Column({ type: 'varchar', length: 500, default: '' })
    snippet: string;

    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    participants: string[];

    @Column({ type: 'varchar', length: 24, default: 'INBOX' })
    folder: MailThreadFolder;

    @Column({ type: 'varchar', length: 24, default: 'OPEN' })
    status: MailThreadStatus;

    @Column({ name: 'assigned_to_email', type: 'varchar', length: 180, nullable: true })
    assignedToEmail: string | null;

    @Column({ name: 'is_starred', type: 'boolean', default: false })
    isStarred: boolean;

    @Column({ name: 'unread_count', type: 'int', default: 0 })
    unreadCount: number;

    @Column({ name: 'message_count', type: 'int', default: 0 })
    messageCount: number;

    @Column({ name: 'has_attachments', type: 'boolean', default: false })
    hasAttachments: boolean;

    @Column({ type: 'varchar', length: 32, default: 'IMAP' })
    source: string;

    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    tags: string[];

    @Column({ name: 'last_message_at', type: 'timestamptz', default: () => 'now()' })
    lastMessageAt: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
