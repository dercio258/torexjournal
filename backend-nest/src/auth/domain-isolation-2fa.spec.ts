import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';

jest.mock('otplib', () => ({
    generateSecret: jest.fn(() => 'JBSWY3DPEHPK3PXP'),
    generateURI: jest.fn(() => 'otpauth://totp/Torex:test@example.com?secret=JBSWY3DPEHPK3PXP'),
    verifySync: jest.fn(({ token }: { token: string }) => ({ valid: token === '654321' })),
}));

import {
    buildAdminJwtRevokedKey,
    buildUserJwtRevokedKey,
    getAdminJwtSecret,
    getAdminOtpSecret,
    getJwtSecret,
    getTwoFactorJwtSecret,
    getUserOtpSecret,
    validateDomainSecretsOnBoot,
} from '../common/security/security.config';
import {
    buildAdminOtpKey,
    buildUserOtpKey,
    hashDomainOtp,
    verifyDomainOtp,
} from '../common/security/otp-security.util';
import { AdminAuthGuard } from '../admin/admin-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { AuthService } from './auth.service';
import { hashPasswordSecure } from '../common/security/password-hash.util';

function makeConfig(map: Record<string, string | undefined>): ConfigService {
    return {
        get: (key: string, def?: any) => (key in map ? map[key] : def),
    } as unknown as ConfigService;
}

function makeMemoryRedis() {
    const store = new Map<string, string>();
    return {
        store,
        setValue: jest.fn(async (k: string, v: string, _ttlMs?: number) => {
            store.set(k, v);
        }),
        getValue: jest.fn(async (k: string) => store.get(k) ?? null),
        consumeOnce: jest.fn(async (k: string) => {
            const val = store.get(k) ?? null;
            store.delete(k);
            return val;
        }),
        deleteKey: jest.fn(async (k: string) => {
            store.delete(k);
        }),
        incrementWithWindow: jest.fn(async (k: string) => {
            const next = Number(store.get(k) || '0') + 1;
            store.set(k, String(next));
            return { count: next, ttlMs: 300_000 };
        }),
    };
}

describe('Domain Isolation (User vs Admin Sessions & OTPs) + Dual 2FA Models', () => {
    const baseProdEnv = {
        NODE_ENV: 'production',
        JWT_SECRET: 'user-jwt-secret-min-32-chars-xxxxxxxxx',
        ADMIN_JWT_SECRET: 'admin-jwt-secret-min-32-chars-yyyyyyyy',
        USER_OTP_SECRET: 'user-otp-secret-distinct-min-32-chars',
        ADMIN_OTP_SECRET: 'admin-otp-secret-distinct-min-32-chars',
        TWO_FACTOR_JWT_SECRET: 'two-factor-jwt-secret-distinct-32-chars',
        ADMIN_EMAIL: 'admin@torexjournal.com',
        ADMIN_PASS: 'AdminPass!2026',
    };

    describe('Domain-segregated secrets', () => {
        it('keeps user and admin JWT & OTP secrets strictly distinct', () => {
            const cfg = makeConfig(baseProdEnv);
            expect(() => validateDomainSecretsOnBoot(cfg)).not.toThrow();

            const secrets = [
                getJwtSecret(cfg),
                getAdminJwtSecret(cfg),
                getUserOtpSecret(cfg),
                getAdminOtpSecret(cfg),
                getTwoFactorJwtSecret(cfg),
            ];
            expect(new Set(secrets).size).toBe(5);
        });

        it('derives distinct OTP secrets even when dedicated OTP env vars are omitted', () => {
            const cfg = makeConfig({
                NODE_ENV: 'production',
                JWT_SECRET: 'user-jwt-secret-min-32-chars-xxxxxxxxx',
                ADMIN_JWT_SECRET: 'admin-jwt-secret-min-32-chars-yyyyyyyy',
            });
            expect(getUserOtpSecret(cfg)).not.toBe(getAdminOtpSecret(cfg));
            expect(getUserOtpSecret(cfg)).not.toBe(getJwtSecret(cfg));
            expect(getAdminOtpSecret(cfg)).not.toBe(getAdminJwtSecret(cfg));
        });

        it('fails closed in production when ADMIN_OTP_SECRET collides with USER_OTP_SECRET or USER_JWT_SECRET', () => {
            const collisionWithUserOtp = makeConfig({
                ...baseProdEnv,
                ADMIN_OTP_SECRET: baseProdEnv.USER_OTP_SECRET,
            });
            expect(() => validateDomainSecretsOnBoot(collisionWithUserOtp)).toThrow();

            const collisionWithUserJwt = makeConfig({
                ...baseProdEnv,
                ADMIN_OTP_SECRET: baseProdEnv.JWT_SECRET,
            });
            expect(() => validateDomainSecretsOnBoot(collisionWithUserJwt)).toThrow();

            const collisionTwoFactor = makeConfig({
                ...baseProdEnv,
                TWO_FACTOR_JWT_SECRET: baseProdEnv.ADMIN_JWT_SECRET,
            });
            expect(() => getTwoFactorJwtSecret(collisionTwoFactor)).toThrow();
        });
    });

    describe('Cryptographic OTP domain & purpose isolation', () => {
        it('rejects cross-domain and cross-purpose OTP digest reuse even with identical email and code', () => {
            const cfg = makeConfig(baseProdEnv);
            const email = 'dual@torexjournal.com';
            const otp = '482913';

            const userLoginHash = hashDomainOtp({
                domain: 'user',
                purpose: 'LOGIN_2FA',
                subject: email,
                otp,
                secret: getUserOtpSecret(cfg),
            });
            const adminLoginHash = hashDomainOtp({
                domain: 'admin',
                purpose: 'ADMIN_LOGIN',
                subject: email,
                otp,
                secret: getAdminOtpSecret(cfg),
            });

            expect(userLoginHash).not.toBe(adminLoginHash);
            expect(userLoginHash.startsWith('v1:')).toBe(true);
            expect(adminLoginHash.startsWith('v1:')).toBe(true);

            // User digest must never validate in Admin login
            expect(
                verifyDomainOtp({
                    storedValue: userLoginHash,
                    domain: 'admin',
                    purpose: 'ADMIN_LOGIN',
                    subject: email,
                    candidateOtp: otp,
                    secret: getAdminOtpSecret(cfg),
                }),
            ).toBe(false);

            // Admin digest must never validate in User login
            expect(
                verifyDomainOtp({
                    storedValue: adminLoginHash,
                    domain: 'user',
                    purpose: 'LOGIN_2FA',
                    subject: email,
                    candidateOtp: otp,
                    secret: getUserOtpSecret(cfg),
                }),
            ).toBe(false);

            // Cross-purpose (2FA_DISABLE vs LOGIN_2FA vs 2FA_ENABLE) must fail
            const disableHash = hashDomainOtp({
                domain: 'user',
                purpose: '2FA_DISABLE',
                subject: email,
                otp,
                secret: getUserOtpSecret(cfg),
            });
            expect(
                verifyDomainOtp({
                    storedValue: disableHash,
                    domain: 'user',
                    purpose: 'LOGIN_2FA',
                    subject: email,
                    candidateOtp: otp,
                    secret: getUserOtpSecret(cfg),
                }),
            ).toBe(false);
            expect(
                verifyDomainOtp({
                    storedValue: disableHash,
                    domain: 'user',
                    purpose: '2FA_ENABLE',
                    subject: email,
                    candidateOtp: otp,
                    secret: getUserOtpSecret(cfg),
                }),
            ).toBe(false);

            // Plaintext OTPs are never accepted
            expect(
                verifyDomainOtp({
                    storedValue: otp,
                    domain: 'admin',
                    purpose: 'ADMIN_LOGIN',
                    subject: email,
                    candidateOtp: otp,
                    secret: getAdminOtpSecret(cfg),
                }),
            ).toBe(false);

            // Keys reside in isolated namespaces
            expect(buildUserOtpKey('LOGIN_2FA', email)).toMatch(/^user:otp:/);
            expect(buildAdminOtpKey('ADMIN_LOGIN', email)).toMatch(/^admin:otp:/);
            expect(buildUserJwtRevokedKey('jti-1')).not.toBe(buildAdminJwtRevokedKey('jti-1'));
        });
    });

    describe('Session isolation between User JWT and Admin JWT', () => {
        it('rejects User tokens on AdminAuthGuard and Admin tokens on JwtStrategy', async () => {
            const cfg = makeConfig(baseProdEnv);
            const jwt = new JwtService({});
            const redis = makeMemoryRedis();

            const userToken = jwt.sign(
                {
                    id: 'u-1',
                    email: 'admin@torexjournal.com',
                    jti: 'shared-jti-123',
                    tokenDomain: 'user',
                    aud: 'torex:user',
                },
                { secret: getJwtSecret(cfg), expiresIn: '1h' },
            );
            const adminToken = jwt.sign(
                {
                    email: 'admin@torexjournal.com',
                    role: 'admin',
                    isAdmin: true,
                    adminType: 'SUPER_ADMIN',
                    otpVerified: true,
                    jti: 'shared-jti-123',
                    tokenDomain: 'admin',
                    aud: 'torex:admin',
                },
                { secret: getAdminJwtSecret(cfg), expiresIn: '1h' },
            );

            const adminGuard = new AdminAuthGuard(jwt, cfg, redis as any);
            await expect(
                adminGuard.canActivate({
                    switchToHttp: () => ({
                        getRequest: () => ({
                            ip: '127.0.0.1',
                            headers: { authorization: `Bearer ${userToken}` },
                        }),
                    }),
                } as any),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            // Forged admin claim signed with USER secret must also fail on AdminAuthGuard
            const forgedAdminWithUserSecret = jwt.sign(
                {
                    email: 'admin@torexjournal.com',
                    role: 'admin',
                    isAdmin: true,
                    otpVerified: true,
                    tokenDomain: 'admin',
                    aud: 'torex:admin',
                },
                { secret: getJwtSecret(cfg), expiresIn: '1h' },
            );
            await expect(
                adminGuard.canActivate({
                    switchToHttp: () => ({
                        getRequest: () => ({
                            ip: '127.0.0.1',
                            headers: { authorization: `Bearer ${forgedAdminWithUserSecret}` },
                        }),
                    }),
                } as any),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            // Revoking USER JTI does NOT revoke ADMIN session with the same JTI
            await redis.setValue(buildUserJwtRevokedKey('shared-jti-123'), '1', 60_000);
            await expect(
                adminGuard.canActivate({
                    switchToHttp: () => ({
                        getRequest: () => ({
                            ip: '127.0.0.1',
                            headers: { authorization: `Bearer ${adminToken}` },
                        }),
                    }),
                } as any),
            ).resolves.toBe(true);

            const cacheManager: any = { get: jest.fn(async () => 'active'), set: jest.fn() };
            const jwtStrategy = new JwtStrategy(cfg, {} as any, cacheManager, redis as any);
            await expect(
                jwtStrategy.validate(
                    { headers: { authorization: `Bearer ${adminToken}` } },
                    {
                        id: 'u-1',
                        email: 'admin@torexjournal.com',
                        role: 'admin',
                        isAdmin: true,
                        tokenDomain: 'admin',
                        aud: 'torex:admin',
                        jti: 'shared-jti-123',
                    },
                ),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            // Valid user payload is rejected because its user:jwt_revoked key is set
            await expect(
                jwtStrategy.validate(
                    { headers: { authorization: `Bearer ${userToken}` } },
                    {
                        id: 'u-1',
                        email: 'admin@torexjournal.com',
                        tokenDomain: 'user',
                        aud: 'torex:user',
                        jti: 'shared-jti-123',
                    },
                ),
            ).rejects.toBeInstanceOf(UnauthorizedException);
        });
    });

    describe('Dual 2FA models (Google Authenticator TOTP vs Email OTP)', () => {
        async function buildUserAuthHarness(overrides: Record<string, any> = {}) {
            const passwordHash = await hashPasswordSecure('Strong#Pass2026');
            const user: any = {
                id: 'u-2fa-1',
                email: 'trader@torexjournal.com',
                name: 'Trader 2FA',
                passwordHash,
                emailVerifiedAt: new Date(),
                apiToken: 'API-1',
                isBlocked: false,
                twoFactorEnabled: true,
                isTwoFactorConfirmed: false,
                twoFactorSecret: null,
                ...overrides,
            };

            const sentEmails: Array<{ to: string; template: string; data: any }> = [];
            const redis = makeMemoryRedis();
            const cfg = makeConfig(baseProdEnv);
            const jwt = new JwtService({
                secret: getJwtSecret(cfg),
                signOptions: { expiresIn: '24h' },
            });
            const usersService: any = {
                findOneById: jest.fn(async () => user),
                findOneByEmail: jest.fn(async () => user),
                update: jest.fn(async (u: any) => Object.assign(user, u)),
                updateRefreshToken: jest.fn(async () => undefined),
                recordUserActivity: jest.fn(async () => undefined),
                invalidateAuthGuardCache: jest.fn(async () => undefined),
            };
            const accountRepo: any = {
                findOne: jest.fn(async () => ({ id: 'acc-1' })),
                create: jest.fn((x: any) => x),
                save: jest.fn(async (x: any) => x),
            };
            const sessionRepo: any = {
                save: jest.fn(async (x: any) => x),
            };
            const emailProducer: any = {
                enqueue: jest.fn(async (to: string, template: string, data: any) => {
                    sentEmails.push({ to, template, data });
                    return true;
                }),
            };
            const cacheManager: any = {
                get: jest.fn(async () => null),
                set: jest.fn(async () => undefined),
                del: jest.fn(async () => undefined),
            };

            const authService = new AuthService(
                usersService,
                jwt,
                accountRepo,
                sessionRepo,
                emailProducer,
                cacheManager,
                { getUserPlan: jest.fn(async () => 'PRO') } as any,
                { create: jest.fn(async () => ({})) } as any,
                { log: jest.fn(async () => undefined) } as any,
                cfg,
                redis as any,
                { recordAuthOrBillingConversion: jest.fn() } as any,
            );

            return { authService, user, sentEmails, redis, cfg, jwt };
        }

        it('TOTP (Google Authenticator) mode does NOT auto-send email OTP on login and accepts valid TOTP', async () => {
            const h = await buildUserAuthHarness({
                isTwoFactorConfirmed: true,
                twoFactorSecret: 'JBSWY3DPEHPK3PXP',
            });
            const challenge: any = await h.authService.login(h.user, '127.0.0.1', 'Jest');
            expect(challenge.twoFactorRequired).toBe(true);
            expect(challenge.twoFactorType).toBe('TOTP');
            expect(h.sentEmails).toHaveLength(0);

            const decoded: any = h.jwt.verify(challenge.twoFactorToken, {
                secret: getTwoFactorJwtSecret(h.cfg),
            });
            expect(decoded.tokenDomain).toBe('user_2fa');
            expect(decoded.twoFactorType).toBe('TOTP');

            const verified: any = await h.authService.verify2fa(
                challenge.twoFactorToken,
                '654321',
                '127.0.0.1',
                'Jest',
            );
            expect(verified.token).toBeTruthy();

            const sessionPayload: any = h.jwt.verify(verified.token, {
                secret: getJwtSecret(h.cfg),
            });
            expect(sessionPayload.tokenDomain).toBe('user');
            expect(sessionPayload.aud).toBe('torex:user');
        });

        it('Email OTP mode stores HMAC digest (never plaintext) and rejects replay', async () => {
            const h = await buildUserAuthHarness({
                isTwoFactorConfirmed: false,
                twoFactorSecret: null,
            });
            const challenge: any = await h.authService.login(h.user, '127.0.0.1', 'Jest');
            expect(challenge.twoFactorRequired).toBe(true);
            expect(challenge.twoFactorType).toBe('EMAIL');
            expect(h.sentEmails).toHaveLength(1);

            const emailOtp = h.sentEmails[0].data.otp;
            const storedRaw = h.redis.store.get(buildUserOtpKey('LOGIN_2FA', h.user.id));
            expect(storedRaw).toBeDefined();
            expect(storedRaw).not.toBe(emailOtp);
            expect(storedRaw!.startsWith('v1:')).toBe(true);

            // First use succeeds
            const verified: any = await h.authService.verify2fa(
                challenge.twoFactorToken,
                emailOtp,
                '127.0.0.1',
                'Jest',
            );
            expect(verified.token).toBeTruthy();

            // Replay fails
            await expect(
                h.authService.verify2fa(
                    challenge.twoFactorToken,
                    emailOtp,
                    '127.0.0.1',
                    'Jest',
                ),
            ).rejects.toThrow();
        });
    });
});
