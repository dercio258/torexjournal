import {
    IsBoolean,
    IsIn,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    MaxLength,
    Min,
    MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trimString = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

export class CreateManualInvoiceDto {
    @IsUUID()
    userId: string;

    @Transform(trimString)
    @IsString()
    @MaxLength(40)
    tier: string;

    @IsIn(['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'])
    cycle: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0.1)
    @Max(100000)
    amountUsd?: number;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    dueDate?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(90)
    validDays?: number;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(1500)
    notes?: string;

    @IsOptional()
    @IsBoolean()
    sendEmailNow?: boolean;
}

export class MarkInvoicePaidDto {
    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(40)
    paymentMethod?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(100)
    paymentReference?: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(1000)
    notes?: string;
}

export class SendInvoiceReminderDto {
    @IsOptional()
    @IsIn(['EMAIL', 'IN_APP', 'BOTH'])
    channel?: 'EMAIL' | 'IN_APP' | 'BOTH';

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(500)
    customMessage?: string;
}

export class CreateCrmActivityDto {
    @IsIn([
        'NOTE',
        'WHATSAPP',
        'EMAIL',
        'CALL',
        'INVOICE_CREATED',
        'INVOICE_SENT',
        'PAYMENT_CONFIRMED',
        'STATUS_CHANGE',
    ])
    activityType:
        | 'NOTE'
        | 'WHATSAPP'
        | 'EMAIL'
        | 'CALL'
        | 'INVOICE_CREATED'
        | 'INVOICE_SENT'
        | 'PAYMENT_CONFIRMED'
        | 'STATUS_CHANGE';

    @IsOptional()
    @IsIn([
        'OPEN',
        'IN_CONTACT',
        'PROMISED_TO_PAY',
        'RECOVERED',
        'CHURNED',
        'DO_NOT_CONTACT',
    ])
    crmStage?:
        | 'OPEN'
        | 'IN_CONTACT'
        | 'PROMISED_TO_PAY'
        | 'RECOVERED'
        | 'CHURNED'
        | 'DO_NOT_CONTACT';

    @Transform(trimString)
    @IsString()
    @MinLength(1)
    @MaxLength(240)
    summary: string;

    @IsOptional()
    @Transform(trimString)
    @IsString()
    @MaxLength(2000)
    details?: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    nextFollowUpAt?: string;

    @IsOptional()
    @IsUUID()
    assignedMemberId?: string;

    @IsOptional()
    @IsUUID()
    invoiceId?: string;
}
