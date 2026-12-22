import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity('mail_quick_replies')
@Index(['category'])
export class MailQuickReplyEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 140 })
    title: string;

    @Column({ type: 'varchar', length: 64, nullable: true })
    shortcut: string | null;

    @Column({ type: 'varchar', length: 64, default: 'GENERAL' })
    category: string;

    @Column({ type: 'text' })
    body: string;

    @Column({ name: 'account_id', type: 'uuid', nullable: true })
    accountId: string | null;

    @Column({ name: 'created_by', type: 'varchar', length: 180, nullable: true })
    createdBy: string | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}
