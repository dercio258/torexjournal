import { ConfigService } from '@nestjs/config';
import {
    buildListUnsubscribeHeaders,
    getEmailChannelClass,
    isPermanentHardBounceError,
    isUserSuppressedForChannel,
    signUnsubscribeToken,
    verifyUnsubscribeToken,
} from './email-deliverability.util';
import { EmailService } from './email.service';
import { EmailUnsubscribeService } from './email-unsubscribe.service';
import {
    pickPersonalAdvisorForUser,
    resolveSenderIdentity,
} from './email-sender-identity.util';

describe('Email Deliverability (RFC 8058, Suppression, Hard Bounce & Auto-Locale)', () => {
    const createConfigService = (overrides: Record<string, string> = {}) =>
        ({
            get: (key: string) => {
                const defaults: Record<string, string> = {
                    JWT_SECRET: 'unit-test-jwt-secret-key-at-least-32-chars',
                    EMAIL_UNSUBSCRIBE_SECRET: 'unit-test-unsub-secret-key-32-chars',
                    BASE_URL: 'https://api.torexjournal.com',
                    FRONTEND_URL: 'https://torexjournal.com',
                    MAIL_USER: 'noreply@torexjournal.com',
                    MAIL_PASS: 'smtp-secret-pass',
                    MAIL_FROM: '"Torex Journal" <noreply@torexjournal.com>',
                    MAIL_MARKETING_FROM: '"Torex Journal" <news@news.torexjournal.com>',
                    MAIL_UNSUBSCRIBE_EMAIL: 'unsubscribe@torexjournal.com',
                    ...overrides,
                };
                return defaults[key];
            },
        }) as unknown as ConfigService;

    it('signs and verifies unsubscribe tokens while rejecting tampered or expired tokens', () => {
        const secret = 'unit-test-unsub-secret-key-32-chars';
        const token = signUnsubscribeToken(
            {
                email: 'Trader@Example.com',
                userId: 'user-123',
                category: 'marketing',
                locale: 'en',
            },
            secret,
        );

        const verified = verifyUnsubscribeToken(token, secret);
        expect(verified).toMatchObject({
            valid: true,
            email: 'trader@example.com',
            userId: 'user-123',
            category: 'marketing',
            locale: 'en',
        });

        const tampered = `${token.slice(0, -4)}xxxx`;
        expect(verifyUnsubscribeToken(tampered, secret)).toBeNull();

        const expiredToken = signUnsubscribeToken(
            {
                email: 'trader@example.com',
                category: 'digests',
                locale: 'pt',
            },
            secret,
            -1000,
        );
        expect(verifyUnsubscribeToken(expiredToken, secret)).toBeNull();
    });

    it('classifies template channels and builds RFC 8058 headers properly', () => {
        expect(getEmailChannelClass('OTP_CODE')).toBe('transactional');
        expect(getEmailChannelClass('PAYMENT_SUCCESS')).toBe('transactional');
        expect(getEmailChannelClass('WEEKLY_SUMMARY')).toBe('digest');
        expect(getEmailChannelClass('LIFECYCLE_REENGAGEMENT')).toBe('marketing');

        expect(isUserSuppressedForChannel({ marketingEmails: false }, 'marketing')).toBe(true);
        expect(isUserSuppressedForChannel({ marketingEmails: false }, 'transactional')).toBe(false);
        expect(isUserSuppressedForChannel({ digestEmails: false }, 'digest')).toBe(true);

        const headers = buildListUnsubscribeHeaders(
            'https://api.torexjournal.com/api/email/unsubscribe?token=abc',
            'unsubscribe@torexjournal.com',
        );
        expect(headers['List-Unsubscribe']).toBe(
            '<mailto:unsubscribe@torexjournal.com>, <https://api.torexjournal.com/api/email/unsubscribe?token=abc>',
        );
        expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    });

    it('EmailUnsubscribeService updates preferences via 1-click and allows granular re-opt-in', async () => {
        const storedUsers = new Map<string, any>([
            [
                'u-1',
                {
                    id: 'u-1',
                    email: 'alice@example.com',
                    preferredLocale: 'en',
                    notificationPreferences: {},
                },
            ],
        ]);
        const userRepo: any = {
            findOne: jest.fn(async ({ where }: any) => storedUsers.get(where.id) || null),
            createQueryBuilder: jest.fn(() => ({
                where: jest.fn().mockReturnThis(),
                getOne: jest.fn(async () => storedUsers.get('u-1') || null),
            })),
            save: jest.fn(async (u: any) => {
                storedUsers.set(u.id, u);
                return u;
            }),
        };
        const redisMap = new Map<string, string>();
        const redisSecurity: any = {
            getValue: jest.fn(async (k: string) => redisMap.get(k) ?? null),
            setValue: jest.fn(async (k: string, v: string) => {
                redisMap.set(k, v);
            }),
            deleteKey: jest.fn(async (k: string) => {
                redisMap.delete(k);
            }),
        };

        const unsubService = new EmailUnsubscribeService(
            createConfigService(),
            userRepo,
            redisSecurity,
        );
        const token = unsubService.createTokenForRecipient({
            email: 'alice@example.com',
            userId: 'u-1',
            category: 'marketing',
            locale: 'en',
        });

        const unsubResult = await unsubService.processOneClickUnsubscribe(token);
        expect(unsubResult.ok).toBe(true);
        expect(unsubResult.preferences.marketingEmails).toBe(false);
        expect(storedUsers.get('u-1').notificationPreferences.marketingEmails).toBe(false);
        expect(await unsubService.isEmailOptedOutInRedis('alice@example.com', 'marketing')).toBe(
            true,
        );

        const reEnable = await unsubService.updatePreferencesByToken(token, {
            marketingEmails: true,
        });
        expect(reEnable.preferences.marketingEmails).toBe(true);
        expect(await unsubService.isEmailOptedOutInRedis('alice@example.com', 'marketing')).toBe(
            false,
        );
    });

    it('EmailService resolves user preferredLocale, attaches RFC 8058 headers for digests, and suppresses opted-out marketing', async () => {
        const storedUser = {
            id: 'u-en',
            email: 'john@example.com',
            preferredLocale: 'en',
            notificationPreferences: { marketingEmails: false },
        };
        const userRepo: any = {
            findOne: jest.fn(async () => storedUser),
            createQueryBuilder: jest.fn(() => ({
                select: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                getOne: jest.fn(async () => storedUser),
            })),
            save: jest.fn(async (u: any) => u),
        };
        const redisMap = new Map<string, string>();
        const redisSecurity: any = {
            getValue: jest.fn(async (k: string) => redisMap.get(k) ?? null),
            setValue: jest.fn(async (k: string, v: string) => {
                redisMap.set(k, v);
            }),
            deleteKey: jest.fn(async (k: string) => {
                redisMap.delete(k);
            }),
        };

        const cfg = createConfigService({
            MAIL_FALLBACK_FROM: '"Torex Journal" <info@torexjournal.com>',
            MAIL_MULTI_SENDER_ENABLED: 'true',
        });
        const unsubService = new EmailUnsubscribeService(cfg, userRepo, redisSecurity);
        const emailService = new EmailService(
            cfg,
            undefined,
            undefined,
            userRepo,
            unsubService,
        );

        const sendMailMock = jest.fn(async (_mail: any) => ({ messageId: 'msg-1' }));
        (emailService as any).transporter = {
            sendMail: sendMailMock,
            close: jest.fn(),
        };

        // 1. Opted-out marketing email is suppressed before SMTP
        const marketingResult = await emailService.sendTemplatedEmail(
            'john@example.com',
            'LIFECYCLE_REENGAGEMENT',
            {
                headline: 'Come back',
                message: 'Test message',
            },
        );
        expect(marketingResult).toBe(true);
        expect(sendMailMock).not.toHaveBeenCalled();

        // 2. Digest email is still allowed, rendered in EN automatically, and carries RFC 8058 headers + marketing From
        await emailService.sendTemplatedEmail('john@example.com', 'WEEKLY_SUMMARY', {
            totalPnL: 520,
            currency: 'USD',
            winRate: 65,
            totalTrades: 12,
            period: { start: '2026-11-02', end: '2026-11-08' },
        });
        expect(sendMailMock).toHaveBeenCalledTimes(1);
        const sentDigest = sendMailMock.mock.calls[0][0];
        expect(sentDigest.from).toContain('report@torexjournal.com');
        expect(sentDigest.replyTo).toContain('support@torexjournal.com');
        expect(sentDigest.subject).toContain('Your weekly summary');
        expect(sentDigest.html).toContain('<html lang="en">');
        expect(sentDigest.html).toContain('/en/unsubscribe?token=');
        expect(sentDigest.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
        expect(sentDigest.headers['List-Unsubscribe']).toContain(
            'https://api.torexjournal.com/api/email/unsubscribe?token=',
        );

        // 3. Transactional email bypasses opt-out and omits List-Unsubscribe headers
        sendMailMock.mockClear();
        await emailService.sendTemplatedEmail('john@example.com', 'OTP_CODE', {
            otp: '991122',
            expiresInMinutes: 5,
            purpose: 'TWO_FACTOR',
        });
        expect(sendMailMock).toHaveBeenCalledTimes(1);
        const sentOtp = sendMailMock.mock.calls[0][0];
        expect(sentOtp.from).toContain('security@torexjournal.com');
        expect(sentOtp.replyTo).toBeUndefined();
        expect(sentOtp.subject).toContain('Your verification code: 991122');
        expect(sentOtp.headers).toBeUndefined();

        // 4. Fallback mode (MAIL_MULTI_SENDER_ENABLED not enabled) routes from/replyTo/footer to info@torexjournal.com
        const fallbackCfg = createConfigService({
            MAIL_USER: 'info@torexjournal.com',
            MAIL_FROM: '"Torex Journal" <info@torexjournal.com>',
            MAIL_FALLBACK_FROM: '"Torex Journal" <info@torexjournal.com>',
            MAIL_MULTI_SENDER_ENABLED: 'false',
        });
        const fallbackEmailService = new EmailService(
            fallbackCfg,
            undefined,
            undefined,
            userRepo,
            new EmailUnsubscribeService(fallbackCfg, userRepo, redisSecurity),
        );
        const fallbackSendMailMock = jest.fn(async (_mail: any) => ({ messageId: 'msg-fb' }));
        (fallbackEmailService as any).transporter = {
            sendMail: fallbackSendMailMock,
            close: jest.fn(),
        };
        await fallbackEmailService.sendTemplatedEmail('john@example.com', 'WEEKLY_SUMMARY', {
            totalPnL: 520,
            currency: 'USD',
            winRate: 65,
            totalTrades: 12,
            period: { start: '2026-11-02', end: '2026-11-08' },
        });
        expect(fallbackSendMailMock).toHaveBeenCalledTimes(1);
        const sentFallbackDigest = fallbackSendMailMock.mock.calls[0][0];
        expect(sentFallbackDigest.from).toContain('Torex Journal Reports');
        expect(sentFallbackDigest.from).toContain('<info@torexjournal.com>');
        expect(sentFallbackDigest.replyTo).toBe('info@torexjournal.com');
        expect(sentFallbackDigest.html).toContain('mailto:info@torexjournal.com');
        expect(sentFallbackDigest.html).not.toContain('mailto:support@torexjournal.com');
    });

    it('falls back all 13 roles to info@torexjournal.com when multi-sender is disabled while allowing per-role overrides', () => {
        const cfg = (k: string) => {
            const env: Record<string, string> = {
                MAIL_SENDER_DOMAIN: 'torexjournal.com',
                MAIL_FALLBACK_FROM: '"Torex Journal" <info@torexjournal.com>',
            };
            return env[k];
        };

        const allRoles: Array<[Parameters<typeof resolveSenderIdentity>[0], string | undefined]> = [
            [{ templateName: 'OTP_CODE', configGet: cfg }, undefined],
            [{ templateName: 'MT5_STATUS', configGet: cfg }, undefined],
            [{ templateName: 'SYSTEM_ALERT', utmMedium: 'network', configGet: cfg }, undefined],
            [{ templateName: 'PAYMENT_SUCCESS', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'REMARKETING_FOLLOWUP', utmCampaign: 'SALES_PROPOSAL_OFFER', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'WEEKLY_SUMMARY', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'BEHAVIORAL_TRIGGER_EMAIL', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'TRADE_IMPORTED', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'GENERAL_NOTIFICATION', configGet: cfg }, 'info@torexjournal.com'],
            [{ role: 'support', configGet: cfg }, 'info@torexjournal.com'],
            [{ templateName: 'WELCOME_EMAIL', configGet: cfg }, 'info@torexjournal.com'],
            [{ role: 'dercio', configGet: cfg }, 'info@torexjournal.com'],
            [{ role: 'helidio', configGet: cfg }, 'info@torexjournal.com'],
        ];

        for (const [input, expectedReplyTo] of allRoles) {
            const resolved = resolveSenderIdentity(input);
            expect(resolved.address).toBe('info@torexjournal.com');
            expect(resolved.from).toBe(`"${resolved.displayName}" <info@torexjournal.com>`);
            expect(resolved.replyTo).toBe(expectedReplyTo);
        }

        // Role display names remain preserved
        expect(resolveSenderIdentity({ templateName: 'OTP_CODE', configGet: cfg }).displayName).toBe(
            'Segurança Torex Journal',
        );
        expect(
            resolveSenderIdentity({ templateName: 'PAYMENT_SUCCESS', locale: 'en', configGet: cfg })
                .displayName,
        ).toBe('Torex Journal Billing');

        // Per-role override works without enabling multi-sender globally
        const partialCfg = (k: string) => {
            const env: Record<string, string> = {
                MAIL_SENDER_DOMAIN: 'torexjournal.com',
                MAIL_FALLBACK_FROM: '"Torex Journal" <info@torexjournal.com>',
                MAIL_FROM_BILLING: '"Torex Billing" <billing@torexjournal.com>',
                MAIL_REPLY_TO_SUPPORT: 'support@torexjournal.com',
            };
            return env[k];
        };
        const billing = resolveSenderIdentity({ templateName: 'PAYMENT_SUCCESS', configGet: partialCfg });
        expect(billing.address).toBe('billing@torexjournal.com');
        expect(billing.displayName).toBe('Torex Billing');
        expect(billing.replyTo).toBe('support@torexjournal.com');

        const security = resolveSenderIdentity({ templateName: 'OTP_CODE', configGet: partialCfg });
        expect(security.address).toBe('info@torexjournal.com');
        expect(security.replyTo).toBeUndefined();
    });

    it('routes all 13 multi-sender roles accurately when MAIL_MULTI_SENDER_ENABLED=true', () => {
        const cfg = (k: string) => {
            const env: Record<string, string> = {
                MAIL_SENDER_DOMAIN: 'torexjournal.com',
                MAIL_MULTI_SENDER_ENABLED: 'true',
            };
            return env[k];
        };

        const cases: Array<[Parameters<typeof resolveSenderIdentity>[0], string, string | undefined]> = [
            [{ templateName: 'OTP_CODE', configGet: cfg }, 'security@torexjournal.com', undefined],
            [{ templateName: 'MT5_STATUS', configGet: cfg }, 'noreply@torexjournal.com', undefined],
            [{ templateName: 'SYSTEM_ALERT', utmMedium: 'network', configGet: cfg }, 'notifications-noreply@torexjournal.com', undefined],
            [{ templateName: 'PAYMENT_SUCCESS', configGet: cfg }, 'billing@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'REMARKETING_FOLLOWUP', utmCampaign: 'SALES_PROPOSAL_OFFER', configGet: cfg }, 'sales@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'WEEKLY_SUMMARY', configGet: cfg }, 'report@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'BEHAVIORAL_TRIGGER_EMAIL', configGet: cfg }, 'insights@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'TRADE_IMPORTED', configGet: cfg }, 'journal@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'GENERAL_NOTIFICATION', configGet: cfg }, 'news@torexjournal.com', 'support@torexjournal.com'],
            [{ role: 'support', configGet: cfg }, 'support@torexjournal.com', 'support@torexjournal.com'],
            [{ templateName: 'WELCOME_EMAIL', configGet: cfg }, 'team@torexjournal.com', 'support@torexjournal.com'],
            [{ role: 'dercio', configGet: cfg }, 'dercio@torexjournal.com', 'dercio@torexjournal.com'],
            [{ role: 'helidio', configGet: cfg }, 'helidio@torexjournal.com', 'helidio@torexjournal.com'],
        ];

        for (const [input, expectedAddr, expectedReplyTo] of cases) {
            const resolved = resolveSenderIdentity(input);
            expect(resolved.address).toBe(expectedAddr);
            expect(resolved.replyTo).toBe(expectedReplyTo);
        }

        expect(resolveSenderIdentity({ templateName: 'GENERAL_NOTIFICATION', utmCampaign: 'SALES_PROPOSAL_OFFER', configGet: cfg }).useMarketingTransport).toBe(true);
        expect(resolveSenderIdentity({ role: 'dercio', configGet: cfg }).useMarketingTransport).toBe(false);
        expect(resolveSenderIdentity({ role: 'notifications_noreply', configGet: cfg }).address).toBe('notifications-noreply@torexjournal.com');

        const advisor = pickPersonalAdvisorForUser('user-abc-123');
        expect(['dercio', 'helidio']).toContain(advisor.role);
        expect(pickPersonalAdvisorForUser('user-abc-123').role).toBe(advisor.role);
    });

    it('detects permanent SMTP 550 5.1.1 hard bounces and suppresses future non-essential emails', async () => {
        const bounceErr = {
            responseCode: 550,
            response: '550 5.1.1 <dead@example.com>: Recipient address rejected: User unknown',
        };
        expect(isPermanentHardBounceError(bounceErr)).toBe(true);
        expect(isPermanentHardBounceError({ code: 'ETIMEDOUT', message: 'timeout' })).toBe(false);

        const storedUser: any = {
            id: 'u-bounce',
            email: 'dead@example.com',
            preferredLocale: 'pt',
            notificationPreferences: {},
        };
        const userRepo: any = {
            findOne: jest.fn(async () => storedUser),
            createQueryBuilder: jest.fn(() => ({
                select: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                getOne: jest.fn(async () => storedUser),
            })),
            save: jest.fn(async (u: any) => u),
        };
        const redisMap = new Map<string, string>();
        const redisSecurity: any = {
            getValue: jest.fn(async (k: string) => redisMap.get(k) ?? null),
            setValue: jest.fn(async (k: string, v: string) => {
                redisMap.set(k, v);
            }),
            deleteKey: jest.fn(async (k: string) => {
                redisMap.delete(k);
            }),
        };

        const cfg = createConfigService();
        const unsubService = new EmailUnsubscribeService(cfg, userRepo, redisSecurity);
        const emailService = new EmailService(
            cfg,
            undefined,
            undefined,
            userRepo,
            unsubService,
        );
        (emailService as any).transporter = {
            sendMail: jest.fn(async () => {
                throw bounceErr;
            }),
            close: jest.fn(),
        };

        const ok = await emailService.sendEmail(
            'dead@example.com',
            'Subject',
            'Body',
            '<p>Body</p>',
            { throwOnError: false, userId: 'u-bounce' },
        );
        expect(ok).toBe(false);
        expect(storedUser.notificationPreferences.emailHardBounced).toBe(true);
        expect(storedUser.notificationPreferences.marketingEmails).toBe(false);
        expect(await unsubService.isHardBounced('dead@example.com')).toBe(true);
    });
});
