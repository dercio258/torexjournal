import {
    BadRequestException,
    ConflictException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { UserPasskeyEntity } from './user-passkey.entity';
import { UsersService } from '../users/users.service';
import { AuthService, DeviceRequestContext } from './auth.service';
import { AuditLogService } from './audit-log.service';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    isCorsOriginAllowed,
    resolveAllowedCorsOrigins,
} from '../common/security/security.config';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export interface PasskeyRpConfig {
    rpName: string;
    rpID: string;
    expectedOrigins: string[];
}

function normalizeRpIdFromHost(rawHost: string): string {
    const clean = String(rawHost || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+$/, '')
        .replace(/\.+$/, '');
    if (!clean) return 'localhost';
    if (clean === 'localhost' || clean === '127.0.0.1') {
        return 'localhost';
    }
    if (clean === 'torexjournal.com' || clean.endsWith('.torexjournal.com')) {
        return 'torexjournal.com';
    }
    return clean.replace(/^www\./, '');
}

export function resolvePasskeyRpConfig(
    configService?: ConfigService,
    originHeader?: string,
): PasskeyRpConfig {
    const rpName = (
        configService?.get<string>('PASSKEY_RP_NAME') ??
        process.env.PASSKEY_RP_NAME ??
        'Torex Journal'
    ).trim() || 'Torex Journal';

    const origins = new Set<string>(resolveAllowedCorsOrigins(configService));
    const explicitOrigins =
        configService?.get<string>('PASSKEY_ORIGINS') ?? process.env.PASSKEY_ORIGINS ?? '';
    for (const raw of explicitOrigins.split(',')) {
        const trimmed = raw.trim().replace(/\/+$/, '');
        if (!trimmed) continue;
        try {
            origins.add(new URL(trimmed).origin);
        } catch {
            // Ignore malformed origin entries
        }
    }

    const isProd = (configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV) === 'production';
    const frontendUrl = (
        configService?.get<string>('FRONTEND_URL') ??
        process.env.FRONTEND_URL ??
        ''
    ).trim();
    const baseUrl = (
        configService?.get<string>('BASE_URL') ??
        process.env.BASE_URL ??
        ''
    ).trim();

    if (isProd) {
        origins.add('https://torexjournal.com');
        origins.add('https://www.torexjournal.com');
    }

    let safeRequestOrigin: string | null = null;
    if (originHeader && typeof originHeader === 'string') {
        const trimmed = originHeader.trim().replace(/\/+$/, '');
        try {
            const parsed = new URL(trimmed);
            if (isCorsOriginAllowed(parsed.origin, configService)) {
                safeRequestOrigin = parsed.origin;
                origins.add(parsed.origin);
            }
        } catch {
            // Ignore malformed Origin headers
        }
    }

    const explicitRpId = (
        configService?.get<string>('PASSKEY_RP_ID') ??
        process.env.PASSKEY_RP_ID ??
        ''
    ).trim();

    let rpID = 'localhost';
    if (explicitRpId) {
        rpID = normalizeRpIdFromHost(explicitRpId);
    } else if (safeRequestOrigin) {
        rpID = normalizeRpIdFromHost(new URL(safeRequestOrigin).hostname);
    } else if (frontendUrl) {
        try {
            rpID = normalizeRpIdFromHost(new URL(frontendUrl).hostname);
        } catch {
            rpID = 'localhost';
        }
    } else if (baseUrl) {
        try {
            rpID = normalizeRpIdFromHost(new URL(baseUrl).hostname);
        } catch {
            rpID = 'localhost';
        }
    }

    return {
        rpName,
        rpID,
        expectedOrigins: Array.from(origins),
    };
}

export function derivePasskeyFriendlyName(userAgent?: string | null): string {
    const ua = String(userAgent || '').trim();
    if (!ua) return 'Passkey';
    if (/iphone/i.test(ua)) return 'iPhone Passkey';
    if (/ipad/i.test(ua)) return 'iPad Passkey';
    if (/android/i.test(ua)) return 'Android Passkey';
    if (/mac os x|macintosh/i.test(ua)) return 'macOS Passkey';
    if (/windows/i.test(ua)) return 'Windows Hello';
    if (/linux/i.test(ua)) return 'Linux Passkey';
    return 'Passkey';
}

@Injectable()
export class PasskeyService implements OnModuleInit {
    private readonly logger = new Logger(PasskeyService.name);

    constructor(
        @InjectRepository(UserPasskeyEntity)
        private readonly passkeyRepository: Repository<UserPasskeyEntity>,
        private readonly usersService: UsersService,
        private readonly authService: AuthService,
        private readonly auditLogService: AuditLogService,
        private readonly redisSecurity: RedisSecurityService,
        private readonly configService: ConfigService,
    ) {}

    async onModuleInit() {
        try {
            await this.passkeyRepository.query(`
                CREATE TABLE IF NOT EXISTS "user_passkeys" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "user_id" uuid NOT NULL,
                    "credential_id" character varying(512) NOT NULL,
                    "public_key" text NOT NULL,
                    "counter" bigint NOT NULL DEFAULT 0,
                    "transports" jsonb,
                    "device_type" character varying(32),
                    "backed_up" boolean NOT NULL DEFAULT false,
                    "name" character varying(120) NOT NULL DEFAULT 'Passkey',
                    "user_agent" text,
                    "last_used_at" TIMESTAMP,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_user_passkeys_id" PRIMARY KEY ("id"),
                    CONSTRAINT "UQ_user_passkeys_credential_id" UNIQUE ("credential_id"),
                    CONSTRAINT "FK_user_passkeys_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
                )
            `);
            await this.passkeyRepository.query(`
                CREATE INDEX IF NOT EXISTS "IDX_user_passkeys_user_id" ON "user_passkeys" ("user_id")
            `);
        } catch (err: any) {
            this.logger.warn(
                `Failed ensuring user_passkeys table at startup: ${err?.message || err}`,
            );
        }
    }

    private toPublicDto(entity: UserPasskeyEntity) {
        return {
            id: entity.id,
            name: entity.name,
            deviceType: entity.deviceType,
            backedUp: Boolean(entity.backedUp),
            transports: Array.isArray(entity.transports) ? entity.transports : [],
            lastUsedAt: entity.lastUsedAt ? new Date(entity.lastUsedAt).toISOString() : null,
            createdAt: entity.createdAt ? new Date(entity.createdAt).toISOString() : null,
        };
    }

    async listUserPasskeys(userId: string) {
        const rows = await this.passkeyRepository.find({
            where: { userId },
            order: { createdAt: 'DESC' },
        });
        return rows.map((row) => this.toPublicDto(row));
    }

    async generateRegistrationOptions(userId: string, originHeader?: string) {
        const user = await this.usersService.findOneById(userId);
        if (!user) {
            throw new NotFoundException('Utilizador não encontrado.');
        }

        const existing = await this.passkeyRepository.find({ where: { userId } });
        const rpConfig = resolvePasskeyRpConfig(this.configService, originHeader);
        const userIdBytes = new Uint8Array(Buffer.from(user.id, 'utf8'));

        const options = await generateRegistrationOptions({
            rpName: rpConfig.rpName,
            rpID: rpConfig.rpID,
            userID: userIdBytes,
            userName: user.email || user.username || user.id,
            userDisplayName: user.name || user.username || user.email || 'Torex Trader',
            attestationType: 'none',
            timeout: 60_000,
            excludeCredentials: existing.map((cred) => ({
                id: cred.credentialId,
                transports: Array.isArray(cred.transports) ? cred.transports : undefined,
            })),
            authenticatorSelection: {
                residentKey: 'preferred',
                userVerification: 'preferred',
            },
        });

        await this.redisSecurity.setValue(
            `passkey:reg:${userId}`,
            JSON.stringify({
                challenge: options.challenge,
                rpID: rpConfig.rpID,
                expectedOrigins: rpConfig.expectedOrigins,
            }),
            CHALLENGE_TTL_MS,
        );

        return { options };
    }

    async verifyRegistration(
        userId: string,
        dto: { response: any; name?: string },
        context: { ip?: string; userAgent?: string; origin?: string } = {},
    ) {
        const rawChallenge = await this.redisSecurity.consumeOnce(`passkey:reg:${userId}`);
        if (!rawChallenge) {
            throw new UnauthorizedException(
                'Desafio de registo da Passkey inválido ou expirado. Tente novamente.',
            );
        }

        let stored: { challenge: string; rpID: string; expectedOrigins: string[] };
        try {
            stored = JSON.parse(rawChallenge);
        } catch {
            throw new UnauthorizedException('Desafio de registo da Passkey corrompido.');
        }

        const rpConfig = resolvePasskeyRpConfig(this.configService, context.origin);
        const expectedOrigins = Array.from(
            new Set([...(stored.expectedOrigins || []), ...rpConfig.expectedOrigins]),
        );

        let verification: any;
        try {
            verification = await verifyRegistrationResponse({
                response: dto.response,
                expectedChallenge: stored.challenge,
                expectedOrigin: expectedOrigins,
                expectedRPID: stored.rpID || rpConfig.rpID,
                requireUserVerification: false,
            });
        } catch (err: any) {
            this.logger.warn(
                `Passkey registration verification failed for user=${userId}: ${err?.message || 'unknown'}`,
            );
            throw new BadRequestException(
                'Não foi possível validar a Passkey neste dispositivo. Tente novamente.',
            );
        }

        if (!verification?.verified || !verification?.registrationInfo?.credential) {
            throw new BadRequestException('A verificação da Passkey falhou.');
        }

        const { credential, credentialDeviceType, credentialBackedUp } =
            verification.registrationInfo;

        const existingCred = await this.passkeyRepository.findOne({
            where: { credentialId: credential.id },
        });
        if (existingCred) {
            throw new ConflictException('Esta Passkey já se encontra registada.');
        }

        const cleanName = (dto.name || '').trim().slice(0, 120) ||
            derivePasskeyFriendlyName(context.userAgent);
        const transports = Array.isArray(dto.response?.response?.transports)
            ? dto.response.response.transports.filter((t: unknown) => typeof t === 'string')
            : Array.isArray(credential.transports)
              ? credential.transports
              : null;

        const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
        const created = await this.passkeyRepository.save(
            this.passkeyRepository.create({
                userId,
                credentialId: credential.id,
                publicKey: publicKeyB64,
                counter: Number(credential.counter || 0),
                transports,
                deviceType: credentialDeviceType || null,
                backedUp: Boolean(credentialBackedUp),
                name: cleanName,
                userAgent: context.userAgent ? String(context.userAgent).slice(0, 512) : null,
                lastUsedAt: null,
            }),
        );

        await this.auditLogService.log(
            userId,
            'PASSKEY_REGISTERED',
            {
                passkeyId: created.id,
                name: created.name,
                deviceType: created.deviceType,
                backedUp: created.backedUp,
            },
            context.ip,
            context.userAgent,
        );

        return {
            success: true,
            passkey: this.toPublicDto(created),
        };
    }

    async removePasskey(
        userId: string,
        passkeyId: string,
        context: { ip?: string; userAgent?: string } = {},
    ) {
        const existing = await this.passkeyRepository.findOne({
            where: { id: passkeyId, userId },
        });
        if (!existing) {
            throw new NotFoundException('Passkey não encontrada.');
        }

        await this.passkeyRepository.remove(existing);
        await this.auditLogService.log(
            userId,
            'PASSKEY_REMOVED',
            { passkeyId: existing.id, name: existing.name },
            context.ip,
            context.userAgent,
        );

        return { success: true };
    }

    async generateAuthenticationOptions(email?: string, originHeader?: string) {
        const rpConfig = resolvePasskeyRpConfig(this.configService, originHeader);
        let allowCredentials: { id: string; transports?: string[] }[] | undefined;

        if (email && typeof email === 'string' && email.trim()) {
            const normalizedEmail = email.trim().toLowerCase();
            const user = await this.usersService.findOneByEmail(normalizedEmail);
            if (user) {
                const passkeys = await this.passkeyRepository.find({ where: { userId: user.id } });
                if (passkeys.length > 0) {
                    allowCredentials = passkeys.map((pk) => ({
                        id: pk.credentialId,
                        transports: Array.isArray(pk.transports) ? pk.transports : undefined,
                    }));
                } else {
                    // Preserve empty array to avoid leaking whether the account exists
                    allowCredentials = [];
                }
            } else {
                allowCredentials = [];
            }
        }

        const options = await generateAuthenticationOptions({
            rpID: rpConfig.rpID,
            allowCredentials,
            userVerification: 'preferred',
            timeout: 60_000,
        });

        const challengeId = crypto.randomBytes(24).toString('base64url');
        await this.redisSecurity.setValue(
            `passkey:auth:${challengeId}`,
            JSON.stringify({
                challenge: options.challenge,
                rpID: rpConfig.rpID,
                expectedOrigins: rpConfig.expectedOrigins,
            }),
            CHALLENGE_TTL_MS,
        );

        return { challengeId, options };
    }

    async verifyAuthentication(
        dto: { challengeId: string; response: any },
        context: {
            ip?: string;
            userAgent?: string;
            origin?: string;
            deviceContext?: DeviceRequestContext;
        } = {},
    ) {
        const rawChallenge = await this.redisSecurity.consumeOnce(
            `passkey:auth:${dto.challengeId}`,
        );
        if (!rawChallenge) {
            throw new UnauthorizedException(
                'Sessão de autenticação Passkey inválida ou expirada. Tente novamente.',
            );
        }

        let stored: { challenge: string; rpID: string; expectedOrigins: string[] };
        try {
            stored = JSON.parse(rawChallenge);
        } catch {
            throw new UnauthorizedException('Desafio de autenticação Passkey corrompido.');
        }

        const credentialId = typeof dto.response?.id === 'string' ? dto.response.id.trim() : '';
        if (!credentialId) {
            throw new UnauthorizedException('Credencial Passkey inválida.');
        }

        const passkey = await this.passkeyRepository.findOne({ where: { credentialId } });
        if (!passkey) {
            throw new UnauthorizedException(
                'Passkey não reconhecida. Faça login com e-mail/senha ou Google.',
            );
        }

        const user = await this.usersService.findOneById(passkey.userId);
        if (!user) {
            throw new UnauthorizedException('Conta associada à Passkey não encontrada.');
        }
        if (user.isBlocked) {
            throw new HttpException(
                {
                    statusCode: HttpStatus.FORBIDDEN,
                    message:
                        'Esta conta foi bloqueada devido a tentativas falhas de login. Por favor, redefina sua senha.',
                    error: 'Blocked Account',
                },
                HttpStatus.FORBIDDEN,
            );
        }

        const rpConfig = resolvePasskeyRpConfig(this.configService, context.origin);
        const expectedOrigins = Array.from(
            new Set([...(stored.expectedOrigins || []), ...rpConfig.expectedOrigins]),
        );

        let verification: any;
        try {
            verification = await verifyAuthenticationResponse({
                response: dto.response,
                expectedChallenge: stored.challenge,
                expectedOrigin: expectedOrigins,
                expectedRPID: stored.rpID || rpConfig.rpID,
                credential: {
                    id: passkey.credentialId,
                    publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
                    counter: Number(passkey.counter || 0),
                    transports: Array.isArray(passkey.transports) ? passkey.transports : undefined,
                },
                requireUserVerification: false,
            });
        } catch (err: any) {
            this.logger.warn(
                `Passkey auth verification failed for cred=${passkey.id}: ${err?.message || 'unknown'}`,
            );
            throw new UnauthorizedException(
                'Não foi possível autenticar com esta Passkey. Tente novamente.',
            );
        }

        if (!verification?.verified || !verification?.authenticationInfo) {
            throw new UnauthorizedException('Verificação da Passkey rejeitada.');
        }

        passkey.counter = Number(verification.authenticationInfo.newCounter ?? passkey.counter);
        passkey.backedUp = Boolean(
            verification.authenticationInfo.credentialBackedUp ?? passkey.backedUp,
        );
        passkey.lastUsedAt = new Date();
        await this.passkeyRepository.save(passkey);

        return this.authService.completePasskeyLogin(user, {
            ip: context.ip,
            userAgent: context.userAgent,
            deviceContext: context.deviceContext,
            userVerified: Boolean(verification.authenticationInfo.userVerified),
        });
    }
}
