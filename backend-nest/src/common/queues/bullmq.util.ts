import { ConfigService } from '@nestjs/config';
import type { ConnectionOptions } from 'bullmq';

export const MAIL_QUEUE_NAMES = [
    'mail-critical-auth',
    'mail-transactional',
    'mail-reports',
    'mail-marketing',
] as const;

export type MailQueueName = (typeof MAIL_QUEUE_NAMES)[number];

export const TOREX_QUEUE_NAMES = [
    'email-queue',
    'mail-critical-auth',
    'mail-transactional',
    'mail-reports',
    'mail-marketing',
    'subscription-queue',
    'push-queue',
    'mt5-data',
    'trade-import',
    'behavioral-analysis',
] as const;

export type TorexQueueName = (typeof TOREX_QUEUE_NAMES)[number];

/**
 * BullMQ v5 rejects custom jobIds containing ":" (used internally as Redis key separator).
 * Normalizing ":" -> "__" preserves deterministic deduplication across all producers and schedulers.
 */
export function sanitizeBullMqJobId(rawId?: string | null): string | undefined {
    if (typeof rawId !== 'string') return undefined;
    const trimmed = rawId.trim();
    if (!trimmed) return undefined;
    const normalized = trimmed.replace(/:/g, '__');
    // BullMQ also forbids purely numeric custom IDs (conflicts with auto-increment sequence)
    return /^\d+$/.test(normalized) ? `id__${normalized}` : normalized;
}

export function buildBullMqConnection(configService: ConfigService): ConnectionOptions {
    const host = configService.get<string>('REDIS_HOST') || '127.0.0.1';
    const rawPort = configService.get<string | number>('REDIS_PORT');
    const port = Number(rawPort || 6379);
    const password = configService.get<string>('REDIS_PASSWORD');

    return {
        host,
        port: Number.isFinite(port) && port > 0 ? port : 6379,
        ...(password ? { password } : {}),
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
    };
}
