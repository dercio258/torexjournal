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
import { MailMessageEntity } from './mail-message.entity';

@Entity('mail_attachments')
@Index(['messageId'])
@Index(['accountId'])
export class MailAttachmentEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'message_id', type: 'uuid', nullable: true })
    messageId: string | null;

    @ManyToOne(() => MailMessageEntity, { onDelete: 'CASCADE', nullable: true })
    @JoinColumn({ name: 'message_id' })
    message?: MailMessageEntity | null;

    @Column({ name: 'account_id', type: 'uuid' })
    accountId: string;

    @ManyToOne(() => MailAccountEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_id' })
    account?: MailAccountEntity;

    @Column({ type: 'varchar', length: 255 })
    filename: string;

    @Column({ name: 'mime_type', type: 'varchar', length: 180 })
    mimeType: string;

    @Column({ type: 'int' })
    size: number;

    @Column({ name: 'storage_key', type: 'varchar', length: 512 })
    storageKey: string;

    @Column({ name: 'storage_provider', type: 'varchar', length: 32, default: 'local-signed' })
    storageProvider: string;

    @Column({ name: 'content_id', type: 'varchar', length: 255, nullable: true })
    contentId: string | null;

    @Column({ name: 'is_inline', type: 'boolean', default: false })
    isInline: boolean;

    @Column({ type: 'varchar', length: 64, nullable: true })
    sha256: string | null;

    @Column({ name: 'uploaded_by_admin_email', type: 'varchar', length: 180, nullable: true })
    uploadedByAdminEmail: string | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}
