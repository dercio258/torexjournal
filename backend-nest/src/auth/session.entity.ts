import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('sessions')
@Index('IDX_sessions_user_active_expires', ['userId', 'isActive', 'expiresAt'])
export class SessionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    @Index()
    userId: string;

    @Column({ type: 'text' })
    @Index()
    token: string;

    @Column({ nullable: true })
    userAgent: string;

    @Column({ nullable: true })
    ipAddress: string;

    @Column({ type: 'timestamp' })
    expiresAt: Date;

    @Column({ default: true })
    isActive: boolean;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    deviceId?: string | null;

    @Column({ type: 'varchar', length: 64, nullable: true })
    @Index()
    refreshTokenHash?: string | null;

    @Column({ type: 'timestamp', nullable: true })
    refreshExpiresAt?: Date | null;

    @Column({ type: 'varchar', length: 16, nullable: true })
    trustLevel?: string | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
