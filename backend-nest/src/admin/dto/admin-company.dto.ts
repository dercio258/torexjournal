import {
    IsBoolean,
    IsEmail,
    IsIn,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    Max,
    MaxLength,
    Min,
    MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trimString = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

export class UpsertCompanyMemberDto {
    @Transform(trimString)
    @IsString()
    @MinLength(2)
    @MaxLength(140)
    name: string;

    @IsOptional()
    @Transform(trimString)
    @IsEmail()
    @MaxLength(180)
    email?: string | null;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(40)
    phone?: string | null;

    @IsIn(['PARTNER', 'EMPLOYEE', 'CONTRACTOR', 'COMMISSION'])
    memberType: 'PARTNER' | 'EMPLOYEE' | 'CONTRACTOR' | 'COMMISSION';

    @Transform(trimString)
    @IsString()
    @MinLength(2)
    @MaxLength(120)
    roleTitle: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(80)
    department?: string | null;

    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(1000000)
    fixedSalaryUsd: number;

    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(100)
    profitSharePercent: number;

    @IsIn(['GROSS_REVENUE', 'NET_PROFIT', 'PARTNER_POOL'])
    shareBase: 'GROSS_REVENUE' | 'NET_PROFIT' | 'PARTNER_POOL';

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(28)
    payoutDay?: number;

    @IsOptional()
    @IsIn(['USD', 'MZN', 'BRL', 'ZAR', 'EUR'])
    preferredCurrency?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(80)
    paymentMethodLabel?: string | null;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(255)
    paymentDetails?: string | null;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    joinedAt?: string | null;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(1500)
    notes?: string | null;
}

export class UpsertProfitAllocationDto {
    @Transform(trimString)
    @IsString()
    @MinLength(2)
    @MaxLength(120)
    name: string;

    @IsIn(['RESERVE', 'REINVESTMENT', 'MARKETING', 'PARTNER_POOL', 'TAX', 'OTHER'])
    category: 'RESERVE' | 'REINVESTMENT' | 'MARKETING' | 'PARTNER_POOL' | 'TAX' | 'OTHER';

    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(100)
    percentage: number;

    @IsIn(['GROSS_REVENUE', 'NET_PROFIT'])
    calculationBase: 'GROSS_REVENUE' | 'NET_PROFIT';

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(24)
    color?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(255)
    description?: string | null;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(100)
    sortOrder?: number;
}

export class UpsertCompanyExpenseDto {
    @Transform(trimString)
    @IsString()
    @MinLength(2)
    @MaxLength(160)
    title: string;

    @IsIn(['INFRASTRUCTURE', 'AI_API', 'MARKETING', 'GATEWAY', 'SOFTWARE', 'LEGAL', 'OTHER'])
    category:
        | 'INFRASTRUCTURE'
        | 'AI_API'
        | 'MARKETING'
        | 'GATEWAY'
        | 'SOFTWARE'
        | 'LEGAL'
        | 'OTHER';

    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(10000000)
    amountUsd: number;

    @IsIn(['MONTHLY', 'ONE_TIME'])
    recurrence: 'MONTHLY' | 'ONE_TIME';

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @Matches(/^\d{4}-\d{2}$/, { message: 'monthKey deve estar no formato YYYY-MM.' })
    monthKey?: string | null;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(28)
    dueDay?: number;

    @IsOptional()
    @IsIn(['PLANNED', 'PAID'])
    status?: 'PLANNED' | 'PAID';

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(1000)
    notes?: string | null;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}

export class GenerateMonthlyPayrollDto {
    @Transform(trimString)
    @IsString()
    @Matches(/^\d{4}-\d{2}$/, { message: 'monthKey deve estar no formato YYYY-MM.' })
    monthKey: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(100000000)
    revenueOverrideUsd?: number;
}

export class UpdateMonthlyPayoutDto {
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(1000000)
    bonusUsd?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(1000000)
    deductionUsd?: number;

    @IsOptional()
    @IsIn(['DRAFT', 'APPROVED', 'PAID'])
    status?: 'DRAFT' | 'APPROVED' | 'PAID';

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(120)
    paymentReference?: string | null;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(1000)
    notes?: string | null;
}

export class CreateMonthlyLogDto {
    @Transform(trimString)
    @IsString()
    @Matches(/^\d{4}-\d{2}$/, { message: 'monthKey deve estar no formato YYYY-MM.' })
    monthKey: string;

    @IsIn(['NOTE', 'DECISION', 'MEETING', 'MEMBER_CHANGE', 'SPLIT_CHANGE', 'PAYOUT', 'EXPENSE', 'GOAL'])
    category:
        | 'NOTE'
        | 'DECISION'
        | 'MEETING'
        | 'MEMBER_CHANGE'
        | 'SPLIT_CHANGE'
        | 'PAYOUT'
        | 'EXPENSE'
        | 'GOAL';

    @Transform(trimString)
    @IsString()
    @MinLength(2)
    @MaxLength(200)
    title: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(3000)
    description?: string | null;

    @IsOptional()
    @IsUUID()
    relatedMemberId?: string | null;
}
