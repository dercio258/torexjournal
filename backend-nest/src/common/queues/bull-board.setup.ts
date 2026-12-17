import { LoggerService } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getQueueToken } from '@nestjs/bullmq';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { FastifyAdapter as BullBoardFastifyAdapter } from '@bull-board/fastify';
import type { Queue } from 'bullmq';
import { TOREX_QUEUE_NAMES } from './bullmq.util';
import { extractAdminToken } from '../security/cookie-security.util';
import { extractTrustedClientIp, getAdminJwtSecret } from '../security/security.config';
import { RedisSecurityService } from '../security/redis-security.service';
import { isIpAllowedByList } from '../../admin/admin-auth.guard';
import {
    AdminAccountsService,
    readConfiguredEnvAdminAccounts,
} from '../../admin/admin-accounts.service';
import type { AdminRoleType } from '../../admin/entities/admin-account.entity';

export const BULL_BOARD_BASE_PATH = '/api/admin/queues-ui';

export interface AdminFastifyAuthResult {
    ok: boolean;
    adminType?: AdminRoleType;
    email?: string;
    status?: number;
    message?: string;
}

export async function verifyAdminFastifyRequest(
    req: any,
    deps: {
        configService: ConfigService;
        jwtService: JwtService;
        redisSecurity?: RedisSecurityService;
        adminAccountsService?: AdminAccountsService;
    },
): Promise<AdminFastifyAuthResult> {
    const allowlistRaw = (deps.configService.get<string>('ADMIN_IP_ALLOWLIST') || '').trim();
    if (allowlistRaw) {
        const clientIp = extractTrustedClientIp(req);
        if (!isIpAllowedByList(clientIp, allowlistRaw)) {
            return {
                ok: false,
                status: 403,
                message: 'Acesso administrativo restrito a IPs autorizados.',
            };
        }
    } else if (
        String(deps.configService.get<string>('ADMIN_IP_ALLOWLIST_REQUIRED') || '')
            .trim()
            .toLowerCase() === 'true'
    ) {
        return {
            ok: false,
            status: 403,
            message: 'Acesso administrativo restrito a IPs autorizados.',
        };
    }

    const token = extractAdminToken(req);
    if (!token) {
        return { ok: false, status: 401, message: 'Token de administrador ausente.' };
    }

    try {
        const secret = getAdminJwtSecret(deps.configService);
        const payload = await deps.jwtService.verifyAsync(token, { secret });
        const tokenEmail = String(payload?.email || '').trim().toLowerCase();

        if (!tokenEmail || payload.role !== 'admin' || !payload.isAdmin || payload.otpVerified !== true) {
            return { ok: false, status: 401, message: 'Sessão administrativa inválida ou sem OTP.' };
        }

        const envAccounts = readConfiguredEnvAdminAccounts(deps.configService);
        let resolvedAdminType: AdminRoleType | null = null;
        if (envAccounts.superAdmin && tokenEmail === envAccounts.superAdmin.email) {
            resolvedAdminType = 'SUPER_ADMIN';
        } else if (envAccounts.auditors.some((a) => a.email === tokenEmail)) {
            resolvedAdminType = 'AUDITOR';
        } else if (deps.adminAccountsService) {
            const dbAccount = await deps.adminAccountsService.findActiveDbAccountByEmail(tokenEmail);
            if (dbAccount) {
                resolvedAdminType = dbAccount.adminType;
            }
        }

        if (!resolvedAdminType) {
            return { ok: false, status: 401, message: 'Conta administrativa não autorizada.' };
        }
        if (payload.adminType && payload.adminType !== resolvedAdminType) {
            return { ok: false, status: 401, message: 'Perfil administrativo divergente.' };
        }

        if (payload?.jti && deps.redisSecurity) {
            const revoked = await deps.redisSecurity
                .getValue(`jwt_revoked:${payload.jti}`)
                .catch(() => null);
            if (revoked) {
                return { ok: false, status: 401, message: 'Sessão de administrador revogada.' };
            }
        }

        const method = String(req.method || 'GET').toUpperCase();
        const isSafeRead = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
        if (resolvedAdminType === 'AUDITOR' && !isSafeRead) {
            return {
                ok: false,
                status: 403,
                message: 'Perfil Auditor possui acesso somente leitura nas filas BullMQ.',
            };
        }

        return { ok: true, adminType: resolvedAdminType, email: tokenEmail };
    } catch {
        return { ok: false, status: 401, message: 'Sessão de administrador expirada ou inválida.' };
    }
}

export async function setupBullBoard(
    app: NestFastifyApplication,
    configService: ConfigService,
    logger: LoggerService,
): Promise<boolean> {
    if (process.env.MT5_DEDICATED_SERVER === 'true') {
        return false;
    }

    const queues: BullMQAdapter[] = [];
    for (const queueName of TOREX_QUEUE_NAMES) {
        try {
            const queue = app.get<Queue>(getQueueToken(queueName), { strict: false });
            if (queue) {
                queues.push(new BullMQAdapter(queue));
            }
        } catch {
            // Queue may not be registered in partial boot modes
        }
    }

    if (queues.length === 0) {
        logger.warn('Bull Board skipped: no BullMQ queues registered.', 'BullBoard');
        return false;
    }

    const serverAdapter = new BullBoardFastifyAdapter();
    serverAdapter.setBasePath(BULL_BOARD_BASE_PATH);

    createBullBoard({
        // bullmq@5.81 widens JobProgress to include string|boolean while @bull-board/api@5.23 expects number|object
        queues: queues as any,
        serverAdapter,
        options: {
            uiConfig: {
                boardTitle: 'Torex Journal · Filas BullMQ',
            },
        },
    });

    const jwtService = app.get(JwtService, { strict: false });
    const redisSecurity = app.get(RedisSecurityService, { strict: false });
    let adminAccountsService: AdminAccountsService | undefined;
    try {
        adminAccountsService = app.get(AdminAccountsService, { strict: false });
    } catch {
        adminAccountsService = undefined;
    }

    const fastifyInstance = app.getHttpAdapter().getInstance();

    await fastifyInstance.register(
        async (scopedInstance: any) => {
            scopedInstance.addHook('onRequest', async (req: any, reply: any) => {
                const auth = await verifyAdminFastifyRequest(req, {
                    configService,
                    jwtService,
                    redisSecurity,
                    adminAccountsService,
                });
                if (!auth.ok) {
                    const status = auth.status || 401;
                    reply.code(status).send({
                        statusCode: status,
                        message: auth.message || 'Não autorizado.',
                    });
                    return reply;
                }
            });

            await scopedInstance.register(serverAdapter.registerPlugin(), {
                prefix: '/',
            });
        },
        { prefix: BULL_BOARD_BASE_PATH },
    );

    logger.log(
        `Bull Board UI mounted at ${BULL_BOARD_BASE_PATH} (${queues.length} BullMQ queues)`,
        'BullBoard',
    );
    return true;
}
