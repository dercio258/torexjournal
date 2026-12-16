import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';

export type CompanyMemberType = 'PARTNER' | 'EMPLOYEE' | 'CONTRACTOR' | 'COMMISSION';
export type MemberShareBase = 'GROSS_REVENUE' | 'NET_PROFIT' | 'PARTNER_POOL';

@Entity('company_members')
export class CompanyMemberEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 140 })
    name: string;

    @Column({ type: 'varchar', length: 180, nullable: true })
    email: string | null;

    @Column({ type: 'varchar', length: 40, nullable: true })
    phone: string | null;

    @Column({ name: 'member_type', type: 'varchar', length: 24, default: 'EMPLOYEE' })
    memberType: CompanyMemberType | string;

    @Column({ name: 'role_title', type: 'varchar', length: 120 })
    roleTitle: string;

    @Column({ type: 'varchar', length: 80, nullable: true })
    department: string | null;

    @Column({ name: 'fixed_salary_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
    fixedSalaryUsd: number;

    @Column({ name: 'profit_share_percent', type: 'decimal', precision: 6, scale: 2, default: 0 })
    profitSharePercent: number;

    @Column({ name: 'share_base', type: 'varchar', length: 24, default: 'NET_PROFIT' })
    shareBase: MemberShareBase | string;

    @Column({ name: 'payout_day', type: 'int', default: 5 })
    payoutDay: number;

    @Column({ name: 'preferred_currency', type: 'varchar', length: 10, default: 'USD' })
    preferredCurrency: string;

    @Column({ name: 'payment_method_label', type: 'varchar', length: 80, nullable: true })
    paymentMethodLabel: string | null;

    @Column({ name: 'payment_details', type: 'varchar', length: 255, nullable: true })
    paymentDetails: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'joined_at', type: 'date', nullable: true })
    joinedAt: string | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
