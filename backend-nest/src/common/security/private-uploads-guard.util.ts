import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { extractUserAccessToken } from './cookie-security.util';
import { RedisSecurityService } from './redis-security.service';
import { getJwtSecret, timingSafeEqualStr } from './security.config';

export const PRIVATE_UPLOAD_PREFIXES = [
    'backtest-screenshots',
    'journal-screenshots',
    'mental-logs',
    'private',
    'reports',
    'exports',
] as const;

const PRIVATE_PREFIX_SET = new Set<string>(PRIVATE_UPLOAD_PREFIXES);

export interface UploadPathClassification {
    isUpload: boolean;
    isTraversal: boolean;
    isPrivate: boolean;
    folder?: string;
    ownerSegment?: string;
}

export interface PrivateUploadAuthResult {
    allowed: boolean;
    isPrivate: boolean;
    status?: 400 | 401 | 403;
    message?: string;
}

export function sanitizeUploadOwnerToken(raw?: string): string {
    return String(raw || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 80);
}

/**
 * Classifies a request URL targeting `/uploads/*` into public vs private folders
 * and detects encoded or raw directory traversal attempts.
 */
export function classifyUploadPath(rawUrl?: string): UploadPathClassification {
    const withoutQuery = String(rawUrl || '').split('?')[0].split('#')[0];
    let decoded = withoutQuery;
    try {
        decoded = decodeURIComponent(withoutQuery);
    } catch {
        return { isUpload: true, isTraversal: true, isPrivate: true };
    }

    if (decoded.includes('\0') || decoded.includes('\\') || decoded.includes('..')) {
        return {
            isUpload: decoded.startsWith('/uploads'),
            isTraversal: true,
            isPrivate: true,
        };
    }

    if (decoded === '/uploads' || decoded === '/uploads/') {
        return { isUpload: true, isTraversal: false, isPrivate: false };
    }

    if (!decoded.startsWith('/uploads/')) {
        return { isUpload: false, isTraversal: false, isPrivate: false };
    }

    const relative = decoded.slice('/uploads/'.length);
    const segments = relative.split('/').filter(Boolean);
    if (segments.length === 0) {
        return { isUpload: true, isTraversal: false, isPrivate: false };
    }

    if (segments.some((seg) => seg === '.' || seg === '..')) {
        return { isUpload: true, isTraversal: true, isPrivate: true };
    }

    const folder = segments[0].toLowerCase();
    const isPrivate = PRIVATE_PREFIX_SET.has(folder);
    const ownerSegment = isPrivate && segments.length >= 3 ? segments[1] : undefined;

    return {
        isUpload: true,
        isTraversal: false,
        isPrivate,
        folder,
        ownerSegment,
    };
}

/**
 * Enforces JWT authentication, JTI/password-reset revocation, and strict owner-directory
 * isolation for any private user directory under `/uploads/`.
 */
export async function verifyPrivateUploadAccess(
    req: any,
    deps: {
        jwtService: JwtService;
        configService: ConfigService;
        redisSecurity?: RedisSecurityService;
    },
): Promise<PrivateUploadAuthResult> {
    const classification = classifyUploadPath(req?.url);

    if (classification.isTraversal) {
        return {
            allowed: false,
            isPrivate: true,
            status: 400,
            message: 'Caminho de arquivo inválido.',
        };
    }

    if (!classification.isUpload || !classification.isPrivate) {
        return { allowed: true, isPrivate: false };
    }

    const token = extractUserAccessToken(req);
    if (!token) {
        return {
            allowed: false,
            isPrivate: true,
            status: 401,
            message: 'Autenticação necessária.',
        };
    }

    try {
        const payload: any = deps.jwtService.verify(token, {
            secret: getJwtSecret(deps.configService),
        });
        const userId = String(payload?.sub || payload?.id || '').trim();
        if (!userId) {
            return {
                allowed: false,
                isPrivate: true,
                status: 401,
                message: 'Sessão inválida.',
            };
        }

        if (deps.redisSecurity) {
            if (payload?.jti) {
                const jtiStr = String(payload.jti);
                const [revokedLegacy, revokedJwt] = await Promise.all([
                    deps.redisSecurity.getValue(`revoked_jti:${jtiStr}`).catch(() => null),
                    deps.redisSecurity.getValue(`jwt_revoked:${jtiStr}`).catch(() => null),
                ]);
                if (revokedLegacy || revokedJwt) {
                    return {
                        allowed: false,
                        isPrivate: true,
                        status: 401,
                        message: 'Sessão revogada.',
                    };
                }
            }

            const revokedAfterRaw = await deps.redisSecurity
                .getValue(`user_revoked_after:${userId}`)
                .catch(() => null);
            if (revokedAfterRaw) {
                const revokedAfterMs = Number(revokedAfterRaw);
                const iatMs = Number(payload?.iat || 0) * 1000;
                if (Number.isFinite(revokedAfterMs) && iatMs > 0 && iatMs < revokedAfterMs) {
                    return {
                        allowed: false,
                        isPrivate: true,
                        status: 401,
                        message: 'Sessão expirada.',
                    };
                }
            }
        }

        const expectedOwner = sanitizeUploadOwnerToken(userId);
        if (!expectedOwner || !classification.ownerSegment || !timingSafeEqualStr(classification.ownerSegment, expectedOwner)) {
            return {
                allowed: false,
                isPrivate: true,
                status: 403,
                message: 'Acesso negado a este arquivo privado.',
            };
        }

        return { allowed: true, isPrivate: true };
    } catch {
        return {
            allowed: false,
            isPrivate: true,
            status: 401,
            message: 'Sessão inválida ou expirada.',
        };
    }
}
