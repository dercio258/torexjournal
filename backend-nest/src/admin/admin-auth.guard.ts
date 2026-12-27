import {
    Injectable,
    CanActivate,
    ExecutionContext,
    UnauthorizedException,
    ForbiddenException,
    Optional,
    Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
    buildAdminJwtRevokedKey,
    extractTrustedClientIp,
    getAdminJwtSecret,
} from '../common/security/security.config';
import { extractAdminToken } from '../common/security/cookie-security.util';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    AdminAccountsService,
    readConfiguredEnvAdminAccounts,
} from './admin-accounts.service';
import type { AdminRoleType } from './entities/admin-account.entity';

function normalizeIpString(rawIp?: string): string {
    const cleaned = String(rawIp || '').trim().toLowerCase();
    if (!cleaned) return '';
    return cleaned.startsWith('::ffff:') ? cleaned.slice(7) : cleaned;
}

function parseIpv4ToUint32(ip: string): number | null {
    const parts = ip.split('.');
    if (parts.length !== 4) return null;
    let out = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const n = Number(part);
        if (n < 0 || n > 255) return null;
        out = ((out << 8) | n) >>> 0;
    }
    return out;
}

function matchesIpv4Cidr(clientIp: string, cidrEntry: string): boolean {
    const slashIdx = cidrEntry.indexOf('/');
    if (slashIdx <= 0) return false;
    const baseIp = cidrEntry.slice(0, slashIdx).trim();
    const prefixStr = cidrEntry.slice(slashIdx + 1).trim();
    if (!/^\d{1,2}$/.test(prefixStr)) return false;
    const prefixLen = Number(prefixStr);
    if (prefixLen < 0 || prefixLen > 32) return false;

    const clientInt = parseIpv4ToUint32(clientIp);
    const baseInt = parseIpv4ToUint32(baseIp);
    if (clientInt === null || baseInt === null) return false;

    const mask = prefixLen === 0 ? 0 : ((~0 << (32 - prefixLen)) >>> 0);
    return (clientInt & mask) === (baseInt & mask);
}

/**
 * Matches a client IP against comma-separated exact IPs, IPv4 CIDR ranges (e.g. `10.20.30.0/24`),
 * or trailing `*` wildcards, normalizing IPv4-mapped IPv6 addresses (`::ffff:`).
 */
export function isIpAllowedByList(rawClientIp: string, allowlistRaw: string): boolean {
    const clientIp = normalizeIpString(rawClientIp);
    if (!clientIp) return false;

    const entries = String(allowlistRaw || '')
        .split(',')
        .map((e) => normalizeIpString(e))
        .filter(Boolean);

    if (entries.length === 0) return false;

    return entries.some((entry) => {
        if (entry.includes('/')) {
            return matchesIpv4Cidr(clientIp, entry);
        }
        if (entry.endsWith('*')) {
            return clientIp.startsWith(entry.slice(0, -1));
        }
        return clientIp === entry;
    });
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
    private readonly logger = new Logger(AdminAuthGuard.name);
    private static warnedEmptyAllowlist = false;

    constructor(
        private jwtService: JwtService,
        private configService: ConfigService,
        @Optional() private redisSecurity?: RedisSecurityService,
        @Optional() private adminAccountsService?: AdminAccountsService,
        @Optional() @InjectDataSource() private dataSource?: DataSource,
    ) {}

    private isIpAllowed(request: any): boolean {
        const allowlistRaw = (this.configService.get<string>('ADMIN_IP_ALLOWLIST') || '').trim();
        if (!allowlistRaw) {
            const required =
                String(this.configService.get<string>('ADMIN_IP_ALLOWLIST_REQUIRED') || '')
                    .trim()
                    .toLowerCase() === 'true';
            if (required) {
                return false;
            }
            const nodeEnv = String(
                this.configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? '',
            ).toLowerCase();
            if (nodeEnv === 'production' && !AdminAuthGuard.warnedEmptyAllowlist) {
                AdminAuthGuard.warnedEmptyAllowlist = true;
                this.logger.warn(
                    '[AdminAuthGuard] ADMIN_IP_ALLOWLIST não configurado em produção. Recomenda-se restringir o painel a IPs/CIDRs autorizados.',
                );
            }
            return true;
        }
        const clientIp = extractTrustedClientIp(request);
        return isIpAllowedByList(clientIp, allowlistRaw);
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();

        if (!this.isIpAllowed(request)) {
            throw new ForbiddenException('Acesso administrativo restrito a IPs autorizados.');
        }

        const token = extractAdminToken(request);
        if (!token) {
            throw new UnauthorizedException('Token de administrador ausente');
        }

        const secret = getAdminJwtSecret(this.configService);

        try {
            const payload = await this.jwtService.verifyAsync(token, { secret });
            const tokenEmail = String(payload?.email || '').trim().toLowerCase();

            if (
                !tokenEmail ||
                payload.role !== 'admin' ||
                !payload.isAdmin ||
                payload.isTwoFactorPending === true ||
                (payload.tokenDomain && payload.tokenDomain !== 'admin') ||
                (payload.aud && payload.aud !== 'torex:admin')
            ) {
                throw new UnauthorizedException('Acesso não autorizado para administradores');
            }

            const isGoogleDirectAuth = payload.authMethod === 'google';
            if (payload.otpVerified !== true && !isGoogleDirectAuth) {
                throw new UnauthorizedException('Sessão administrativa sem verificação OTP válida.');
            }

            const envAccounts = readConfiguredEnvAdminAccounts(this.configService);
            let resolvedAdminType: AdminRoleType | null = null;

            if (envAccounts.superAdmins.some((a) => a.email === tokenEmail)) {
                resolvedAdminType = 'SUPER_ADMIN';
            } else if (envAccounts.auditors.some((a) => a.email === tokenEmail)) {
                resolvedAdminType = 'AUDITOR';
            } else if (this.adminAccountsService) {
                const dbAccount = await this.adminAccountsService.findActiveDbAccountByEmail(tokenEmail);
                if (dbAccount) {
                    resolvedAdminType = dbAccount.adminType;
                }
            } else if (this.dataSource?.isInitialized) {
                const rows = await this.dataSource
                    .query(
                        `SELECT admin_type AS "adminType"
                         FROM admin_accounts
                         WHERE LOWER(email) = $1 AND is_active = true
                         LIMIT 1`,
                        [tokenEmail],
                    )
                    .catch(() => []);
                const first = Array.isArray(rows) ? rows[0] : null;
                if (first?.adminType) {
                    resolvedAdminType =
                        first.adminType === 'SUPER_ADMIN'
                            ? 'SUPER_ADMIN'
                            : first.adminType === 'AGENT'
                              ? 'AGENT'
                              : 'AUDITOR';
                }
            }

            if (!resolvedAdminType) {
                throw new UnauthorizedException('Acesso não autorizado para administradores');
            }

            if (payload.adminType && payload.adminType !== resolvedAdminType) {
                throw new UnauthorizedException('Perfil administrativo da sessão não corresponde à conta.');
            }

            if (payload?.jti && this.redisSecurity) {
                const revoked = await this.redisSecurity
                    .getValue(buildAdminJwtRevokedKey(payload.jti))
                    .catch(() => null);
                if (revoked) {
                    throw new UnauthorizedException('Sessão de administrador revogada');
                }
            }

            if (resolvedAdminType === 'AUDITOR') {
                const method = String(request.method || 'GET').toUpperCase();
                const path = String(request.url || '').split('?')[0].toLowerCase();
                const isSafeRead =
                    method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
                const isAllowedAuditorPost =
                    method === 'POST' &&
                    (path.endsWith('/admin/auth/logout') ||
                        /\/admin\/crm\/templates\/[^/]+\/preview$/.test(path));

                if (!isSafeRead && !isAllowedAuditorPost) {
                    throw new ForbiddenException(
                        'Perfil Auditor possui acesso somente leitura. Edições e ações são restritas ao Super Admin.',
                    );
                }
            }

            if (resolvedAdminType === 'AGENT') {
                const path = String(request.url || '').split('?')[0].toLowerCase();
                const isMailRoute =
                    path.includes('/admin/mail') || path.endsWith('/admin/auth/logout');
                if (!isMailRoute) {
                    throw new ForbiddenException(
                        'Perfil Atendente possui acesso restrito apenas à Central de E-mails.',
                    );
                }
            }

            request.admin = {
                ...payload,
                email: tokenEmail,
                adminType: resolvedAdminType,
            };
            return true;
        } catch (err) {
            if (err instanceof UnauthorizedException || err instanceof ForbiddenException) {
                throw err;
            }
            throw new UnauthorizedException('Sessão de administrador inválida ou expirada');
        }
    }
}
