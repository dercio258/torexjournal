import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export type CompanyLogCategory =
    | 'NOTE'
    | 'DECISION'
    | 'MEETING'
    | 'MEMBER_CHANGE'
    | 'SPLIT_CHANGE'
    | 'PAYOUT'
    | 'EXPENSE'
    | 'GOAL';

@Entity('company_monthly_logs')
@Index(['monthKey', 'createdAt'])
export class CompanyMonthlyLogEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'month_key', type: 'varchar', length: 7 })
    monthKey: string;

    @Column({ type: 'varchar', length: 32, default: 'NOTE' })
    category: CompanyLogCategory | string;

    @Column({ name: 'action_type', type: 'varchar', length: 64, default: 'MANUAL_NOTE' })
    actionType: string;

    @Column({ type: 'varchar', length: 200 })
    title: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ name: 'author_email', type: 'varchar', length: 160, default: 'admin' })
    authorEmail: string;

    @Column({ name: 'related_member_id', type: 'uuid', nullable: true })
    relatedMemberId: string | null;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any> | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
