import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

export type AdminRoleType = 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT';

@Entity('admin_accounts')
export class AdminAccountEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 180, unique: true })
    email: string;

    @Column({ type: 'varchar', length: 120 })
    name: string;

    @Column({ name: 'password_hash', type: 'varchar', length: 255 })
    passwordHash: string;

    @Column({ name: 'admin_type', type: 'varchar', length: 32, default: 'AUDITOR' })
    adminType: AdminRoleType;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'created_by', type: 'varchar', length: 180, nullable: true })
    createdBy: string | null;

    @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
    lastLoginAt: Date | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
