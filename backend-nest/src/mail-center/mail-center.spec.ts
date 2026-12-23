import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveMailQueueForEmail } from '../email/email-sender-identity.util';
import { EmailSuppressionService } from '../email/email-suppression.service';
import {
    buildForwardSubject,
    computeReplyAllRecipients,
    extractBounceRecipientFromText,
    maskSensitiveEmailMetadata,
    MAX_MAIL_ATTACHMENTS_TOTAL_BYTES,
    normalizeSubjectForThreading,
    parseEmailList,
    redactMessageForApi,
    validateAttachmentPolicy,
} from './mail-center.util';
import { DEFAULT_TOREX_MAILBOXES, MailAccountsService } from './mail-accounts.service';
import { MailCenterService } from './mail-center.service';

describe('Enterprise Mail Center', () => {
    describe('Threading, Reply / Reply All / Forward & BCC safety', () => {
        it('normalizes repeated reply/forward prefixes for consistent threading', () => {
            expect(normalizeSubjectForThreading('Re: Fwd: Enc: [2] Ajuda MT5')).toBe(
                '[2] ajuda mt5',
            );
            expect(normalizeSubjectForThreading('RE: re: Fw: Faturação')).toBe('faturação');
        });

        it('computes Reply All recipients excluding current mailbox address to prevent self-loop', () => {
            const res = computeReplyAllRecipients({
                originalFrom: 'Cliente <cliente@broker.com>',
                originalReplyTo: 'atendimento@broker.com',
                originalTo: ['support@torexjournal.com', 'info@torexjournal.com'],
                originalCc: ['billing@torexjournal.com', 'atendimento@broker.com'],
                currentAccountAddress: 'support@torexjournal.com',
            });

            expect(res.to).toEqual(['atendimento@broker.com']);
            expect(res.cc).toEqual(['info@torexjournal.com', 'billing@torexjournal.com']);
            expect(res.cc).not.toContain('support@torexjournal.com');
            expect(res.to).not.toContain('support@torexjournal.com');
        });

        it('builds Forward subject with Fwd: prefix without duplicating', () => {
            expect(buildForwardSubject('Relatório Mensal')).toBe('Fwd: Relatório Mensal');
            expect(buildForwardSubject('Fwd: Fwd: Relatório Mensal')).toBe('Fwd: Relatório Mensal');
            expect(buildForwardSubject('Enc: Comprovativo')).toBe('Fwd: Comprovativo');
        });

        it('parses and validates email lists for to/cc/bcc', () => {
            expect(parseEmailList('Alice <a@torex.com>, b@torex.com; a@torex.com')).toEqual([
                'a@torex.com',
                'b@torex.com',
            ]);
            expect(() => parseEmailList('not-an-email')).toThrow(BadRequestException);
        });

        it('never leaks BCC on inbound messages or unauthorized views', () => {
            const outbound = {
                direction: 'OUTBOUND',
                subject: 'Proposta',
                bodyText: 'Olá',
                bodyHtml: '<p>Olá</p>',
                bcc: ['ceo@torexjournal.com'],
                isBodyMasked: false,
            };
            expect(
                redactMessageForApi(outbound, { canViewBcc: false, maskSensitive: false }).bcc,
            ).toEqual([]);
            expect(
                redactMessageForApi(outbound, { canViewBcc: true, maskSensitive: false }).bcc,
            ).toEqual(['ceo@torexjournal.com']);

            const inbound = { ...outbound, direction: 'INBOUND' };
            expect(
                redactMessageForApi(inbound, { canViewBcc: true, maskSensitive: false }).bcc,
            ).toEqual([]);
        });
    });

    describe('Attachment validation (25 MB cap & dangerous extensions)', () => {
        it('accepts safe documents within 25 MB total and rejects executables/SVG/oversize', () => {
            expect(() =>
                validateAttachmentPolicy([
                    { filename: 'relatorio.pdf', mimeType: 'application/pdf', size: 2_000_000 },
                    { filename: 'chart.png', mimeType: 'image/png', size: 500_000 },
                    {
                        filename: 'trades.xlsx',
                        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                        size: 300_000,
                    },
                ]),
            ).not.toThrow();

            expect(() =>
                validateAttachmentPolicy([
                    { filename: 'malware.exe', mimeType: 'application/octet-stream', size: 1024 },
                ]),
            ).toThrow(BadRequestException);

            expect(() =>
                validateAttachmentPolicy([
                    { filename: 'xss.svg', mimeType: 'image/svg+xml', size: 1024 },
                ]),
            ).toThrow(BadRequestException);

            expect(() =>
                validateAttachmentPolicy([
                    {
                        filename: 'huge1.zip',
                        mimeType: 'application/zip',
                        size: MAX_MAIL_ATTACHMENTS_TOTAL_BYTES - 10,
                    },
                    { filename: 'huge2.pdf', mimeType: 'application/pdf', size: 100 },
                ]),
            ).toThrow(BadRequestException);
        });
    });

    describe('Sensitive Auth masking & DSN bounce parsing', () => {
        it('masks OTP codes, tokens, reset URLs, and sensitive metadata keys', () => {
            const masked = maskSensitiveEmailMetadata({
                category: 'AUTH_SECURITY',
                senderAddress: 'noreply@torexjournal.com',
                templateName: 'OTP_CODE',
                subject: 'Seu código é 482913 — https://torexjournal.com/reset?token=abc123',
                metadata: {
                    otp: '482913',
                    resetUrl: 'https://torexjournal.com/reset?token=abc',
                    bodyHtml: '<p>482913</p>',
                    durationMs: 120,
                },
            });

            expect(masked.isSensitiveMasked).toBe(true);
            expect(masked.subject).not.toContain('482913');
            expect(masked.subject).not.toContain('https://torexjournal.com/reset');
            expect(masked.metadata).toEqual({ durationMs: 120, redacted: true });

            const redactedMsg = redactMessageForApi(
                {
                    direction: 'INBOUND',
                    subject: 'Alerta 778899',
                    bodyText: 'Token secreto 778899',
                    bodyHtml: '<p>778899</p>',
                    bcc: [],
                    isBodyMasked: true,
                },
                { canViewBcc: true, maskSensitive: true },
            );
            expect(redactedMsg.bodyText).toBeNull();
            expect(redactedMsg.bodyHtml).toBeNull();
            expect(redactedMsg.subject).not.toContain('778899');
        });

        it('extracts bounced recipient email from DSN 550 bounce text', () => {
            const dsn = `
                Reporting-MTA: dns; mail.torexjournal.com
                Final-Recipient: rfc822; dead.user@example.com
                Action: failed
                Status: 5.1.1
                Diagnostic-Code: smtp; 550 5.1.1 User unknown
            `;
            expect(extractBounceRecipientFromText(dsn)).toBe('dead.user@example.com');
        });
    });

    describe('Inventory seed, AES-256-GCM encryption & RBAC', () => {
        const config = new ConfigService({
            NODE_ENV: 'test',
            JWT_SECRET: 'test-jwt-secret-key-at-least-32-characters-long',
            MAIL_CREDENTIAL_SECRET: 'test-mail-credential-secret-32-chars-ok',
        });

        it('defines all 17 required mailboxes across the 5 modules', () => {
            expect(DEFAULT_TOREX_MAILBOXES).toHaveLength(17);
            const addresses = DEFAULT_TOREX_MAILBOXES.map((m) => m.address);
            for (const expected of [
                'dercio@torexjournal.com',
                'helidio@torexjournal.com',
                'bernado@torexjournal.com',
                'team@torexjournal.com',
                'info@torexjournal.com',
                'support@torexjournal.com',
                'sales@torexjournal.com',
                'billing@torexjournal.com',
                'privacy@torexjournal.com',
                'noreply@torexjournal.com',
                'security@torexjournal.com',
                'notifications@torexjournal.com',
                'reports@torexjournal.com',
                'ai@torexjournal.com',
                'backtest@torexjournal.com',
                'news@news.torexjournal.com',
                'unsubscribe@torexjournal.com',
            ]) {
                expect(addresses).toContain(expected);
            }
        });

        it('encrypts and decrypts IMAP/SMTP passwords with AES-256-GCM AAD and never returns plaintext in sanitizeAccount', () => {
            const service = new MailAccountsService({} as any, {} as any, {} as any, config);
            const cipher = service.encryptCredential('S3cr3tMailboxPass!', 'support@torexjournal.com');
            expect(cipher.startsWith('v3:mail_v1:')).toBe(true);
            expect(cipher).not.toContain('S3cr3tMailboxPass!');
            expect(service.decryptCredential(cipher, 'support@torexjournal.com')).toBe(
                'S3cr3tMailboxPass!',
            );
            // Cross-account AAD mismatch must fail decryption
            expect(service.decryptCredential(cipher, 'billing@torexjournal.com')).toBeNull();

            const sanitized: any = service.sanitizeAccount({
                id: 'acc-1',
                address: 'support@torexjournal.com',
                displayName: 'Support',
                category: 'SHARED_INBOX',
                imapPassEncrypted: cipher,
                smtpPassEncrypted: cipher,
                canReceiveImap: true,
                canSendSmtp: true,
                isSendOnly: false,
                maskSensitiveBody: false,
                imapHost: 'mail.torexjournal.com',
                imapPort: 993,
                imapSecure: true,
                smtpHost: 'mail.torexjournal.com',
                smtpPort: 587,
                smtpSecure: false,
                rateLimitPerMinute: 40,
                isActive: true,
            } as any);

            expect(sanitized.hasImapCredentials).toBe(true);
            expect(sanitized.hasSmtpCredentials).toBe(true);
            expect(sanitized.imapPassEncrypted).toBeUndefined();
            expect(sanitized.smtpPassEncrypted).toBeUndefined();
        });

        it('enforces RBAC: team@ visible to all, personal TEAM box only to owner, SUPER_ADMIN sees all', async () => {
            const permRepo = { findOne: jest.fn().mockResolvedValue(null) };
            const accountsMap: Record<string, any> = {
                'acc-dercio': {
                    id: 'acc-dercio',
                    address: 'dercio@torexjournal.com',
                    category: 'TEAM',
                    ownerAdminEmail: 'dercio@torexjournal.com',
                    canSendSmtp: true,
                    isSendOnly: false,
                },
                'acc-bernado': {
                    id: 'acc-bernado',
                    address: 'bernado@torexjournal.com',
                    category: 'TEAM',
                    ownerAdminEmail: 'bernado@torexjournal.com',
                    canSendSmtp: true,
                    isSendOnly: false,
                },
                'acc-team': {
                    id: 'acc-team',
                    address: 'team@torexjournal.com',
                    category: 'TEAM',
                    ownerAdminEmail: null,
                    canSendSmtp: true,
                    isSendOnly: false,
                },
                'acc-billing': {
                    id: 'acc-billing',
                    address: 'billing@torexjournal.com',
                    category: 'SHARED_INBOX',
                    ownerAdminEmail: null,
                    canSendSmtp: true,
                    isSendOnly: false,
                },
            };
            const accountRepo = {
                findOne: jest.fn().mockImplementation(async ({ where }: any) => accountsMap[where.id] || null),
            };
            const service = new MailAccountsService(accountRepo as any, permRepo as any, {} as any, config);

            // Owner accesses own mailbox
            await expect(
                service.assertAccountAccess(
                    { email: 'dercio@torexjournal.com', adminType: 'AGENT' },
                    'acc-dercio',
                    'send',
                ),
            ).resolves.toMatchObject({ address: 'dercio@torexjournal.com' });

            // team@ visible to AGENT (read+send) and AUDITOR (read-only)
            await expect(
                service.assertAccountAccess(
                    { email: 'bernado@torexjournal.com', adminType: 'AGENT' },
                    'acc-team',
                    'send',
                ),
            ).resolves.toMatchObject({ address: 'team@torexjournal.com' });
            await expect(
                service.assertAccountAccess(
                    { email: 'auditor@torexjournal.com', adminType: 'AUDITOR' },
                    'acc-team',
                    'read',
                ),
            ).resolves.toMatchObject({ address: 'team@torexjournal.com' });
            await expect(
                service.assertAccountAccess(
                    { email: 'auditor@torexjournal.com', adminType: 'AUDITOR' },
                    'acc-team',
                    'send',
                ),
            ).rejects.toThrow(ForbiddenException);

            // Other colleague's personal mailbox blocked for BOTH AGENT and AUDITOR
            await expect(
                service.assertAccountAccess(
                    { email: 'helidio@torexjournal.com', adminType: 'AGENT' },
                    'acc-dercio',
                    'read',
                ),
            ).rejects.toThrow(ForbiddenException);
            await expect(
                service.assertAccountAccess(
                    { email: 'auditor@torexjournal.com', adminType: 'AUDITOR' },
                    'acc-bernado',
                    'read',
                ),
            ).rejects.toThrow(ForbiddenException);

            // SUPER_ADMIN sees all mailboxes
            await expect(
                service.assertAccountAccess(
                    { email: 'admin@torexjournal.com', adminType: 'SUPER_ADMIN' },
                    'acc-bernado',
                    'read',
                ),
            ).resolves.toMatchObject({ address: 'bernado@torexjournal.com' });

            // Shared inbox without permission blocked for AGENT
            await expect(
                service.assertAccountAccess(
                    { email: 'dercio@torexjournal.com', adminType: 'AGENT' },
                    'acc-billing',
                    'read',
                ),
            ).rejects.toThrow(ForbiddenException);
        });
    });

    describe('Priority BullMQ Queue Routing & Forward Attachment Reuse', () => {
        it('routes auth, reports, marketing, and transactional emails to separate BullMQ queues', () => {
            expect(resolveMailQueueForEmail({ templateName: 'OTP_CODE' })).toBe(
                'mail-critical-auth',
            );
            expect(resolveMailQueueForEmail({ templateName: 'PASSWORD_RECOVERY' })).toBe(
                'mail-critical-auth',
            );
            expect(resolveMailQueueForEmail({ senderRole: 'security' })).toBe(
                'mail-critical-auth',
            );
            expect(resolveMailQueueForEmail({ templateName: 'WEEKLY_SUMMARY' })).toBe(
                'mail-reports',
            );
            expect(resolveMailQueueForEmail({ senderRole: 'reports' })).toBe('mail-reports');
            expect(
                resolveMailQueueForEmail({
                    templateName: 'LIFECYCLE_REENGAGEMENT',
                    channelClass: 'marketing',
                }),
            ).toBe('mail-marketing');
            expect(resolveMailQueueForEmail({ senderRole: 'news' })).toBe('mail-marketing');
            expect(resolveMailQueueForEmail({ templateName: 'PAYMENT_SUCCESS' })).toBe(
                'mail-transactional',
            );
            expect(resolveMailQueueForEmail({ senderRole: 'ai' })).toBe('mail-transactional');
            expect(resolveMailQueueForEmail({ senderRole: 'backtest' })).toBe('mail-transactional');
        });

        it('blocks hard-bounced and opted-out recipients in EmailSuppressionService', async () => {
            const store = new Map<string, any>([
                [
                    'bounced@example.com',
                    { email: 'bounced@example.com', reason: 'HARD_BOUNCE', scope: 'ALL', isActive: true },
                ],
                [
                    'optout@example.com',
                    {
                        email: 'optout@example.com',
                        reason: 'OPT_OUT_MARKETING',
                        scope: 'MARKETING',
                        isActive: true,
                    },
                ],
            ]);
            const repo = {
                findOne: jest.fn(async ({ where }: any) => store.get(where.email) || null),
            };
            const sup = new EmailSuppressionService(repo as any);

            expect((await sup.isSuppressed('bounced@example.com', 'marketing')).suppressed).toBe(
                true,
            );
            expect((await sup.isSuppressed('bounced@example.com', 'transactional')).suppressed).toBe(
                true,
            );
            expect((await sup.isSuppressed('optout@example.com', 'marketing')).suppressed).toBe(
                true,
            );
            expect((await sup.isSuppressed('optout@example.com', 'transactional')).suppressed).toBe(
                false,
            );
        });

        it('forwards original attachments reading storageKey without re-upload', async () => {
            const account = {
                id: 'acc-sup',
                address: 'support@torexjournal.com',
                displayName: 'Suporte',
                category: 'SHARED_INBOX',
                canSendSmtp: true,
                isSendOnly: false,
                isActive: true,
            };
            const storageService = {
                readPrivateObjectBuffer: jest.fn().mockResolvedValue(Buffer.from('PDFDATA')),
            };
            const smtpService = {
                sendFromAccount: jest.fn().mockResolvedValue({
                    messageId: '<fwd-1@torexjournal.com>',
                    accepted: ['dest@example.com'],
                    rejected: [],
                }),
            };
            const accountsService = {
                assertAccountAccess: jest.fn().mockResolvedValue(account),
            };
            const messageRepo = {
                findOne: jest.fn().mockResolvedValue({
                    id: 'msg-orig',
                    accountId: 'acc-sup',
                    subject: 'Contrato',
                    messageIdHeader: '<orig-1@example.com>',
                    referencesHeaders: [],
                }),
                create: jest.fn((v) => ({ id: 'msg-fwd', ...v })),
                save: jest.fn(async (v) => v),
            };
            const attachmentRepo = {
                find: jest.fn().mockResolvedValue([]),
                findOne: jest.fn().mockResolvedValue({
                    id: 'att-orig',
                    accountId: 'acc-sup',
                    filename: 'contrato.pdf',
                    mimeType: 'application/pdf',
                    size: 7,
                    storageKey: 'private/mail-attachments/acc-sup/contrato.pdf',
                    storageProvider: 'local-signed',
                    contentId: null,
                    isInline: false,
                    sha256: 'abc',
                }),
                create: jest.fn((v) => v),
                save: jest.fn(async (v) => v),
            };
            const threadRepo = {
                findOne: jest.fn().mockResolvedValue(null),
                create: jest.fn((v) => ({ id: 'th-new', ...v })),
                save: jest.fn(async (v) => v),
            };
            const logRepo = {
                create: jest.fn((v) => v),
                save: jest.fn(async (v) => v),
            };

            const center = new MailCenterService(
                {} as any,
                threadRepo as any,
                messageRepo as any,
                attachmentRepo as any,
                logRepo as any,
                {} as any,
                accountsService as any,
                smtpService as any,
                {} as any,
                storageService as any,
            );

            const res = await center.sendMessage(
                { email: 'dercio@torexjournal.com', adminType: 'SUPER_ADMIN' },
                {
                    mode: 'FORWARD',
                    accountId: 'acc-sup',
                    replyToMessageId: 'msg-orig',
                    to: ['dest@example.com'],
                    bodyText: 'Segue em anexo.',
                    forwardAttachmentIds: ['att-orig'],
                },
            );

            expect(res.ok).toBe(true);
            expect(storageService.readPrivateObjectBuffer).toHaveBeenCalledWith(
                'private/mail-attachments/acc-sup/contrato.pdf',
            );
            expect(smtpService.sendFromAccount).toHaveBeenCalledWith(
                expect.objectContaining({
                    subject: 'Fwd: Contrato',
                    attachments: [
                        expect.objectContaining({
                            filename: 'contrato.pdf',
                            content: Buffer.from('PDFDATA'),
                        }),
                    ],
                }),
            );
            expect(attachmentRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    storageKey: 'private/mail-attachments/acc-sup/contrato.pdf',
                    messageId: 'msg-fwd',
                }),
            );
        });
    });
});
