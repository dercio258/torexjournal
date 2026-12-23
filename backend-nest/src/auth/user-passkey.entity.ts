import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../users/user.entity';

@Entity('user_passkeys')
@Index('IDX_user_passkeys_user_id', ['userId'])
export class UserPasskeyEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: UserEntity;

    @Column({ name: 'credential_id', type: 'varchar', length: 512, unique: true })
    credentialId: string;

    @Column({ name: 'public_key', type: 'text' })
    publicKey: string;

    @Column({
        name: 'counter',
        type: 'bigint',
        default: 0,
        transformer: {
            to: (value: number) => Number(value || 0),
            from: (value: string | number) => Number(value || 0),
        },
    })
    counter: number;

    @Column({ name: 'transports', type: 'jsonb', nullable: true })
    transports: string[] | null;

    @Column({ name: 'device_type', type: 'varchar', length: 32, nullable: true })
    deviceType: string | null;

    @Column({ name: 'backed_up', type: 'boolean', default: false })
    backedUp: boolean;

    @Column({ name: 'name', type: 'varchar', length: 120, default: 'Passkey' })
    name: string;

    @Column({ name: 'user_agent', type: 'text', nullable: true })
    userAgent: string | null;

    @Column({ name: 'last_used_at', type: 'timestamp', nullable: true })
    lastUsedAt: Date | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
