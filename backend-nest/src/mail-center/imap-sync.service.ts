import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import * as path from 'path';
import { In, Repository } from 'typeorm';
import { CloudflareR2StorageService } from '../common/security/cloudflare-r2-storage.service';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { EmailSuppressionService } from '../email/email-suppression.service';
import { MailAccountEntity } from './entities/mail-account.entity';
import { MailAttachmentEntity } from './entities/mail-attachment.entity';
import { MailLogEntity } from './entities/mail-log.entity';
import { MailMessageEntity } from './entities/mail-message.entity';
import { MailThreadEntity } from './entities/mail-thread.entity';
import { MailAccountsService } from './mail-accounts.service';
import {
    BLOCKED_ATTACHMENT_EXTENSIONS,
    buildSnippetFromBody,
    extractBounceRecipientFromText,
    extractEmailAddressOnly,
    MAX_MAIL_ATTACHMENTS_TOTAL_BYTES,
    normalizeMessageIdHeader,
    normalizeReferencesList,
    normalizeSubjectForThreading,
    redactSensitiveSubject,
    sanitizeAttachmentFilename,
} from './mail-center.util';

function extractAddressesFromMailparserField(field: any): string[] {
    if (!field) return [];
    const list = Array.isArray(field) ? field : [field];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of list) {
        const values = Array.isArray(item?.value) ? item.value : [];
        for (const v of values) {
            const addr = extractEmailAddressOnly(v?.address);
            if (addr && addr.includes('@') && !seen.has(addr)) {
                seen.add(addr);
                out.push(addr);
            }
        }
    }
    return out;
}

@Injectable()
export class ImapSyncService implements OnModuleInit {
    private readonly logger = new Logger(ImapSyncService.name);
    private isCronRunning = false;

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
        private readonly mailAccountsService: MailAccountsService,
        private readonly storageService: CloudflareR2StorageService,
        private readonly configService: ConfigService,
        @Optional() private readonly redisSecurity?: RedisSecurityService,
        @Optional() private readonly suppressionService?: EmailSuppressionService,
        @Optional() private readonly eventEmitter?: EventEmitter2,
    ) {}

    private formatImapError(err: any): string {
        const parts = [err?.responseText, err?.code, err?.message]
            .map((p) => (p ? String(p).trim() : ''))
            .filter(Boolean);
        return (Array.from(new Set(parts)).join(' — ') || 'Erro IMAP desconhecido').slice(0, 500);
    }

    private isSyncEnabled(): boolean {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return false;
        if (process.env.NODE_ENV === 'test') return false;
        const raw = this.configService.get<string>('MAIL_IMAP_SYNC_ENABLED');
        if (raw === undefined || raw === null || String(raw).trim() === '') {
            return true;
        }
        const flag = String(raw).trim().toLowerCase();
        return flag !== 'false' && flag !== '0' && flag !== 'no';
    }

    async onModuleInit(): Promise<void> {
        if (process.env.MT5_DEDICATED_SERVER === 'true' || process.env.NODE_ENV === 'test') {
            return;
        }
        const enabled = this.isSyncEnabled();
        if (!enabled) {
            this.logger.warn(
                'IMAP sync está explicitamente desativado via MAIL_IMAP_SYNC_ENABLED=false.',
            );
            return;
        }
        try {
            const accounts = await this.mailAccountsService.listAllActiveImapAccounts();
            const withCreds = accounts.filter(
                (a) => Boolean(this.mailAccountsService.resolveImapCredentials(a).pass),
            );
            this.logger.log(
                `IMAP Sync ativo: ${withCreds.length}/${accounts.length} caixas IMAP com credenciais configuradas.`,
            );
            if (withCreds.length > 0) {
                const timer = setTimeout(() => {
                    void this.scheduledSyncAllAccounts().catch(() => {});
                }, 10_000);
                timer.unref?.();
            }
        } catch (err: any) {
            this.logger.warn(`Aviso no bootstrap IMAP Sync: ${err?.message || err}`);
        }
    }

    @Cron(CronExpression.EVERY_MINUTE)
    async scheduledSyncAllAccounts(): Promise<void> {
        if (!this.isSyncEnabled() || this.isCronRunning) return;
        this.isCronRunning = true;
        try {
            const accounts = await this.mailAccountsService.listAllActiveImapAccounts();
            for (const acc of accounts) {
                const creds = this.mailAccountsService.resolveImapCredentials(acc);
                if (!creds.pass) continue;
                await this.syncAccount(acc).catch((err) => {
                    this.logger.warn(
                        `IMAP sync failed for ${acc.address}: ${this.formatImapError(err)}`,
                    );
                });
            }
        } finally {
            this.isCronRunning = false;
        }
    }

    async syncAccessibleAccounts(accountIds: string[]): Promise<{
        totalSynced: number;
        results: Array<{ address: string; synced: number; error?: string }>;
    }> {
        const results: Array<{ address: string; synced: number; error?: string }> = [];
        let totalSynced = 0;
        const allowed = new Set(accountIds);
        const accounts = await this.mailAccountsService.listAllActiveImapAccounts();
        for (const acc of accounts) {
            if (!allowed.has(acc.id)) continue;
            const res = await this.syncAccount(acc);
            totalSynced += res.synced;
            results.push({
                address: acc.address,
                synced: res.synced,
                ...(res.error ? { error: res.error } : {}),
            });
        }
        return { totalSynced, results };
    }

    async testConnection(account: MailAccountEntity): Promise<{ ok: boolean; detail: string; messages?: number }> {
        const creds = this.mailAccountsService.resolveImapCredentials(account);
        if (!creds.pass) {
            return {
                ok: false,
                detail: `Credenciais IMAP não configuradas para ${account.address}.`,
            };
        }
        const client = new ImapFlow({
            host: creds.host,
            port: creds.port,
            secure: creds.secure,
            auth: { user: creds.user, pass: creds.pass },
            logger: false,
            connectionTimeout: 15_000,
            greetingTimeout: 15_000,
            socketTimeout: 30_000,
            tls: {
                rejectUnauthorized: process.env.IMAP_TLS_REJECT_UNAUTHORIZED !== 'false',
            },
        });
        try {
            await client.connect();
            const status = await client.status('INBOX', { messages: true, unseen: true });
            await client.logout();
            const msgCount = status && typeof status === 'object' ? (status.messages ?? 0) : 0;
            const unseenCount = status && typeof status === 'object' ? (status.unseen ?? 0) : 0;
            return {
                ok: true,
                messages: msgCount,
                detail: `IMAP conectado em ${creds.host}:${creds.port} (INBOX: ${msgCount} mensagens, ${unseenCount} não lidas).`,
            };
        } catch (err: any) {
            try {
                client.close();
            } catch {
                // ignore
            }
            const detail = this.formatImapError(err);
            this.logger.warn(`IMAP test failed for ${account.address} (${creds.host}:${creds.port}): ${detail}`);
            return {
                ok: false,
                detail,
            };
        }
    }

    async syncAccountById(accountId: string): Promise<{
        synced: number;
        lastSyncedUid: number;
        error?: string;
    }> {
        const account = await this.accountRepo.findOne({ where: { id: accountId } });
        if (!account) {
            return { synced: 0, lastSyncedUid: 0, error: 'Caixa não encontrada.' };
        }
        return this.syncAccount(account);
    }

    async syncAccount(account: MailAccountEntity): Promise<{
        synced: number;
        lastSyncedUid: number;
        error?: string;
    }> {
        const creds = this.mailAccountsService.resolveImapCredentials(account);
        if (!creds.pass) {
            return {
                synced: 0,
                lastSyncedUid: Number(account.lastSyncedUid || 0),
                error: 'Credenciais IMAP não configuradas.',
            };
        }

        const runSync = async () => {
            const client = new ImapFlow({
                host: creds.host,
                port: creds.port,
                secure: creds.secure,
                auth: { user: creds.user, pass: creds.pass! },
                logger: false,
                connectionTimeout: 15_000,
                greetingTimeout: 15_000,
                socketTimeout: 30_000,
                tls: {
                    rejectUnauthorized: process.env.IMAP_TLS_REJECT_UNAUTHORIZED !== 'false',
                },
            });

            let synced = 0;
            let highestUid = Number(account.lastSyncedUid || 0);

            try {
                await client.connect();
                const lock = await client.getMailboxLock('INBOX');
                try {
                    const currentValidity =
                        client.mailbox && typeof client.mailbox === 'object'
                            ? String(client.mailbox.uidValidity || '')
                            : '';
                    const existsCount =
                        client.mailbox && typeof client.mailbox === 'object'
                            ? Number(client.mailbox.exists || 0)
                            : 0;
                    if (account.uidValidity && currentValidity && account.uidValidity !== currentValidity) {
                        highestUid = 0;
                    }

                    if (existsCount > 0) {
                        const searchRange = highestUid > 0 ? `${highestUid + 1}:*` : '1:*';
                        const fetched: Array<{ uid: number; source: Buffer; flags: Set<string> }> = [];

                        for await (const msg of client.fetch(
                            searchRange,
                            { uid: true, flags: true, source: true },
                            { uid: true },
                        )) {
                            if (msg.uid <= highestUid) continue;
                            if (msg.source) {
                                fetched.push({
                                    uid: msg.uid,
                                    source: msg.source,
                                    flags: msg.flags || new Set<string>(),
                                });
                            }
                            if (fetched.length >= 50) break;
                        }

                        fetched.sort((a, b) => a.uid - b.uid);

                        for (const rawItem of fetched) {
                            await this.ingestRawImapMessage(
                                account,
                                rawItem.uid,
                                rawItem.source,
                                rawItem.flags,
                                'INBOX',
                                'INBOUND',
                            );
                            if (rawItem.uid > highestUid) {
                                highestUid = rawItem.uid;
                            }
                            synced += 1;
                        }
                    }

                    account.lastSyncedUid = highestUid;
                    if (currentValidity) account.uidValidity = currentValidity;
                    account.lastSyncedAt = new Date();
                    account.lastSyncError = null;
                    await this.accountRepo.save(account);
                } finally {
                    lock.release();
                }

                // Also sync Sent mailbox (best-effort) so messages sent from webmail/clients appear under Enviados
                try {
                    const mailboxes = await client.list();
                    const sentBox = mailboxes.find(
                        (m) =>
                            m.specialUse === '\\Sent' ||
                            /^(sent|sent items|sent messages|enviados|inbox\.sent)$/i.test(m.path),
                    );
                    if (sentBox?.path) {
                        const sentLock = await client.getMailboxLock(sentBox.path);
                        try {
                            const sentExists =
                                client.mailbox && typeof client.mailbox === 'object'
                                    ? Number(client.mailbox.exists || 0)
                                    : 0;
                            if (sentExists > 0) {
                                const startSeq = Math.max(1, sentExists - 29);
                                const sentFetched: Array<{ uid: number; source: Buffer; flags: Set<string> }> = [];
                                for await (const msg of client.fetch(
                                    `${startSeq}:*`,
                                    { uid: true, flags: true, source: true },
                                )) {
                                    if (msg.source) {
                                        sentFetched.push({
                                            uid: msg.uid,
                                            source: msg.source,
                                            flags: msg.flags || new Set<string>(),
                                        });
                                    }
                                }
                                sentFetched.sort((a, b) => a.uid - b.uid);
                                for (const rawItem of sentFetched) {
                                    const created = await this.ingestRawImapMessage(
                                        account,
                                        rawItem.uid,
                                        rawItem.source,
                                        rawItem.flags,
                                        sentBox.path,
                                        'OUTBOUND',
                                    );
                                    if (created) synced += 1;
                                }
                            }
                        } finally {
                            sentLock.release();
                        }
                    }
                } catch (sentErr: any) {
                    this.logger.debug(
                        `Sent folder sync skipped for ${account.address}: ${this.formatImapError(sentErr)}`,
                    );
                }

                await client.logout().catch(() => {});
                if (synced > 0) {
                    this.logger.log(`IMAP sync ${account.address}: ${synced} nova(s) mensagem(ns) (lastUid=${highestUid}).`);
                }
                return { synced, lastSyncedUid: highestUid };
            } catch (err: any) {
                const msg = this.formatImapError(err);
                this.logger.warn(
                    `IMAP sync erro em ${account.address} (${creds.host}:${creds.port}): ${msg}`,
                );
                account.lastSyncError = msg;
                await this.accountRepo.save(account).catch(() => {});
                try {
                    client.close();
                } catch {
                    // ignore
                }
                return { synced, lastSyncedUid: highestUid, error: msg };
            }
        };

        if (this.redisSecurity) {
            const lockedResult = await this.redisSecurity.withLock(
                `mail:imap:sync:${account.id}`,
                120_000,
                runSync,
            );
            return (
                lockedResult?.result || {
                    synced: 0,
                    lastSyncedUid: Number(account.lastSyncedUid || 0),
                }
            );
        }

        return runSync();
    }

    async findOrCreateThreadForInbound(params: {
        account: MailAccountEntity;
        subject: string;
        fromEmail: string;
        participants: string[];
        inReplyToHeader: string | null;
        referencesHeaders: string[];
        sentAt: Date;
        snippet: string;
        source?: string;
        initialFolder?: 'INBOX' | 'SENT';
    }): Promise<MailThreadEntity> {
        const candidateIds = Array.from(
            new Set([
                ...(params.inReplyToHeader ? [params.inReplyToHeader] : []),
                ...(params.referencesHeaders || []),
            ]),
        ).filter(Boolean);

        if (candidateIds.length > 0) {
            const matchedMsg = await this.messageRepo.findOne({
                where: {
                    accountId: params.account.id,
                    messageIdHeader: In(candidateIds),
                },
                order: { sentAt: 'DESC' },
            });
            if (matchedMsg) {
                const thread = await this.threadRepo.findOne({
                    where: { id: matchedMsg.threadId },
                });
                if (thread) return thread;
            }
        }

        const normSubject = normalizeSubjectForThreading(params.subject);
        const recentThreads = await this.threadRepo.find({
            where: {
                accountId: params.account.id,
                normalizedSubject: normSubject,
            },
            order: { lastMessageAt: 'DESC' },
            take: 5,
        });
        const thirtyDaysAgo = Date.now() - 30 * 86_400_000;
        for (const t of recentThreads) {
            if (new Date(t.lastMessageAt).getTime() < thirtyDaysAgo) continue;
            const existingParticipants = new Set((t.participants || []).map((p) => p.toLowerCase()));
            if (existingParticipants.has(params.fromEmail.toLowerCase())) {
                return t;
            }
        }

        const thread = this.threadRepo.create({
            accountId: params.account.id,
            subject: (params.subject || '(Sem assunto)').slice(0, 500),
            normalizedSubject: normSubject,
            snippet: params.snippet,
            participants: params.participants,
            folder: params.initialFolder || 'INBOX',
            status: 'OPEN',
            unreadCount: 0,
            messageCount: 0,
            hasAttachments: false,
            source: params.source || 'IMAP',
            tags: [],
            lastMessageAt: params.sentAt,
        });
        return this.threadRepo.save(thread);
    }

    private async ingestRawImapMessage(
        account: MailAccountEntity,
        uid: number,
        rawSource: Buffer,
        flags: Set<string>,
        imapFolder = 'INBOX',
        direction: 'INBOUND' | 'OUTBOUND' = 'INBOUND',
    ): Promise<boolean> {
        const parsed = await simpleParser(rawSource);
        const messageIdHeader = normalizeMessageIdHeader(parsed.messageId);
        const inReplyToHeader = normalizeMessageIdHeader(parsed.inReplyTo);
        const referencesHeaders = normalizeReferencesList(parsed.references as any);

        if (messageIdHeader) {
            const dup = await this.messageRepo.findOne({
                where: { accountId: account.id, messageIdHeader },
                select: ['id'],
            });
            if (dup) return false;
        }
        const dupUid = await this.messageRepo.findOne({
            where: { accountId: account.id, imapFolder, imapUid: uid },
            select: ['id'],
        });
        if (dupUid) return false;

        const firstFrom = parsed.from?.value?.[0];
        const fromEmail = extractEmailAddressOnly(firstFrom?.address) || 'unknown@unknown.invalid';
        const fromName = String(firstFrom?.name || fromEmail.split('@')[0] || 'Remetente').slice(0, 200);
        const replyTo = extractAddressesFromMailparserField(parsed.replyTo)[0] || null;
        const toList = extractAddressesFromMailparserField(parsed.to);
        const ccList = extractAddressesFromMailparserField(parsed.cc);
        const rawSubject = String(parsed.subject || '(Sem assunto)').trim().slice(0, 500);
        const sentAt = parsed.date ? new Date(parsed.date) : new Date();
        const isSeen = direction === 'OUTBOUND' ? true : flags.has('\\Seen');
        const maskBody = Boolean(account.maskSensitiveBody || account.category === 'AUTH_SECURITY');

        const rawText = typeof parsed.text === 'string' ? parsed.text : '';
        const rawHtml = typeof parsed.html === 'string' ? parsed.html : null;

        if (direction === 'INBOUND' && account.address === 'unsubscribe@torexjournal.com' && this.suppressionService) {
            await this.suppressionService
                .recordSuppression({
                    email: fromEmail,
                    reason: 'OPT_OUT_MARKETING',
                    scope: 'MARKETING',
                    source: 'IMAP_UNSUBSCRIBE_MAILBOX',
                    diagnosticMessage: `Inbound unsubscribe request: ${rawSubject.slice(0, 120)}`,
                })
                .catch(() => {});
        }

        if (
            direction === 'INBOUND' &&
            this.suppressionService &&
            (/mailer-daemon@|postmaster@/i.test(fromEmail) ||
                /delivery status notification|undelivered mail|mail delivery failed/i.test(rawSubject))
        ) {
            if (/550|5\.1\.1|5\.1\.10|user unknown|mailbox unavailable|no such user/i.test(rawText)) {
                const bouncedAddr = extractBounceRecipientFromText(rawText);
                if (bouncedAddr && bouncedAddr !== account.address) {
                    await this.suppressionService
                        .recordSuppression({
                            email: bouncedAddr,
                            reason: 'HARD_BOUNCE',
                            scope: 'ALL',
                            source: 'IMAP_DSN_BOUNCE',
                            smtpCode: 550,
                            diagnosticMessage: rawSubject.slice(0, 200),
                        })
                        .catch(() => {});
                }
            }
        }

        const participants = Array.from(
            new Set([fromEmail, ...toList, ...ccList].filter((e) => e && e.includes('@'))),
        );
        const displaySubject = maskBody ? redactSensitiveSubject(rawSubject) : rawSubject;
        const snippet = buildSnippetFromBody(rawText, rawHtml, maskBody);

        const thread = await this.findOrCreateThreadForInbound({
            account,
            subject: displaySubject,
            fromEmail,
            participants,
            inReplyToHeader,
            referencesHeaders,
            sentAt,
            snippet,
            source: 'IMAP',
            initialFolder: direction === 'OUTBOUND' ? 'SENT' : 'INBOX',
        });

        const msgEntity = this.messageRepo.create({
            threadId: thread.id,
            accountId: account.id,
            direction,
            imapUid: uid,
            imapFolder,
            messageIdHeader,
            inReplyToHeader,
            referencesHeaders,
            fromName,
            fromEmail,
            replyTo,
            to: toList.length > 0 ? toList : [account.address],
            cc: ccList,
            bcc: [],
            subject: displaySubject,
            bodyText: maskBody ? null : rawText.slice(0, 150_000) || null,
            bodyHtml: maskBody ? null : rawHtml ? rawHtml.slice(0, 300_000) : null,
            isBodyMasked: maskBody,
            isRead: isSeen,
            deliveryStatus: direction === 'OUTBOUND' ? 'SENT' : 'RECEIVED',
            sentAt,
        });
        const savedMsg = await this.messageRepo.save(msgEntity);

        let savedAttachmentCount = 0;
        if (!maskBody && Array.isArray(parsed.attachments) && parsed.attachments.length > 0) {
            let cumulativeBytes = 0;
            for (const att of parsed.attachments) {
                if (!att?.content || !Buffer.isBuffer(att.content)) continue;
                const size = att.content.length;
                if (size <= 0 || cumulativeBytes + size > MAX_MAIL_ATTACHMENTS_TOTAL_BYTES) {
                    continue;
                }
                const safeFilename = sanitizeAttachmentFilename(att.filename);
                const ext = path.extname(safeFilename).toLowerCase();
                if (ext && BLOCKED_ATTACHMENT_EXTENSIONS.has(ext)) {
                    this.logger.warn(
                        `Skipped blocked inbound attachment "${safeFilename}" on ${account.address}`,
                    );
                    continue;
                }
                try {
                    const stored = await this.storageService.uploadPrivateMailAttachment({
                        accountId: account.id,
                        buffer: att.content,
                        filename: safeFilename,
                        contentType: att.contentType || 'application/octet-stream',
                    });
                    await this.attachmentRepo.save(
                        this.attachmentRepo.create({
                            messageId: savedMsg.id,
                            accountId: account.id,
                            filename: safeFilename,
                            mimeType: stored.contentType,
                            size: stored.sizeBytes,
                            storageKey: stored.key,
                            storageProvider: stored.provider,
                            contentId: att.cid ? String(att.cid).replace(/^<|>$/g, '').slice(0, 255) : null,
                            isInline: att.contentDisposition === 'inline' || Boolean(att.cid),
                            sha256: stored.sha256,
                        }),
                    );
                    cumulativeBytes += size;
                    savedAttachmentCount += 1;
                } catch (err: any) {
                    this.logger.warn(
                        `Failed storing inbound attachment "${safeFilename}": ${err?.message || err}`,
                    );
                }
            }
        }

        thread.participants = Array.from(new Set([...(thread.participants || []), ...participants]));
        thread.messageCount = Number(thread.messageCount || 0) + 1;
        if (!isSeen) {
            thread.unreadCount = Number(thread.unreadCount || 0) + 1;
        }
        if (savedAttachmentCount > 0) {
            thread.hasAttachments = true;
        }
        if (sentAt >= new Date(thread.lastMessageAt)) {
            thread.lastMessageAt = sentAt;
            thread.snippet = snippet;
        }
        if (thread.folder === 'ARCHIVE' || thread.status === 'RESOLVED') {
            thread.folder = 'INBOX';
            thread.status = 'OPEN';
        }
        await this.threadRepo.save(thread);

        if (maskBody) {
            await this.logRepo
                .save(
                    this.logRepo.create({
                        accountId: account.id,
                        senderAddress: fromEmail,
                        recipientEmail: account.address,
                        category: 'AUTH_SECURITY',
                        queueName: 'imap-inbound',
                        templateName: 'INBOUND_SECURITY_MASKED',
                        subject: displaySubject,
                        messageIdHeader,
                        status: 'DELIVERED',
                        isSensitiveMasked: true,
                        metadata: { direction: 'INBOUND', redacted: true },
                    }),
                )
                .catch(() => {});
        }

        this.eventEmitter?.emit('mail.message.received', {
            accountId: account.id,
            accountAddress: account.address,
            category: account.category,
            threadId: thread.id,
            messageId: savedMsg.id,
            fromEmail,
            fromName,
            subject: displaySubject,
            sentAt: sentAt.toISOString(),
        });
        return true;
    }
}
