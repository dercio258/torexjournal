import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import * as nodemailer from 'nodemailer';
import { In, Repository } from 'typeorm';
import { CloudflareR2StorageService } from '../common/security/cloudflare-r2-storage.service';
import { EmailProducerService } from '../email/email-producer.service';
import { EmailSuppressionService } from '../email/email-suppression.service';
import {
    MailAccountCategory,
    MailAccountEntity,
} from './entities/mail-account.entity';
import { MailAttachmentEntity } from './entities/mail-attachment.entity';
import { MailLogEntity } from './entities/mail-log.entity';
import { MailMessageEntity } from './entities/mail-message.entity';
import { MailQuickReplyEntity } from './entities/mail-quick-reply.entity';
import {
    MailThreadEntity,
    MailThreadFolder,
    MailThreadStatus,
} from './entities/mail-thread.entity';
import { ImapSyncService } from './imap-sync.service';
import {
    AdminActorContext,
    MailAccountsService,
} from './mail-accounts.service';
import {
    buildForwardSubject,
    buildReplySubject,
    buildSnippetFromBody,
    computeReplyAllRecipients,
    escapeHtmlText,
    extractEmailAddressOnly,
    maskSensitiveEmailMetadata,
    normalizeSubjectForThreading,
    parseEmailList,
    redactMessageForApi,
    sanitizeAttachmentFilename,
    validateAttachmentPolicy,
} from './mail-center.util';
import { MailSmtpService } from './mail-smtp.service';

export interface SendMessageInput {
    mode: 'NEW' | 'REPLY' | 'REPLY_ALL' | 'FORWARD';
    accountId: string;
    threadId?: string;
    replyToMessageId?: string;
    to?: string[] | string;
    cc?: string[] | string;
    bcc?: string[] | string;
    subject?: string;
    bodyText: string;
    bodyHtml?: string;
    stagedAttachmentIds?: string[];
    forwardAttachmentIds?: string[];
}

function serializeAttachmentForApi(att: MailAttachmentEntity) {
    return {
        id: att.id,
        messageId: att.messageId,
        accountId: att.accountId,
        filename: att.filename,
        mimeType: att.mimeType,
        size: Number(att.size || 0),
        contentId: att.contentId,
        isInline: Boolean(att.isInline),
        downloadUrl: `/api/admin/mail/attachments/${att.id}/download`,
        createdAt: att.createdAt,
    };
}

@Injectable()
export class MailCenterService {
    private readonly logger = new Logger(MailCenterService.name);

    constructor(
        @InjectRepository(MailAccountEntity)
        private readonly accountRepo: Repository<MailAccountEntity>,
        @InjectRepository(MailThreadEntity)
        private readonly threadRepo: Repository<MailThreadEntity>,
        @InjectRepository(MailMessageEntity)
        private readonly messageRepo: Repository<MailMessageEntity>,
        @InjectRepository(MailAttachmentEntity)
        private readonly attachmentRepo: Repository<MailAttachmentEntity>,
        @InjectRepository(MailLogEntity)
        private readonly logRepo: Repository<MailLogEntity>,
        @InjectRepository(MailQuickReplyEntity)
        private readonly quickReplyRepo: Repository<MailQuickReplyEntity>,
        private readonly mailAccountsService: MailAccountsService,
        private readonly mailSmtpService: MailSmtpService,
        private readonly imapSyncService: ImapSyncService,
        private readonly storageService: CloudflareR2StorageService,
        @Optional() private readonly suppressionService?: EmailSuppressionService,
        @Optional() private readonly emailProducer?: EmailProducerService,
        @Optional() private readonly eventEmitter?: EventEmitter2,
    ) {}

    async getOverview(actor: AdminActorContext) {
        const accounts = await this.mailAccountsService.getAccessibleAccounts(actor);
        const accountIds = accounts.map((a) => a.id);

        const accountUnreadMap: Record<string, number> = {};
        let myBoxesUnread = 0;
        let sharedInboxUnread = 0;
        let openTickets = 0;
        let pendingTickets = 0;

        if (accountIds.length > 0) {
            const unreadRows = await this.threadRepo
                .createQueryBuilder('t')
                .select('t.account_id', 'accountId')
                .addSelect('COUNT(*)::int', 'unreadThreads')
                .where('t.account_id IN (:...accountIds)', { accountIds })
                .andWhere('t.folder = :folder', { folder: 'INBOX' })
                .andWhere('t.unread_count > 0')
                .groupBy('t.account_id')
                .getRawMany<{ accountId: string; unreadThreads: number }>();

            for (const row of unreadRows) {
                accountUnreadMap[row.accountId] = Number(row.unreadThreads || 0);
            }
            for (const acc of accounts) {
                const count = accountUnreadMap[acc.id] || 0;
                if (acc.category === 'TEAM') myBoxesUnread += count;
                if (acc.category === 'SHARED_INBOX') sharedInboxUnread += count;
            }

            const statusRows = await this.threadRepo
                .createQueryBuilder('t')
                .select('t.status', 'status')
                .addSelect('COUNT(*)::int', 'cnt')
                .where('t.account_id IN (:...accountIds)', { accountIds })
                .andWhere('t.folder = :folder', { folder: 'INBOX' })
                .groupBy('t.status')
                .getRawMany<{ status: string; cnt: number }>();

            for (const r of statusRows) {
                if (r.status === 'OPEN') openTickets = Number(r.cnt || 0);
                if (r.status === 'PENDING') pendingTickets = Number(r.cnt || 0);
            }
        }

        const [suppressionsActive, queues] = await Promise.all([
            this.suppressionService ? this.suppressionService.countActive() : Promise.resolve(0),
            this.emailProducer ? this.emailProducer.getQueueStats() : Promise.resolve(null),
        ]);

        return {
            accessibleAccountCount: accounts.length,
            myBoxesUnread,
            sharedInboxUnread,
            openTickets,
            pendingTickets,
            suppressionsActive,
            accountUnreadMap,
            queues,
        };
    }

    async listThreads(
        actor: AdminActorContext,
        filters: {
            accountId?: string;
            category?: MailAccountCategory;
            folder?: MailThreadFolder | 'ALL';
            status?: MailThreadStatus | 'ALL';
            assignedToEmail?: string;
            unreadOnly?: boolean;
            starredOnly?: boolean;
            search?: string;
            page?: number;
            limit?: number;
        },
    ) {
        const accessible = await this.mailAccountsService.getAccessibleAccounts(actor);
        let targetIds = accessible.map((a) => a.id);

        if (filters.accountId) {
            await this.mailAccountsService.assertAccountAccess(actor, filters.accountId, 'read');
            targetIds = [filters.accountId];
        } else if (filters.category) {
            targetIds = accessible
                .filter((a) => a.category === filters.category)
                .map((a) => a.id);
        }

        const page = Math.max(1, Number(filters.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(filters.limit) || 30));

        if (targetIds.length === 0) {
            return { items: [], total: 0, page, limit };
        }

        const qb = this.threadRepo
            .createQueryBuilder('t')
            .leftJoinAndSelect('t.account', 'acc')
            .where('t.accountId IN (:...targetIds)', { targetIds });

        const folder = String(filters.folder || 'ALL').toUpperCase();
        if (folder === 'ALL') {
            qb.andWhere('t.folder NOT IN (:...excluded)', { excluded: ['TRASH', 'SPAM'] });
        } else if (folder === 'SENT') {
            qb.andWhere(
                `(t.folder = :sentFolder OR EXISTS (SELECT 1 FROM mail_messages mm WHERE mm.thread_id = t.id AND mm.direction = 'OUTBOUND'))`,
                { sentFolder: 'SENT' },
            );
        } else {
            qb.andWhere('t.folder = :folder', { folder });
        }
        if (filters.status && filters.status !== 'ALL') {
            qb.andWhere('t.status = :status', { status: filters.status.toUpperCase() });
        }
        if (filters.assignedToEmail) {
            if (filters.assignedToEmail === 'UNASSIGNED') {
                qb.andWhere('t.assignedToEmail IS NULL');
            } else {
                qb.andWhere('LOWER(t.assignedToEmail) = :assigned', {
                    assigned: filters.assignedToEmail.trim().toLowerCase(),
                });
            }
        }
        if (filters.unreadOnly) {
            qb.andWhere('t.unreadCount > 0');
        }
        if (filters.starredOnly) {
            qb.andWhere('t.isStarred = true');
        }
        if (filters.search && filters.search.trim()) {
            const q = `%${filters.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(t.subject) LIKE :q OR LOWER(t.snippet) LIKE :q OR LOWER(t.participants::text) LIKE :q)',
                { q },
            );
        }

        qb.orderBy('t.lastMessageAt', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [rows, total] = await qb.getManyAndCount();
        const threadIds = rows.map((r) => r.id);
        const lastMsgByThread = new Map<
            string,
            { direction: 'INBOUND' | 'OUTBOUND'; fromName: string; fromEmail: string; to: string[] }
        >();

        if (threadIds.length > 0) {
            const recentMsgs = await this.messageRepo.find({
                where: { threadId: In(threadIds) },
                select: ['threadId', 'direction', 'fromName', 'fromEmail', 'to', 'sentAt'],
                order: { sentAt: 'DESC' },
            });
            for (const m of recentMsgs) {
                if (!lastMsgByThread.has(m.threadId)) {
                    lastMsgByThread.set(m.threadId, {
                        direction: m.direction,
                        fromName: m.fromName,
                        fromEmail: m.fromEmail,
                        to: Array.isArray(m.to) ? m.to : [],
                    });
                }
            }
        }

        const items = rows.map((t) => {
            const last = lastMsgByThread.get(t.id);
            return {
                id: t.id,
                accountId: t.accountId,
                accountAddress: t.account?.address || '',
                accountCategory: t.account?.category || '',
                accountDisplayName: t.account?.displayName || '',
                subject: t.subject,
                snippet: t.account?.maskSensitiveBody
                    ? '[Conteúdo protegido / mascarado]'
                    : t.snippet,
                participants: t.participants || [],
                folder: t.folder,
                status: t.status,
                assignedToEmail: t.assignedToEmail,
                isStarred: t.isStarred,
                unreadCount: Number(t.unreadCount || 0),
                messageCount: Number(t.messageCount || 0),
                hasAttachments: Boolean(t.hasAttachments),
                source: t.source,
                tags: t.tags || [],
                lastMessageAt: t.lastMessageAt,
                lastMessageDirection: last?.direction || (t.folder === 'SENT' ? 'OUTBOUND' : 'INBOUND'),
                lastFromName: last?.fromName || '',
                lastFromEmail: last?.fromEmail || '',
                lastToEmails: last?.to || [],
                createdAt: t.createdAt,
            };
        });

        return { items, total, page, limit };
    }

    async getThreadDetail(actor: AdminActorContext, threadId: string) {
        const thread = await this.threadRepo.findOne({
            where: { id: threadId },
            relations: ['account'],
        });
        if (!thread) {
            throw new NotFoundException('Conversa não encontrada.');
        }

        const account = await this.mailAccountsService.assertAccountAccess(
            actor,
            thread.accountId,
            'read',
        );
        const perm = await this.mailAccountsService.getEffectivePermission(actor, account);
        const maskSensitive = Boolean(
            account.maskSensitiveBody || account.category === 'AUTH_SECURITY',
        );

        const messages = await this.messageRepo.find({
            where: { threadId: thread.id },
            order: { sentAt: 'ASC', createdAt: 'ASC' },
        });

        const msgIds = messages.map((m) => m.id);
        const attachments =
            msgIds.length > 0 && !maskSensitive
                ? await this.attachmentRepo.find({
                      where: { messageId: In(msgIds) },
                      order: { createdAt: 'ASC' },
                  })
                : [];

        const attByMsg = new Map<string, any[]>();
        for (const att of attachments) {
            if (!att.messageId) continue;
            const list = attByMsg.get(att.messageId) || [];
            list.push(serializeAttachmentForApi(att));
            attByMsg.set(att.messageId, list);
        }

        const canViewBcc = perm.role === 'ADMIN' || perm.role === 'OWNER' || perm.canSend;

        return {
            thread: {
                id: thread.id,
                accountId: thread.accountId,
                accountAddress: account.address,
                accountCategory: account.category,
                accountDisplayName: account.displayName,
                maskSensitiveBody: maskSensitive,
                subject: thread.subject,
                snippet: maskSensitive ? '[Conteúdo protegido / mascarado]' : thread.snippet,
                participants: thread.participants || [],
                folder: thread.folder,
                status: thread.status,
                assignedToEmail: thread.assignedToEmail,
                isStarred: thread.isStarred,
                unreadCount: Number(thread.unreadCount || 0),
                messageCount: Number(thread.messageCount || 0),
                hasAttachments: Boolean(thread.hasAttachments),
                source: thread.source,
                tags: thread.tags || [],
                lastMessageAt: thread.lastMessageAt,
                permissions: perm,
            },
            messages: messages.map((m) => {
                const safe = redactMessageForApi(m, { canViewBcc, maskSensitive });
                return {
                    id: safe.id,
                    threadId: safe.threadId,
                    accountId: safe.accountId,
                    direction: safe.direction,
                    messageIdHeader: safe.messageIdHeader,
                    inReplyToHeader: safe.inReplyToHeader,
                    fromName: safe.fromName,
                    fromEmail: safe.fromEmail,
                    replyTo: safe.replyTo,
                    to: safe.to || [],
                    cc: safe.cc || [],
                    bcc: safe.bcc || [],
                    subject: safe.subject,
                    bodyText: safe.bodyText,
                    bodyHtml: safe.bodyHtml,
                    isBodyMasked: safe.isBodyMasked,
                    isRead: safe.isRead,
                    sentByAdminEmail: safe.sentByAdminEmail,
                    deliveryStatus: safe.deliveryStatus,
                    sentAt: safe.sentAt,
                    attachments: attByMsg.get(m.id) || [],
                };
            }),
        };
    }

    async updateThread(
        actor: AdminActorContext,
        threadId: string,
        patch: {
            status?: MailThreadStatus;
            assignedToEmail?: string | null;
            folder?: MailThreadFolder;
            isStarred?: boolean;
            isRead?: boolean;
            tags?: string[];
        },
    ) {
        const thread = await this.threadRepo.findOne({ where: { id: threadId } });
        if (!thread) {
            throw new NotFoundException('Conversa não encontrada.');
        }

        const requiresAssign = patch.assignedToEmail !== undefined || patch.status !== undefined;
        await this.mailAccountsService.assertAccountAccess(
            actor,
            thread.accountId,
            requiresAssign ? 'assign' : 'read',
        );

        if (patch.status && ['OPEN', 'PENDING', 'RESOLVED'].includes(patch.status)) {
            thread.status = patch.status;
        }
        if (patch.assignedToEmail !== undefined) {
            thread.assignedToEmail = patch.assignedToEmail
                ? String(patch.assignedToEmail).trim().toLowerCase()
                : null;
        }
        if (
            patch.folder &&
            ['INBOX', 'SENT', 'ARCHIVE', 'TRASH', 'SPAM'].includes(patch.folder)
        ) {
            thread.folder = patch.folder;
        }
        if (typeof patch.isStarred === 'boolean') {
            thread.isStarred = patch.isStarred;
        }
        if (typeof patch.tags === 'object' && Array.isArray(patch.tags)) {
            thread.tags = patch.tags
                .map((t) => String(t).trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12);
        }
        if (typeof patch.isRead === 'boolean') {
            thread.unreadCount = patch.isRead ? 0 : Math.max(1, Number(thread.unreadCount || 0));
            await this.messageRepo.update(
                { threadId: thread.id },
                { isRead: patch.isRead },
            );
        }

        const saved = await this.threadRepo.save(thread);
        this.eventEmitter?.emit('mail.thread.updated', {
            accountId: saved.accountId,
            threadId: saved.id,
            status: saved.status,
            assignedToEmail: saved.assignedToEmail,
            unreadCount: saved.unreadCount,
            folder: saved.folder,
        });
        return saved;
    }

    async stageAttachment(
        actor: AdminActorContext,
        accountId: string,
        file: { filename: string; mimeType: string; buffer: Buffer },
    ) {
        const account = await this.mailAccountsService.assertAccountAccess(actor, accountId, 'send');
        const safeFilename = sanitizeAttachmentFilename(file.filename);
        validateAttachmentPolicy([
            { filename: safeFilename, mimeType: file.mimeType, size: file.buffer.length },
        ]);

        const stored = await this.storageService.uploadPrivateMailAttachment({
            accountId: account.id,
            buffer: file.buffer,
            filename: safeFilename,
            contentType: file.mimeType || 'application/octet-stream',
        });

        const entity = this.attachmentRepo.create({
            messageId: null,
            accountId: account.id,
            filename: safeFilename,
            mimeType: stored.contentType,
            size: stored.sizeBytes,
            storageKey: stored.key,
            storageProvider: stored.provider,
            contentId: null,
            isInline: false,
            sha256: stored.sha256,
            uploadedByAdminEmail: actor.email.toLowerCase(),
        });
        const saved = await this.attachmentRepo.save(entity);
        return serializeAttachmentForApi(saved);
    }

    async downloadAttachment(actor: AdminActorContext, attachmentId: string) {
        const att = await this.attachmentRepo.findOne({ where: { id: attachmentId } });
        if (!att) {
            throw new NotFoundException('Anexo não encontrado.');
        }
        await this.mailAccountsService.assertAccountAccess(actor, att.accountId, 'read');
        const buffer = await this.storageService.readPrivateObjectBuffer(att.storageKey);
        return {
            buffer,
            filename: sanitizeAttachmentFilename(att.filename),
            mimeType: att.mimeType || 'application/octet-stream',
            isInline: Boolean(att.isInline),
            size: buffer.length,
        };
    }

    async sendMessage(actor: AdminActorContext, input: SendMessageInput) {
        const account = await this.mailAccountsService.assertAccountAccess(
            actor,
            input.accountId,
            'send',
        );
        if (account.category === 'AUTH_SECURITY' || account.address === 'unsubscribe@torexjournal.com') {
            throw new ForbiddenException(
                `Envio humano direto não permitido para a caixa ${account.address}.`,
            );
        }

        const mode = input.mode || 'NEW';
        let originalMessage: MailMessageEntity | null = null;
        let thread: MailThreadEntity | null = null;

        if (input.replyToMessageId) {
            originalMessage = await this.messageRepo.findOne({
                where: { id: input.replyToMessageId },
            });
            if (!originalMessage) {
                throw new NotFoundException('Mensagem original não encontrada.');
            }
            await this.mailAccountsService.assertAccountAccess(
                actor,
                originalMessage.accountId,
                'read',
            );
        }

        if (input.threadId) {
            thread = await this.threadRepo.findOne({ where: { id: input.threadId } });
            if (thread) {
                await this.mailAccountsService.assertAccountAccess(actor, thread.accountId, 'read');
            }
        }

        // Resolve recipients according to mode (NEW / REPLY / REPLY_ALL / FORWARD)
        let toList = parseEmailList(input.to);
        let ccList = parseEmailList(input.cc);
        const bccList = parseEmailList(input.bcc);
        let subject = String(input.subject || '').trim();
        let inReplyTo: string | null = null;
        let references: string[] = [];

        if (mode === 'REPLY' && originalMessage) {
            if (toList.length === 0) {
                const target = extractEmailAddressOnly(
                    originalMessage.replyTo || originalMessage.fromEmail,
                );
                toList = target && target !== account.address ? [target] : parseEmailList(originalMessage.to).filter((e) => e !== account.address);
            }
            subject = subject || buildReplySubject(originalMessage.subject);
            inReplyTo = originalMessage.messageIdHeader;
            references = Array.from(
                new Set([
                    ...(originalMessage.referencesHeaders || []),
                    ...(originalMessage.messageIdHeader ? [originalMessage.messageIdHeader] : []),
                ]),
            ).slice(-30);
        } else if (mode === 'REPLY_ALL' && originalMessage) {
            const computed = computeReplyAllRecipients({
                originalFrom: originalMessage.fromEmail,
                originalReplyTo: originalMessage.replyTo,
                originalTo: originalMessage.to || [],
                originalCc: originalMessage.cc || [],
                currentAccountAddress: account.address,
            });
            if (toList.length === 0) toList = computed.to;
            if (ccList.length === 0) {
                ccList = computed.cc;
            } else {
                // Always strip current mailbox address to prevent self-loop
                ccList = ccList.filter((e) => e !== account.address && !toList.includes(e));
            }
            subject = subject || buildReplySubject(originalMessage.subject);
            inReplyTo = originalMessage.messageIdHeader;
            references = Array.from(
                new Set([
                    ...(originalMessage.referencesHeaders || []),
                    ...(originalMessage.messageIdHeader ? [originalMessage.messageIdHeader] : []),
                ]),
            ).slice(-30);
        } else if (mode === 'FORWARD' && originalMessage) {
            subject = subject || buildForwardSubject(originalMessage.subject);
        }

        if (toList.length === 0) {
            throw new BadRequestException('Informe pelo menos um destinatário em "Para".');
        }
        if (!subject) {
            throw new BadRequestException('O assunto é obrigatório.');
        }

        const bodyText = String(input.bodyText || '').trim();
        if (!bodyText && !input.bodyHtml) {
            throw new BadRequestException('Escreva o conteúdo da mensagem.');
        }

        // Check suppression list (hard bounces always blocked; marketing opt-outs blocked on MARKETING mailboxes)
        if (this.suppressionService) {
            const channel = account.category === 'MARKETING' ? 'marketing' : 'transactional';
            for (const recipient of [...toList, ...ccList, ...bccList]) {
                const check = await this.suppressionService.isSuppressed(recipient, channel);
                if (check.suppressed) {
                    throw new BadRequestException(
                        `Envio bloqueado para ${recipient}: e-mail na lista de supressão (${check.reason}).`,
                    );
                }
            }
        }

        // Load staged attachments and forwarded attachments (re-using storageKey without re-upload!)
        const stagedIds = Array.isArray(input.stagedAttachmentIds)
            ? input.stagedAttachmentIds.filter(Boolean)
            : [];
        const forwardIds =
            mode === 'FORWARD' && Array.isArray(input.forwardAttachmentIds)
                ? input.forwardAttachmentIds.filter(Boolean)
                : [];

        const stagedAttachments =
            stagedIds.length > 0
                ? await this.attachmentRepo.find({
                      where: { id: In(stagedIds), accountId: account.id },
                  })
                : [];

        const forwardAttachments: MailAttachmentEntity[] = [];
        for (const fid of forwardIds) {
            const att = await this.attachmentRepo.findOne({ where: { id: fid } });
            if (!att) continue;
            await this.mailAccountsService.assertAccountAccess(actor, att.accountId, 'read');
            forwardAttachments.push(att);
        }

        validateAttachmentPolicy([
            ...stagedAttachments.map((a) => ({
                filename: a.filename,
                mimeType: a.mimeType,
                size: Number(a.size || 0),
            })),
            ...forwardAttachments.map((a) => ({
                filename: a.filename,
                mimeType: a.mimeType,
                size: Number(a.size || 0),
            })),
        ]);

        const nodemailerAttachments: nodemailer.SendMailOptions['attachments'] = [];
        for (const att of [...stagedAttachments, ...forwardAttachments]) {
            const content = await this.storageService.readPrivateObjectBuffer(att.storageKey);
            nodemailerAttachments.push({
                filename: att.filename,
                content,
                contentType: att.mimeType,
                ...(att.contentId && att.isInline ? { cid: att.contentId } : {}),
            });
        }

        const htmlParagraphs =
            input.bodyHtml && input.bodyHtml.trim().length > 0
                ? input.bodyHtml
                : bodyText
                      .split(/\n{2,}/)
                      .map(
                          (p) =>
                              `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#1e293b;">${escapeHtmlText(p).replace(/\n/g, '<br/>')}</p>`,
                      )
                      .join('');

        const sendResult = await this.mailSmtpService.sendFromAccount({
            account,
            to: toList,
            cc: ccList,
            bcc: bccList,
            subject,
            text: bodyText,
            html: htmlParagraphs,
            inReplyTo,
            references,
            attachments: nodemailerAttachments.length > 0 ? nodemailerAttachments : undefined,
        });

        // Create or update thread
        const now = new Date();
        if (!thread || mode === 'NEW' || mode === 'FORWARD') {
            thread = await this.threadRepo.save(
                this.threadRepo.create({
                    accountId: account.id,
                    subject: subject.slice(0, 500),
                    normalizedSubject: normalizeSubjectForThreading(subject),
                    snippet: buildSnippetFromBody(bodyText, htmlParagraphs, false),
                    participants: Array.from(new Set([account.address, ...toList, ...ccList])),
                    folder: mode === 'NEW' || mode === 'FORWARD' ? 'SENT' : 'INBOX',
                    status: 'OPEN',
                    assignedToEmail: actor.email.toLowerCase(),
                    unreadCount: 0,
                    messageCount: 0,
                    hasAttachments: stagedAttachments.length + forwardAttachments.length > 0,
                    source: 'SMTP',
                    tags: [],
                    lastMessageAt: now,
                }),
            );
        }

        const savedMsg = await this.messageRepo.save(
            this.messageRepo.create({
                threadId: thread.id,
                accountId: account.id,
                direction: 'OUTBOUND',
                messageIdHeader: sendResult.messageId,
                inReplyToHeader: inReplyTo,
                referencesHeaders: references,
                fromName: account.displayName,
                fromEmail: account.address,
                replyTo: account.address,
                to: toList,
                cc: ccList,
                bcc: bccList,
                subject: subject.slice(0, 500),
                bodyText,
                bodyHtml: htmlParagraphs,
                isBodyMasked: false,
                isRead: true,
                sentByAdminEmail: actor.email.toLowerCase(),
                deliveryStatus: 'SENT',
                sentAt: now,
            }),
        );

        // Link staged attachments to sent message
        for (const att of stagedAttachments) {
            att.messageId = savedMsg.id;
            await this.attachmentRepo.save(att);
        }

        // Duplicate metadata record referencing same storageKey (zero re-upload!) for forwarded attachments
        for (const att of forwardAttachments) {
            await this.attachmentRepo.save(
                this.attachmentRepo.create({
                    messageId: savedMsg.id,
                    accountId: account.id,
                    filename: att.filename,
                    mimeType: att.mimeType,
                    size: att.size,
                    storageKey: att.storageKey,
                    storageProvider: att.storageProvider,
                    contentId: att.contentId,
                    isInline: att.isInline,
                    sha256: att.sha256,
                    uploadedByAdminEmail: actor.email.toLowerCase(),
                }),
            );
        }

        thread.messageCount = Number(thread.messageCount || 0) + 1;
        thread.unreadCount = 0;
        thread.lastMessageAt = now;
        thread.snippet = buildSnippetFromBody(bodyText, htmlParagraphs, false);
        thread.participants = Array.from(
            new Set([...(thread.participants || []), account.address, ...toList, ...ccList]),
        );
        if (stagedAttachments.length + forwardAttachments.length > 0) {
            thread.hasAttachments = true;
        }
        await this.threadRepo.save(thread);

        await this.logRepo
            .save(
                this.logRepo.create({
                    accountId: account.id,
                    senderAddress: account.address,
                    recipientEmail: toList[0],
                    category: account.category,
                    queueName: 'direct-smtp',
                    templateName: `HUMAN_${mode}`,
                    subject: subject.slice(0, 320),
                    messageIdHeader: sendResult.messageId,
                    status: 'SENT',
                    isSensitiveMasked: false,
                    metadata: {
                        mode,
                        toCount: toList.length,
                        ccCount: ccList.length,
                        bccCount: bccList.length,
                        attachmentsCount: stagedAttachments.length + forwardAttachments.length,
                        sentBy: actor.email.toLowerCase(),
                    },
                }),
            )
            .catch(() => {});

        this.eventEmitter?.emit('mail.thread.updated', {
            accountId: account.id,
            threadId: thread.id,
            status: thread.status,
            assignedToEmail: thread.assignedToEmail,
            unreadCount: thread.unreadCount,
            folder: thread.folder,
        });

        return {
            ok: true,
            threadId: thread.id,
            messageId: savedMsg.id,
            messageIdHeader: sendResult.messageId,
        };
    }

    async listSystemLogs(
        actor: AdminActorContext,
        filters: {
            category?: string;
            status?: string;
            search?: string;
            page?: number;
            limit?: number;
        },
    ) {
        if (actor.adminType === 'AGENT') {
            throw new ForbiddenException('Logs de sistema são restritos a Admin e Auditor.');
        }

        const page = Math.max(1, Number(filters.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(filters.limit) || 30));

        const qb = this.logRepo.createQueryBuilder('l');
        if (filters.category && filters.category !== 'ALL') {
            qb.andWhere('l.category = :cat', { cat: filters.category });
        }
        if (filters.status && filters.status !== 'ALL') {
            qb.andWhere('l.status = :st', { st: filters.status });
        }
        if (filters.search && filters.search.trim()) {
            const q = `%${filters.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(l.recipientEmail) LIKE :q OR LOWER(l.senderAddress) LIKE :q OR LOWER(COALESCE(l.templateName, \'\')) LIKE :q OR LOWER(COALESCE(l.messageIdHeader, \'\')) LIKE :q)',
                { q },
            );
        }

        qb.orderBy('l.createdAt', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [rows, total] = await qb.getManyAndCount();

        // Double defense-in-depth masking on API read
        const items = rows.map((row) => {
            const masked = maskSensitiveEmailMetadata({
                category: row.category,
                senderAddress: row.senderAddress,
                templateName: row.templateName,
                subject: row.subject,
                metadata: row.metadata,
            });
            return {
                id: row.id,
                senderAddress: row.senderAddress,
                recipientEmail: row.recipientEmail,
                category: row.category,
                queueName: row.queueName,
                templateName: row.templateName,
                subject: masked.subject,
                messageIdHeader: row.messageIdHeader,
                status: row.status,
                smtpCode: row.smtpCode,
                errorMessage: row.errorMessage,
                isSensitiveMasked: Boolean(row.isSensitiveMasked || masked.isSensitiveMasked),
                correlationId: row.correlationId,
                metadata: masked.metadata,
                createdAt: row.createdAt,
            };
        });

        const queues = this.emailProducer ? await this.emailProducer.getQueueStats() : null;
        return { items, total, page, limit, queues };
    }

    async listQuickReplies(actor: AdminActorContext) {
        if (!actor?.email) throw new ForbiddenException();
        return this.quickReplyRepo.find({ order: { category: 'ASC', title: 'ASC' } });
    }

    async createQuickReply(
        actor: AdminActorContext,
        dto: { title: string; shortcut?: string; category?: string; body: string; accountId?: string | null },
    ) {
        const title = String(dto.title || '').trim().slice(0, 140);
        const body = String(dto.body || '').trim();
        if (!title || !body) {
            throw new BadRequestException('Título e conteúdo são obrigatórios.');
        }
        const entity = this.quickReplyRepo.create({
            title,
            shortcut: dto.shortcut ? String(dto.shortcut).trim().slice(0, 64) : null,
            category: dto.category ? String(dto.category).trim().slice(0, 64) : 'GENERAL',
            body,
            accountId: dto.accountId || null,
            createdBy: actor.email.toLowerCase(),
        });
        return this.quickReplyRepo.save(entity);
    }

    async deleteQuickReply(id: string) {
        const res = await this.quickReplyRepo.delete(id);
        if (!res.affected) {
            throw new NotFoundException('Resposta rápida não encontrada.');
        }
        return { deleted: true, id };
    }

    @OnEvent('mail.external.inbound')
    async handleExternalInbound(payload: {
        toEmail?: string;
        fromName: string;
        fromEmail: string;
        subject: string;
        bodyText: string;
        bodyHtml?: string | null;
        messageId?: string | null;
        inReplyTo?: string | null;
        source: string;
    }): Promise<void> {
        try {
            const targetAddress = extractEmailAddressOnly(payload.toEmail) || 'info@torexjournal.com';
            const account =
                (await this.mailAccountsService.findByAddress(targetAddress)) ||
                (await this.mailAccountsService.findByAddress('info@torexjournal.com'));
            if (!account) return;

            const sentAt = new Date();
            const snippet = buildSnippetFromBody(payload.bodyText, payload.bodyHtml || null, false);
            const thread = await this.imapSyncService.findOrCreateThreadForInbound({
                account,
                subject: payload.subject,
                fromEmail: payload.fromEmail,
                participants: [payload.fromEmail, account.address],
                inReplyToHeader: payload.inReplyTo || null,
                referencesHeaders: [],
                sentAt,
                snippet,
                source: payload.source,
            });

            await this.messageRepo.save(
                this.messageRepo.create({
                    threadId: thread.id,
                    accountId: account.id,
                    direction: 'INBOUND',
                    messageIdHeader: payload.messageId || null,
                    inReplyToHeader: payload.inReplyTo || null,
                    referencesHeaders: [],
                    fromName: payload.fromName,
                    fromEmail: payload.fromEmail,
                    to: [account.address],
                    cc: [],
                    bcc: [],
                    subject: payload.subject,
                    bodyText: payload.bodyText,
                    bodyHtml: payload.bodyHtml || null,
                    isBodyMasked: false,
                    isRead: false,
                    deliveryStatus: 'RECEIVED',
                    sentAt,
                }),
            );

            thread.messageCount = Number(thread.messageCount || 0) + 1;
            thread.unreadCount = Number(thread.unreadCount || 0) + 1;
            thread.lastMessageAt = sentAt;
            thread.snippet = snippet;
            await this.threadRepo.save(thread);

            this.eventEmitter?.emit('mail.message.received', {
                accountId: account.id,
                accountAddress: account.address,
                category: account.category,
                threadId: thread.id,
                fromEmail: payload.fromEmail,
                fromName: payload.fromName,
                subject: payload.subject,
                sentAt: sentAt.toISOString(),
            });
        } catch (err: any) {
            this.logger.warn(`Failed mirroring external inbound mail: ${err?.message || err}`);
        }
    }
}
