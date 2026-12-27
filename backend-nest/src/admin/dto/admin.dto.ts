import {
    IsBoolean,
    IsEmail,
    IsIn,
    IsInt,
    IsOptional,
    IsString,
    Matches,
    Max,
    MaxLength,
    Min,
    MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trimString = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

const trimLowerEmail = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value;

export class AdminLoginDto {
    @Transform(trimLowerEmail)
    @IsEmail({}, { message: 'E-mail administrativo inválido.' })
    @MaxLength(254)
    email: string;

    @IsString()
    @MinLength(1)
    @MaxLength(256)
    pass: string;

    @IsOptional()
    @IsString()
    @MaxLength(32)
    date?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(4096)
    turnstileToken?: string;

    @IsOptional()
    @IsIn(['SUPER_ADMIN', 'AUDITOR', 'AGENT'], {
        message: 'Tipo de acesso administrativo inválido.',
    })
    adminType?: 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT';
}

export class AdminVerifyOtpDto {
    @Transform(trimLowerEmail)
    @IsEmail({}, { message: 'E-mail administrativo inválido.' })
    @MaxLength(254)
    email: string;

    @Transform(trimString)
    @IsString()
    @Matches(/^\d{6}$/, { message: 'O código OTP deve conter 6 dígitos.' })
    otp: string;

    @IsOptional()
    @IsIn(['SUPER_ADMIN', 'AUDITOR', 'AGENT'], {
        message: 'Tipo de acesso administrativo inválido.',
    })
    adminType?: 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT';
}

export class AdminVerifyChallengeDto {
    @Transform(trimString)
    @IsString()
    @MinLength(16)
    @MaxLength(256)
    challengeId: string;

    @Transform(trimString)
    @IsString()
    @Matches(/^\d{6}$/, { message: 'O código OTP deve conter 6 dígitos.' })
    otp: string;
}

export class AdminGoogleExchangeDto {
    @Transform(trimString)
    @IsString()
    @MinLength(16)
    @MaxLength(256)
    code: string;
}

export class ToggleTrialCampaignDto {
    @IsBoolean()
    enabled: boolean;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(365)
    days?: number;
}

export class AdjustUserSubscriptionDto {
    @IsIn(['ASSIGN', 'EXTEND', 'CANCEL'])
    action: 'ASSIGN' | 'EXTEND' | 'CANCEL';

    @IsOptional()
    @IsString()
    @MaxLength(128)
    planConfigId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(32)
    tier?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(3650)
    days?: number;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    customExpiryDate?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

export class CreateAdminAccountDto {
    @Transform(trimString)
    @IsString()
    @MinLength(2, { message: 'Nome deve ter pelo menos 2 caracteres.' })
    @MaxLength(120)
    name: string;

    @Transform(trimLowerEmail)
    @IsEmail({}, { message: 'E-mail inválido.' })
    @MaxLength(180)
    email: string;

    @IsOptional()
    @IsString()
    @MinLength(10, { message: 'A senha deve ter pelo menos 10 caracteres.' })
    @MaxLength(256)
    password?: string;

    @IsIn(['SUPER_ADMIN', 'AUDITOR', 'AGENT'], {
        message: 'Perfil deve ser SUPER_ADMIN, AUDITOR ou AGENT.',
    })
    adminType: 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT';
}

export class UpdateAdminAccountDto {
    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MinLength(2, { message: 'Nome deve ter pelo menos 2 caracteres.' })
    @MaxLength(120)
    name?: string;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @IsOptional()
    @IsIn(['SUPER_ADMIN', 'AUDITOR', 'AGENT'], {
        message: 'Perfil deve ser SUPER_ADMIN, AUDITOR ou AGENT.',
    })
    adminType?: 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT';

    @IsOptional()
    @IsString()
    @MinLength(10, { message: 'A nova senha deve ter pelo menos 10 caracteres.' })
    @MaxLength(256)
    password?: string;
}
