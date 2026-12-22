import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { JobsOptions, Queue } from 'bullmq';
import { sanitizeBullMqJobId } from '../common/queues/bullmq.util';
import { getCorrelationId } from '../common/observability/correlation.context';
import { TelemetryService } from '../common/observability/telemetry.service';
import { EmailLocale, EmailTemplateName, EmailTemplatePayload } from './templates';
import {
    EmailQueueTier,
    EmailSenderRole,
    resolveMailQueueForEmail,
} from './email-sender-identity.util';
import { getEmailChannelClass } from './email-deliverability.util';

export interface EmailTrackingMeta {
    broadcastId?: string;
    userId?: string;
    utmCampaign?: string;
    utmMedium?: string;
}

export interface EnqueueEmailOptions {
    priority?: 1 | 2 | 3;
    jobId?: string;
    delayMs?: number;
    attempts?: number;
    correlationId?: string;
    trackingMeta?: EmailTrackingMeta;
    locale?: EmailLocale;
    senderRole?: EmailSenderRole;
}

const TEMPLATE_DEFAULT_PRIORITY: Record<EmailTemplateName, 1 | 2 | 3> = {
    OTP_CODE: 1,
    PASSWORD_RECOVERY: 1,
    ACCOUNT_LOCKED: 1,

    PAYMENT_INITIATED: 2,
    CRYPTO_PAYMENT_INITIATED: 2,
    PAYMENT_SUCCESS: 2,
    ADMIN_PAYMENT_RECEIVED: 2,
    PAYMENT_FAILED: 2,
    TRIAL_WELCOME: 2,
    SUBSCRIPTION_EXPIRING: 2,
    SUBSCRIPTION_EXPIRED: 2,
    SUBSCRIPTION_CANCELLED: 2,
    WELCOME_EMAIL: 2,
    LOGIN_ALERT: 2,
    MT5_STATUS: 2,

    TRADE_IMPORTED: 3,
    WEEKLY_SUMMARY: 3,
    MONTHLY_SUMMARY: 3,
    SYSTEM_ALERT: 3,
    GENERAL_NOTIFICATION: 3,
    REMARKETING_FOLLOWUP: 3,
    LIFECYCLE_REENGAGEMENT: 3,
    FREE_TRIAL_INVITATION: 3,
    PERSONAL_OUTREACH_EMAIL: 2,
    BEHAVIORAL_TRIGGER_EMAIL: 2,
};

@Injectable()
export class EmailProducerService {
    private readonly logger = new Logger(EmailProducerService.name);

    constructor(
        @InjectQueue('email-queue') private readonly emailQueue: Queue,
        @Optional() private readonly telemetry?: TelemetryService,
        @Optional() @InjectQueue('mail-critical-auth') private readonly criticalAuthQueue?: Queue,
        @Optional() @InjectQueue('mail-transactional') private readonly transactionalQueue?: Queue,
        @Optional() @InjectQueue('mail-reports') private readonly reportsQueue?: Queue,
        @Optional() @InjectQueue('mail-marketing') private readonly marketingQueue?: Queue,
    ) {}

    private resolveTargetQueue(tier: EmailQueueTier): Queue {
        switch (tier) {
            case 'mail-critical-auth':
                return this.criticalAuthQueue || this.emailQueue;
            case 'mail-reports':
                return this.reportsQueue || this.emailQueue;
            case 'mail-marketing':
                return this.marketingQueue || this.emailQueue;
            case 'mail-transactional':
            default:
                return this.transactionalQueue || this.emailQueue;
        }
    }

    async getQueueStats() {
        const entries: Array<[EmailQueueTier, Queue | undefined]> = [
            ['mail-critical-auth', this.criticalAuthQueue],
            ['mail-transactional', this.transactionalQueue],
            ['mail-reports', this.reportsQueue],
            ['mail-marketing', this.marketingQueue],
        ];
        const out: Record<
            EmailQueueTier,
            { waiting: number; active: number; completed: number; failed: number; delayed: number }
        > = {
            'mail-critical-auth': { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
            'mail-transactional': { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
            'mail-reports': { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
            'mail-marketing': { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
        };
        await Promise.all(
            entries.map(async ([name, q]) => {
                if (!q || typeof q.getJobCounts !== 'function') return;
                try {
                    const counts = await q.getJobCounts(
                        'waiting',
                        'active',
                        'completed',
                        'failed',
                        'delayed',
                    );
                    out[name] = {
                        waiting: Number(counts.waiting || 0),
                        active: Number(counts.active || 0),
                        completed: Number(counts.completed || 0),
                        failed: Number(counts.failed || 0),
                        delayed: Number(counts.delayed || 0),
                    };
                } catch {
                    // ignore transient Redis errors
                }
            }),
        );
        return out;
    }

    /**
     * Enqueues a typed institutional email job in Redis (`email-queue`).
     * Never blocks HTTP/WebSocket handlers on SMTP network I/O.
     */
    async enqueue<K extends EmailTemplateName>(
        to: string,
        template: K,
        data: EmailTemplatePayload<K>,
        options: EnqueueEmailOptions = {},
    ): Promise<boolean> {
        const cleanTo = (to || '').trim().toLowerCase();
        if (!cleanTo || !cleanTo.includes('@')) {
            this.logger.warn(`Skipped enqueueing ${template}: invalid recipient "${to}"`);
            return false;
        }

        const correlationId = options.correlationId || getCorrelationId();
        const priority = options.priority ?? TEMPLATE_DEFAULT_PRIORITY[template] ?? 2;
        const queueTier = resolveMailQueueForEmail({
            templateName: template,
            senderRole: options.senderRole,
            channelClass: getEmailChannelClass(template),
        });
        const targetQueue = this.resolveTargetQueue(queueTier);

        const safeJobId = sanitizeBullMqJobId(options.jobId);
        const jobOptions: JobsOptions = {
            priority,
            attempts: options.attempts ?? 5,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: 200,
            removeOnFail: 500,
            ...(options.delayMs ? { delay: options.delayMs } : {}),
            ...(safeJobId ? { jobId: safeJobId } : {}),
        };

        const ENQUEUE_TIMEOUT_MS = 3500;
        const withEnqueueTimeout = <T>(promise: Promise<T>): Promise<T> => {
            let timer: NodeJS.Timeout | undefined;
            return Promise.race([
                promise,
                new Promise<T>((_, reject) => {
                    timer = setTimeout(() => reject(new Error('Bull enqueue timeout')), ENQUEUE_TIMEOUT_MS);
                    timer.unref?.();
                }),
            ]).finally(() => {
                if (timer) clearTimeout(timer);
            });
        };

        try {
            if (safeJobId) {
                const existing = await withEnqueueTimeout(targetQueue.getJob(safeJobId));
                if (existing) {
                    const state = await withEnqueueTimeout(existing.getState());
                    if (state !== 'failed') {
                        this.telemetry?.recordEmailDeduplicated();
                        this.logger.debug(
                            `Deduplicated email job ${safeJobId} (${template} -> ${cleanTo}, state=${state})`,
                        );
                        return false;
                    }
                    // Allow re-enqueue if a previous deterministic job failed all attempts
                    await existing.remove().catch(() => undefined);
                }
            }

            await withEnqueueTimeout(
                targetQueue.add(
                    'send-template',
                    {
                        to: cleanTo,
                        template,
                        data,
                        correlationId,
                        trackingMeta: options.trackingMeta,
                        locale: options.locale ?? (data as any)?.locale,
                        senderRole: options.senderRole,
                        queueName: queueTier,
                        enqueuedAt: new Date().toISOString(),
                    },
                    jobOptions,
                ),
            );

            this.telemetry?.recordEmailEnqueued(template, 1);
            return true;
        } catch (err: any) {
            this.logger.error(
                `Failed to enqueue ${template} in ${queueTier} for ${cleanTo}: ${err?.message || err}`,
            );
            this.telemetry?.recordError(
                queueTier,
                `Enqueue failed for ${template}: ${err?.message || err}`,
                correlationId,
            );
            return false;
        }
    }

    /**
     * Enqueues large batches (broadcasts, weekly digests, expiration crons) in chunks of 100
     * using Redis pipeline (`addBulk`) for minimal latency.
     */
    async enqueueBulk<K extends EmailTemplateName>(
        items: Array<{
            to: string;
            template: K;
            data: EmailTemplatePayload<K>;
            jobId?: string;
            trackingMeta?: EmailTrackingMeta;
            locale?: EmailLocale;
        }>,
        options: Omit<EnqueueEmailOptions, 'jobId'> = {},
    ): Promise<number> {
        const validItems = items.filter((item) => item.to && item.to.includes('@'));
        if (validItems.length === 0) return 0;

        const correlationId = options.correlationId || getCorrelationId();
        const CHUNK_SIZE = 100;
        let enqueuedCount = 0;

        const byTier = new Map<EmailQueueTier, typeof validItems>();
        for (const item of validItems) {
            const tier = resolveMailQueueForEmail({
                templateName: item.template,
                senderRole: options.senderRole,
                channelClass: getEmailChannelClass(item.template),
            });
            const list = byTier.get(tier) || [];
            list.push(item);
            byTier.set(tier, list);
        }

        for (const [tier, tierItems] of byTier.entries()) {
            const targetQueue = this.resolveTargetQueue(tier);
            for (let i = 0; i < tierItems.length; i += CHUNK_SIZE) {
                const slice = tierItems.slice(i, i + CHUNK_SIZE);
                const bulkJobs = slice.map((item) => {
                    const cleanTo = item.to.trim().toLowerCase();
                    const priority =
                        options.priority ?? TEMPLATE_DEFAULT_PRIORITY[item.template] ?? 3;

                    return {
                        name: 'send-template',
                        data: {
                            to: cleanTo,
                            template: item.template,
                            data: item.data,
                            correlationId,
                            trackingMeta: item.trackingMeta || options.trackingMeta,
                            locale: item.locale ?? options.locale ?? (item.data as any)?.locale,
                            senderRole: options.senderRole,
                            queueName: tier,
                            enqueuedAt: new Date().toISOString(),
                        },
                        opts: {
                            priority,
                            attempts: options.attempts ?? 5,
                            backoff: { type: 'exponential', delay: 5000 },
                            removeOnComplete: 200,
                            removeOnFail: 500,
                            ...(options.delayMs ? { delay: options.delayMs } : {}),
                            ...(item.jobId ? { jobId: sanitizeBullMqJobId(item.jobId) } : {}),
                        } as JobsOptions,
                    };
                });

                try {
                    await targetQueue.addBulk(bulkJobs);
                    enqueuedCount += bulkJobs.length;
                    for (const job of slice) {
                        this.telemetry?.recordEmailEnqueued(job.template, 1);
                    }
                } catch (err: any) {
                    this.logger.error(
                        `Bulk email enqueue chunk failed in ${tier} (${slice.length} items): ${err?.message || err}`,
                    );
                    this.telemetry?.recordError(
                        tier,
                        `Bulk enqueue chunk failed: ${err?.message || err}`,
                        correlationId,
                    );
                }
            }
        }

        return enqueuedCount;
    }

    /**
     * Enqueues a raw email through Redis (`send-raw`) when no template applies.
     */
    async enqueueRaw(
        to: string,
        subject: string,
        text: string,
        html?: string,
        options: EnqueueEmailOptions = {},
    ): Promise<boolean> {
        const cleanTo = (to || '').trim().toLowerCase();
        if (!cleanTo || !cleanTo.includes('@')) return false;

        const correlationId = options.correlationId || getCorrelationId();
        const queueTier = resolveMailQueueForEmail({
            templateName: 'RAW',
            senderRole: options.senderRole,
        });
        const targetQueue = this.resolveTargetQueue(queueTier);
        await targetQueue.add(
            'send-raw',
            { to: cleanTo, subject, text, html, correlationId, senderRole: options.senderRole, queueName: queueTier },
            {
                priority: options.priority ?? 3,
                attempts: options.attempts ?? 5,
                backoff: { type: 'exponential', delay: 5000 },
                removeOnComplete: 200,
                removeOnFail: 500,
                ...(options.jobId ? { jobId: sanitizeBullMqJobId(options.jobId) } : {}),
            },
        );
        this.telemetry?.recordEmailEnqueued('RAW', 1);
        return true;
    }
}
