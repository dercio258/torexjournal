import {
    BadRequestException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
    OnModuleDestroy,
    Optional,
} from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    buildListUnsubscribeHeaders,
    isPermanentHardBounceError,
} from '../email/email-deliverability.util';
import { EmailSuppressionService } from '../email/email-suppression.service';
import { EmailUnsubscribeService } from '../email/email-unsubscribe.service';
import { htmlToPlainText } from '../email/templates';
import { MailAccountEntity } from './entities/mail-account.entity';
import { MailAccountsService } from './mail-accounts.service';

export interface AccountSmtpSendInput {
    account: MailAccountEntity;
    to: string[];
    cc?: string[];
    bcc?: string[];
    subject: string;
    text?: string;
    html?: string;
    replyTo?: string;
    inReplyTo?: string | null;
    references?: string[];
    attachments?: nodemailer.SendMailOptions['attachments'];
    headers?: Record<string, string>;
}

@Injectable()
export class MailSmtpService implements OnModuleDestroy {
    private readonly logger = new Logger(MailSmtpService.name);
    private readonly transporters = new Map<
        string,
        { signature: string; transporter: nodemailer.Transporter }
    >();

    constructor(
        private readonly mailAccountsService: MailAccountsService,
        @Optional() private readonly redisSecurity?: RedisSecurityService,
        @Optional() private readonly suppressionService?: EmailSuppressionService,
        @Optional() private readonly unsubscribeService?: EmailUnsubscribeService,
    ) {}

    onModuleDestroy(): void {
        for (const entry of this.transporters.values()) {
            try {
                entry.transporter.close?.();
            } catch {
                // ignore
            }
        }
        this.transporters.clear();
    }

    invalidateAccountTransporter(accountId: string): void {
        const entry = this.transporters.get(accountId);
        if (entry) {
            try {
                entry.transporter.close?.();
            } catch {
                // ignore
            }
            this.transporters.delete(accountId);
        }
    }

    private getTransporter(account: MailAccountEntity): {
        transporter: nodemailer.Transporter;
        hasAuth: boolean;
    } {
        const creds = this.mailAccountsService.resolveSmtpCredentials(account);
        const signature = `${creds.host}:${creds.port}:${creds.secure}:${creds.user}:${creds.pass ? 'set' : 'none'}`;
        const cached = this.transporters.get(account.id);
        if (cached && cached.signature === signature) {
            return { transporter: cached.transporter, hasAuth: Boolean(creds.user && creds.pass) };
        }
        if (cached) {
            try {
                cached.transporter.close?.();
            } catch {
                // ignore
            }
        }

        const transporter = nodemailer.createTransport({
            pool: true,
            maxConnections: 3,
            maxMessages: 100,
            host: creds.host,
            port: creds.port,
            secure: creds.secure,
            requireTLS: !creds.secure && creds.port === 587,
            connectionTimeout: 12_000,
            greetingTimeout: 12_000,
            socketTimeout: 25_000,
            auth: creds.user && creds.pass ? { user: creds.user, pass: creds.pass } : undefined,
            tls: {
                rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false',
            },
        });

        this.transporters.set(account.id, { signature, transporter });
        return { transporter, hasAuth: Boolean(creds.user && creds.pass) };
    }

    private async enforcePerSenderRateLimit(account: MailAccountEntity): Promise<void> {
        if (!this.redisSecurity) return;
        const limit = Math.max(1, Number(account.rateLimitPerMinute || 30));
        const bucket = Math.floor(Date.now() / 60_000);
        const key = `mail:ratelimit:${account.address}:${bucket}`;
        const { count } = await this.redisSecurity
            .incrementWithWindow(key, 65_000)
            .catch(() => ({ count: 0, ttlMs: 0 }));
        if (count > limit) {
            throw new HttpException(
                `Limite de envio atingido para ${account.address} (${limit}/min). Tente novamente em instantes.`,
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }
    }

    async testConnection(account: MailAccountEntity): Promise<{ ok: boolean; detail: string }> {
        const creds = this.mailAccountsService.resolveSmtpCredentials(account);
        if (!creds.pass) {
            return {
                ok: false,
                detail: `Credenciais SMTP não configuradas para ${account.address}.`,
            };
        }
        try {
            const { transporter } = this.getTransporter(account);
            await transporter.verify();
            return {
                ok: true,
                detail: `SMTP autenticado com sucesso em ${creds.host}:${creds.port} (${creds.secure ? 'SSL/TLS' : 'STARTTLS'}).`,
            };
        } catch (err: any) {
            this.invalidateAccountTransporter(account.id);
            return {
                ok: false,
                detail: err?.message || 'Falha ao conectar ao servidor SMTP.',
            };
        }
    }

    async sendFromAccount(input: AccountSmtpSendInput): Promise<{
        messageId: string;
        accepted: string[];
        rejected: string[];
    }> {
        const { account } = input;
        if (!account.canSendSmtp || !account.isActive) {
            throw new BadRequestException(`A caixa ${account.address} não permite envio SMTP.`);
        }

        await this.enforcePerSenderRateLimit(account);

        const { transporter, hasAuth } = this.getTransporter(account);
        if (!hasAuth) {
            throw new BadRequestException(
                `Credenciais SMTP não configuradas para ${account.address}. Configure a senha na aba de Definições de Caixas ou no .env.`,
            );
        }

        const to = input.to || [];
        const cc = input.cc || [];
        const bcc = input.bcc || [];
        if (to.length === 0) {
            throw new BadRequestException('Informe pelo menos um destinatário em "Para".');
        }

        const html = input.html || undefined;
        const text =
            input.text && input.text.trim().length > 0
                ? input.text
                : html
                  ? htmlToPlainText(html)
                  : '';

        const headers: Record<string, string> = { ...(input.headers || {}) };

        if (account.category === 'MARKETING' && this.unsubscribeService && to.length === 1) {
            const urls = this.unsubscribeService.buildUrlsForRecipient({
                email: to[0],
                category: 'marketing',
                locale: 'pt',
            });
            Object.assign(
                headers,
                buildListUnsubscribeHeaders(urls.oneClickApiUrl, 'unsubscribe@torexjournal.com'),
            );
        }

        const returnPath = (account.returnPath || account.address).trim().toLowerCase();
        const allEnvelopeRecipients = Array.from(new Set([...to, ...cc, ...bcc]));

        try {
            const info = await transporter.sendMail({
                from: `"${account.displayName}" <${account.address}>`,
                replyTo: input.replyTo || account.address,
                to,
                ...(cc.length > 0 ? { cc } : {}),
                ...(bcc.length > 0 ? { bcc } : {}),
                subject: input.subject,
                text,
                ...(html ? { html } : {}),
                ...(input.inReplyTo ? { inReplyTo: input.inReplyTo } : {}),
                ...(input.references && input.references.length > 0
                    ? { references: input.references.join(' ') }
                    : {}),
                ...(Object.keys(headers).length > 0 ? { headers } : {}),
                ...(input.attachments && input.attachments.length > 0
                    ? { attachments: input.attachments }
                    : {}),
                envelope: {
                    from: returnPath,
                    to: allEnvelopeRecipients,
                },
            });

            this.logger.log(
                `SMTP sent from=${account.address} to=${to.join(',')} cc=${cc.length} bcc=${bcc.length} msgId=${info.messageId}`,
            );

            return {
                messageId: info.messageId || `<${Date.now()}@${account.dkimDomain || 'torexjournal.com'}>`,
                accepted: Array.isArray(info.accepted) ? info.accepted.map(String) : [],
                rejected: Array.isArray(info.rejected) ? info.rejected.map(String) : [],
            };
        } catch (err: any) {
            const smtpCode = Number(err?.responseCode ?? err?.statusCode) || null;
            if (isPermanentHardBounceError(err) && this.suppressionService) {
                for (const addr of to) {
                    await this.suppressionService
                        .recordSuppression({
                            email: addr,
                            reason: 'HARD_BOUNCE',
                            scope: 'ALL',
                            source: 'SMTP_550',
                            smtpCode: smtpCode || 550,
                            diagnosticMessage: err?.message || String(err),
                        })
                        .catch(() => {});
                }
            }
            if (
                err?.code === 'ECONNECTION' ||
                err?.code === 'ETIMEDOUT' ||
                err?.code === 'ESOCKET' ||
                err?.code === 'ECONNRESET'
            ) {
                this.invalidateAccountTransporter(account.id);
            }
            throw err;
        }
    }
}
