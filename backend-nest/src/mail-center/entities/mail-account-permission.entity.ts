import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { MailAccountEntity } from './mail-account.entity';

export type MailPermissionRole =
    | 'OWNER'
    | 'AGENT'
    | 'SUPPORT'
    | 'FINANCE'
    | 'SALES'
    | 'PRIVACY'
    | 'VIEWER'
    | 'ADMIN';

@Entity('mail_account_permissions')
@Unique(['accountId', 'adminEmail'])
@Index(['adminEmail'])
export class MailAccountPermissionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'account_id', type: 'uuid' })
    accountId: string;

    @ManyToOne(() => MailAccountEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_id' })
    account?: MailAccountEntity;

    @Column({ name: 'admin_email', type: 'varchar', length: 180 })
    adminEmail: string;

    @Column({ type: 'varchar', length: 32, default: 'AGENT' })
    role: MailPermissionRole;

    @Column({ name: 'can_read', type: 'boolean', default: true })
    canRead: boolean;

    @Column({ name: 'can_send', type: 'boolean', default: false })
    canSend: boolean;

    @Column({ name: 'can_assign', type: 'boolean', default: false })
    canAssign: boolean;

    @Column({ name: 'can_manage', type: 'boolean', default: false })
    canManage: boolean;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
