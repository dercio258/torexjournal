import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Optional } from '@nestjs/common';
import { Job } from 'bullmq';
import { runWithCorrelation } from '../common/observability/correlation.context';
import { TelemetryService } from '../common/observability/telemetry.service';
import { EmailService } from './email.service';
import { EmailLocale, EmailTemplateName, EmailTemplatePayload } from './templates';
import { EmailSenderRole } from './email-sender-identity.util';
import { isBlockedStubBroadcast } from '../notifications/broadcast.service';

interface SendTemplateJobPayload<K extends EmailTemplateName = EmailTemplateName> {
    to: string;
    template: K;
    data: EmailTemplatePayload<K>;
    correlationId?: string;
    locale?: EmailLocale;
    senderRole?: EmailSenderRole;
    trackingMeta?: {
        broadcastId?: string;
        userId?: string;
        utmCampaign?: string;
        utmMedium?: string;
    };
}

@Processor('email-queue', { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
    private readonly logger = new Logger(EmailProcessor.name);

    constructor(
        private readonly emailService: EmailService,
        @Optional() private readonly telemetry?: TelemetryService,
    ) {
        super();
    }

    async process(job: Job<any>): Promise<any> {
        switch (job.name) {
            case 'send-template':
                return this.handleSendTemplate(job);
            case 'send-raw':
                return this.handleSendRaw(job);
            case 'login-alert':
                return this.handleLoginAlert(job);
            case 'otp-alert':
                return this.handleOtpAlert(job);
            case 'welcome':
                return this.handleWelcome(job);
            case 'mt5-connected':
                return this.handleMt5Connected(job);
            case 'mt5-disconnected':
                return this.handleMt5Disconnected(job);
            case 'trade-imported':
                return this.handleTradeImported(job);
            case 'general-notification':
                return this.handleGeneralNotification(job);
            case 'trial-welcome':
                return this.handleTrialWelcome(job);
            default:
                this.logger.warn(`Unknown email-queue job name "${job.name}" (id=${job.id})`);
                return;
        }
    }

    /**
     * Primary unified Redis queue handler for all 23 institutional email templates.
     * Re-throws transient SMTP errors so BullMQ executes exponential backoff retries.
     */
    async handleSendTemplate(job: Job<SendTemplateJobPayload>) {
        const { to, template, data, correlationId, trackingMeta, locale, senderRole } = job.data;
        if (
            template === 'GENERAL_NOTIFICATION' &&
            isBlockedStubBroadcast((data as any)?.title || (data as any)?.subject, (data as any)?.message)
        ) {
            this.logger.warn(
                `Dropped blocked stub GENERAL_NOTIFICATION email job ${job.id} for ${to}`,
            );
            return;
        }
        return runWithCorrelation({ correlationId }, async () => {
            await this.emailService.sendTemplatedEmail(to, template, data, {
                throwOnError: true,
                broadcastId: trackingMeta?.broadcastId,
                userId: trackingMeta?.userId,
                utmCampaign: trackingMeta?.utmCampaign,
                utmMedium: trackingMeta?.utmMedium,
                locale,
                senderRole,
            });
        });
    }

    async handleSendRaw(
        job: Job<{
            to: string;
            subject: string;
            text: string;
            html?: string;
            correlationId?: string;
        }>,
    ) {
        const { to, subject, text, html, correlationId } = job.data;
        return runWithCorrelation({ correlationId }, async () => {
            await this.emailService.sendEmail(to, subject, text, html, {
                throwOnError: true,
                templateName: 'RAW',
            });
        });
    }

    // --- Legacy Queue Job Handlers (Backward-compatible for in-flight Redis jobs) ---

    async handleLoginAlert(job: Job) {
        const { email, ip, device, time, name } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'LOGIN_ALERT',
            { userName: name, ip, device, time },
            { throwOnError: true },
        );
    }

    async handleOtpAlert(job: Job) {
        const { email, otp, expiresInMinutes, purpose, userName } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'OTP_CODE',
            { otp, expiresInMinutes, purpose, userName },
            { throwOnError: true },
        );
    }

    async handleWelcome(job: Job) {
        const { email, name } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'WELCOME_EMAIL',
            { userName: name },
            { throwOnError: true },
        );
    }

    async handleMt5Connected(job: Job) {
        const { email, name, mt5_id, broker, server } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'MT5_STATUS',
            { userName: name, mt5Id: mt5_id, status: 'CONNECTED', broker, server },
            { throwOnError: true },
        );
    }

    async handleMt5Disconnected(job: Job) {
        const { email, name, mt5_id, broker, server } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'MT5_STATUS',
            { userName: name, mt5Id: mt5_id, status: 'DISCONNECTED', broker, server },
            { throwOnError: true },
        );
    }

    async handleTradeImported(job: Job) {
        const { email, name, count, method, profit, currency, wins, losses } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'TRADE_IMPORTED',
            { userName: name, count, method, profit, currency, wins, losses },
            { throwOnError: true },
        );
    }

    async handleGeneralNotification(job: Job) {
        const { email, userName, title, message, subtitle, buttonUrl, buttonLabel, subject } =
            job.data;
        if (isBlockedStubBroadcast(title || subject, message)) {
            this.logger.warn(
                `Dropped blocked stub legacy general-notification job ${job.id} for ${email}`,
            );
            return;
        }
        await this.emailService.sendTemplatedEmail(
            email,
            'GENERAL_NOTIFICATION',
            { userName, title, message, subtitle, buttonUrl, buttonLabel, subject },
            { throwOnError: true },
        );
    }

    async handleTrialWelcome(job: Job) {
        const { email, userName, days, expiryDate, dashboardUrl } = job.data;
        await this.emailService.sendTemplatedEmail(
            email,
            'TRIAL_WELCOME',
            { userName, days, expiryDate, dashboardUrl },
            { throwOnError: true },
        );
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job | undefined, error: Error) {
        if (!job) {
            this.logger.error(`Email queue worker failure without job context: ${error?.message}`);
            return;
        }
        const maxAttempts = job.opts?.attempts || 1;
        const willRetry = job.attemptsMade < maxAttempts;
        const template = job.data?.template || job.name || 'UNKNOWN';
        const recipient = job.data?.to || job.data?.email || 'unknown';
        const correlationId = job.data?.correlationId;

        this.telemetry?.recordEmailFailed(
            template,
            error?.message || 'Unknown SMTP failure',
            willRetry,
            correlationId,
        );

        if (willRetry) {
            this.logger.warn(
                `Email job ${job.id} (${template} -> ${recipient}) attempt ${job.attemptsMade}/${maxAttempts} failed: ${error?.message}. Scheduled for exponential retry.`,
            );
        } else {
            this.logger.error(
                `Email job ${job.id} (${template} -> ${recipient}) exhausted all ${maxAttempts} attempts: ${error?.message}`,
            );
        }
    }
}
