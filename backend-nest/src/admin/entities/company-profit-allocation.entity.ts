import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';

export type ProfitAllocationCategory =
    | 'RESERVE'
    | 'REINVESTMENT'
    | 'MARKETING'
    | 'PARTNER_POOL'
    | 'TAX'
    | 'OTHER';

export type ProfitAllocationBase = 'GROSS_REVENUE' | 'NET_PROFIT';

@Entity('company_profit_allocations')
export class CompanyProfitAllocationEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 120 })
    name: string;

    @Column({ type: 'varchar', length: 32, default: 'RESERVE' })
    category: ProfitAllocationCategory | string;

    @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
    percentage: number;

    @Column({ name: 'calculation_base', type: 'varchar', length: 24, default: 'NET_PROFIT' })
    calculationBase: ProfitAllocationBase | string;

    @Column({ type: 'varchar', length: 24, default: '#10b981' })
    color: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    description: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'sort_order', type: 'int', default: 0 })
    sortOrder: number;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
