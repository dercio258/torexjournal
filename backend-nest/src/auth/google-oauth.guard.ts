import { ExecutionContext, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { getOAuthStateSecret, isRequestHttps } from '../common/security/security.config';
import { isGoogleOAuthConfigured } from './google.strategy';
import {
    buildClearOAuthStateCookieHeader,
    generateOAuthState,
    verifyOAuthState,
} from './oauth-state.util';

function appendSetCookie(res: any, cookieValue: string) {
    if (!res) return;
    if (typeof res.getHeader === 'function' && typeof res.setHeader === 'function') {
        const prev = res.getHeader('Set-Cookie');
        const next = Array.isArray(prev)
            ? [...prev, cookieValue]
            : prev
              ? [String(prev), cookieValue]
              : [cookieValue];
        res.setHeader('Set-Cookie', next);
    } else if (typeof res.header === 'function') {
        const prev = typeof res.getHeader === 'function' ? res.getHeader('set-cookie') : undefined;
        const next = Array.isArray(prev)
            ? [...prev.map(String), cookieValue]
            : prev
              ? [String(prev), cookieValue]
              : [cookieValue];
        res.header('Set-Cookie', next);
    }
}

function getQueryParams(req: any): Record<string, string | undefined> {
    if (req?.query && typeof req.query === 'object') {
        return req.query;
    }
    const rawUrl = String(req?.url || '');
    const qIdx = rawUrl.indexOf('?');
    if (qIdx === -1) return {};
    const parsed: Record<string, string> = {};
    const search = new URLSearchParams(rawUrl.slice(qIdx + 1));
    search.forEach((v, k) => {
        parsed[k] = v;
    });
    return parsed;
}

@Injectable()
export class GoogleOauthGuard extends AuthGuard('google') {
    private readonly logger = new Logger(GoogleOauthGuard.name);

    constructor(@Optional() private readonly configService?: ConfigService) {
        super();
    }

    getRequest(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const rawReq = req.raw || req;
        // Fastify's raw IncomingMessage does not expose `.query` or `.body`, which passport-oauth2 requires.
        rawReq.query = getQueryParams(req);
        if (rawReq.body === undefined && req.body !== undefined) {
            rawReq.body = req.body;
        }
        return rawReq;
    }

    getResponse(context: ExecutionContext) {
        const res = context.switchToHttp().getResponse();
        return res.raw || res;
    }

    getAuthenticateOptions(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const rawReq = req.raw || req;
        const cleanPath = String(rawReq?.url || '').split('?')[0];
        const query = getQueryParams(req);
        const isCallback =
            cleanPath.endsWith('/callback') ||
            Boolean(query.code || query.error || query.state);
        if (isCallback) {
            return undefined;
        }

        const secret = getOAuthStateSecret(this.configService);
        const https = isRequestHttps(req);
        const { state, setCookieHeader } = generateOAuthState(secret, https);
        const rawRes = this.getResponse(context);
        appendSetCookie(rawRes, setCookieHeader);
        return { state, prompt: 'select_account' };
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest();
        const rawReq = req.raw || req;
        const reply = context.switchToHttp().getResponse();
        const rawRes = this.getResponse(context);
        const cleanPath = String(rawReq?.url || '').split('?')[0];
        const query = getQueryParams(req);
        const isCallback =
            cleanPath.endsWith('/callback') ||
            Boolean(query.code || query.error || query.state);

        if (!isGoogleOAuthConfigured(this.configService)) {
            if (isCallback) {
                const https = isRequestHttps(req);
                appendSetCookie(reply || rawRes, buildClearOAuthStateCookieHeader(https));
            }
            req.oauthError = 'provider_unavailable';
            return true;
        }

        if (isCallback) {
            if (typeof query.state === 'string' && query.state.trim().startsWith('adm.')) {
                req.isAdminOAuthCallback = true;
                return true;
            }
            const https = isRequestHttps(req);
            if (query.error) {
                appendSetCookie(reply || rawRes, buildClearOAuthStateCookieHeader(https));
                req.oauthError = query.error === 'access_denied' ? 'cancelled' : 'google_failed';
                return true;
            }

            const secret = getOAuthStateSecret(this.configService);
            const ok = verifyOAuthState(query.state, rawReq?.headers?.cookie, secret);
            appendSetCookie(reply || rawRes, buildClearOAuthStateCookieHeader(https));
            if (!ok) {
                req.oauthError = 'invalid_state';
                return true;
            }
        } else if (typeof reply?.hijack === 'function') {
            // passport-oauth2 writes the 302 redirect directly to res.raw on the start route.
            reply.hijack();
        }

        try {
            const result = (await super.canActivate(context)) as boolean;
            if (req.raw && req.raw.user) {
                req.user = req.raw.user;
            }
            return result;
        } catch (err: any) {
            this.logger.warn(`Google OAuth callback failure: ${err?.message || 'unknown error'}`);
            req.oauthError = 'google_failed';
            return true;
        }
    }
}
