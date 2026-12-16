import {
    Entity,
    Column,
    PrimaryGeneratedColumn,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

export type DeviceTrustLevel = 'NEW' | 'KNOWN' | 'TRUSTED';

@Entity('user_devices')
@Index('IDX_user_devices_user_hash', ['userId', 'deviceKeyHash'], { unique: true })
export class UserDeviceEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    @Index()
    userId: string;

    @Column({ type: 'varchar', length: 64 })
    @Index()
    deviceKeyHash: string;

    @Column({ type: 'varchar', length: 140, default: 'Navegador Web' })
    deviceLabel: string;

    @Column({ type: 'text', nullable: true })
    userAgent: string | null;

    @Column({ type: 'varchar', length: 64, nullable: true })
    lastIp: string | null;

    @Column({ default: false })
    isPwa: boolean;

    @Column({ type: 'varchar', length: 16, default: 'NEW' })
    trustLevel: DeviceTrustLevel;

    @Column({ type: 'int', default: 1 })
    loginCount: number;

    @Column({ type: 'int', default: 0 })
    refreshCount: number;

    @Column({ type: 'timestamp' })
    lastSeenAt: Date;

    @Column({ type: 'timestamp', nullable: true })
    trustedAt: Date | null;

    @Column({ default: false })
    isRevoked: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
