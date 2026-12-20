import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { AccountEntity } from '../account/account.entity';
import { ColumnNumericTransformer } from '../common/transformers/numeric.transformer';

@Entity('positions')
@Index(['accountId', 'ticket'])
@Index(['accountId', 'openTime'])
export class PositionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'account_id' })
    accountId: string;

    @ManyToOne(() => AccountEntity, (account) => account.positions)
    @JoinColumn({ name: 'account_id' })
    account: AccountEntity;

    @Column({ nullable: true })
    ticket: string;

    @Column()
    symbol: string;

    @Column()
    type: string;

    @Column('decimal', { precision: 18, scale: 2, transformer: new ColumnNumericTransformer() })
    volume: number;

    @Column('decimal', { precision: 18, scale: 5, name: 'open_price', transformer: new ColumnNumericTransformer() })
    openPrice: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'current_price', transformer: new ColumnNumericTransformer() })
    currentPrice: number;

    @Column('decimal', { precision: 18, scale: 2, transformer: new ColumnNumericTransformer() })
    profit: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: new ColumnNumericTransformer() })
    sl: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, transformer: new ColumnNumericTransformer() })
    tp: number;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'initial_sl', transformer: new ColumnNumericTransformer() })
    initialSl: number | null;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'initial_tp', transformer: new ColumnNumericTransformer() })
    initialTp: number | null;

    @Column('decimal', { precision: 18, scale: 4, nullable: true, name: 'initial_volume', transformer: new ColumnNumericTransformer() })
    initialVolume: number | null;

    @Column('decimal', { precision: 15, scale: 2, nullable: true, name: 'balance_at_open', transformer: new ColumnNumericTransformer() })
    balanceAtOpen: number | null;

    @Column('decimal', { precision: 15, scale: 2, nullable: true, name: 'equity_at_open', transformer: new ColumnNumericTransformer() })
    equityAtOpen: number | null;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: new ColumnNumericTransformer() })
    mfe: number | null;

    @Column('decimal', { precision: 18, scale: 2, nullable: true, transformer: new ColumnNumericTransformer() })
    mae: number | null;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'mfe_price', transformer: new ColumnNumericTransformer() })
    mfePrice: number | null;

    @Column('decimal', { precision: 18, scale: 5, nullable: true, name: 'mae_price', transformer: new ColumnNumericTransformer() })
    maePrice: number | null;

    @Column({ type: 'jsonb', nullable: true })
    modifications: Array<{
        at: string;
        field: 'sl' | 'tp' | 'volume';
        from: number | null;
        to: number | null;
        marketPrice?: number | null;
        unrealizedPnl?: number | null;
        classification?: string;
    }> | null;

    @Column({ type: 'jsonb', nullable: true, name: 'symbol_specs' })
    symbolSpecs: {
        contractSize?: number;
        tickValue?: number;
        tickSize?: number;
        point?: number;
        digits?: number;
    } | null;

    @Column({ type: 'timestamp', nullable: true, name: 'no_sl_alerted_at' })
    noSlAlertedAt: Date | null;

    @Column({ type: 'timestamp', name: 'open_time' })
    openTime: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
