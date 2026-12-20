import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

export type CrmTemplateCategory =
    | 'RETENTION_7D'
    | 'ONBOARDING'
    | 'SYNC'
    | 'BEHAVIORAL'
    | 'WINBACK_EXPIRED'
    | 'TRIAL_INVITE'
    | 'SOLUTIONS'
    | 'CALENDAR'
    | 'TRADING_COACH';
export type CrmTriggerUnit = 'days' | 'hours' | 'trades' | 'event';

@Entity('crm_system_templates')
@Index('IDX_crm_sys_tpl_key', ['key'], { unique: true })
@Index('IDX_crm_sys_tpl_cat', ['category'])
export class CrmSystemTemplateEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 64, unique: true })
    key: string;

    @Column({ type: 'varchar', length: 140 })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'varchar', length: 32, default: 'RETENTION_7D' })
    category: CrmTemplateCategory;

    @Column({ name: 'trigger_unit', type: 'varchar', length: 16, default: 'days' })
    triggerUnit: CrmTriggerUnit;

    @Column({ name: 'trigger_value', type: 'int', default: 1 })
    triggerValue: number;

    @Column({ name: 'cooldown_hours', type: 'int', default: 168 })
    cooldownHours: number;

    @Column({ type: 'boolean', default: true })
    enabled: boolean;

    @Column({ name: 'send_email', type: 'boolean', default: true })
    sendEmail: boolean;

    @Column({ name: 'send_push', type: 'boolean', default: true })
    sendPush: boolean;

    @Column({ name: 'send_in_app', type: 'boolean', default: true })
    sendInApp: boolean;

    @Column({ type: 'varchar', length: 16, default: 'blue' })
    tone: string;

    @Column({ type: 'varchar', length: 220 })
    subject: string;

    @Column({ type: 'varchar', length: 80, default: 'Torex Journal' })
    eyebrow: string;

    @Column({ type: 'varchar', length: 220 })
    headline: string;

    @Column({ type: 'text' })
    body: string;

    @Column({ name: 'push_title', type: 'varchar', length: 120 })
    pushTitle: string;

    @Column({ name: 'push_body', type: 'varchar', length: 220 })
    pushBody: string;

    @Column({ name: 'cta_label', type: 'varchar', length: 80, default: 'Abrir Torex Journal' })
    ctaLabel: string;

    @Column({ name: 'cta_url', type: 'varchar', length: 255, default: '/dashboard' })
    ctaUrl: string;

    @Column({ name: 'sent_count', type: 'int', default: 0 })
    sentCount: number;

    @Column({ name: 'last_triggered_at', type: 'timestamp', nullable: true })
    lastTriggeredAt: Date | null;

    @Column({ name: 'updated_by', type: 'varchar', length: 160, nullable: true })
    updatedBy: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
