import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';

export type CompanyExpenseCategory =
    | 'INFRASTRUCTURE'
    | 'AI_API'
    | 'MARKETING'
    | 'GATEWAY'
    | 'SOFTWARE'
    | 'LEGAL'
    | 'OTHER';

@Entity('company_expenses')
export class CompanyExpenseEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 160 })
    title: string;

    @Column({ type: 'varchar', length: 40, default: 'INFRASTRUCTURE' })
    category: CompanyExpenseCategory | string;

    @Column({ name: 'amount_usd', type: 'decimal', precision: 12, scale: 2 })
    amountUsd: number;

    @Column({ type: 'varchar', length: 16, default: 'MONTHLY' })
    recurrence: 'MONTHLY' | 'ONE_TIME' | string;

    @Column({ name: 'month_key', type: 'varchar', length: 7, nullable: true })
    monthKey: string | null;

    @Column({ name: 'due_day', type: 'int', default: 10 })
    dueDay: number;

    @Column({ type: 'varchar', length: 16, default: 'PLANNED' })
    status: 'PLANNED' | 'PAID' | string;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
