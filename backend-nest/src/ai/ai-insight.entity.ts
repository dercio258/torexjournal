import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { AccountEntity } from '../account/account.entity';
import { NormalizedAiInsightItem } from './prompts';

export type AiInsightTriggerType = 'IMPORT' | 'JOURNAL' | 'SCHEDULED' | 'MANUAL';

@Entity('ai_insights')
export class AiInsightEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'varchar', length: 64, nullable: true })
    userId?: string | null;

    @Column({ name: 'account_id' })
    accountId: string;

    @ManyToOne(() => AccountEntity)
    @JoinColumn({ name: 'account_id' })
    account: AccountEntity;

    @Column({ name: 'trigger_type', type: 'varchar', length: 32, nullable: true, default: 'MANUAL' })
    triggerType?: AiInsightTriggerType | string | null;

    @Column({ name: 'locale', type: 'varchar', length: 8, nullable: true, default: 'pt' })
    locale?: string | null;

    @Column({ type: 'varchar', length: 255 })
    headline: string;

    // We store the structured JSON array of insights directly
    @Column({ type: 'json' })
    insights: NormalizedAiInsightItem[];

    // We store the structured JSON array of actions directly
    @Column({ type: 'json' })
    actions: string[];

    // Tying this to a specific import run if applicable
    @Column({ name: 'import_log_id', nullable: true })
    importLogId: number;

    @Column({ name: 'metadata', type: 'jsonb', nullable: true })
    metadata?: Record<string, any> | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
