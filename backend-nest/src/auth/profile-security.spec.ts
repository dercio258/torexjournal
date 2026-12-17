import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

jest.mock('otplib', () => ({
    generateSecret: jest.fn(() => 'JBSWY3DPEHPK3PXP'),
    generateURI: jest.fn(() => 'otpauth://totp/Torex:test@example.com?secret=JBSWY3DPEHPK3PXP'),
    verifySync: jest.fn(() => ({ valid: true })),
}));

import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { hashPasswordSecure } from '../common/security/password-hash.util';

function makeConfig(): ConfigService {
    const map: Record<string, string> = {
        NODE_ENV: 'test',
        JWT_SECRET: 'unit-test-user-jwt-secret-key-32-chars-min',
        TWO_FACTOR_JWT_SECRET: 'unit-test-2fa-jwt-secret-key-32-chars-min',
        PASSWORD_RESET_SECRET: 'unit-test-reset-secret-key-32-chars-min',
        SKIP_EMAIL_DNS_CHECK: 'true',
    };
    return {
        get: (key: string, def?: any) => (key in map ? map[key] : def),
    } as unknown as ConfigService;
}

describe('Profile Security — Sessions History/Revoke, Email 2FA & Account Deletion', () => {
    jest.setTimeout(30000);

    function createHarness() {
        const users: any[] = [];
        const sessions: any[] = [];
        const devices: any[] = [];
        const sentEmails: Array<{ to: string; template: string; data: any }> = [];
        const cacheStore = new Map<string, any>();
        let seq = 0;

        const matchesWhere = (row: any, where: any): boolean => {
            if (!where) return true;
            return Object.entries(where).every(([k, v]) => row[k] === v);
        };

        const usersService: any = {
            findOneByEmail: jest.fn(async (email: string) =>
                users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()),
            ),
            findOneById: jest.fn(async (id: string) => users.find((u) => u.id === id)),
            findOneByRefreshToken: jest.fn(async (rt: string) =>
                users.find((u) => u.refreshToken === rt),
            ),
            create: jest.fn(async (data: any) => {
                seq += 1;
                const u = {
                    id: `00000000-0000-4000-8000-00000000000${seq}`,
                    isBlocked: false,
                    twoFactorEnabled: false,
                    isTwoFactorConfirmed: false,
                    onboardingCompleted: true,
                    preferredLocale: 'pt',
                    ...data,
                };
                users.push(u);
                return u;
            }),
            update: jest.fn(async (u: any) => {
                const idx = users.findIndex((x) => x.id === u.id);
                if (idx >= 0) Object.assign(users[idx], u);
                return u;
            }),
            updateRefreshToken: jest.fn(async (userId: string, rt: string | null) => {
                const u = users.find((x) => x.id === userId);
                if (u) u.refreshToken = rt;
            }),
            invalidateAuthGuardCache: jest.fn(async () => undefined),
            anonymizeAndDeactivateAccount: jest.fn(async (userId: string, reason?: string) => {
                const u = users.find((x) => x.id === userId);
                if (u) {
                    u.email = `deleted+${userId.slice(0, 8)}@deleted.torexjournal.local`;
                    u.username = `deleted_${userId.slice(0, 8)}`;
                    u.isBlocked = true;
                    u.passwordHash = null;
                    u.twoFactorEnabled = false;
                    u.surveyAnswers = { accountDeletedAt: 'now', reason: reason || null };
                }
            }),
            recordUserActivity: jest.fn(async () => undefined),
        };

        const sessionRepository: any = {
            findOne: jest.fn(async ({ where }: any) =>
                sessions.find((s) => matchesWhere(s, where)) || null,
            ),
            find: jest.fn(async ({ where }: any) =>
                sessions.filter((s) => matchesWhere(s, where)),
            ),
            count: jest.fn(async ({ where }: any) =>
                sessions.filter((s) => matchesWhere(s, where)).length,
            ),
            save: jest.fn(async (s: any) => {
                if (!s.id) {
                    seq += 1;
                    s.id = `sess-${seq}`;
                }
                if (!s.createdAt) s.createdAt = new Date();
                s.updatedAt = new Date();
                const idx = sessions.findIndex((x) => x.id === s.id);
                if (idx >= 0) {
                    Object.assign(sessions[idx], s);
                    return sessions[idx];
                }
                sessions.push(s);
                return s;
            }),
            update: jest.fn(async (where: any, partial: any) => {
                for (const s of sessions) {
                    if (matchesWhere(s, where)) {
                        Object.assign(s, partial);
                    }
                }
            }),
        };

        const userDeviceRepository: any = {
            create: jest.fn((d: any) => ({ ...d })),
            findOne: jest.fn(async ({ where }: any) =>
                devices.find((d) => matchesWhere(d, where)) || null,
            ),
            find: jest.fn(async ({ where }: any) =>
                devices.filter((d) => matchesWhere(d, where)),
            ),
            save: jest.fn(async (d: any) => {
                if (!d.id) {
                    seq += 1;
                    d.id = `dev-${seq}`;
                }
                const idx = devices.findIndex((x) => x.id === d.id);
                if (idx >= 0) {
                    Object.assign(devices[idx], d);
                    return devices[idx];
                }
                devices.push(d);
                return d;
            }),
            update: jest.fn(async (where: any, partial: any) => {
                for (const d of devices) {
                    if (matchesWhere(d, where)) {
                        Object.assign(d, partial);
                    }
                }
            }),
        };

        const emailProducer: any = {
            enqueue: jest.fn(async (to: string, template: string, data: any) => {
                sentEmails.push({ to, template, data });
                return true;
            }),
        };

        const cacheManager: any = {
            get: jest.fn(async (k: string) => cacheStore.get(k) ?? null),
            set: jest.fn(async (k: string, v: any) => {
                cacheStore.set(k, v);
            }),
            del: jest.fn(async (k: string) => {
                cacheStore.delete(k);
            }),
        };

        const configService = makeConfig();
        const jwtService = new JwtService({
            secret: configService.get<string>('JWT_SECRET'),
            signOptions: { expiresIn: '24h' },
        });
        const redisSecurity = new RedisSecurityService(configService);

        const authService = new AuthService(
            usersService,
            jwtService,
            {
                findOne: jest.fn(async () => ({ id: 'acc-1' })),
                create: jest.fn((d: any) => d),
                save: jest.fn(async (d: any) => d),
            } as any,
            sessionRepository,
            emailProducer,
            cacheManager,
            { getUserPlan: jest.fn(async () => 'PRO') } as any,
            { create: jest.fn(async () => ({})) } as any,
            { log: jest.fn(async () => null) } as any,
            configService,
            redisSecurity,
            { recordAuthOrBillingConversion: jest.fn() } as any,
            undefined,
            undefined,
            undefined,
            userDeviceRepository,
        );

        const seedUser = async (email = 'sec@torex.test', pass = 'Torex#Pass2026!') => {
            const passwordHash = await hashPasswordSecure(pass);
            return usersService.create({
                email,
                name: 'Sec User',
                username: 'sec_user',
                passwordHash,
                emailVerifiedAt: new Date(),
                apiToken: 'API-TOKEN-1',
            });
        };

        return {
            authService,
            usersService,
            seedUser,
            sessions,
            devices,
            sentEmails,
            users,
        };
    }

    it('lists active sessions & history without exposing raw tokens, and revokes individual or other sessions', async () => {
        const h = createHarness();
        const user = await h.seedUser();

        const login1: any = await h.authService.authenticateAndLogin(
            user.email,
            'Torex#Pass2026!',
            '10.0.0.1',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
        );
        const login2: any = await h.authService.authenticateAndLogin(
            user.email,
            'Torex#Pass2026!',
            '10.0.0.2',
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
        );

        // Add one historical expired session
        h.sessions.push({
            id: 'sess-expired',
            userId: user.id,
            token: 'old-jwt-secret-never-leak',
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/120.0',
            ipAddress: '10.0.0.9',
            isActive: true,
            expiresAt: new Date(Date.now() - 86_400_000),
            createdAt: new Date(Date.now() - 2 * 86_400_000),
            updatedAt: new Date(Date.now() - 2 * 86_400_000),
        });

        const list = await h.authService.listUserSessions(
            user.id,
            login1.token,
            login1.refreshToken,
        );

        expect(list.summary.activeCount).toBe(2);
        expect(list.summary.historyCount).toBe(1);
        expect(list.activeSessions.some((s: any) => s.isCurrent)).toBe(true);
        expect(list.historySessions[0].status).toBe('EXPIRED');
        expect((list.activeSessions[0] as any).token).toBeUndefined();
        expect((list.historySessions[0] as any).token).toBeUndefined();

        const otherRevoke = await h.authService.revokeOtherUserSessions(
            user.id,
            login1.token,
            login1.refreshToken,
        );
        expect(otherRevoke).toEqual({ success: true, revokedCount: 1 });

        const listAfter = await h.authService.listUserSessions(
            user.id,
            login1.token,
            login1.refreshToken,
        );
        expect(listAfter.summary.activeCount).toBe(1);
        expect(listAfter.summary.historyCount).toBe(2);

        const currentSessId = listAfter.activeSessions[0].id;
        const revCurrent = await h.authService.revokeUserSession(
            user.id,
            currentSessId,
            login1.token,
            login1.refreshToken,
        );
        expect(revCurrent).toEqual({
            success: true,
            id: currentSessId,
            revokedCurrent: true,
        });
        expect(login2.token).toBeDefined();
    });

    it('enables and disables Email 2FA using verified 6-digit email OTP codes', async () => {
        const h = createHarness();
        const user = await h.seedUser();

        const sendRes = await h.authService.sendEmailTwoFactorCode(user.id, 'ENABLE');
        expect(sendRes.success).toBe(true);
        expect(h.sentEmails).toHaveLength(1);
        expect(h.sentEmails[0].data.purpose).toBe('TWO_FACTOR_SETUP');

        const setupOtp = h.sentEmails[0].data.otp;
        await expect(
            h.authService.verifyEmailTwoFactorSetup(user.id, '000000'),
        ).rejects.toThrow(BadRequestException);

        const verifyRes = await h.authService.verifyEmailTwoFactorSetup(user.id, setupOtp);
        expect(verifyRes.success).toBe(true);
        expect(verifyRes.twoFactorEnabled).toBe(true);
        expect(verifyRes.twoFactorMethod).toBe('EMAIL');
        expect(user.twoFactorEnabled).toBe(true);
        expect(user.isTwoFactorConfirmed).toBe(false);

        // Send disable code by email & disable with password + OTP
        const disableSend = await h.authService.sendEmailTwoFactorCode(user.id, 'DISABLE');
        expect(disableSend.success).toBe(true);
        const disableOtp = h.sentEmails[1].data.otp;

        const disableRes = await h.authService.setTwoFactor(user.id, false, {
            code: disableOtp,
            password: 'Torex#Pass2026!',
        });
        expect(disableRes).toEqual({ success: true, enabled: false });
        expect(user.twoFactorEnabled).toBe(false);
    });

    it('completes multi-step account deletion only with valid password, OTP and ELIMINAR keyword', async () => {
        const h = createHarness();
        const user = await h.seedUser('bye@torex.test', 'Torex#Pass2026!');

        await expect(
            h.authService.initiateAccountDeletion(user.id, 'wrong-password'),
        ).rejects.toThrow(BadRequestException);

        const initRes = await h.authService.initiateAccountDeletion(
            user.id,
            'Torex#Pass2026!',
            'Parando de operar',
        );
        expect(initRes.success).toBe(true);
        expect(h.sentEmails).toHaveLength(1);
        expect(h.sentEmails[0].data.purpose).toBe('ACCOUNT_DELETE');
        const deleteOtp = h.sentEmails[0].data.otp;

        await expect(
            h.authService.confirmAccountDeletion(user.id, {
                otp: deleteOtp,
                confirmationText: 'errado',
                password: 'Torex#Pass2026!',
            }),
        ).rejects.toThrow(BadRequestException);

        const confirmRes = await h.authService.confirmAccountDeletion(user.id, {
            otp: deleteOtp,
            confirmationText: 'ELIMINAR',
            password: 'Torex#Pass2026!',
        });
        expect(confirmRes).toEqual({ success: true });
        expect(h.usersService.anonymizeAndDeactivateAccount).toHaveBeenCalledWith(
            user.id,
            'Parando de operar',
        );
        expect(user.isBlocked).toBe(true);
        expect(h.sentEmails.some((m) => m.template === 'GENERAL_NOTIFICATION' && m.to === 'bye@torex.test')).toBe(true);
    });

    it('UsersService.anonymizeAndDeactivateAccount scrubs PII and cancels active subscriptions', async () => {
        const queries: string[] = [];
        const savedUsers: any[] = [];
        const mockUser = {
            id: '11111111-2222-4333-8444-555555555555',
            email: 'real@trader.com',
            username: 'real_trader',
            name: 'Real Trader',
            passwordHash: 'hash',
            whatsapp: '+258840000000',
            avatarUrl: null,
            googleId: 'g-1',
            githubId: null,
            telegramChatId: 'tg-1',
            apiToken: 'tok-1',
            refreshToken: 'rt-1',
            preferredMpesa: '84',
            preferredEmola: '86',
            twoFactorEnabled: true,
            isTwoFactorConfirmed: false,
            twoFactorSecret: 'sec',
            isBlocked: false,
            surveyAnswers: {},
        };

        const usersRepo: any = {
            findOne: jest.fn(async () => mockUser),
            save: jest.fn(async (u: any) => {
                savedUsers.push({ ...u });
                return u;
            }),
            manager: {
                query: jest.fn(async (sql: string) => {
                    queries.push(sql);
                    return [];
                }),
            },
        };
        const cacheManager: any = { del: jest.fn(async () => undefined) };

        const svc = new UsersService(usersRepo, cacheManager);
        await svc.anonymizeAndDeactivateAccount(mockUser.id, 'Privacidade');

        expect(queries.some((q) => q.includes('UPDATE subscriptions'))).toBe(true);
        expect(queries.some((q) => q.includes('UPDATE push_subscriptions'))).toBe(true);
        expect(savedUsers[0].email).toMatch(/@deleted\.torexjournal\.local$/);
        expect(savedUsers[0].isBlocked).toBe(true);
        expect(savedUsers[0].passwordHash).toBeNull();
        expect(savedUsers[0].twoFactorEnabled).toBe(false);
    });
});
