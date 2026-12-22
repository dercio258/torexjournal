import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as nodemailer from 'nodemailer';
import * as QRCode from 'qrcode';
import { Repository } from 'typeorm';
import { TelemetryService } from '../common/observability/telemetry.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { getEmailUnsubscribeSecret } from '../common/security/security.config';
import { UserEntity } from '../users/user.entity';
import {
    buildListUnsubscribeHeaders,
    EmailChannelClass,
    getEmailChannelClass,
    getUnsubscribeCategoryForTemplate,
    isPermanentHardBounceError,
    isUserSuppressedForChannel,
    signUnsubscribeToken,
} from './email-deliverability.util';
import { EmailUnsubscribeService } from './email-unsubscribe.service';
import { EmailSuppressionService } from './email-suppression.service';
import { MailLogEntity } from '../mail-center/entities/mail-log.entity';
import {
    isSensitiveAuthEmail,
    maskSensitiveEmailMetadata,
} from '../mail-center/mail-center.util';
import { getCorrelationId } from '../common/observability/correlation.context';
import {
    EmailSenderRole,
    resolveMailQueueForEmail,
    resolveSenderIdentity,
    resolveSupportContactEmail,
} from './email-sender-identity.util';
import {
    BASE_LAYOUT,
    EmailLocale,
    EmailTemplateName,
    EmailTemplatePayload,
    htmlToPlainText,
    normalizeEmailLocale,
    renderCleanParagraphs,
    renderEmailTemplate,
    renderHeading,
    resolveFrontendUrl,
} from './email-templates';

const NO_TRACK_SECURITY_TEMPLATES = new Set([
    'OTP_CODE',
    'PASSWORD_RECOVERY',
    'ACCOUNT_LOCKED',
    'LOGIN_ALERT',
]);

@Injectable()
export class EmailService implements OnModuleDestroy {
    private transporter: nodemailer.Transporter;
    private marketingTransporter?: nodemailer.Transporter;
    private readonly logger = new Logger(EmailService.name);
    private lastResetAt = 0;

    constructor(
        private readonly configService: ConfigService,
        @Optional() private readonly telemetry?: TelemetryService,
        @Optional() private readonly analyticsService?: AnalyticsService,
        @Optional()
        @InjectRepository(UserEntity)
        private readonly userRepo?: Repository<UserEntity>,
        @Optional() private readonly unsubscribeService?: EmailUnsubscribeService,
        @Optional()
        @InjectRepository(MailLogEntity)
        private readonly mailLogRepo?: Repository<MailLogEntity>,
        @Optional() private readonly suppressionService?: EmailSuppressionService,
    ) {
        this.transporter = this.createTransporter('primary');
        if (this.hasMarketingTransportConfig()) {
            this.marketingTransporter = this.createTransporter('marketing');
        }
    }

    onModuleDestroy() {
        try {
            this.transporter?.close?.();
        } catch {
            // Ignore close errors on shutdown
        }
        try {
            this.marketingTransporter?.close?.();
        } catch {
            // Ignore close errors on shutdown
        }
    }

    private parseBoolean(value: unknown, fallback: boolean): boolean {
        if (value === undefined || value === null || value === '') return fallback;
        if (typeof value === 'boolean') return value;
        const normalized = String(value).trim().toLowerCase();
        if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
        if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
        return fallback;
    }

    private hasMarketingTransportConfig(): boolean {
        const host = this.configService.get<string>('MAIL_MARKETING_HOST');
        const user = this.configService.get<string>('MAIL_MARKETING_USER');
        return Boolean((host && host.trim()) || (user && user.trim()));
    }

    private createTransporter(kind: 'primary' | 'marketing' = 'primary'): nodemailer.Transporter {
        const primaryHost =
            this.configService.get<string>('MAIL_HOST') ||
            this.configService.get<string>('SMTP_HOST') ||
            'mail.ratixpay.co.mz';
        const rawPrimaryPort =
            this.configService.get<string | number>('MAIL_PORT') ||
            this.configService.get<string | number>('SMTP_PORT') ||
            587;
        const primaryPort = Number(rawPrimaryPort) || 587;
        const primaryUser =
            this.configService.get<string>('MAIL_USER') ||
            this.configService.get<string>('Email_notification');
        const primaryPass =
            this.configService.get<string>('MAIL_PASS') ||
            this.configService.get<string>('Email_notification_pass');

        const host =
            kind === 'marketing'
                ? this.configService.get<string>('MAIL_MARKETING_HOST') || primaryHost
                : primaryHost;
        const rawPort =
            kind === 'marketing'
                ? this.configService.get<string | number>('MAIL_MARKETING_PORT') || rawPrimaryPort
                : rawPrimaryPort;
        const port = Number(rawPort) || primaryPort;
        const secure =
            kind === 'marketing'
                ? this.parseBoolean(
                      this.configService.get('MAIL_MARKETING_SECURE') ??
                          this.configService.get('SMTP_SECURE') ??
                          this.configService.get('MAIL_SECURE'),
                      port === 465,
                  )
                : this.parseBoolean(
                      this.configService.get('SMTP_SECURE') ?? this.configService.get('MAIL_SECURE'),
                      port === 465,
                  );
        const user =
            kind === 'marketing'
                ? this.configService.get<string>('MAIL_MARKETING_USER') || primaryUser
                : primaryUser;
        const pass =
            kind === 'marketing'
                ? this.configService.get<string>('MAIL_MARKETING_PASS') || primaryPass
                : primaryPass;

        return nodemailer.createTransport({
            pool: true,
            maxConnections: 5,
            maxMessages: 100,
            host,
            port,
            secure,
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 20000,
            auth: user && pass ? { user, pass } : undefined,
            tls: {
                rejectUnauthorized: this.parseBoolean(
                    this.configService.get('SMTP_TLS_REJECT_UNAUTHORIZED'),
                    true,
                ),
            },
        });
    }

    private resetTransporter(kind: 'primary' | 'marketing' = 'primary'): void {
        const now = Date.now();
        if (now - this.lastResetAt < 15_000) {
            return;
        }
        this.lastResetAt = now;
        const previous = kind === 'marketing' ? this.marketingTransporter : this.transporter;
        if (kind === 'marketing') {
            this.marketingTransporter = this.createTransporter('marketing');
        } else {
            this.transporter = this.createTransporter('primary');
        }
        if (previous) {
            // Delay closing previous pooled socket so concurrent workers in-flight can finish safely
            const timer = setTimeout(() => {
                try {
                    previous.close?.();
                } catch {
                    // Ignore close failure
                }
            }, 10_000);
            timer.unref?.();
        }
    }

    private async writeMailLog(params: {
        senderAddress: string;
        recipientEmail: string;
        templateName: string;
        subject: string;
        queueName: string;
        status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'SUPPRESSED' | 'BOUNCED' | 'FAILED';
        messageIdHeader?: string | null;
        smtpCode?: number | null;
        errorMessage?: string | null;
        channelClass?: EmailChannelClass;
        metadata?: Record<string, any> | null;
    }): Promise<void> {
        if (!this.mailLogRepo) return;
        try {
            const category = isSensitiveAuthEmail({
                templateName: params.templateName,
                senderAddress: params.senderAddress,
            })
                ? 'AUTH_SECURITY'
                : params.channelClass === 'marketing' || params.senderAddress.includes('@news.')
                  ? 'MARKETING'
                  : 'TRANSACTIONAL_SYSTEM';

            const masked = maskSensitiveEmailMetadata({
                templateName: params.templateName,
                senderAddress: params.senderAddress,
                category,
                subject: params.subject,
                metadata: params.metadata,
            });

            const entry = this.mailLogRepo.create({
                accountId: null,
                senderAddress: params.senderAddress,
                recipientEmail: String(params.recipientEmail || '').trim().toLowerCase(),
                category,
                queueName: params.queueName,
                templateName: params.templateName,
                subject: masked.subject,
                messageIdHeader: params.messageIdHeader || null,
                status: params.status,
                smtpCode: params.smtpCode ?? null,
                errorMessage: params.errorMessage
                    ? String(params.errorMessage).slice(0, 1000)
                    : null,
                isSensitiveMasked: masked.isSensitiveMasked,
                correlationId: getCorrelationId() || null,
                metadata: masked.metadata,
            });
            await this.mailLogRepo.save(entry);
        } catch (err: any) {
            this.logger.debug(`Skipped MailLog write: ${err?.message || err}`);
        }
    }

    async sendEmail(
        to: string,
        subject: string,
        text: string,
        html?: string,
        options: {
            throwOnError?: boolean;
            templateName?: string;
            broadcastId?: string;
            userId?: string;
            utmCampaign?: string;
            utmMedium?: string;
            attachments?: nodemailer.SendMailOptions['attachments'];
            headers?: Record<string, string>;
            channelClass?: EmailChannelClass;
            locale?: EmailLocale;
            senderRole?: EmailSenderRole;
            queueName?: string;
            bypassSuppression?: boolean;
        } = {},
    ): Promise<boolean> {
        const startedAt = Date.now();
        const templateLabel = options.templateName || 'RAW';
        const sender = resolveSenderIdentity({
            role: options.senderRole,
            templateName: templateLabel,
            utmCampaign: options.utmCampaign,
            utmMedium: options.utmMedium,
            userId: options.userId,
            locale: options.locale,
            configGet: (k) => this.configService.get<string>(k),
        });
        const resolvedQueueName =
            options.queueName ||
            resolveMailQueueForEmail({
                templateName: templateLabel,
                senderRole: sender.role,
                channelClass: options.channelClass,
            });
        const isMarketingChannel =
            options.channelClass === 'marketing' || options.channelClass === 'digest';

        if (!options.bypassSuppression && this.suppressionService) {
            const supCheck = await this.suppressionService.isSuppressed(
                to,
                options.channelClass || 'transactional',
                {
                    allowAuthHardBounceAttempt: NO_TRACK_SECURITY_TEMPLATES.has(
                        String(templateLabel).toUpperCase(),
                    ),
                },
            );
            if (supCheck.suppressed) {
                this.logger.log(
                    `Suppressed ${templateLabel} to ${to} via EmailSuppression (${supCheck.reason}/${supCheck.scope})`,
                );
                await this.writeMailLog({
                    senderAddress: sender.address,
                    recipientEmail: to,
                    templateName: templateLabel,
                    subject,
                    queueName: resolvedQueueName,
                    status: 'SUPPRESSED',
                    channelClass: options.channelClass,
                    metadata: { reason: supCheck.reason, scope: supCheck.scope },
                });
                return true;
            }
        }
        const useMarketingTransport = Boolean(
            (sender.useMarketingTransport || (isMarketingChannel && !sender.isPersonal)) &&
                this.marketingTransporter,
        );

        const primaryUser =
            this.configService.get<string>('MAIL_USER') ||
            this.configService.get<string>('Email_notification');
        const primaryPass =
            this.configService.get<string>('MAIL_PASS') ||
            this.configService.get<string>('Email_notification_pass');
        const user = useMarketingTransport
            ? this.configService.get<string>('MAIL_MARKETING_USER') || primaryUser
            : primaryUser;
        const pass = useMarketingTransport
            ? this.configService.get<string>('MAIL_MARKETING_PASS') || primaryPass
            : primaryPass;

        const baseHtml = html || this.wrapProfessionalTemplate(subject, text, options.locale);
        const resolvedText = text && text.trim().length > 0 ? text : htmlToPlainText(baseHtml);

        const skipTracking = NO_TRACK_SECURITY_TEMPLATES.has(String(templateLabel).toUpperCase());
        const decorated =
            this.analyticsService && !skipTracking
                ? await this.analyticsService.createEmailTrackingTokenAndDecorateHtml({
                      to,
                      template: templateLabel,
                      subject,
                      html: baseHtml,
                      userId: options.userId || null,
                      broadcastId: options.broadcastId || null,
                      utmCampaign: options.utmCampaign || null,
                      utmMedium: options.utmMedium || null,
                  })
                : { html: baseHtml, token: null };
        const resolvedHtml = decorated.html;

        if (!user || !pass) {
            this.logger.warn(
                `SMTP mock dispatch -> to=${to} template=${templateLabel} subject="${subject}"`,
            );
            this.telemetry?.recordEmailSent(templateLabel, Date.now() - startedAt, true);
            return true;
        }

        const activeTransporter =
            useMarketingTransport && this.marketingTransporter
                ? this.marketingTransporter
                : this.transporter;

        try {
            const info = await activeTransporter.sendMail({
                from: sender.from,
                ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
                to,
                subject,
                text: resolvedText,
                html: resolvedHtml,
                ...(sender.address && sender.address.includes('@')
                    ? { envelope: { from: sender.address, to } }
                    : {}),
                ...(options.headers && Object.keys(options.headers).length > 0
                    ? { headers: options.headers }
                    : {}),
                ...(options.attachments?.length ? { attachments: options.attachments } : {}),
            });

            const durationMs = Date.now() - startedAt;
            this.telemetry?.recordEmailSent(templateLabel, durationMs, false);
            this.logger.log(
                `Delivered email template=${templateLabel} from=${sender.address} to=${to} msgId=${info.messageId} (${durationMs}ms)`,
            );
            await this.writeMailLog({
                senderAddress: sender.address,
                recipientEmail: to,
                templateName: templateLabel,
                subject,
                queueName: resolvedQueueName,
                status: 'SENT',
                messageIdHeader: info.messageId || null,
                channelClass: options.channelClass,
                metadata: { durationMs, broadcastId: options.broadcastId || null },
            });
            return true;
        } catch (error: any) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorCode = error?.code;
            const smtpCode = Number(error?.responseCode ?? error?.statusCode) || null;
            const isHardBounce = isPermanentHardBounceError(error);

            if (isHardBounce) {
                await this.unsubscribeService
                    ?.markHardBounce(to, options.userId)
                    .catch(() => undefined);
                await this.suppressionService
                    ?.recordSuppression({
                        email: to,
                        reason: 'HARD_BOUNCE',
                        scope: 'ALL',
                        source: 'SMTP_550',
                        smtpCode: smtpCode || 550,
                        diagnosticMessage: errorMessage,
                    })
                    .catch(() => undefined);
            }

            await this.writeMailLog({
                senderAddress: sender.address,
                recipientEmail: to,
                templateName: templateLabel,
                subject,
                queueName: resolvedQueueName,
                status: isHardBounce ? 'BOUNCED' : 'FAILED',
                smtpCode,
                errorMessage,
                channelClass: options.channelClass,
            });

            // Reset pooled transporter on dropped socket so Bull's next retry gets a fresh connection
            if (
                errorCode === 'ECONNECTION' ||
                errorCode === 'ETIMEDOUT' ||
                errorCode === 'ESOCKET' ||
                errorCode === 'ECONNRESET'
            ) {
                this.resetTransporter(useMarketingTransport ? 'marketing' : 'primary');
            }

            this.logger.error(
                `SMTP error sending ${templateLabel} to ${to} [code=${errorCode || 'UNKNOWN'}]: ${errorMessage}`,
            );

            if (options.throwOnError) {
                throw error;
            }
            return false;
        }
    }

    private async findRecipientContext(
        to: string,
        userId?: string,
    ): Promise<Pick<UserEntity, 'id' | 'preferredLocale' | 'notificationPreferences'> | null> {
        if (!this.userRepo) return null;
        try {
            if (userId) {
                const byId = await this.userRepo.findOne({
                    where: { id: userId },
                    select: ['id', 'preferredLocale', 'notificationPreferences'],
                });
                if (byId) return byId;
            }
            const cleanEmail = String(to || '').trim().toLowerCase();
            if (!cleanEmail) return null;
            return await this.userRepo
                .createQueryBuilder('u')
                .select(['u.id', 'u.preferredLocale', 'u.notificationPreferences'])
                .where('LOWER(u.email) = :email', { email: cleanEmail })
                .getOne();
        } catch {
            return null;
        }
    }

    private buildFallbackUnsubscribeContext(params: {
        to: string;
        userId?: string | null;
        category: 'marketing' | 'digests' | 'all';
        locale: EmailLocale;
    }): { oneClickApiUrl: string; browserManageUrl: string } {
        if (this.unsubscribeService) {
            return this.unsubscribeService.buildUrlsForRecipient({
                email: params.to,
                userId: params.userId,
                category: params.category,
                locale: params.locale,
            });
        }
        const secret = getEmailUnsubscribeSecret(this.configService);
        const token = signUnsubscribeToken(
            {
                email: params.to,
                userId: params.userId,
                category: params.category,
                locale: params.locale,
            },
            secret,
        );
        const encoded = encodeURIComponent(token);
        const apiBase = (
            this.configService.get<string>('BASE_URL') ||
            process.env.BASE_URL ||
            this.configService.get<string>('FRONTEND_URL') ||
            process.env.FRONTEND_URL ||
            'https://torexjournal.com'
        )
            .trim()
            .replace(/\/+$/, '')
            .replace(/\/api$/i, '');
        const frontendBase = resolveFrontendUrl(
            this.configService.get<string>('FRONTEND_URL'),
        );
        const prefix = params.locale === 'en' ? '/en' : '';
        return {
            oneClickApiUrl: `${apiBase}/api/email/unsubscribe?token=${encoded}`,
            browserManageUrl: `${frontendBase}${prefix}/unsubscribe?token=${encoded}`,
        };
    }

    async sendTemplatedEmail<K extends EmailTemplateName>(
        to: string,
        template: K,
        data: EmailTemplatePayload<K>,
        options: {
            throwOnError?: boolean;
            broadcastId?: string;
            userId?: string;
            utmCampaign?: string;
            utmMedium?: string;
            locale?: EmailLocale;
            senderRole?: EmailSenderRole;
            queueName?: string;
        } = {},
    ): Promise<boolean> {
        const channelClass = getEmailChannelClass(template);
        const explicitLocale = options.locale ?? (data as any)?.locale;
        const needsRecipientLookup =
            Boolean(this.userRepo) &&
            (!explicitLocale || channelClass !== 'transactional');

        const recipientUser = needsRecipientLookup
            ? await this.findRecipientContext(to, options.userId)
            : null;
        const resolvedUserId = options.userId || recipientUser?.id || undefined;

        const locale: EmailLocale = explicitLocale
            ? normalizeEmailLocale(explicitLocale)
            : template === 'ADMIN_PAYMENT_RECEIVED'
              ? 'pt'
              : normalizeEmailLocale(recipientUser?.preferredLocale);

        let headers: Record<string, string> | undefined;
        let unsubscribeUrl: string | undefined = (data as any)?.unsubscribeUrl;

        if (channelClass !== 'transactional') {
            if (isUserSuppressedForChannel(recipientUser?.notificationPreferences, channelClass)) {
                this.logger.log(
                    `Suppressed ${template} (${channelClass}) to ${to} due to user notification preferences.`,
                );
                return true;
            }
            if (this.unsubscribeService) {
                const [hardBounced, redisOptedOut] = await Promise.all([
                    this.unsubscribeService.isHardBounced(to),
                    this.unsubscribeService.isEmailOptedOutInRedis(to, channelClass),
                ]);
                if (hardBounced || redisOptedOut) {
                    this.logger.log(
                        `Suppressed ${template} (${channelClass}) to ${to} (hardBounced=${hardBounced}, redisOptedOut=${redisOptedOut}).`,
                    );
                    return true;
                }
            }

            const unsubCategory = getUnsubscribeCategoryForTemplate(template);
            if (unsubCategory) {
                const urls = this.buildFallbackUnsubscribeContext({
                    to,
                    userId: resolvedUserId || null,
                    category: unsubCategory,
                    locale,
                });
                unsubscribeUrl = unsubscribeUrl || urls.browserManageUrl;
                const mailtoUnsub = this.configService.get<string>('MAIL_UNSUBSCRIBE_EMAIL');
                headers = buildListUnsubscribeHeaders(urls.oneClickApiUrl, mailtoUnsub);
            }
        }

        const supportEmail = resolveSupportContactEmail((k) => this.configService.get<string>(k));
        const rendered = renderEmailTemplate(template, data, {
            locale,
            unsubscribeUrl,
            supportEmail,
        });
        const finalSubject = (data as any)?.subject || rendered.subject;

        const attachments: nodemailer.SendMailOptions['attachments'] = [];
        if (rendered.inlineQr?.data && rendered.inlineQr?.cid) {
            try {
                const qrBuffer = await QRCode.toBuffer(rendered.inlineQr.data, {
                    type: 'png',
                    width: 260,
                    margin: 2,
                    errorCorrectionLevel: 'M',
                    color: {
                        dark: '#0F172A',
                        light: '#FFFFFF',
                    },
                });
                attachments.push({
                    filename: rendered.inlineQr.filename || 'qrcode.png',
                    content: qrBuffer,
                    cid: rendered.inlineQr.cid,
                    contentType: 'image/png',
                    contentDisposition: 'inline',
                });
            } catch (err: any) {
                this.logger.warn(
                    `Failed generating inline QR attachment for ${template}: ${err?.message || err}`,
                );
            }
        }

        return this.sendEmail(to, finalSubject, rendered.text, rendered.html, {
            throwOnError: options.throwOnError,
            templateName: template,
            broadcastId: options.broadcastId,
            userId: resolvedUserId,
            utmCampaign: options.utmCampaign,
            utmMedium: options.utmMedium,
            attachments: attachments.length > 0 ? attachments : undefined,
            headers,
            channelClass,
            locale,
            senderRole: options.senderRole,
            queueName: options.queueName,
        });
    }

    private wrapProfessionalTemplate(
        title: string,
        content: string,
        locale?: EmailLocale,
    ): string {
        const innerContent = `
            ${renderHeading(title)}
            ${renderCleanParagraphs(content || '')}
        `;
        return BASE_LAYOUT(innerContent, locale ? '' : '');
    }
}
