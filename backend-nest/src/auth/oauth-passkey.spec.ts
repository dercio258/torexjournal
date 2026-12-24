import { ConfigService } from '@nestjs/config';
import {
    BadRequestException,
    ConflictException,
    HttpException,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import * as simplewebauthn from '@simplewebauthn/server';

jest.mock('otplib', () => ({
    generateSecret: jest.fn(() => 'JBSWY3DPEHPK3PXP'),
    generateURI: jest.fn(() => 'otpauth://totp/Torex:test@example.com?secret=JBSWY3DPEHPK3PXP'),
    verifySync: jest.fn(() => ({ valid: true })),
}));

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOauthGuard } from './google-oauth.guard';
import { isGoogleOAuthConfigured } from './google.strategy';
import { PasskeyService, resolvePasskeyRpConfig } from './passkey.service';
import { generateOAuthState } from './oauth-state.util';

jest.mock('@simplewebauthn/server', () => {
    const actual = jest.requireActual('@simplewebauthn/server');
    return {
        ...actual,
        verifyRegistrationResponse: jest.fn(),
        verifyAuthenticationResponse: jest.fn(),
    };
});

function createConfig(map: Record<string, string | undefined>): ConfigService {
    return {
        get: jest.fn((key: string) => map[key]),
    } as any;
}

function createMemoryRedis() {
    const store = new Map<string, string>();
    return {
        store,
        setValue: jest.fn(async (k: string, v: string) => {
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
    };
}

function createExecutionContext(req: any, res: any) {
    return {
        switchToHttp: () => ({
            getRequest: () => req,
            getResponse: () => res,
        }),
    } as any;
}

describe('Google OAuth Hardening, GitHub Removal & Passkey (WebAuthn)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('GitHub OAuth removal', () => {
        it('removes GitHub endpoints from AuthController and validateGithubUser from AuthService', () => {
            expect((AuthController.prototype as any).githubAuth).toBeUndefined();
            expect((AuthController.prototype as any).githubAuthRedirect).toBeUndefined();
            expect((AuthService.prototype as any).validateGithubUser).toBeUndefined();
        });
    });

    describe('Google OAuth config & guard', () => {
        it('isGoogleOAuthConfigured detects missing and placeholder values', () => {
            expect(isGoogleOAuthConfigured(createConfig({}))).toBe(false);
            expect(
                isGoogleOAuthConfigured(
                    createConfig({
                        GOOGLE_CLIENT_ID: 'dummy_google_client_id',
                        GOOGLE_CLIENT_SECRET: 'real-secret',
                    }),
                ),
            ).toBe(false);
            expect(
                isGoogleOAuthConfigured(
                    createConfig({
                        GOOGLE_CLIENT_ID: 'CHANGE_ME',
                        GOOGLE_CLIENT_SECRET: 'real-secret',
                    }),
                ),
            ).toBe(false);
            expect(
                isGoogleOAuthConfigured(
                    createConfig({
                        GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
                        GOOGLE_CLIENT_SECRET: 'GOCSPX-real-secret',
                    }),
                ),
            ).toBe(true);
        });

        it('GoogleOauthGuard marks provider_unavailable when credentials are not configured', async () => {
            const guard = new GoogleOauthGuard(createConfig({}));
            const req: any = { url: '/api/auth/google', headers: {} };
            const res: any = { getHeader: jest.fn(), setHeader: jest.fn() };
            const allowed = await guard.canActivate(createExecutionContext(req, res));
            expect(allowed).toBe(true);
            expect(req.oauthError).toBe('provider_unavailable');
        });

        it('GoogleOauthGuard adds prompt=select_account and OAuth state cookie on start', () => {
            const config = createConfig({
                GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
                GOOGLE_CLIENT_SECRET: 'GOCSPX-real-secret',
                OAUTH_STATE_SECRET: 'test-oauth-state-secret-1234567890',
            });
            const guard = new GoogleOauthGuard(config);
            const headers: Record<string, any> = {};
            const req: any = { url: '/api/auth/google', headers: {}, protocol: 'https' };
            const res: any = {
                getHeader: jest.fn((k: string) => headers[k]),
                setHeader: jest.fn((k: string, v: any) => {
                    headers[k] = v;
                }),
            };
            const opts = guard.getAuthenticateOptions(createExecutionContext(req, res));
            expect(opts?.prompt).toBe('select_account');
            expect(typeof opts?.state).toBe('string');
            expect(Array.isArray(headers['Set-Cookie'])).toBe(true);
            expect(headers['Set-Cookie'][0]).toContain('torex_oauth_state=');
        });

        it('GoogleOauthGuard maps access_denied callback to cancelled without throwing', async () => {
            const config = createConfig({
                GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
                GOOGLE_CLIENT_SECRET: 'GOCSPX-real-secret',
                OAUTH_STATE_SECRET: 'test-oauth-state-secret-1234567890',
            });
            const guard = new GoogleOauthGuard(config);
            const req: any = {
                url: '/api/auth/google/callback?error=access_denied',
                query: { error: 'access_denied' },
                headers: {},
            };
            const res: any = { getHeader: jest.fn(), setHeader: jest.fn() };
            const allowed = await guard.canActivate(createExecutionContext(req, res));
            expect(allowed).toBe(true);
            expect(req.oauthError).toBe('cancelled');
            expect(res.setHeader).toHaveBeenCalled();
        });

        it('GoogleOauthGuard maps invalid state callback to invalid_state', async () => {
            const secret = 'test-oauth-state-secret-1234567890';
            const config = createConfig({
                GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
                GOOGLE_CLIENT_SECRET: 'GOCSPX-real-secret',
                OAUTH_STATE_SECRET: secret,
            });
            const guard = new GoogleOauthGuard(config);
            const { state } = generateOAuthState(secret, false);
            const req: any = {
                url: `/api/auth/google/callback?code=abc&state=${state}`,
                query: { code: 'abc', state },
                headers: { cookie: '' },
            };
            const res: any = { getHeader: jest.fn(), setHeader: jest.fn() };
            const allowed = await guard.canActivate(createExecutionContext(req, res));
            expect(allowed).toBe(true);
            expect(req.oauthError).toBe('invalid_state');
        });

        it('GoogleOauthGuard.getRequest copies Fastify query and body onto raw IncomingMessage', () => {
            const guard = new GoogleOauthGuard(createConfig({}));
            const rawReq: any = { url: '/api/auth/google/callback?code=g-code&state=g-state', headers: {} };
            const fastifyReq: any = {
                raw: rawReq,
                url: rawReq.url,
                query: { code: 'g-code', state: 'g-state' },
                body: { extra: true },
            };
            const returned = guard.getRequest(createExecutionContext(fastifyReq, {}));
            expect(returned).toBe(rawReq);
            expect(returned.query).toEqual({ code: 'g-code', state: 'g-state' });
            expect(returned.body).toEqual({ extra: true });
        });

        it('AuthController.googleAuthRedirect sends explicit HTTP 302 with Location header on success and error', async () => {
            const authService: any = {
                validateGoogleUser: jest.fn(async () => ({
                    token: 'jwt-123',
                    refreshToken: 'rt-123',
                    requiresContact: false,
                })),
                createOAuthExchangeCode: jest.fn(async () => 'exchange-code-abc'),
            };
            const config = createConfig({
                FRONTEND_URL: 'https://torexjournal.com',
            });
            const controller = new AuthController(
                authService,
                {} as any,
                {} as any,
                {} as any,
                {} as any,
                config,
                {} as any,
            );

            const makeReply = () => {
                const reply: any = {
                    code: jest.fn().mockReturnThis(),
                    header: jest.fn().mockReturnThis(),
                    send: jest.fn().mockReturnThis(),
                    redirect: jest.fn().mockReturnThis(),
                };
                return reply;
            };

            const okReply = makeReply();
            await controller.googleAuthRedirect(
                {
                    user: { googleId: 'g-1', email: 'ok@torexjournal.com', emailVerified: true },
                    headers: { 'user-agent': 'Jest' },
                    ip: '127.0.0.1',
                },
                okReply,
            );
            expect(okReply.code).toHaveBeenCalledWith(302);
            expect(okReply.header).toHaveBeenCalledWith(
                'Location',
                'https://torexjournal.com/auth/callback?code=exchange-code-abc',
            );
            expect(okReply.send).toHaveBeenCalled();

            const errReply = makeReply();
            await controller.googleAuthRedirect(
                { oauthError: 'invalid_state', headers: {} },
                errReply,
            );
            expect(errReply.code).toHaveBeenCalledWith(302);
            expect(errReply.header).toHaveBeenCalledWith(
                'Location',
                'https://torexjournal.com/login?oauthError=invalid_state',
            );
            expect(errReply.send).toHaveBeenCalled();
        });
    });

    describe('AuthService.validateGoogleUser', () => {
        function buildAuthHarness() {
            const users = new Map<string, any>();
            const usersService: any = {
                findOneByGoogleId: jest.fn(async (gid: string) =>
                    Array.from(users.values()).find((u) => u.googleId === gid),
                ),
                findOneByEmail: jest.fn(async (email: string) =>
                    Array.from(users.values()).find((u) => u.email === email),
                ),
                create: jest.fn(async (data: any) => {
                    const user = { id: 'user-new-1', ...data };
                    users.set(user.id, user);
                    return user;
                }),
                update: jest.fn(async (u: any) => {
                    users.set(u.id, u);
                    return u;
                }),
                findOneById: jest.fn(async (id: string) => users.get(id)),
                updateRefreshToken: jest.fn(async () => undefined),
                recordUserActivity: jest.fn(async () => undefined),
            };
            const accountRepo: any = {
                create: jest.fn((x: any) => x),
                save: jest.fn(async (x: any) => x),
                findOne: jest.fn(async () => ({ id: 'acc-1' })),
            };
            const emailProducer: any = { enqueue: jest.fn(async () => true) };
            const auditLogService: any = { log: jest.fn(async () => undefined) };
            const redisSecurity = createMemoryRedis();
            const jwtService: any = { sign: jest.fn(() => 'signed-jwt-token') };
            const configService = createConfig({
                JWT_SECRET: 'test-jwt-secret-12345678901234567890',
                FRONTEND_URL: 'https://torexjournal.com',
            });
            const sessionRepo: any = { save: jest.fn(async (x: any) => x) };
            const cacheManager: any = {
                get: jest.fn(async () => null),
                set: jest.fn(async () => undefined),
                del: jest.fn(async () => undefined),
            };
            const planPermissionService: any = { getUserPlan: jest.fn(async () => 'FREE') };
            const notificationsService: any = { create: jest.fn(async () => ({})) };
            const analyticsService: any = { recordAuthOrBillingConversion: jest.fn() };

            const authService = new AuthService(
                usersService,
                jwtService,
                accountRepo,
                sessionRepo,
                emailProducer,
                cacheManager,
                planPermissionService,
                notificationsService,
                auditLogService,
                configService,
                redisSecurity as any,
                analyticsService,
            );
            return { authService, users, usersService, emailProducer };
        }

        it('rejects unverified Google emails', async () => {
            const { authService } = buildAuthHarness();
            await expect(
                authService.validateGoogleUser({
                    googleId: 'g-1',
                    email: 'unverified@example.com',
                    emailVerified: false,
                }),
            ).rejects.toBeInstanceOf(UnauthorizedException);
        });

        it('links existing user by email and fills missing avatarUrl', async () => {
            const { authService, users, usersService } = buildAuthHarness();
            users.set('u-1', {
                id: 'u-1',
                email: 'trader@torexjournal.com',
                name: 'Trader',
                googleId: null,
                avatarUrl: null,
                emailVerifiedAt: null,
                isBlocked: false,
                twoFactorEnabled: false,
                whatsapp: '+258840000000',
            });

            const res: any = await authService.validateGoogleUser({
                googleId: 'g-123',
                email: 'trader@torexjournal.com',
                emailVerified: true,
                avatarUrl: 'https://lh3.googleusercontent.com/avatar.png',
            });
            expect(res.token).toBe('signed-jwt-token');
            expect(res.requiresContact).toBe(false);
            expect(usersService.update).toHaveBeenCalled();
            expect(users.get('u-1').googleId).toBe('g-123');
            expect(users.get('u-1').avatarUrl).toBe('https://lh3.googleusercontent.com/avatar.png');
        });

        it('creates a new user and sends welcome email', async () => {
            const { authService, emailProducer } = buildAuthHarness();
            const res: any = await authService.validateGoogleUser({
                googleId: 'g-new',
                email: 'new@torexjournal.com',
                emailVerified: true,
                name: 'New Trader',
                avatarUrl: 'https://lh3.googleusercontent.com/new.png',
            });
            expect(res.token).toBe('signed-jwt-token');
            expect(res.requiresContact).toBe(true);
            expect(emailProducer.enqueue).toHaveBeenCalledWith(
                'new@torexjournal.com',
                'WELCOME_EMAIL',
                expect.any(Object),
                expect.any(Object),
            );
        });

        it('blocks suspended accounts with 403', async () => {
            const { authService, users } = buildAuthHarness();
            users.set('u-blk', {
                id: 'u-blk',
                email: 'blocked@torexjournal.com',
                googleId: 'g-blk',
                isBlocked: true,
            });
            await expect(
                authService.validateGoogleUser({
                    googleId: 'g-blk',
                    email: 'blocked@torexjournal.com',
                    emailVerified: true,
                }),
            ).rejects.toBeInstanceOf(HttpException);
        });
    });

    describe('PasskeyService (WebAuthn)', () => {
        function buildPasskeyHarness() {
            const passkeys: any[] = [];
            let seq = 1;
            const passkeyRepo: any = {
                query: jest.fn(async () => []),
                find: jest.fn(async ({ where }: any) =>
                    passkeys.filter((p) => !where?.userId || p.userId === where.userId),
                ),
                findOne: jest.fn(async ({ where }: any) =>
                    passkeys.find((p) => {
                        if (where?.credentialId && p.credentialId !== where.credentialId) return false;
                        if (where?.id && p.id !== where.id) return false;
                        if (where?.userId && p.userId !== where.userId) return false;
                        return true;
                    }) ?? null,
                ),
                create: jest.fn((data: any) => ({ ...data })),
                save: jest.fn(async (entity: any) => {
                    if (!entity.id) {
                        entity.id = `pk-${seq++}`;
                        entity.createdAt = new Date();
                        passkeys.push(entity);
                    } else {
                        const idx = passkeys.findIndex((p) => p.id === entity.id);
                        if (idx >= 0) passkeys[idx] = entity;
                    }
                    return entity;
                }),
                remove: jest.fn(async (entity: any) => {
                    const idx = passkeys.findIndex((p) => p.id === entity.id);
                    if (idx >= 0) passkeys.splice(idx, 1);
                }),
            };

            const users = new Map<string, any>([
                [
                    '11111111-1111-4111-8111-111111111111',
                    {
                        id: '11111111-1111-4111-8111-111111111111',
                        email: 'trader@torexjournal.com',
                        name: 'Trader Pro',
                        username: 'traderpro',
                        isBlocked: false,
                        twoFactorEnabled: false,
                    },
                ],
            ]);

            const usersService: any = {
                findOneById: jest.fn(async (id: string) => users.get(id)),
                findOneByEmail: jest.fn(async (email: string) =>
                    Array.from(users.values()).find((u) => u.email === email),
                ),
            };
            const authService: any = {
                completePasskeyLogin: jest.fn(async (user: any) => ({
                    success: true,
                    token: `jwt-for-${user.id}`,
                    refreshToken: 'rt-passkey',
                })),
            };
            const auditLogService: any = { log: jest.fn(async () => undefined) };
            const redisSecurity = createMemoryRedis();
            const configService = createConfig({
                NODE_ENV: 'production',
                FRONTEND_URL: 'https://www.torexjournal.com',
                BASE_URL: 'https://api.torexjournal.com',
            });

            const service = new PasskeyService(
                passkeyRepo,
                usersService,
                authService,
                auditLogService,
                redisSecurity as any,
                configService,
            );

            return {
                service,
                passkeys,
                users,
                authService,
                auditLogService,
                redisSecurity,
                configService,
            };
        }

        it('normalizes rpID across torexjournal.com subdomains and rejects untrusted origins', () => {
            const cfg = createConfig({
                NODE_ENV: 'production',
                FRONTEND_URL: 'https://www.torexjournal.com',
            });
            const rp = resolvePasskeyRpConfig(cfg, 'https://evil.example.com');
            expect(rp.rpID).toBe('torexjournal.com');
            expect(rp.expectedOrigins).toContain('https://www.torexjournal.com');
            expect(rp.expectedOrigins).not.toContain('https://evil.example.com');

            const devCfg = createConfig({
                NODE_ENV: 'development',
                FRONTEND_URL: 'http://localhost:5173',
            });
            const devRp = resolvePasskeyRpConfig(devCfg, 'http://localhost:5173');
            expect(devRp.rpID).toBe('localhost');
            expect(devRp.expectedOrigins).toContain('http://localhost:5173');
        });

        it('registers a passkey, prevents challenge replay, and rejects duplicates', async () => {
            const h = buildPasskeyHarness();
            const userId = '11111111-1111-4111-8111-111111111111';
            const { options } = await h.service.generateRegistrationOptions(
                userId,
                'https://torexjournal.com',
            );
            expect(options.rp.id).toBe('torexjournal.com');
            expect(options.challenge).toBeTruthy();

            const mockVerifyReg = simplewebauthn.verifyRegistrationResponse as jest.Mock;
            mockVerifyReg.mockResolvedValueOnce({
                verified: true,
                registrationInfo: {
                    credential: {
                        id: 'cred-abc-123',
                        publicKey: new Uint8Array([1, 2, 3, 4]),
                        counter: 0,
                        transports: ['internal'],
                    },
                    credentialDeviceType: 'multiDevice',
                    credentialBackedUp: true,
                    userVerified: true,
                },
            });

            const regResult = await h.service.verifyRegistration(
                userId,
                { response: { id: 'cred-abc-123', response: { transports: ['internal'] } }, name: 'MacBook' },
                { origin: 'https://torexjournal.com', userAgent: 'Mozilla/5.0 Macintosh' },
            );
            expect(regResult.success).toBe(true);
            expect(regResult.passkey.name).toBe('MacBook');
            expect(regResult.passkey.backedUp).toBe(true);
            expect((regResult.passkey as any).publicKey).toBeUndefined();
            expect(h.auditLogService.log).toHaveBeenCalledWith(
                userId,
                'PASSKEY_REGISTERED',
                expect.any(Object),
                undefined,
                expect.any(String),
            );

            // Replay same challenge must fail
            await expect(
                h.service.verifyRegistration(userId, { response: { id: 'cred-abc-123' } }),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            // Duplicate credential registration must fail with 409
            await h.service.generateRegistrationOptions(userId, 'https://torexjournal.com');
            mockVerifyReg.mockResolvedValueOnce({
                verified: true,
                registrationInfo: {
                    credential: {
                        id: 'cred-abc-123',
                        publicKey: new Uint8Array([1, 2, 3, 4]),
                        counter: 0,
                    },
                    credentialDeviceType: 'multiDevice',
                    credentialBackedUp: true,
                    userVerified: true,
                },
            });
            await expect(
                h.service.verifyRegistration(userId, { response: { id: 'cred-abc-123' } }),
            ).rejects.toBeInstanceOf(ConflictException);
        });

        it('does not leak user existence in authentication options', async () => {
            const h = buildPasskeyHarness();
            const unknown = await h.service.generateAuthenticationOptions(
                'nonexistent@torexjournal.com',
                'https://torexjournal.com',
            );
            expect(unknown.options.allowCredentials).toEqual([]);
            expect(unknown.challengeId).toBeTruthy();

            const usernameless = await h.service.generateAuthenticationOptions(
                undefined,
                'https://torexjournal.com',
            );
            expect(usernameless.options.allowCredentials).toBeUndefined();
        });

        it('authenticates with passkey, updates counter/lastUsedAt, and blocks replay & suspended users', async () => {
            const h = buildPasskeyHarness();
            const userId = '11111111-1111-4111-8111-111111111111';
            h.passkeys.push({
                id: 'pk-1',
                userId,
                credentialId: 'cred-login-1',
                publicKey: Buffer.from([9, 8, 7]).toString('base64url'),
                counter: 2,
                transports: ['internal'],
                deviceType: 'multiDevice',
                backedUp: true,
                name: 'iPhone',
                lastUsedAt: null,
                createdAt: new Date(),
            });

            const { challengeId } = await h.service.generateAuthenticationOptions(
                'trader@torexjournal.com',
                'https://torexjournal.com',
            );

            const mockVerifyAuth = simplewebauthn.verifyAuthenticationResponse as jest.Mock;
            mockVerifyAuth.mockResolvedValueOnce({
                verified: true,
                authenticationInfo: {
                    credentialID: 'cred-login-1',
                    newCounter: 3,
                    userVerified: true,
                    credentialDeviceType: 'multiDevice',
                    credentialBackedUp: true,
                    origin: 'https://torexjournal.com',
                    rpID: 'torexjournal.com',
                },
            });

            const authRes: any = await h.service.verifyAuthentication(
                { challengeId, response: { id: 'cred-login-1' } },
                { origin: 'https://torexjournal.com', ip: '127.0.0.1' },
            );
            expect(authRes.success).toBe(true);
            expect(authRes.token).toBe(`jwt-for-${userId}`);
            expect(h.passkeys[0].counter).toBe(3);
            expect(h.passkeys[0].lastUsedAt).toBeInstanceOf(Date);
            expect(h.authService.completePasskeyLogin).toHaveBeenCalledWith(
                expect.objectContaining({ id: userId }),
                expect.objectContaining({ userVerified: true }),
            );

            // Replay fails
            await expect(
                h.service.verifyAuthentication({ challengeId, response: { id: 'cred-login-1' } }),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            // Blocked user fails with 403
            h.users.get(userId).isBlocked = true;
            const blockedOpt = await h.service.generateAuthenticationOptions();
            await expect(
                h.service.verifyAuthentication({
                    challengeId: blockedOpt.challengeId,
                    response: { id: 'cred-login-1' },
                }),
            ).rejects.toBeInstanceOf(HttpException);
        });

        it('enforces ownership when removing a passkey', async () => {
            const h = buildPasskeyHarness();
            h.passkeys.push({
                id: 'pk-owner-1',
                userId: 'owner-user',
                credentialId: 'cred-own',
                publicKey: 'abc',
                counter: 0,
                name: 'Owner Key',
            });

            await expect(
                h.service.removePasskey('other-user', 'pk-owner-1'),
            ).rejects.toBeInstanceOf(NotFoundException);

            const ok = await h.service.removePasskey('owner-user', 'pk-owner-1');
            expect(ok).toEqual({ success: true });
            expect(h.passkeys).toHaveLength(0);
        });

        it('throws BadRequestException when registration verification returns verified=false', async () => {
            const h = buildPasskeyHarness();
            const userId = '11111111-1111-4111-8111-111111111111';
            await h.service.generateRegistrationOptions(userId);
            (simplewebauthn.verifyRegistrationResponse as jest.Mock).mockResolvedValueOnce({
                verified: false,
            });
            await expect(
                h.service.verifyRegistration(userId, { response: { id: 'bad' } }),
            ).rejects.toBeInstanceOf(BadRequestException);
        });
    });
});
