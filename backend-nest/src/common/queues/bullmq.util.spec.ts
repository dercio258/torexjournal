import { ConfigService } from '@nestjs/config';
import { buildBullMqConnection, sanitizeBullMqJobId, TOREX_QUEUE_NAMES } from './bullmq.util';

describe('bullmq.util', () => {
    it('replaces colons in custom jobIds so BullMQ v5 never rejects them', () => {
        expect(sanitizeBullMqJobId('payment-success:sub-123')).toBe('payment-success__sub-123');
        expect(sanitizeBullMqJobId('post-import-journal:user-1:999')).toBe(
            'post-import-journal__user-1__999',
        );
        expect(sanitizeBullMqJobId('  renewal-sched:sub-ext-1  ')).toBe('renewal-sched__sub-ext-1');
    });

    it('prefixes purely numeric custom jobIds and handles empty inputs safely', () => {
        expect(sanitizeBullMqJobId('12345')).toBe('id__12345');
        expect(sanitizeBullMqJobId('')).toBeUndefined();
        expect(sanitizeBullMqJobId('   ')).toBeUndefined();
        expect(sanitizeBullMqJobId(undefined)).toBeUndefined();
        expect(sanitizeBullMqJobId(null)).toBeUndefined();
    });

    it('builds BullMQ connection with maxRetriesPerRequest: null and env defaults', () => {
        const config = new ConfigService({
            REDIS_HOST: 'redis.internal',
            REDIS_PORT: '6380',
            REDIS_PASSWORD: 'secret',
        });
        expect(buildBullMqConnection(config)).toEqual({
            host: 'redis.internal',
            port: 6380,
            password: 'secret',
            maxRetriesPerRequest: null,
            enableReadyCheck: true,
        });

        const defaults = buildBullMqConnection(new ConfigService({}));
        expect(defaults).toEqual({
            host: '127.0.0.1',
            port: 6379,
            maxRetriesPerRequest: null,
            enableReadyCheck: true,
        });
    });

    it('registers all 10 platform queues in TOREX_QUEUE_NAMES', () => {
        expect(TOREX_QUEUE_NAMES).toEqual([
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
        ]);
    });
});
