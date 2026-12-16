import {
    IsBoolean,
    IsIn,
    IsNumber,
    IsOptional,
    IsString,
    Matches,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trimString = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

export class UpdateExchangeRateDto {
    @IsOptional()
    @IsIn(['AUTO', 'MANUAL'])
    mode?: 'AUTO' | 'MANUAL';

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0.01)
    @Max(10000)
    manualRate?: number | null;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(-25)
    @Max(50)
    spreadPercent?: number;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(255)
    notes?: string;

    @IsOptional()
    @IsBoolean()
    syncPlansMzn?: boolean;
}

export class UpdateFinanceSettingsDto {
    @IsOptional()
    @Transform(trimString)
    @IsString()
    @Matches(/^(GLOBAL|\d{4}-\d{2})$/, {
        message: 'monthKey deve estar no formato YYYY-MM ou GLOBAL.',
    })
    monthKey?: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(10000000)
    monthlyGoalUsd?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(30)
    gatewayFeePercent?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(-10000000)
    @Max(100000000)
    openingCashBalanceUsd?: number;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(2000)
    executiveNote?: string;
}

export class ReconcileTransactionDto {
    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(40)
    paymentMethod?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(500)
    reason?: string;
}
