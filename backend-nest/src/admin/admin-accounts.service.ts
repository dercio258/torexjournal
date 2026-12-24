import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { AdminAccountEntity, AdminRoleType } from './entities/admin-account.entity';

export interface EnvAdminAccountCredential {
    email: string;
    password: string;
    name: string;
    adminType: AdminRoleType;
    source: 'env';
}

export interface ResolvedAdminIdentity {
    id: string | null;
    email: string;
    name: string;
    adminType: AdminRoleType;
    source: 'env' | 'db';
}

export interface SanitizedAdminAccount {
    id: string;
    email: string;
    name: string;
    adminType: AdminRoleType;
    isActive: boolean;
    source: 'env' | 'db';
    createdBy: string | null;
    lastLoginAt: Date | null;
    createdAt: Date | null;
}

export function normalizeAdminEnvValue(raw?: string | null): string {
    const cleaned = String(raw ?? '').replace(/\r/g, '').trim();
    if (
        (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length >= 2) ||
        (cleaned.startsWith("'") && cleaned.endsWith("'") && cleaned.length >= 2)
    ) {
        return cleaned.slice(1, -1);
    }
    return cleaned;
}

export function readConfiguredEnvAdminAccounts(configService: ConfigService): {
    superAdmin: EnvAdminAccountCredential | null;
    superAdmins: EnvAdminAccountCredential[];
    auditors: EnvAdminAccountCredential[];
    all: EnvAdminAccountCredential[];
} {
    const superEmail = normalizeAdminEnvValue(
        configService.get<string>('ADMIN_EMAIL') ?? process.env.ADMIN_EMAIL ?? '',
    ).toLowerCase();
    const superPass = normalizeAdminEnvValue(
        configService.get<string>('ADMIN_PASS') ??
            configService.get<string>('ADMIN_PASSWORD') ??
            process.env.ADMIN_PASS ??
            process.env.ADMIN_PASSWORD ??
            '',
    );
    const extraGoogleEmailsRaw = normalizeAdminEnvValue(
        configService.get<string>('ADMIN_GOOGLE_EMAILS') ?? process.env.ADMIN_GOOGLE_EMAILS ?? '',
    ).toLowerCase();

    const auditorEmailRaw = normalizeAdminEnvValue(
        configService.get<string>('ADMIN_AUDITOR_EMAIL') ?? process.env.ADMIN_AUDITOR_EMAIL ?? '',
    ).toLowerCase();
    const auditorPass = normalizeAdminEnvValue(
        configService.get<string>('ADMIN_AUDITOR_PASS') ??
            configService.get<string>('ADMIN_AUDITOR_PASSWORD') ??
            process.env.ADMIN_AUDITOR_PASS ??
            process.env.ADMIN_AUDITOR_PASSWORD ??
            '',
    );

    const superAdmins: EnvAdminAccountCredential[] = [];
    const seenSuper = new Set<string>();
    if (superEmail) {
        seenSuper.add(superEmail);
        superAdmins.push({
            email: superEmail,
            password: superPass,
            name: 'Super Admin Principal',
            adminType: 'SUPER_ADMIN',
            source: 'env',
        });
    }
    if (extraGoogleEmailsRaw) {
        for (const email of extraGoogleEmailsRaw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)) {
            if (seenSuper.has(email)) continue;
            seenSuper.add(email);
            superAdmins.push({
                email,
                password: '',
                name: 'Super Admin (Google)',
                adminType: 'SUPER_ADMIN',
                source: 'env',
            });
        }
    }
    const superAdmin = superAdmins[0] || null;

    const auditors: EnvAdminAccountCredential[] = [];
    if (auditorEmailRaw) {
        const emailList = auditorEmailRaw
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
        for (const email of emailList) {
            if (seenSuper.has(email)) continue;
            auditors.push({
                email,
                password: auditorPass,
                name: 'Auditor Principal',
                adminType: 'AUDITOR',
                source: 'env',
            });
        }
    }

    const all: EnvAdminAccountCredential[] = [...superAdmins, ...auditors];

    return { superAdmin, superAdmins, auditors, all };
}

@Injectable()
export class AdminAccountsService implements OnModuleInit {
    private readonly logger = new Logger(AdminAccountsService.name);

    constructor(
        @InjectRepository(AdminAccountEntity)
        private readonly repo: Repository<AdminAccountEntity>,
        private readonly configService: ConfigService,
        private readonly dataSource: DataSource,
    ) {}

    async onModuleInit() {
        try {
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS admin_accounts (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    email VARCHAR(180) NOT NULL UNIQUE,
                    name VARCHAR(120) NOT NULL,
                    password_hash VARCHAR(255) NOT NULL,
                    admin_type VARCHAR(32) NOT NULL DEFAULT 'AUDITOR',
                    is_active BOOLEAN NOT NULL DEFAULT TRUE,
                    created_by VARCHAR(180),
                    last_login_at TIMESTAMPTZ,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `);
            await this.dataSource.query(
                `CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_accounts_email_lower ON admin_accounts (LOWER(email))`,
            );
        } catch (err) {
            this.logger.warn(
                `[AdminAccountsService] Não foi possível garantir tabela admin_accounts no bootstrap: ${
                    (err as Error)?.message || err
                }`,
            );
        }
    }

    private normalizeRole(role?: string | null): AdminRoleType {
        if (role === 'SUPER_ADMIN') return 'SUPER_ADMIN';
        if (role === 'AGENT') return 'AGENT';
        return 'AUDITOR';
    }

    private toSanitized(entity: AdminAccountEntity): SanitizedAdminAccount {
        return {
            id: entity.id,
            email: entity.email,
            name: entity.name,
            adminType: this.normalizeRole(entity.adminType),
            isActive: Boolean(entity.isActive),
            source: 'db',
            createdBy: entity.createdBy || null,
            lastLoginAt: entity.lastLoginAt || null,
            createdAt: entity.createdAt || null,
        };
    }

    async verifyDbCredentials(email: string, password: string): Promise<ResolvedAdminIdentity | null> {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !password) return null;

        const row = await this.repo
            .createQueryBuilder('a')
            .where('LOWER(a.email) = :email', { email: cleanEmail })
            .andWhere('a.isActive = :active', { active: true })
            .getOne();

        if (!row) return null;

        const match =
            (await bcrypt.compare(password, row.passwordHash)) ||
            (password !== password.trim() && (await bcrypt.compare(password.trim(), row.passwordHash)));

        if (!match) return null;

        return {
            id: row.id,
            email: row.email.trim().toLowerCase(),
            name: row.name,
            adminType: this.normalizeRole(row.adminType),
            source: 'db',
        };
    }

    async findActiveDbAccountByEmail(email: string): Promise<ResolvedAdminIdentity | null> {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return null;

        const row = await this.repo
            .createQueryBuilder('a')
            .where('LOWER(a.email) = :email', { email: cleanEmail })
            .andWhere('a.isActive = :active', { active: true })
            .getOne();

        if (!row) return null;

        return {
            id: row.id,
            email: row.email.trim().toLowerCase(),
            name: row.name,
            adminType: this.normalizeRole(row.adminType),
            source: 'db',
        };
    }

    async markLastLogin(id: string): Promise<void> {
        if (!id) return;
        await this.repo.update({ id }, { lastLoginAt: new Date() }).catch(() => {});
    }

    async listAllAccounts(): Promise<SanitizedAdminAccount[]> {
        const envAccounts = readConfiguredEnvAdminAccounts(this.configService).all.map<SanitizedAdminAccount>(
            (item, idx) => ({
                id: `env-${item.adminType.toLowerCase()}-${idx}`,
                email: item.email,
                name: item.name,
                adminType: item.adminType,
                isActive: true,
                source: 'env',
                createdBy: '.env',
                lastLoginAt: null,
                createdAt: null,
            }),
        );

        const dbRows = await this.repo.find({
            order: { createdAt: 'DESC' },
        });

        return [...envAccounts, ...dbRows.map((row) => this.toSanitized(row))];
    }

    async createAccount(input: {
        name: string;
        email: string;
        password?: string;
        adminType: AdminRoleType;
        createdBy?: string;
    }): Promise<SanitizedAdminAccount> {
        const cleanEmail = String(input.email || '').trim().toLowerCase();
        const cleanName = String(input.name || '').trim();
        if (!cleanEmail) {
            throw new BadRequestException('E-mail administrativo obrigatório.');
        }
        if (cleanName.length < 2) {
            throw new BadRequestException('Nome deve conter pelo menos 2 caracteres.');
        }

        const envAccounts = readConfiguredEnvAdminAccounts(this.configService).all;
        if (envAccounts.some((a) => a.email === cleanEmail)) {
            throw new ConflictException('Este e-mail já está configurado como conta administrativa de ambiente.');
        }

        const existing = await this.repo
            .createQueryBuilder('a')
            .where('LOWER(a.email) = :email', { email: cleanEmail })
            .getOne();
        if (existing) {
            throw new ConflictException('Já existe uma conta administrativa registada com este e-mail.');
        }

        const rawPassword =
            typeof input.password === 'string' && input.password.trim().length > 0
                ? input.password
                : randomBytes(32).toString('hex');
        const passwordHash = await bcrypt.hash(rawPassword, 12);
        const entity = this.repo.create({
            email: cleanEmail,
            name: cleanName,
            passwordHash,
            adminType: this.normalizeRole(input.adminType),
            isActive: true,
            createdBy: input.createdBy ? String(input.createdBy).trim().toLowerCase() : null,
            lastLoginAt: null,
        });

        const saved = await this.repo.save(entity);
        return this.toSanitized(saved);
    }

    async updateAccount(
        id: string,
        patch: {
            name?: string;
            isActive?: boolean;
            adminType?: AdminRoleType;
            password?: string;
        },
    ): Promise<SanitizedAdminAccount> {
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException('Conta administrativa não encontrada.');
        }

        if (patch.name !== undefined) {
            const cleanName = String(patch.name).trim();
            if (cleanName.length < 2) {
                throw new BadRequestException('Nome deve conter pelo menos 2 caracteres.');
            }
            existing.name = cleanName;
        }
        if (patch.isActive !== undefined) {
            existing.isActive = Boolean(patch.isActive);
        }
        if (patch.adminType !== undefined) {
            existing.adminType = this.normalizeRole(patch.adminType);
        }
        if (patch.password !== undefined && patch.password.trim().length > 0) {
            existing.passwordHash = await bcrypt.hash(patch.password, 12);
        }

        const saved = await this.repo.save(existing);
        return this.toSanitized(saved);
    }

    async deleteAccount(id: string): Promise<{ deleted: true; id: string; email: string }> {
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException('Conta administrativa não encontrada.');
        }
        await this.repo.delete({ id });
        return { deleted: true, id, email: existing.email };
    }
}
