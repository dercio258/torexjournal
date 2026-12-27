import { Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import {
    OnGatewayConnection,
    OnGatewayDisconnect,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { extractSocketTokenFromHandshake } from '../common/security/cookie-security.util';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    buildAdminJwtRevokedKey,
    getAdminJwtSecret,
    isCorsOriginAllowed,
} from '../common/security/security.config';
import {
    AdminAccountsService,
    readConfiguredEnvAdminAccounts,
} from '../admin/admin-accounts.service';
import { MailAccountsService } from './mail-accounts.service';

interface ConnectedAdminMeta {
    socketId: string;
    email: string;
    adminType: string;
}

@WebSocketGateway({
    cors: {
        origin: (
            origin: string | undefined,
            callback: (err: Error | null, allow?: boolean) => void,
        ) => {
            if (isCorsOriginAllowed(origin)) {
                callback(null, true);
            } else {
                callback(new Error('CORS origin denied'));
            }
        },
        credentials: true,
    },
    namespace: 'admin-mail',
})
export class MailGateway implements OnGatewayConnection, OnGatewayDisconnect {
    private readonly logger = new Logger(MailGateway.name);
    private readonly clients = new Map<string, ConnectedAdminMeta>();

    @WebSocketServer()
    server: Server;

    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
        private readonly mailAccountsService: MailAccountsService,
        @Optional() private readonly adminAccountsService?: AdminAccountsService,
        @Optional() private readonly redisSecurity?: RedisSecurityService,
    ) {}

    private extractAdminTokenFromSocket(client: Socket): string | undefined {
        const auth = client.handshake?.auth || {};
        if (typeof auth.adminToken === 'string' && auth.adminToken.trim()) {
            return auth.adminToken.trim();
        }
        return extractSocketTokenFromHandshake(client.handshake);
    }

    async handleConnection(client: Socket): Promise<void> {
        const token = this.extractAdminTokenFromSocket(client);
        if (!token) {
            client.disconnect(true);
            return;
        }

        try {
            const secret = getAdminJwtSecret(this.configService);
            const payload = await this.jwtService.verifyAsync(token, { secret });
            const email = String(payload?.email || '').trim().toLowerCase();

            if (
                !email ||
                payload.role !== 'admin' ||
                !payload.isAdmin ||
                (payload.otpVerified !== true && payload.authMethod !== 'google') ||
                payload.isTwoFactorPending === true ||
                (payload.tokenDomain && payload.tokenDomain !== 'admin') ||
                (payload.aud && payload.aud !== 'torex:admin')
            ) {
                client.disconnect(true);
                return;
            }

            const envAccounts = readConfiguredEnvAdminAccounts(this.configService);
            let adminType: string | null = null;
            if (envAccounts.superAdmins.some((a) => a.email === email)) {
                adminType = 'SUPER_ADMIN';
            } else if (envAccounts.auditors.some((a) => a.email === email)) {
                adminType = 'AUDITOR';
            } else if (this.adminAccountsService) {
                const dbAcc = await this.adminAccountsService.findActiveDbAccountByEmail(email);
                if (dbAcc) adminType = dbAcc.adminType;
            }
            if (!adminType) {
                client.disconnect(true);
                return;
            }

            if (payload?.jti && this.redisSecurity) {
                const revoked = await this.redisSecurity
                    .getValue(buildAdminJwtRevokedKey(payload.jti))
                    .catch(() => null);
                if (revoked) {
                    client.disconnect(true);
                    return;
                }
            }

            this.clients.set(client.id, { socketId: client.id, email, adminType });
            const accessibleIds = await this.mailAccountsService.getAccessibleAccountIds({
                email,
                adminType,
            });
            for (const accId of accessibleIds) {
                await client.join(`mailbox:${accId}`);
            }
        } catch {
            client.disconnect(true);
        }
    }

    handleDisconnect(client: Socket): void {
        this.clients.delete(client.id);
    }

    @OnEvent('mail.message.received')
    onMailMessageReceived(payload: {
        accountId: string;
        accountAddress: string;
        category: string;
        threadId: string;
        fromEmail: string;
        fromName: string;
        subject: string;
        sentAt: string;
    }) {
        if (!this.server || !payload?.accountId) return;
        // Never emit bodies or sensitive fields over WebSocket
        this.server.to(`mailbox:${payload.accountId}`).emit('mail:received', {
            accountId: payload.accountId,
            accountAddress: payload.accountAddress,
            category: payload.category,
            threadId: payload.threadId,
            fromEmail: payload.fromEmail,
            fromName: payload.fromName,
            subject:
                payload.category === 'AUTH_SECURITY'
                    ? '[AUTENTICAÇÃO/SEGURANÇA]'
                    : payload.subject,
            sentAt: payload.sentAt,
        });
    }

    @OnEvent('mail.thread.updated')
    onMailThreadUpdated(payload: {
        accountId: string;
        threadId: string;
        status: string;
        assignedToEmail: string | null;
        unreadCount: number;
        folder: string;
    }) {
        if (!this.server || !payload?.accountId) return;
        this.server.to(`mailbox:${payload.accountId}`).emit('mail:thread-updated', payload);
    }
}
