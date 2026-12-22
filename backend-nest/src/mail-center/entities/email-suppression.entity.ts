import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

export type EmailSuppressionReason =
    | 'HARD_BOUNCE'
    | 'OPT_OUT_MARKETING'
    | 'OPT_OUT_DIGEST'
    | 'OPT_OUT_ALL'
    | 'COMPLAINT'
    | 'MANUAL_BLOCK';

export type EmailSuppressionScope = 'ALL' | 'MARKETING' | 'DIGEST';

@Entity('email_suppressions')
@Index(['reason', 'isActive'])
export class EmailSuppressionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 320, unique: true })
    email: string;

    @Column({ type: 'varchar', length: 32 })
    reason: EmailSuppressionReason;

    @Column({ type: 'varchar', length: 24, default: 'MARKETING' })
    scope: EmailSuppressionScope;

    @Column({ type: 'varchar', length: 64, default: 'SYSTEM' })
    source: string;

    @Column({ name: 'smtp_code', type: 'int', nullable: true })
    smtpCode: number | null;

    @Column({ name: 'diagnostic_message', type: 'text', nullable: true })
    diagnosticMessage: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'created_by', type: 'varchar', length: 180, nullable: true })
    createdBy: string | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
