import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { AdminInboundEmailEntity } from './entities/admin-inbound-email.entity';
import { EmailTrackingLogEntity } from '../analytics/entities/email-tracking-log.entity';
import { BroadcastNotificationEntity } from '../notifications/broadcast-notification.entity';
import { EmailService } from '../email/email.service';
import { BroadcastingService } from '../notifications/broadcast.service';
import { timingSafeEqualStr } from '../common/security/security.config';

function escapeHtmlBasic(str: string): string {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function parseEmailAddress(raw: string): { name: string; email: string } {
    const str = String(raw || '').trim();
    const match = str.match(/^(.*?)\s*<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>$/);
    if (match) {
        return {
            name: match[1].replace(/^["']|["']$/g, '').trim() || match[2].split('@')[0],
            email: match[2].trim().toLowerCase(),
        };
    }
    const plain = str.toLowerCase();
    return {
        name: plain.includes('@') ? plain.split('@')[0] : 'Remetente',
        email: plain,
    };
}

@Injectable()
export class AdminMailService implements OnModuleInit {
    private readonly logger = new Logger(AdminMailService.name);

    constructor(
        @InjectRepository(AdminInboundEmailEntity)
        private readonly inboundRepo: Repository<AdminInboundEmailEntity>,
        @InjectRepository(EmailTrackingLogEntity)
        private readonly trackingRepo: Repository<EmailTrackingLogEntity>,
        @InjectRepository(BroadcastNotificationEntity)
        private readonly broadcastRepo: Repository<BroadcastNotificationEntity>,
        private readonly emailService: EmailService,
        @Optional() private readonly broadcastingService?: BroadcastingService,
        @Optional() private readonly configService?: ConfigService,
        @Optional() private readonly eventEmitter?: EventEmitter2,
    ) {}

    async onModuleInit() {
        if (typeof (this.inboundRepo as any)?.query !== 'function') return;
        try {
            await this.inboundRepo.query(`
                CREATE TABLE IF NOT EXISTS "admin_inbound_emails" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "from_name" character varying(160) NOT NULL DEFAULT 'Visitante',
                    "from_email" character varying(320) NOT NULL,
                    "to_email" character varying(320) NOT NULL DEFAULT 'info@torexjournal.com',
                    "subject" character varying(320) NOT NULL,
                    "body_text" text NOT NULL,
                    "body_html" text,
                    "topic" character varying(120),
                    "source" character varying(32) NOT NULL DEFAULT 'CONTACT_FORM',
                    "folder" character varying(24) NOT NULL DEFAULT 'INBOX',
                    "is_read" boolean NOT NULL DEFAULT false,
                    "is_starred" boolean NOT NULL DEFAULT false,
                    "replied_at" TIMESTAMPTZ,
                    "replied_by" character varying(180),
                    "reply_count" integer NOT NULL DEFAULT 0,
                    "metadata" jsonb,
                    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_admin_inbound_emails" PRIMARY KEY ("id")
                )
            `);
            await this.inboundRepo.query(
                `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_folder_created" ON "admin_inbound_emails" ("folder", "created_at" DESC)`,
            );
            await this.inboundRepo.query(
                `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_is_read" ON "admin_inbound_emails" ("is_read")`,
            );
            await this.inboundRepo.query(
                `CREATE INDEX IF NOT EXISTS "IDX_admin_inbound_from_email" ON "admin_inbound_emails" ("from_email")`,
            );
        } catch (err: any) {
            this.logger.warn(
                `Idempotent schema setup warning for admin_inbound_emails: ${err?.message || err}`,
            );
        }
    }

    async receivePublicContact(input: {
        name?: string;
        email?: string;
        topic?: string;
        message?: string;
        locale?: string;
        ip?: string;
    }) {
        const name = String(input?.name || '').trim().slice(0, 160);
        const email = String(input?.email || '').trim().toLowerCase().slice(0, 320);
        const topic = String(input?.topic || 'Suporte Geral').trim().slice(0, 120);
        const message = String(input?.message || '').trim();

        if (!name || name.length < 2) {
            throw new BadRequestException('Informe um nome válido.');
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new BadRequestException('Informe um e-mail válido.');
        }
        if (!message || message.length < 10) {
            throw new BadRequestException('A mensagem deve conter pelo menos 10 caracteres.');
        }

        const entity = this.inboundRepo.create({
            fromName: name,
            fromEmail: email,
            toEmail: 'info@torexjournal.com',
            subject: `[Contacto] ${topic} — ${name}`.slice(0, 320),
            bodyText: message.slice(0, 15000),
            bodyHtml: null,
            topic,
            source: 'CONTACT_FORM',
            folder: 'INBOX',
            isRead: false,
            isStarred: false,
            replyCount: 0,
            metadata: {
                locale: input?.locale === 'en' ? 'en' : 'pt',
                ip: input?.ip || null,
            },
        });

        const saved = await this.inboundRepo.save(entity);
        this.eventEmitter?.emit('mail.external.inbound', {
            toEmail: saved.toEmail,
            fromName: saved.fromName,
            fromEmail: saved.fromEmail,
            subject: saved.subject,
            bodyText: saved.bodyText,
            bodyHtml: null,
            source: 'CONTACT_FORM',
        });
        return {
            ok: true,
            id: saved.id,
            receivedAt: saved.createdAt,
        };
    }

    async receiveInboundWebhook(
        payload: Record<string, any>,
        providedSecret?: string,
    ) {
        const configuredSecret = (
            this.configService?.get<string>('INBOUND_EMAIL_WEBHOOK_SECRET') || ''
        ).trim();
        if (configuredSecret) {
            if (!providedSecret || !timingSafeEqualStr(providedSecret, configuredSecret)) {
                throw new ForbiddenException('Invalid inbound email webhook secret.');
            }
        }

        const rawFrom = String(
            payload?.from || payload?.sender || payload?.envelope?.from || '',
        ).trim();
        const parsedFrom = parseEmailAddress(rawFrom);
        const fromEmail = String(payload?.fromEmail || parsedFrom.email || '').trim().toLowerCase();
        const fromName = String(payload?.fromName || parsedFrom.name || 'Remetente').slice(0, 160);

        if (!fromEmail || !fromEmail.includes('@')) {
            throw new BadRequestException('Missing valid sender email.');
        }

        const toEmail = String(
            payload?.to || payload?.recipient || 'info@torexjournal.com',
        )
            .trim()
            .slice(0, 320);
        const subject = String(payload?.subject || '(Sem assunto)').trim().slice(0, 320);
        const bodyText = String(
            payload?.text || payload?.bodyText || payload?.plain || '(Mensagem vazia)',
        ).slice(0, 30000);
        const bodyHtml = payload?.html || payload?.bodyHtml ? String(payload.html || payload.bodyHtml) : null;

        const entity = this.inboundRepo.create({
            fromName,
            fromEmail,
            toEmail,
            subject,
            bodyText,
            bodyHtml,
            topic: payload?.topic ? String(payload.topic).slice(0, 120) : 'Email Recebido',
            source: 'INBOUND_WEBHOOK',
            folder: 'INBOX',
            isRead: false,
            isStarred: false,
            replyCount: 0,
            metadata: {
                messageId: payload?.messageId || payload?.['Message-Id'] || null,
                inReplyTo: payload?.inReplyTo || payload?.['In-Reply-To'] || null,
            },
        });

        const saved = await this.inboundRepo.save(entity);
        this.eventEmitter?.emit('mail.external.inbound', {
            toEmail: saved.toEmail,
            fromName: saved.fromName,
            fromEmail: saved.fromEmail,
            subject: saved.subject,
            bodyText: saved.bodyText,
            bodyHtml: saved.bodyHtml,
            messageId: saved.metadata?.messageId || null,
            inReplyTo: saved.metadata?.inReplyTo || null,
            source: 'INBOUND_WEBHOOK',
        });
        return { ok: true, id: saved.id };
    }

    async getOverview(days = 14) {
        const safeDays = Math.min(90, Math.max(1, Number(days) || 14));
        const since = new Date(Date.now() - safeDays * 86_400_000);

        const [
            inboxUnread,
            inboxTotal,
            starredCount,
            sentTotal,
            logsWindow,
            campaigns,
        ] = await Promise.all([
            this.inboundRepo.count({ where: { folder: 'INBOX', isRead: false } }),
            this.inboundRepo.count({ where: { folder: 'INBOX' } }),
            this.inboundRepo.count({ where: { isStarred: true, folder: 'INBOX' } }),
            this.trackingRepo.count(),
            this.trackingRepo.find({
                where: { sentAt: MoreThanOrEqual(since) },
                order: { sentAt: 'ASC' },
                take: 5000,
            }),
            this.broadcastRepo.find({ order: { createdAt: 'DESC' } }),
        ]);

        const sentWindow = logsWindow.length;
        const openedWindow = logsWindow.filter((l) => Number(l.openCount || 0) > 0 || Boolean(l.openedAt)).length;
        const clickedWindow = logsWindow.filter((l) => Number(l.clickCount || 0) > 0 || Boolean(l.firstClickedAt)).length;
        const openRatePct = sentWindow > 0 ? Number(((openedWindow / sentWindow) * 100).toFixed(1)) : 0;
        const clickRatePct = sentWindow > 0 ? Number(((clickedWindow / sentWindow) * 100).toFixed(1)) : 0;

        const timelineMap = new Map<string, { date: string; sent: number; opened: number; clicked: number }>();
        for (const l of logsWindow) {
            const d = (l.sentAt ? new Date(l.sentAt) : new Date()).toISOString().slice(0, 10);
            const cur = timelineMap.get(d) || { date: d, sent: 0, opened: 0, clicked: 0 };
            cur.sent += 1;
            if (Number(l.openCount || 0) > 0 || l.openedAt) cur.opened += 1;
            if (Number(l.clickCount || 0) > 0 || l.firstClickedAt) cur.clicked += 1;
            timelineMap.set(d, cur);
        }

        const campaignsTotal = campaigns.length;
        const campaignsSent = campaigns.filter((c) => c.status === 'sent').length;
        const campaignsScheduled = campaigns.filter((c) => c.status === 'scheduled').length;

        return {
            windowDays: safeDays,
            inboxUnread,
            inboxTotal,
            starredCount,
            sentTotal,
            sentWindow,
            openedWindow,
            clickedWindow,
            openRatePct,
            clickRatePct,
            campaignsTotal,
            campaignsSent,
            campaignsScheduled,
            timeline: Array.from(timelineMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        };
    }

    async listInbox(params: {
        folder?: string;
        unreadOnly?: boolean;
        starredOnly?: boolean;
        search?: string;
        page?: number;
        limit?: number;
    }) {
        const folder = String(params.folder || 'INBOX').toUpperCase();
        const page = Math.max(1, Number(params.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));

        const qb = this.inboundRepo.createQueryBuilder('m');
        if (folder !== 'ALL') {
            qb.where('m.folder = :folder', { folder });
        }
        if (params.unreadOnly) {
            qb.andWhere('m.is_read = false');
        }
        if (params.starredOnly) {
            qb.andWhere('m.is_starred = true');
        }
        if (params.search && params.search.trim()) {
            const q = `%${params.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(m.from_email) LIKE :q OR LOWER(m.from_name) LIKE :q OR LOWER(m.subject) LIKE :q OR LOWER(m.body_text) LIKE :q)',
                { q },
            );
        }

        qb.orderBy('m.created_at', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [items, total] = await qb.getManyAndCount();
        const unreadCount = await this.inboundRepo.count({
            where: { folder: 'INBOX', isRead: false },
        });

        return { items, total, unreadCount, page, limit };
    }

    async updateInboxMessage(
        id: string,
        patch: { isRead?: boolean; isStarred?: boolean; folder?: string },
    ) {
        const msg = await this.inboundRepo.findOne({ where: { id } });
        if (!msg) {
            throw new NotFoundException('Mensagem não encontrada.');
        }

        if (typeof patch.isRead === 'boolean') msg.isRead = patch.isRead;
        if (typeof patch.isStarred === 'boolean') msg.isStarred = patch.isStarred;
        if (patch.folder && ['INBOX', 'ARCHIVE', 'TRASH'].includes(patch.folder.toUpperCase())) {
            msg.folder = patch.folder.toUpperCase();
        }

        return this.inboundRepo.save(msg);
    }

    async replyToInboxMessage(
        id: string,
        input: { subject?: string; message: string; adminEmail?: string },
    ) {
        const msg = await this.inboundRepo.findOne({ where: { id } });
        if (!msg) {
            throw new NotFoundException('Mensagem não encontrada.');
        }

        const body = String(input?.message || '').trim();
        if (!body) {
            throw new BadRequestException('Escreva o conteúdo da resposta.');
        }

        const subject =
            String(input?.subject || '').trim() ||
            (msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`);

        const htmlParagraphs = body
            .split(/\n{2,}/)
            .map(
                (p) =>
                    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">${escapeHtmlBasic(p).replace(/\n/g, '<br/>')}</p>`,
            )
            .join('');

        const quoted = `<blockquote style="margin:20px 0 0;padding:12px 16px;border-left:3px solid #cbd5e1;color:#64748b;font-size:13px;">${escapeHtmlBasic(msg.bodyText).slice(0, 1000).replace(/\n/g, '<br/>')}</blockquote>`;

        const delivered = await this.emailService.sendEmail(
            msg.fromEmail,
            subject,
            body,
            `${htmlParagraphs}${quoted}`,
            {
                templateName: 'ADMIN_INBOX_REPLY',
                channelClass: 'transactional',
                throwOnError: true,
            },
        );

        if (!delivered) {
            throw new BadRequestException('Falha ao enviar resposta por SMTP.');
        }

        const existingReplies = Array.isArray(msg.metadata?.replies)
            ? msg.metadata!.replies
            : [];
        msg.isRead = true;
        msg.repliedAt = new Date();
        msg.repliedBy = input.adminEmail || 'admin';
        msg.replyCount = Number(msg.replyCount || 0) + 1;
        msg.metadata = {
            ...(msg.metadata || {}),
            replies: [
                ...existingReplies,
                {
                    at: new Date().toISOString(),
                    by: input.adminEmail || 'admin',
                    subject,
                    body: body.slice(0, 4000),
                },
            ],
        };

        return this.inboundRepo.save(msg);
    }

    async sendDirectEmail(input: {
        to: string;
        subject: string;
        message: string;
        adminEmail?: string;
    }) {
        const to = String(input?.to || '').trim().toLowerCase();
        const subject = String(input?.subject || '').trim();
        const message = String(input?.message || '').trim();

        if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
            throw new BadRequestException('Destinatário inválido.');
        }
        if (!subject || subject.length < 2) {
            throw new BadRequestException('Assunto obrigatório.');
        }
        if (!message || message.length < 4) {
            throw new BadRequestException('Corpo do e-mail obrigatório.');
        }

        const htmlParagraphs = message
            .split(/\n{2,}/)
            .map(
                (p) =>
                    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">${escapeHtmlBasic(p).replace(/\n/g, '<br/>')}</p>`,
            )
            .join('');

        await this.emailService.sendEmail(to, subject, message, htmlParagraphs, {
            templateName: 'ADMIN_DIRECT_MAIL',
            channelClass: 'transactional',
            throwOnError: true,
        });

        return { ok: true, to, subject };
    }

    async listSent(params: {
        search?: string;
        template?: string;
        status?: string;
        page?: number;
        limit?: number;
    }) {
        const page = Math.max(1, Number(params.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));

        const qb = this.trackingRepo.createQueryBuilder('l');
        if (params.template && params.template !== 'ALL') {
            qb.andWhere('l.template = :tpl', { tpl: params.template });
        }
        const st = String(params.status || 'ALL').toUpperCase();
        if (st === 'CLICKED') {
            qb.andWhere('(l.click_count > 0 OR l.first_clicked_at IS NOT NULL)');
        } else if (st === 'OPENED') {
            qb.andWhere('(l.open_count > 0 OR l.opened_at IS NOT NULL) AND l.click_count = 0');
        } else if (st === 'SENT') {
            qb.andWhere('l.open_count = 0 AND l.opened_at IS NULL AND l.click_count = 0');
        }
        if (params.search && params.search.trim()) {
            const q = `%${params.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(l.recipient_email) LIKE :q OR LOWER(COALESCE(l.subject, \'\')) LIKE :q OR LOWER(l.template) LIKE :q)',
                { q },
            );
        }

        qb.orderBy('l.sent_at', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [rows, total] = await qb.getManyAndCount();
        const templatesRaw = await this.trackingRepo
            .createQueryBuilder('l')
            .select('DISTINCT l.template', 'template')
            .orderBy('l.template', 'ASC')
            .getRawMany<{ template: string }>();

        const items = rows.map((r) => {
            const clicks = Number(r.clickCount || 0);
            const opens = Number(r.openCount || 0);
            const deliveryStatus: 'CLICKED' | 'OPENED' | 'SENT' =
                clicks > 0 || r.firstClickedAt
                    ? 'CLICKED'
                    : opens > 0 || r.openedAt
                      ? 'OPENED'
                      : 'SENT';
            return {
                id: r.id,
                recipientEmail: r.recipientEmail,
                subject: r.subject || r.template,
                template: r.template,
                broadcastId: r.broadcastId,
                utmCampaign: r.utmCampaign,
                sentAt: r.sentAt,
                openedAt: r.openedAt,
                openCount: opens,
                firstClickedAt: r.firstClickedAt,
                clickCount: clicks,
                status: deliveryStatus,
            };
        });

        return {
            items,
            total,
            page,
            limit,
            templates: templatesRaw.map((t) => t.template).filter(Boolean),
        };
    }

    async listCampaigns() {
        const campaigns = await this.broadcastRepo.find({
            order: { createdAt: 'DESC' },
            take: 100,
        });

        const metricsRows = await this.trackingRepo
            .createQueryBuilder('l')
            .select('l.broadcast_id', 'broadcastId')
            .addSelect('COUNT(*)::int', 'sentCount')
            .addSelect(
                'SUM(CASE WHEN l.open_count > 0 OR l.opened_at IS NOT NULL THEN 1 ELSE 0 END)::int',
                'openedCount',
            )
            .addSelect(
                'SUM(CASE WHEN l.click_count > 0 OR l.first_clicked_at IS NOT NULL THEN 1 ELSE 0 END)::int',
                'clickedCount',
            )
            .where('l.broadcast_id IS NOT NULL')
            .groupBy('l.broadcast_id')
            .getRawMany<{
                broadcastId: string;
                sentCount: number;
                openedCount: number;
                clickedCount: number;
            }>();

        const metricsMap = new Map(metricsRows.map((m) => [m.broadcastId, m]));

        return {
            campaigns: campaigns.map((c) => {
                const m = metricsMap.get(c.id);
                const sentCount = Number(m?.sentCount || 0);
                const openedCount = Number(m?.openedCount || 0);
                const clickedCount = Number(m?.clickedCount || 0);
                return {
                    ...c,
                    sentCount,
                    openedCount,
                    clickedCount,
                    openRatePct:
                        sentCount > 0 ? Number(((openedCount / sentCount) * 100).toFixed(1)) : 0,
                    clickRatePct:
                        sentCount > 0 ? Number(((clickedCount / sentCount) * 100).toFixed(1)) : 0,
                };
            }),
        };
    }

    async createCampaign(data: Record<string, any>) {
        if (!this.broadcastingService) {
            throw new BadRequestException('Serviço de campanhas indisponível.');
        }
        return this.broadcastingService.createBroadcast(data);
    }

    async sendCampaignNow(id: string) {
        if (!this.broadcastingService) {
            throw new BadRequestException('Serviço de campanhas indisponível.');
        }
        return this.broadcastingService.executeBroadcast(id);
    }

    async deleteCampaign(id: string) {
        if (!this.broadcastingService) {
            await this.broadcastRepo.delete(id);
            return { deleted: true };
        }
        return this.broadcastingService.deleteBroadcast(id);
    }
}
