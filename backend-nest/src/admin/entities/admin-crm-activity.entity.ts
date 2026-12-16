import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export type CrmActivityType =
    | 'NOTE'
    | 'WHATSAPP'
    | 'EMAIL'
    | 'CALL'
    | 'INVOICE_CREATED'
    | 'INVOICE_SENT'
    | 'PAYMENT_CONFIRMED'
    | 'STATUS_CHANGE';

export type CrmPipelineStage =
    | 'OPEN'
    | 'IN_CONTACT'
    | 'PROMISED_TO_PAY'
    | 'RECOVERED'
    | 'CHURNED'
    | 'DO_NOT_CONTACT';

@Entity('admin_crm_activities')
@Index(['userId', 'createdAt'])
@Index(['invoiceId'])
export class AdminCrmActivityEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
    invoiceId: string | null;

    @Column({ name: 'subscription_id', type: 'uuid', nullable: true })
    subscriptionId: string | null;

    @Column({ name: 'activity_type', type: 'varchar', length: 32, default: 'NOTE' })
    activityType: CrmActivityType | string;

    @Column({ name: 'crm_stage', type: 'varchar', length: 32, nullable: true })
    crmStage: CrmPipelineStage | string | null;

    @Column({ type: 'varchar', length: 240 })
    summary: string;

    @Column({ type: 'text', nullable: true })
    details: string | null;

    @Column({ name: 'next_follow_up_at', type: 'timestamptz', nullable: true })
    nextFollowUpAt: Date | null;

    @Column({ name: 'assigned_member_id', type: 'uuid', nullable: true })
    assignedMemberId: string | null;

    @Column({ name: 'admin_email', type: 'varchar', length: 160, default: 'admin' })
    adminEmail: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
