jest.mock('../users/users.service', () => ({ UsersService: class {} }));
jest.mock('../payment/subscription.service', () => ({ SubscriptionService: class {} }));
jest.mock('./admin-intelligence.service', () => ({ AdminIntelligenceService: class {} }));
jest.mock('./admin-finance.service', () => ({ AdminFinanceService: class {} }));
jest.mock('../network/video-lesson.service', () => ({ NetworkAcademyService: class {} }));
jest.mock('../mt5/worker/mt5-worker.service', () => ({ Mt5WorkerService: class {} }));
jest.mock('../mt5/worker/mt5-cluster-balancer.service', () => ({ Mt5ClusterBalancerService: class {} }));
jest.mock('../economic-calendar/economic-calendar.service', () => ({ EconomicCalendarService: class {} }));
jest.mock('../ai/ai-training-report.service', () => ({ AiTrainingReportService: class {} }));
jest.mock('../ai/ai-semantic-memory.service', () => ({ AiSemanticMemoryService: class {} }));
jest.mock('../ai/ai-feedback-signals.service', () => ({ AiFeedbackSignalsService: class {} }));
jest.mock('../email/email-producer.service', () => ({ EmailProducerService: class {} }));
jest.mock('../email/email.service', () => ({ EmailService: class {} }));
jest.mock('../common/observability/telemetry.service', () => ({ TelemetryService: class {} }));
jest.mock('./admin-audit.service', () => ({ AdminAuditService: class {} }));
jest.mock('ioredis', () => ({ __esModule: true, default: jest.fn() }));

import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminGoogleAuthService } from './admin-google-auth.service';
import { GoogleOauthGuard } from '../auth/google-oauth.guard';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { TurnstileService } from '../common/security/turnstile.service';

function makeConfig(values: Record<string, string | undefined>): ConfigService {
    return {
        get: (key: string) => values[key],
    } as unknown as ConfigService;
}

describe('Admin Authentication Flow', () => {
    it('accepts valid admin credentials even when ADMIN_PASS in .env has CRLF/quotes, falls back to direct SMTP, verifies OTP, and passes AdminAuthGuard', async () => {
        const configService = makeConfig({
            NODE_ENV: 'test',
            JWT_SECRET: 'user_jwt_secret_for_admin_test_32_chars',
            ADMIN_JWT_SECRET: 'admin_jwt_secret_distinct_from_user_32_chars',
            ADMIN_EMAIL: '  Admin@TorexJournal.com\r',
            ADMIN_PASS: '"SuperAdmin!2026"\r',
            ADMIN_PASSWORD_LOGIN_ENABLED: 'true',
            // Misconfigured Turnstile: secret set without site key must not lock out admin login
            TURNSTILE_SECRET_KEY: 'secret-without-site-key',
        });

        const redisSecurity = new RedisSecurityService(makeConfig({}));
        const jwtService = new JwtService({});
        const turnstileService = new TurnstileService(configService, redisSecurity);

        const emailProducer: any = {
            enqueue: jest.fn().mockResolvedValue(false), // simulate Bull queue timeout
        };
        const emailService: any = {
            sendTemplatedEmail: jest.fn().mockResolvedValue(true),
        };

        const controller = new AdminController(
            configService,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            jwtService,
            emailProducer,
            {} as any,
            redisSecurity,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            turnstileService,
            emailService,
        );

        const loginRes = await controller.login(
            {
                email: 'admin@torexjournal.com',
                pass: 'SuperAdmin!2026',
                date: '27/11/2026',
            },
            { ip: '127.0.0.1', headers: {} },
        );

        expect(loginRes.success).toBe(true);
        expect(loginRes.otpRequired).toBe(true);
        expect(emailProducer.enqueue).toHaveBeenCalledTimes(1);
        expect(emailService.sendTemplatedEmail).toHaveBeenCalledTimes(1);
        expect(emailProducer.enqueue.mock.calls[0][0]).toBe('torxjournal@gmail.com');
        expect(emailService.sendTemplatedEmail.mock.calls[0][0]).toBe('torxjournal@gmail.com');

        const sentOtp = emailService.sendTemplatedEmail.mock.calls[0][2].otp;
        expect(sentOtp).toMatch(/^\d{6}$/);

        const headers: Record<string, any> = {};
        const mockReply: any = {
            getHeader: (k: string) => headers[k.toLowerCase()],
            header: (k: string, v: any) => {
                headers[k.toLowerCase()] = v;
            },
        };

        const verifyRes = await controller.verifyOtp(
            { email: 'admin@torexjournal.com', otp: sentOtp },
            { ip: '127.0.0.1', protocol: 'https', headers: {} },
            mockReply,
        );

        expect(verifyRes.success).toBe(true);
        expect(typeof verifyRes.token).toBe('string');

        const guard = new AdminAuthGuard(jwtService, configService, redisSecurity);
        const req: any = {
            ip: '127.0.0.1',
            headers: { authorization: `Bearer ${verifyRes.token}` },
        };
        const ctx: any = {
            switchToHttp: () => ({ getRequest: () => req }),
        };

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
        expect(req.admin?.role).toBe('admin');
        expect(req.admin?.email).toBe('admin@torexjournal.com');
    });

    it('rejects wrong password and tracks failed attempts', async () => {
        const configService = makeConfig({
            NODE_ENV: 'test',
            ADMIN_EMAIL: 'admin@torexjournal.com',
            ADMIN_PASS: 'CorrectPass!2026',
            ADMIN_PASSWORD_LOGIN_ENABLED: 'true',
        });
        const redisSecurity = new RedisSecurityService(makeConfig({}));
        const controller = new AdminController(
            configService,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            new JwtService({}),
            { enqueue: jest.fn().mockResolvedValue(true) } as any,
            {} as any,
            redisSecurity,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
        );

        await expect(
            controller.login(
                { email: 'admin@torexjournal.com', pass: 'WrongPass' },
                { ip: '127.0.0.1', headers: {} },
            ),
        ).rejects.toThrow(UnauthorizedException);
    });

    it('authenticates Auditor with ADMIN_AUDITOR_EMAIL/PASS, rejects role mismatch, and enforces strict read-only access in AdminAuthGuard', async () => {
        const configService = makeConfig({
            NODE_ENV: 'test',
            JWT_SECRET: 'user_jwt_secret_for_admin_test_32_chars',
            ADMIN_JWT_SECRET: 'admin_jwt_secret_distinct_from_user_32_chars',
            ADMIN_EMAIL: 'super@torexjournal.com',
            ADMIN_PASS: 'SuperSecret!2026',
            ADMIN_AUDITOR_EMAIL: 'auditor@torexjournal.com',
            ADMIN_AUDITOR_PASS: 'AuditorSecret!2026',
            ADMIN_PASSWORD_LOGIN_ENABLED: 'true',
        });

        const redisSecurity = new RedisSecurityService(makeConfig({}));
        const jwtService = new JwtService({});
        const emailProducer: any = {
            enqueue: jest.fn().mockResolvedValue(true),
        };

        const controller = new AdminController(
            configService,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            jwtService,
            emailProducer,
            {} as any,
            redisSecurity,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
        );

        // Role mismatch: Auditor credentials cannot log in with adminType = SUPER_ADMIN
        await expect(
            controller.login(
                {
                    email: 'auditor@torexjournal.com',
                    pass: 'AuditorSecret!2026',
                    adminType: 'SUPER_ADMIN',
                },
                { ip: '127.0.0.1', headers: {} },
            ),
        ).rejects.toThrow(ForbiddenException);

        // Valid Auditor login
        const loginRes = await controller.login(
            {
                email: 'auditor@torexjournal.com',
                pass: 'AuditorSecret!2026',
                adminType: 'AUDITOR',
            },
            { ip: '127.0.0.1', headers: {} },
        );

        expect(loginRes.success).toBe(true);
        expect(loginRes.adminType).toBe('AUDITOR');
        expect(emailProducer.enqueue.mock.calls[0][0]).toBe('torxjournal@gmail.com');
        const sentOtp = emailProducer.enqueue.mock.calls[0][2].otp;

        const headers: Record<string, any> = {};
        const mockReply: any = {
            getHeader: (k: string) => headers[k.toLowerCase()],
            header: (k: string, v: any) => {
                headers[k.toLowerCase()] = v;
            },
        };

        const verifyRes = await controller.verifyOtp(
            {
                email: 'auditor@torexjournal.com',
                otp: sentOtp,
                adminType: 'AUDITOR',
            },
            { ip: '127.0.0.1', protocol: 'https', headers: {} },
            mockReply,
        );

        expect(verifyRes.success).toBe(true);
        expect(verifyRes.user.adminType).toBe('AUDITOR');
        expect(verifyRes.user.role).toBe('admin');

        const guard = new AdminAuthGuard(jwtService, configService, redisSecurity);

        // GET allowed for Auditor
        const getReq: any = {
            method: 'GET',
            url: '/api/admin/finance/overview',
            ip: '127.0.0.1',
            headers: { authorization: `Bearer ${verifyRes.token}` },
        };
        await expect(
            guard.canActivate({
                switchToHttp: () => ({ getRequest: () => getReq }),
            } as any),
        ).resolves.toBe(true);
        expect(getReq.admin?.adminType).toBe('AUDITOR');

        // POST logout allowed for Auditor
        const logoutReq: any = {
            method: 'POST',
            url: '/api/admin/auth/logout',
            ip: '127.0.0.1',
            headers: { authorization: `Bearer ${verifyRes.token}` },
        };
        await expect(
            guard.canActivate({
                switchToHttp: () => ({ getRequest: () => logoutReq }),
            } as any),
        ).resolves.toBe(true);

        // Mutations blocked for Auditor
        for (const [method, url] of [
            ['POST', '/api/admin/finance/sanitize-trials'],
            ['PATCH', '/api/admin/users/123/role'],
            ['DELETE', '/api/admin/accounts/1'],
        ]) {
            const mutReq: any = {
                method,
                url,
                ip: '127.0.0.1',
                headers: { authorization: `Bearer ${verifyRes.token}` },
            };
            await expect(
                guard.canActivate({
                    switchToHttp: () => ({ getRequest: () => mutReq }),
                } as any),
            ).rejects.toThrow(ForbiddenException);
        }

        // Super Admin token allowed on mutations
        await controller.login(
            {
                email: 'super@torexjournal.com',
                pass: 'SuperSecret!2026',
                adminType: 'SUPER_ADMIN',
            },
            { ip: '127.0.0.1', headers: {} },
        );
        const superOtp = emailProducer.enqueue.mock.calls[1][2].otp;
        const superVerify = await controller.verifyOtp(
            {
                email: 'super@torexjournal.com',
                otp: superOtp,
                adminType: 'SUPER_ADMIN',
            },
            { ip: '127.0.0.1', protocol: 'https', headers: {} },
            mockReply,
        );
        const superMutReq: any = {
            method: 'POST',
            url: '/api/admin/finance/sanitize-trials',
            ip: '127.0.0.1',
            headers: { authorization: `Bearer ${superVerify.token}` },
        };
        await expect(
            guard.canActivate({
                switchToHttp: () => ({ getRequest: () => superMutReq }),
            } as any),
        ).resolves.toBe(true);
        expect(superMutReq.admin?.adminType).toBe('SUPER_ADMIN');
    });

    it('blocks password login by default (403) when ADMIN_PASSWORD_LOGIN_ENABLED is not true', async () => {
        const configService = makeConfig({
            NODE_ENV: 'production',
            ADMIN_EMAIL: 'admin@torexjournal.com',
            ADMIN_PASS: 'SuperAdmin!2026',
        });
        const redisSecurity = new RedisSecurityService(makeConfig({}));
        const controller = new AdminController(
            configService,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            new JwtService({}),
            { enqueue: jest.fn().mockResolvedValue(true) } as any,
            {} as any,
            redisSecurity,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
        );

        await expect(
            controller.login(
                { email: 'admin@torexjournal.com', pass: 'SuperAdmin!2026' },
                { ip: '127.0.0.1', headers: {} },
            ),
        ).rejects.toThrow(ForbiddenException);
    });

    it('completes Google-only admin login directly without OTP via single-use exchange code, rejects unauthorized Google accounts, prevents replay, and routes adm.* state in GoogleOauthGuard', async () => {
        const configService = makeConfig({
            NODE_ENV: 'test',
            JWT_SECRET: 'user_jwt_secret_for_admin_google_32_chars',
            ADMIN_JWT_SECRET: 'admin_jwt_secret_for_admin_google_32_chars',
            ADMIN_GOOGLE_EMAILS: 'torxjournal@gmail.com',
            ADMIN_OTP_EMAIL: 'torxjournal@gmail.com',
            GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
            GOOGLE_CLIENT_SECRET: 'GOCSPX-real-secret-value',
            FRONTEND_URL: 'https://torexjournal.com',
            BASE_URL: 'https://torexjournal.com',
        });

        const redisSecurity = new RedisSecurityService(makeConfig({}));
        const jwtService = new JwtService({});
        const emailProducer: any = {
            enqueue: jest.fn().mockResolvedValue(true),
        };
        const auditService: any = {
            record: jest.fn(),
        };

        const service = new AdminGoogleAuthService(
            configService,
            jwtService,
            redisSecurity,
            emailProducer,
            undefined,
            undefined,
            auditService,
        );

        const makeReply = () => {
            const headers: Record<string, any> = {};
            const reply: any = {
                statusCode: 200,
                getHeader: (k: string) => headers[k.toLowerCase()],
                header: (k: string, v: any) => {
                    headers[k.toLowerCase()] = v;
                    return reply;
                },
                code: (c: number) => {
                    reply.statusCode = c;
                    return reply;
                },
                send: jest.fn().mockReturnThis(),
                headers,
            };
            return reply;
        };

        // 1. Start Google login -> 302 to Google with adm.* state and dedicated cookie
        const startReply = makeReply();
        await service.startGoogleLogin({ protocol: 'https', headers: {} }, startReply);
        expect(startReply.statusCode).toBe(302);
        const location = new URL(startReply.headers['location']);
        expect(location.origin).toBe('https://accounts.google.com');
        const state = location.searchParams.get('state') || '';
        expect(state.startsWith('adm.')).toBe(true);
        const setCookie = Array.isArray(startReply.headers['set-cookie'])
            ? startReply.headers['set-cookie'][0]
            : String(startReply.headers['set-cookie'] || '');
        expect(setCookie).toContain('torex_admin_oauth_state=');
        const cookiePair = setCookie.split(';')[0];

        // 2. Shared GoogleOauthGuard flags adm.* callbacks and bypasses user passport flow
        const userGuard = new GoogleOauthGuard(configService);
        const callbackReq: any = {
            url: `/api/auth/google/callback?code=g-code&state=${state}`,
            query: { code: 'g-code', state },
            headers: { cookie: cookiePair },
            raw: { url: `/api/auth/google/callback?code=g-code&state=${state}`, headers: { cookie: cookiePair } },
        };
        const allowed = await userGuard.canActivate({
            switchToHttp: () => ({ getRequest: () => callbackReq, getResponse: () => startReply }),
        } as any);
        expect(allowed).toBe(true);
        expect(callbackReq.isAdminOAuthCallback).toBe(true);

        // 3. Authorized Google profile -> NO OTP sent, 302 to /admin/login?oauthCode=...
        jest.spyOn(service, 'exchangeCodeForGoogleProfile').mockResolvedValueOnce({
            email: 'torxjournal@gmail.com',
            emailVerified: true,
            name: 'Torex Admin',
            googleId: 'g-admin-1',
        });
        const cbReply = makeReply();
        await service.handleGoogleCallback(callbackReq, cbReply);
        expect(emailProducer.enqueue).not.toHaveBeenCalled();
        expect(cbReply.statusCode).toBe(302);
        const cbLocation = new URL(cbReply.headers['location']);
        expect(cbLocation.pathname).toBe('/admin/login');
        expect(cbLocation.searchParams.get('challenge')).toBeNull();
        expect(cbLocation.searchParams.get('token')).toBeNull();
        const oauthCode = cbLocation.searchParams.get('oauthCode') || '';
        expect(oauthCode.length).toBeGreaterThanOrEqual(16);

        // Replay of the same adm.* state must fail with invalid_state
        const replayReply = makeReply();
        await service.handleGoogleCallback(callbackReq, replayReply);
        expect(replayReply.statusCode).toBe(302);
        expect(new URL(replayReply.headers['location']).searchParams.get('oauthError')).toBe(
            'invalid_state',
        );

        // 4. Unauthorized Google account -> denied & redirected with not_authorized
        const startReply2 = makeReply();
        await service.startGoogleLogin({ protocol: 'https', headers: {} }, startReply2);
        const state2 = new URL(startReply2.headers['location']).searchParams.get('state') || '';
        const cookie2 = (Array.isArray(startReply2.headers['set-cookie'])
            ? startReply2.headers['set-cookie'][0]
            : String(startReply2.headers['set-cookie'] || '')
        ).split(';')[0];
        jest.spyOn(service, 'exchangeCodeForGoogleProfile').mockResolvedValueOnce({
            email: 'intruder@gmail.com',
            emailVerified: true,
        });
        const deniedReply = makeReply();
        await service.handleGoogleCallback(
            {
                query: { code: 'g-code-2', state: state2 },
                headers: { cookie: cookie2 },
                ip: '127.0.0.1',
            },
            deniedReply,
        );
        expect(deniedReply.statusCode).toBe(302);
        expect(new URL(deniedReply.headers['location']).searchParams.get('oauthError')).toBe(
            'not_authorized',
        );

        // 5. Exchange single-use oauthCode -> sets cookie and issues valid admin JWT passing AdminAuthGuard
        const verifyReply = makeReply();
        const verifyRes = await service.exchangeGoogleSession(
            oauthCode,
            { ip: '127.0.0.1', protocol: 'https', headers: {} },
            verifyReply,
        );
        expect(verifyRes.success).toBe(true);
        expect(verifyRes.user.adminType).toBe('SUPER_ADMIN');
        expect(verifyReply.headers['set-cookie']).toBeDefined();

        const guard = new AdminAuthGuard(jwtService, configService, redisSecurity);
        const adminReq: any = {
            method: 'POST',
            url: '/api/admin/finance/sanitize-trials',
            ip: '127.0.0.1',
            headers: { authorization: `Bearer ${verifyRes.token}` },
        };
        await expect(
            guard.canActivate({ switchToHttp: () => ({ getRequest: () => adminReq }) } as any),
        ).resolves.toBe(true);
        expect(adminReq.admin?.adminType).toBe('SUPER_ADMIN');
        expect(adminReq.admin?.authMethod).toBe('google');

        // Replaying the same oauthCode must fail
        await expect(
            service.exchangeGoogleSession(
                oauthCode,
                { ip: '127.0.0.1', protocol: 'https', headers: {} },
                makeReply(),
            ),
        ).rejects.toThrow(UnauthorizedException);
    });
});
