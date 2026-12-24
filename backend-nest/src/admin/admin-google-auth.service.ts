import {
    ForbiddenException,
    Injectable,
    Logger,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomBytes, randomInt, randomUUID } from 'crypto';
import type { FastifyReply } from 'fastify';
import {
    extractTrustedClientIp,
    getAdminJwtSecret,
    getAdminOAuthStateSecret,
    getAdminOtpSecret,
    isRequestHttps,
    timingSafeEqualStr,
} from '../common/security/security.config';
import { setAdminSessionCookie } from '../common/security/cookie-security.util';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    buildAdminOtpKey,
    hashDomainOtp,
    verifyDomainOtp,
} from '../common/security/otp-security.util';
import { maskEmailAddress } from '../common/security/payload-envelope.util';
import { extractCookieValue } from '../auth/oauth-state.util';
import { EmailProducerService } from '../email/email-producer.service';
import { EmailService } from '../email/email.service';
import { AdminAuditService } from './admin-audit.service';
import {
    AdminAccountsService,
    readConfiguredEnvAdminAccounts,
    ResolvedAdminIdentity,
} from './admin-accounts.service';
import type { AdminRoleType } from './entities/admin-account.entity';

export const ADMIN_OAUTH_STATE_COOKIE_NAME = 'torex_admin_oauth_state';
const ADMIN_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const ADMIN_OTP_TTL_MS = 5 * 60 * 1000;

const PLACEHOLDER_VALUES = new Set([
    'dummy_google_client_id',
    'dummy_google_secret',
    'change_me',
    'your_client_id',
    'your_client_secret',
]);

function isRealSecret(value: string): boolean {
    const normalized = value.trim().toLowerCase();
    if (!normalized) return false;
    if (PLACEHOLDER_VALUES.has(normalized)) return false;
    if (normalized.startsWith('dummy_') || normalized.startsWith('change_me')) return false;
    return true;
}

function appendSetCookie(res: FastifyReply, cookieValue: string) {
    if (!res || typeof res.header !== 'function') return;
    const prev = typeof res.getHeader === 'function' ? res.getHeader('set-cookie') : undefined;
    const next = Array.isArray(prev)
        ? [...prev.map(String), cookieValue]
        : prev
          ? [String(prev), cookieValue]
          : [cookieValue];
    res.header('Set-Cookie', next);
}

function getQueryParams(req: any): Record<string, string | undefined> {
    if (req?.query && typeof req.query === 'object') {
        return req.query;
    }
    const rawUrl = String(req?.raw?.url || req?.url || '');
    const qIdx = rawUrl.indexOf('?');
    if (qIdx === -1) return {};
    const parsed: Record<string, string> = {};
    new URLSearchParams(rawUrl.slice(qIdx + 1)).forEach((v, k) => {
        parsed[k] = v;
    });
    return parsed;
}

export interface GoogleUserProfile {
    email: string;
    emailVerified: boolean;
    name?: string;
    googleId?: string;
}

@Injectable()
export class AdminGoogleAuthService {
    private readonly logger = new Logger(AdminGoogleAuthService.name);

    constructor(
        private readonly configService: ConfigService,
        private readonly jwtService: JwtService,
        private readonly redisSecurity: RedisSecurityService,
        private readonly emailProducer: EmailProducerService,
        @Optional() private readonly emailService?: EmailService,
        @Optional() private readonly adminAccountsService?: AdminAccountsService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
    ) {}

    private readEnv(keys: string[]): string {
        for (const key of keys) {
            const val = (this.configService.get<string>(key) ?? process.env[key] ?? '').trim();
            if (val) return val;
        }
        return '';
    }

    private getClientId(): string {
        return this.readEnv(['ADMIN_GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_ID', 'id_client_google']);
    }

    private getClientSecret(): string {
        return this.readEnv([
            'ADMIN_GOOGLE_CLIENT_SECRET',
            'GOOGLE_CLIENT_SECRET',
            'secret_key_google',
        ]);
    }

    private getRedirectUri(): string {
        const explicit = this.readEnv(['ADMIN_GOOGLE_CALLBACK_URL', 'GOOGLE_CALLBACK_URL']);
        if (explicit) return explicit;
        const baseUrl = this.readEnv(['BASE_URL']).replace(/\/+$/, '');
        return baseUrl
            ? `${baseUrl}/api/auth/google/callback`
            : 'http://localhost:3000/api/auth/google/callback';
    }

    private resolveFrontendBaseUrl(): string {
        const configured = (
            this.readEnv(['FRONTEND_URL', 'BASE_URL'])
        ).replace(/\/+$/, '');
        if (configured) return configured;
        const isProd = this.readEnv(['NODE_ENV']).toLowerCase() === 'production';
        return isProd ? 'https://torexjournal.com' : 'http://localhost:5173';
    }

    private resolveAdminOtpRecipient(): string {
        const raw = this.readEnv(['ADMIN_OTP_EMAIL'])
            .replace(/\r/g, '')
            .replace(/^["']|["']$/g, '')
            .toLowerCase();
        if (raw && raw.includes('@')) return raw;
        return 'torxjournal@gmail.com';
    }

    isAdminGoogleOAuthConfigured(): boolean {
        return isRealSecret(this.getClientId()) && isRealSecret(this.getClientSecret());
    }

    private buildCookie(value: string, maxAgeSeconds: number, isHttps: boolean): string {
        const secureFlag = isHttps ? '; Secure' : '';
        return `${ADMIN_OAUTH_STATE_COOKIE_NAME}=${value}; HttpOnly; Path=/api; Max-Age=${maxAgeSeconds}; SameSite=Lax${secureFlag}`;
    }

    private generateAdminState(isHttps: boolean): {
        state: string;
        nonce: string;
        setCookieHeader: string;
    } {
        const secret = getAdminOAuthStateSecret(this.configService);
        const nonce = randomBytes(16).toString('hex');
        const ts = Date.now().toString();
        const payload = `adm.${nonce}.${ts}`;
        const sig = createHmac('sha256', secret).update(payload).digest('hex');
        const state = `${payload}.${sig}`;
        return {
            state,
            nonce,
            setCookieHeader: this.buildCookie(state, 300, isHttps),
        };
    }

    private verifyAdminStateFormat(
        state: string | undefined,
        cookieHeader: string | undefined,
        nowMs: number = Date.now(),
    ): string | null {
        if (!state || typeof state !== 'string') return null;
        const trimmed = state.trim();
        const parts = trimmed.split('.');
        if (parts.length !== 4 || parts[0] !== 'adm') return null;

        const [, nonce, tsRaw, sig] = parts;
        if (!/^[a-f0-9]{32}$/i.test(nonce)) return null;
        if (!/^\d{10,16}$/.test(tsRaw)) return null;
        if (!/^[a-f0-9]{64}$/i.test(sig)) return null;

        const ts = Number(tsRaw);
        if (!Number.isFinite(ts) || nowMs - ts > ADMIN_OAUTH_STATE_TTL_MS || ts > nowMs + 60_000) {
            return null;
        }

        const secret = getAdminOAuthStateSecret(this.configService);
        const expectedSig = createHmac('sha256', secret)
            .update(`adm.${nonce}.${tsRaw}`)
            .digest('hex');
        if (!timingSafeEqualStr(expectedSig, sig)) {
            return null;
        }

        const cookieState = extractCookieValue(cookieHeader, ADMIN_OAUTH_STATE_COOKIE_NAME);
        if (!cookieState || !timingSafeEqualStr(cookieState, trimmed)) {
            return null;
        }

        return nonce;
    }

    private redirectToAdminLogin(res: FastifyReply, params: Record<string, string>) {
        const frontendUrl = this.resolveFrontendBaseUrl();
        const url = new URL(`${frontendUrl}/admin/login`);
        for (const [k, v] of Object.entries(params)) {
            url.searchParams.set(k, v);
        }
        return res.code(302).header('Location', url.toString()).send();
    }

    async startGoogleLogin(req: any, res: FastifyReply) {
        if (!this.isAdminGoogleOAuthConfigured()) {
            return this.redirectToAdminLogin(res, { oauthError: 'provider_unavailable' });
        }

        const isHttps = isRequestHttps(req);
        const { state, nonce, setCookieHeader } = this.generateAdminState(isHttps);
        await this.redisSecurity.setValue(`admin:oauth:state:${nonce}`, '1', 300_000);
        appendSetCookie(res, setCookieHeader);

        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', this.getClientId());
        authUrl.searchParams.set('redirect_uri', this.getRedirectUri());
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', 'openid email profile');
        authUrl.searchParams.set('prompt', 'select_account');
        authUrl.searchParams.set('state', state);

        return res.code(302).header('Location', authUrl.toString()).send();
    }

    async exchangeCodeForGoogleProfile(
        code: string,
        redirectUri: string,
    ): Promise<GoogleUserProfile> {
        const tokenParams = new URLSearchParams({
            code,
            client_id: this.getClientId(),
            client_secret: this.getClientSecret(),
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
        });

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: tokenParams.toString(),
            signal: AbortSignal.timeout(10_000),
        });
        if (!tokenRes.ok) {
            throw new Error(`Google token exchange failed with status ${tokenRes.status}`);
        }
        const tokenJson: any = await tokenRes.json();
        const accessToken = String(tokenJson?.access_token || '').trim();
        if (!accessToken) {
            throw new Error('Google token response missing access_token');
        }

        const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(10_000),
        });
        if (!userRes.ok) {
            throw new Error(`Google userinfo fetch failed with status ${userRes.status}`);
        }
        const profile: any = await userRes.json();
        return {
            email: String(profile?.email || '').trim().toLowerCase(),
            emailVerified: profile?.email_verified === true,
            name: typeof profile?.name === 'string' ? profile.name.trim() : undefined,
            googleId: typeof profile?.sub === 'string' ? profile.sub : undefined,
        };
    }

    async resolveAuthorizedAdminByEmail(email: string): Promise<ResolvedAdminIdentity | null> {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return null;

        const envAccounts = readConfiguredEnvAdminAccounts(this.configService).all;
        const matchedEnv = envAccounts.find((acc) => timingSafeEqualStr(cleanEmail, acc.email));
        if (matchedEnv) {
            return {
                id: null,
                email: matchedEnv.email,
                name: matchedEnv.name,
                adminType: matchedEnv.adminType,
                source: 'env',
            };
        }

        if (this.adminAccountsService) {
            return this.adminAccountsService.findActiveDbAccountByEmail(cleanEmail);
        }

        return null;
    }

    async handleGoogleCallback(req: any, res: FastifyReply) {
        const isHttps = isRequestHttps(req);
        appendSetCookie(res, this.buildCookie('', 0, isHttps));

        if (!this.isAdminGoogleOAuthConfigured()) {
            return this.redirectToAdminLogin(res, { oauthError: 'provider_unavailable' });
        }

        const query = getQueryParams(req);
        if (query.error) {
            return this.redirectToAdminLogin(res, {
                oauthError: query.error === 'access_denied' ? 'cancelled' : 'google_failed',
            });
        }

        const rawCookie = req?.raw?.headers?.cookie ?? req?.headers?.cookie;
        const nonce = this.verifyAdminStateFormat(query.state, rawCookie);
        if (!nonce) {
            return this.redirectToAdminLogin(res, { oauthError: 'invalid_state' });
        }

        const consumedNonce = await this.redisSecurity.consumeOnce(`admin:oauth:state:${nonce}`);
        if (!consumedNonce) {
            return this.redirectToAdminLogin(res, { oauthError: 'invalid_state' });
        }

        const code = String(query.code || '').trim();
        if (!code) {
            return this.redirectToAdminLogin(res, { oauthError: 'google_failed' });
        }

        let profile: GoogleUserProfile;
        try {
            profile = await this.exchangeCodeForGoogleProfile(code, this.getRedirectUri());
        } catch (err: any) {
            this.logger.warn(
                `[AdminGoogleAuth] Falha ao trocar código OAuth Google: ${err?.message || 'unknown'}`,
            );
            return this.redirectToAdminLogin(res, { oauthError: 'google_failed' });
        }

        if (!profile.email || !profile.emailVerified) {
            return this.redirectToAdminLogin(res, { oauthError: 'email_not_verified' });
        }

        const identity = await this.resolveAuthorizedAdminByEmail(profile.email);
        const clientIp = extractTrustedClientIp(req);
        if (!identity) {
            this.logger.warn(
                `[AdminGoogleAuth] Conta Google não autorizada tentou aceder ao painel: ${profile.email} (ip=${clientIp})`,
            );
            void this.adminAuditService?.record({
                adminEmail: profile.email,
                action: 'ADMIN_GOOGLE_LOGIN_DENIED',
                targetType: 'auth',
                ip: clientIp,
            });
            return this.redirectToAdminLogin(res, { oauthError: 'not_authorized' });
        }

        const otp = randomInt(100000, 1000000).toString();
        const adminOtpKey = buildAdminOtpKey('ADMIN_LOGIN', identity.email);
        const adminOtpHash = hashDomainOtp({
            domain: 'admin',
            purpose: 'ADMIN_LOGIN',
            subject: identity.email,
            otp,
            secret: getAdminOtpSecret(this.configService),
        });
        await this.redisSecurity.setValue(adminOtpKey, adminOtpHash, ADMIN_OTP_TTL_MS);
        await this.redisSecurity.deleteKey(`admin:otp:fail:${identity.email}`);

        const otpRecipient = this.resolveAdminOtpRecipient();
        const otpPayload = {
            otp,
            expiresInMinutes: 5,
            purpose: 'ADMIN_LOGIN' as const,
            adminType: identity.adminType,
            userName: `${identity.name} (${identity.email} · ${identity.adminType})`,
        };
        const enqueued = await this.emailProducer
            .enqueue(otpRecipient, 'OTP_CODE', otpPayload)
            .catch(() => false);
        if (!enqueued && this.emailService) {
            const sentDirect = await this.emailService
                .sendTemplatedEmail(otpRecipient, 'OTP_CODE', otpPayload, { throwOnError: false })
                .catch(() => false);
            if (!sentDirect) {
                this.logger.error(
                    '[AdminGoogleAuth] Falha ao enviar OTP administrativo após login Google.',
                );
            }
        }

        const challengeId = randomBytes(24).toString('base64url');
        await this.redisSecurity.setValue(
            `admin:oauth:otp_challenge:${challengeId}`,
            JSON.stringify({
                id: identity.id,
                email: identity.email,
                name: identity.name || profile.name || identity.email,
                adminType: identity.adminType,
                source: identity.source,
            }),
            ADMIN_OTP_TTL_MS,
        );

        void this.adminAuditService?.record({
            adminEmail: identity.email,
            action: 'ADMIN_GOOGLE_OTP_ISSUED',
            targetType: 'auth',
            ip: clientIp,
            details: { adminType: identity.adminType, source: identity.source },
        });

        return this.redirectToAdminLogin(res, { challenge: challengeId });
    }

    async getChallengeInfo(challengeId: string) {
        const cleanId = String(challengeId || '').trim();
        if (!cleanId || cleanId.length < 16) {
            throw new UnauthorizedException('Desafio de verificação inválido.');
        }

        const raw = await this.redisSecurity.getValue(`admin:oauth:otp_challenge:${cleanId}`);
        if (!raw) {
            throw new UnauthorizedException(
                'Sessão de verificação expirada. Inicie o login com Google novamente.',
            );
        }

        let data: { email: string; name: string; adminType: AdminRoleType };
        try {
            data = JSON.parse(raw);
        } catch {
            throw new UnauthorizedException('Desafio de verificação inválido.');
        }

        return {
            valid: true,
            maskedEmail: maskEmailAddress(data.email),
            name: data.name,
            adminType: data.adminType,
        };
    }

    async verifyChallengeOtp(
        challengeId: string,
        otp: string,
        req: any,
        res: FastifyReply,
    ) {
        const cleanId = String(challengeId || '').trim();
        const challengeKey = `admin:oauth:otp_challenge:${cleanId}`;
        const raw = await this.redisSecurity.getValue(challengeKey);
        if (!raw) {
            throw new UnauthorizedException(
                'Sessão de verificação expirada. Faça login com Google novamente.',
            );
        }

        let identity: ResolvedAdminIdentity;
        try {
            identity = JSON.parse(raw);
        } catch {
            throw new UnauthorizedException('Desafio de verificação inválido.');
        }

        const adminOtpKey = buildAdminOtpKey('ADMIN_LOGIN', identity.email);
        const otpFailKey = `admin:otp:fail:${identity.email}`;
        const currentFails = Number((await this.redisSecurity.getValue(otpFailKey)) || '0');
        if (currentFails >= 5) {
            await this.redisSecurity.deleteKey(adminOtpKey);
            await this.redisSecurity.deleteKey(challengeKey);
            throw new ForbiddenException(
                'Código invalidado por excesso de tentativas. Faça login com Google novamente.',
            );
        }

        const adminOtpSecret = getAdminOtpSecret(this.configService);
        const storedOtp = await this.redisSecurity.getValue(adminOtpKey);
        const submittedOtp = String(otp || '').trim();
        const isValid = verifyDomainOtp({
            storedValue: storedOtp,
            domain: 'admin',
            purpose: 'ADMIN_LOGIN',
            subject: identity.email,
            candidateOtp: submittedOtp,
            secret: adminOtpSecret,
        });

        if (!isValid) {
            const { count } = await this.redisSecurity.incrementWithWindow(otpFailKey, ADMIN_OTP_TTL_MS);
            if (count >= 5) {
                await this.redisSecurity.deleteKey(adminOtpKey);
                await this.redisSecurity.deleteKey(challengeKey);
            }
            throw new UnauthorizedException('Código de verificação inválido ou expirado.');
        }

        const consumedOtp = await this.redisSecurity.consumeOnce(adminOtpKey);
        const consumedChallenge = await this.redisSecurity.consumeOnce(challengeKey);
        if (
            !consumedOtp ||
            !consumedChallenge ||
            !verifyDomainOtp({
                storedValue: consumedOtp,
                domain: 'admin',
                purpose: 'ADMIN_LOGIN',
                subject: identity.email,
                candidateOtp: submittedOtp,
                secret: adminOtpSecret,
            })
        ) {
            throw new UnauthorizedException('Código já utilizado ou expirado.');
        }
        await this.redisSecurity.deleteKey(otpFailKey);

        if (identity.id) {
            void this.adminAccountsService?.markLastLogin(identity.id);
        }

        const secret = getAdminJwtSecret(this.configService);
        const jti = randomUUID();
        const token = this.jwtService.sign(
            {
                email: identity.email,
                name: identity.name,
                role: 'admin',
                isAdmin: true,
                adminType: identity.adminType,
                otpVerified: true,
                authMethod: 'google_otp',
                tokenDomain: 'admin',
                aud: 'torex:admin',
                jti,
            },
            { secret, expiresIn: '12h' },
        );

        setAdminSessionCookie(res, req, token);
        void this.adminAuditService?.record({
            adminEmail: identity.email,
            action: 'ADMIN_LOGIN_SUCCESS',
            targetType: 'session',
            targetId: jti,
            ip: extractTrustedClientIp(req),
            details: {
                adminType: identity.adminType,
                source: identity.source,
                authMethod: 'google_otp',
            },
        });

        return {
            success: true,
            token,
            user: {
                email: identity.email,
                name: identity.name,
                role: 'admin',
                adminType: identity.adminType,
            },
        };
    }
}
