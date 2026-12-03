jest.mock('otplib', () => ({
    generateSecret: jest.fn(() => 'JBSWY3DPEHPK3PXP'),
    generateURI: jest.fn(() => 'otpauth://totp/test'),
    verifySync: jest.fn(() => ({ valid: true })),
}));

import { BadRequestException, ExecutionContext, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import * as otplib from 'otplib';
import { getServerKemPublicBundle } from './payload-envelope.util';
import { sanitizePublicErrorResponse } from '../observability/error-sanitizer.util';
import { GenericExceptionFilter } from '../filters/generic-exception.filter';
import { TelemetryService } from '../observability/telemetry.service';
import { generateOAuthState, verifyOAuthState } from '../../auth/oauth-state.util';
import { AuthService } from '../../auth/auth.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../guards/optional-jwt-auth.guard';
import { CryptoUtil } from '../utils/crypto.util';
import { buildSessionCacheKey, getTwoFactorEncryptionKeyring } from './security.config';

describe('Phase 2 Auth, Clock Sync, Error Hygiene & Guards', () => {
    const prevJwtSecret = process.env.JWT_SECRET;
    const prevTwoFactorKey = process.env.TWO_FACTOR_ENCRYPTION_KEY;

    beforeAll(() => {
        process.env.JWT_SECRET = 'phase2-test-jwt-secret-min-32-chars!!';
        process.env.TWO_FACTOR_ENCRYPTION_KEY = 'phase2-2fa-encryption-secret-min-32-chars!!';
    });

    afterAll(() => {
        if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevJwtSecret;
        if (prevTwoFactorKey === undefined) delete process.env.TWO_FACTOR_ENCRYPTION_KEY;
        else process.env.TWO_FACTOR_ENCRYPTION_KEY = prevTwoFactorKey;
    });

    it('getServerKemPublicBundle includes serverTime for client clock synchronization', () => {
        const before = Date.now();
        const bundle = getServerKemPublicBundle();
        const after = Date.now();

        expect(bundle.kid).toMatch(/^sk_/);
        expect(typeof bundle.serverTime).toBe('number');
        expect(bundle.serverTime).toBeGreaterThanOrEqual(before);
        expect(bundle.serverTime).toBeLessThanOrEqual(after);
    });

    it('sanitizePublicErrorResponse sanitizes ThrottlerException, Falha na validação, and statusCode leaks', () => {
        const throttleRes = sanitizePublicErrorResponse({
            status: HttpStatus.TOO_MANY_REQUESTS,
            rawMessage: 'ThrottlerException: Too Many Requests',
            path: '/api/auth/login',
            correlationId: 'aa11bb22',
        });
        expect(throttleRes.wasSanitized).toBe(true);
        expect(throttleRes.publicMessage).not.toMatch(/ThrottlerException|Too Many Requests/i);
        expect(throttleRes.publicMessage).toContain('Aguarde alguns instantes');

        const valRes = sanitizePublicErrorResponse({
            status: HttpStatus.BAD_REQUEST,
            rawMessage: 'Falha na validação do campo x',
            path: '/api/auth/login',
            correlationId: 'cc33dd44',
        });
        expect(valRes.wasSanitized).toBe(true);
        expect(valRes.publicMessage).not.toContain('Falha na validação');
    });

    it('GenericExceptionFilter preserves structured plan/quota metadata and blocks non-GET SPA fallback', () => {
        const telemetry = new TelemetryService();
        const filter = new GenericExceptionFilter(telemetry);
        let sentStatus = 0;
        let sentBody: any = null;
        const reply: any = {
            header: jest.fn().mockReturnThis(),
            status: jest.fn((s: number) => {
                sentStatus = s;
                return reply;
            }),
            send: jest.fn((b: any) => {
                sentBody = b;
                return reply;
            }),
        };
        const host: any = {
            switchToHttp: () => ({
                getResponse: () => reply,
                getRequest: () => ({
                    method: 'POST',
                    url: '/api/dashboard/backtest/session-sync',
                    raw: { url: '/api/dashboard/backtest/session-sync' },
                    headers: { 'x-correlation-id': '12345678' },
                }),
            }),
        };

        filter.catch(
            new BadRequestException({
                message: 'Limite mensal de sessões atingido.',
                code: 'BACKTEST_MONTHLY_QUOTA_EXCEEDED',
                requiredPlan: 'PRO',
                monthlyLimit: 10,
                credits: 0,
            }),
            host,
        );

        expect(sentStatus).toBe(400);
        expect(sentBody.message).toBe('Limite mensal de sessões atingido.');
        expect(sentBody.code).toBe('BACKTEST_MONTHLY_QUOTA_EXCEEDED');
        expect(sentBody.requiredPlan).toBe('PRO');
        expect(sentBody.monthlyLimit).toBe(10);
        expect(sentBody.credits).toBe(0);
    });

    it('verifyOAuthState fails closed when t-oauth state cookie is absent', () => {
        const secret = 'oauth-secret-phase2';
        const { state } = generateOAuthState(secret, true);
        expect(verifyOAuthState(state, undefined, secret)).toBe(false);
        expect(verifyOAuthState(state, '', secret)).toBe(false);
    });

    it('AuthService.verifyTwoFactorSetup issues a verified JWT and setTwoFactor(false) decrypts v3 AAD secret with 900_000ms rate limit', async () => {
        const userId = 'user-2fa-1';
        const configService: any = {
            get: jest.fn((k: string) => {
                if (k === 'JWT_SECRET') return process.env.JWT_SECRET;
                if (k === 'TWO_FACTOR_ENCRYPTION_KEY') return process.env.TWO_FACTOR_ENCRYPTION_KEY;
                return undefined;
            }),
        };
        const keyring = getTwoFactorEncryptionKeyring(configService);
        const rawSecret = 'JBSWY3DPEHPK3PXP';
        const encryptedSecret = CryptoUtil.encrypt(rawSecret, keyring, { aad: `totp:${userId}` });

        const user: any = {
            id: userId,
            email: 'trader@torex.com',
            twoFactorSecret: encryptedSecret,
            twoFactorEnabled: false,
            isTwoFactorConfirmed: false,
            passwordHash: null,
        };

        const usersService: any = {
            findOneById: jest.fn().mockResolvedValue(user),
            update: jest.fn().mockImplementation(async (u: any) => u),
            invalidateAuthGuardCache: jest.fn().mockResolvedValue(undefined),
            updateRefreshToken: jest.fn().mockResolvedValue(undefined),
            recordUserActivity: jest.fn().mockResolvedValue(undefined),
        };
        const jwtService: any = {
            sign: jest.fn((payload: any) => `signed.${payload.isTwoFactorVerified ? 'verified' : 'unverified'}`),
        };
        const sessionRepository: any = {
            save: jest.fn().mockResolvedValue({}),
        };
        const redisSecurity: any = {
            incrementWithWindow: jest.fn().mockResolvedValue({ count: 1 }),
            getValue: jest.fn().mockResolvedValue(null),
            consumeOnce: jest.fn().mockResolvedValue(null),
        };
        const auditLogService: any = { log: jest.fn().mockResolvedValue(undefined) };
        const cacheManager: any = { set: jest.fn().mockResolvedValue(undefined) };

        const authService = new AuthService(
            usersService,
            jwtService,
            {} as any,
            sessionRepository,
            {} as any,
            cacheManager,
            { getUserPlan: jest.fn().mockResolvedValue('FREE') } as any,
            {} as any,
            auditLogService,
            configService,
            redisSecurity,
        );

        const verifyMock = otplib.verifySync as jest.Mock;
        verifyMock.mockReset();
        verifyMock.mockReturnValue({ valid: true });

        const setupRes: any = await authService.verifyTwoFactorSetup(userId, '123456', '127.0.0.1', 'jest');
        expect(setupRes.success).toBe(true);
        expect(setupRes.token).toBe('signed.verified');
        expect(user.twoFactorEnabled).toBe(true);

        const disableRes: any = await authService.setTwoFactor(userId, false, { code: '123456' });
        expect(disableRes.success).toBe(true);
        expect(disableRes.enabled).toBe(false);
        expect(redisSecurity.incrementWithWindow).toHaveBeenCalledWith(
            `2fa_disable_attempts:${userId}`,
            900_000,
        );
        expect(verifyMock).toHaveBeenCalledWith({
            token: '123456',
            secret: rawSecret,
        });
    });

    it('JwtAuthGuard maps transient DB/infra errors to 503 ServiceUnavailableException instead of 401', async () => {
        const redisSecurity: any = {
            incrementWithWindow: jest.fn().mockResolvedValue({ count: 1 }),
        };
        const usersService: any = {};
        const guard = new JwtAuthGuard(redisSecurity, usersService);
        const superProto = Object.getPrototypeOf(JwtAuthGuard.prototype);
        const canActivateSpy = jest
            .spyOn(superProto, 'canActivate')
            .mockRejectedValueOnce(Object.assign(new Error('Connection terminated unexpectedly'), { code: '08006' }));

        const ctx = {
            switchToHttp: () => ({
                getRequest: () => ({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }),
            }),
        } as unknown as ExecutionContext;

        try {
            await expect(guard.canActivate(ctx)).rejects.toThrow(ServiceUnavailableException);
        } finally {
            canActivateSpy.mockRestore();
        }
    });

    it('OptionalJwtAuthGuard hashes session cache keys, reads cookies, and enforces jwt_revoked', async () => {
        const token = 'cookie-jwt-token';
        const payload = { id: 'u-10', jti: 'revoked-jti-1' };
        const jwtService: any = { verifyAsync: jest.fn().mockResolvedValue(payload) };
        const configService: any = { get: jest.fn().mockReturnValue(process.env.JWT_SECRET) };
        const cacheManager: any = {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
        };
        const dataSource: any = { query: jest.fn() };
        const redisSecurity: any = {
            getValue: jest.fn().mockImplementation(async (k: string) =>
                k === 'jwt_revoked:revoked-jti-1' ? '1' : null,
            ),
        };

        const guard = new OptionalJwtAuthGuard(
            jwtService,
            configService,
            cacheManager,
            dataSource,
            redisSecurity,
        );
        const req: any = { headers: { cookie: `torex_at=${token}` } };
        const ctx = {
            switchToHttp: () => ({ getRequest: () => req }),
        } as unknown as ExecutionContext;

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
        expect(req.user).toBeNull();
        expect(cacheManager.get).not.toHaveBeenCalledWith(`user_session:${token}`);

        // Active non-revoked cookie session must use hashed cache key
        redisSecurity.getValue.mockResolvedValueOnce(null);
        dataSource.query
            .mockResolvedValueOnce([{ id: 's1', isActive: true, expiresAt: new Date(Date.now() + 60_000) }])
            .mockResolvedValueOnce([{ is_blocked: false }]);

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
        expect(req.user).toEqual(payload);
        expect(cacheManager.set).toHaveBeenCalledWith(
            buildSessionCacheKey(token),
            'active',
            300_000,
        );
    });
});
