import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Optional } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import { runWithCorrelation } from '../common/observability/correlation.context';
import { TelemetryService } from '../common/observability/telemetry.service';
import { isBlockedStubBroadcast } from '../notifications/broadcast.service';
import { isPermanentHardBounceError } from './email-deliverability.util';
import { EmailSenderRole } from './email-sender-identity.util';
import { EmailService } from './email.service';
import { EmailLocale, EmailTemplateName, EmailTemplatePayload } from './templates';

interface PrioritySendJobPayload<K extends EmailTemplateName = EmailTemplateName> {
    to: string;
    template: K;
    data: EmailTemplatePayload<K>;
    correlationId?: string;
    locale?: EmailLocale;
    senderRole?: EmailSenderRole;
    queueName?: string;
    trackingMeta?: {
        broadcastId?: string;
        userId?: string;
        utmCampaign?: string;
        utmMedium?: string;
    };
}

export abstract class BasePriorityMailProcessor extends WorkerHost {
    protected abstract readonly logger: Logger;
    protected abstract readonly queueLabel: string;

    constructor(
        protected readonly emailService: EmailService,
        @Optional() protected readonly telemetry?: TelemetryService,
    ) {
        super();
    }

    async process(job: Job<PrioritySendJobPayload | any>): Promise<any> {
        if (job.name === 'send-raw') {
            const { to, subject, text, html, correlationId, senderRole } = job.data;
            return runWithCorrelation({ correlationId }, async () => {
                try {
                    await this.emailService.sendEmail(to, subject, text, html, {
                        throwOnError: true,
                        templateName: 'RAW',
                        senderRole,
                        queueName: this.queueLabel,
                    });
                } catch (err: any) {
                    if (isPermanentHardBounceError(err)) {
                        throw new UnrecoverableError(err?.message || 'Permanent 550 hard bounce');
                    }
                    throw err;
                }
            });
        }

        const { to, template, data, correlationId, trackingMeta, locale, senderRole } = job.data;
        if (
            template === 'GENERAL_NOTIFICATION' &&
            isBlockedStubBroadcast(
                (data as any)?.title || (data as any)?.subject,
                (data as any)?.message,
            )
        ) {
            this.logger.warn(
                `Dropped blocked stub GENERAL_NOTIFICATION job ${job.id} in ${this.queueLabel}`,
            );
            return;
        }

        return runWithCorrelation({ correlationId }, async () => {
            try {
                await this.emailService.sendTemplatedEmail(to, template, data, {
                    throwOnError: true,
                    broadcastId: trackingMeta?.broadcastId,
                    userId: trackingMeta?.userId,
                    utmCampaign: trackingMeta?.utmCampaign,
                    utmMedium: trackingMeta?.utmMedium,
                    locale,
                    senderRole,
                    queueName: this.queueLabel,
                });
            } catch (err: any) {
                if (isPermanentHardBounceError(err)) {
                    throw new UnrecoverableError(err?.message || 'Permanent 550 hard bounce');
                }
                throw err;
            }
        });
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job | undefined, error: Error) {
        if (!job) {
            this.logger.error(`[${this.queueLabel}] Worker error without job: ${error?.message}`);
            return;
        }
        const maxAttempts = job.opts?.attempts || 1;
        const willRetry = job.attemptsMade < maxAttempts && !(error instanceof UnrecoverableError);
        const template = job.data?.template || job.name || 'UNKNOWN';
        const recipient = job.data?.to || 'unknown';
        const correlationId = job.data?.correlationId;

        this.telemetry?.recordEmailFailed(
            template,
            error?.message || 'Unknown SMTP failure',
            willRetry,
            correlationId,
        );

        if (willRetry) {
            this.logger.warn(
                `[${this.queueLabel}] Job ${job.id} (${template} -> ${recipient}) attempt ${job.attemptsMade}/${maxAttempts} failed: ${error?.message}`,
            );
        } else {
            this.logger.error(
                `[${this.queueLabel}] Job ${job.id} (${template} -> ${recipient}) permanently failed: ${error?.message}`,
            );
        }
    }
}

@Processor('mail-critical-auth', { concurrency: 10 })
export class CriticalAuthMailProcessor extends BasePriorityMailProcessor {
    protected readonly logger = new Logger(CriticalAuthMailProcessor.name);
    protected readonly queueLabel = 'mail-critical-auth';
}

@Processor('mail-transactional', { concurrency: 6 })
export class TransactionalMailProcessor extends BasePriorityMailProcessor {
    protected readonly logger = new Logger(TransactionalMailProcessor.name);
    protected readonly queueLabel = 'mail-transactional';
}

@Processor('mail-reports', { concurrency: 3 })
export class ReportsMailProcessor extends BasePriorityMailProcessor {
    protected readonly logger = new Logger(ReportsMailProcessor.name);
    protected readonly queueLabel = 'mail-reports';
}

@Processor('mail-marketing', {
    concurrency: 2,
    limiter: { max: 20, duration: 60_000 },
})
export class MarketingMailProcessor extends BasePriorityMailProcessor {
    protected readonly logger = new Logger(MarketingMailProcessor.name);
    protected readonly queueLabel = 'mail-marketing';
}
