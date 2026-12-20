import { IsString, IsOptional, IsNumber, IsEnum, IsObject, IsIn, Min } from 'class-validator';
import { AccountType } from '../account.entity';

export class UpdateAccountDto {
    @IsString()
    @IsOptional()
    name?: string;

    @IsString()
    @IsOptional()
    broker?: string;

    @IsEnum(AccountType)
    @IsOptional()
    type?: AccountType;

    @IsString()
    @IsOptional()
    currency?: string;

    @IsNumber()
    @Min(0)
    @IsOptional()
    initialBalance?: number;

    @IsString()
    @IsOptional()
    dayResetTimezone?: string;

    @IsIn(['STATIC', 'TRAILING_BALANCE', 'TRAILING_EQUITY'])
    @IsOptional()
    drawdownMode?: 'STATIC' | 'TRAILING_BALANCE' | 'TRAILING_EQUITY';

    @IsObject()
    @IsOptional()
    propFirmRules?: {
        profitTarget?: number;
        dailyLossLimit?: number;
        maxDrawdown?: number;
        minTradingDays?: number;
        rulesDescription?: string;
        maxRiskPerTradePct?: number;
        requireStopLoss?: boolean;
        noSlGraceSec?: number;
        maxTradesPerDay?: number;
        maxOpenPositions?: number;
        maxConsecutiveLosses?: number;
        allowedSessions?: string[];
        allowedSymbols?: string[];
        newsBlackoutMinutes?: number;
        [key: string]: any;
    };
}
