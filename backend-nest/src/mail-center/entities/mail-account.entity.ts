import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

export type MailAccountCategory =
    | 'TEAM'
    | 'SHARED_INBOX'
    | 'AUTH_SECURITY'
    | 'TRANSACTIONAL_SYSTEM'
    | 'MARKETING';

@Entity('mail_accounts')
@Index(['category'])
@Index(['ownerAdminEmail'])
export class MailAccountEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 320, unique: true })
    address: string;

    @Column({ name: 'display_name', type: 'varchar', length: 160 })
    displayName: string;

    @Column({ type: 'varchar', length: 32 })
    category: MailAccountCategory;

    @Column({ name: 'owner_admin_email', type: 'varchar', length: 180, nullable: true })
    ownerAdminEmail: string | null;

    @Column({ name: 'department_role', type: 'varchar', length: 64, nullable: true })
    departmentRole: string | null;

    @Column({ name: 'can_receive_imap', type: 'boolean', default: false })
    canReceiveImap: boolean;

    @Column({ name: 'can_send_smtp', type: 'boolean', default: true })
    canSendSmtp: boolean;

    @Column({ name: 'is_send_only', type: 'boolean', default: false })
    isSendOnly: boolean;

    @Column({ name: 'mask_sensitive_body', type: 'boolean', default: false })
    maskSensitiveBody: boolean;

    @Column({ name: 'imap_host', type: 'varchar', length: 255, default: 'mail.torexjournal.com' })
    imapHost: string;

    @Column({ name: 'imap_port', type: 'int', default: 993 })
    imapPort: number;

    @Column({ name: 'imap_secure', type: 'boolean', default: true })
    imapSecure: boolean;

    @Column({ name: 'imap_user', type: 'varchar', length: 320, nullable: true })
    imapUser: string | null;

    @Column({ name: 'imap_pass_encrypted', type: 'text', nullable: true })
    imapPassEncrypted: string | null;

    @Column({ name: 'smtp_host', type: 'varchar', length: 255, default: 'mail.torexjournal.com' })
    smtpHost: string;

    @Column({ name: 'smtp_port', type: 'int', default: 587 })
    smtpPort: number;

    @Column({ name: 'smtp_secure', type: 'boolean', default: false })
    smtpSecure: boolean;

    @Column({ name: 'smtp_user', type: 'varchar', length: 320, nullable: true })
    smtpUser: string | null;

    @Column({ name: 'smtp_pass_encrypted', type: 'text', nullable: true })
    smtpPassEncrypted: string | null;

    @Column({ name: 'return_path', type: 'varchar', length: 320, nullable: true })
    returnPath: string | null;

    @Column({ name: 'dkim_domain', type: 'varchar', length: 255, nullable: true })
    dkimDomain: string | null;

    @Column({ name: 'rate_limit_per_minute', type: 'int', default: 30 })
    rateLimitPerMinute: number;

    @Column({ name: 'last_synced_uid', type: 'bigint', default: 0 })
    lastSyncedUid: number;

    @Column({ name: 'uid_validity', type: 'varchar', length: 64, nullable: true })
    uidValidity: string | null;

    @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
    lastSyncedAt: Date | null;

    @Column({ name: 'last_sync_error', type: 'text', nullable: true })
    lastSyncError: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
