import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getMailCredentialKeyring } from '../common/security/security.config';
import { CryptoUtil } from '../common/utils/crypto.util';
import {
    MailAccountCategory,
    MailAccountEntity,
} from './entities/mail-account.entity';
import {
    MailAccountPermissionEntity,
    MailPermissionRole,
} from './entities/mail-account-permission.entity';
import { MailQuickReplyEntity } from './entities/mail-quick-reply.entity';

export interface AdminActorContext {
    email: string;
    adminType: 'SUPER_ADMIN' | 'AUDITOR' | 'AGENT' | string;
}

export interface SanitizedMailAccount {
    id: string;
    address: string;
    displayName: string;
    category: MailAccountCategory;
    ownerAdminEmail: string | null;
    departmentRole: string | null;
    canReceiveImap: boolean;
    canSendSmtp: boolean;
    isSendOnly: boolean;
    maskSensitiveBody: boolean;
    imapHost: string;
    imapPort: number;
    imapSecure: boolean;
    imapUser: string | null;
    hasImapCredentials: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string | null;
    hasSmtpCredentials: boolean;
    returnPath: string | null;
    dkimDomain: string | null;
    rateLimitPerMinute: number;
    lastSyncedUid: number;
    lastSyncedAt: Date | null;
    lastSyncError: string | null;
    isActive: boolean;
    permissions?: {
        canRead: boolean;
        canSend: boolean;
        canAssign: boolean;
        canManage: boolean;
        role: string;
    };
}

interface DefaultMailboxSeed {
    address: string;
    displayName: string;
    category: MailAccountCategory;
    ownerAdminEmail?: string | null;
    departmentRole?: string | null;
    canReceiveImap: boolean;
    canSendSmtp: boolean;
    isSendOnly: boolean;
    maskSensitiveBody: boolean;
    dkimDomain: string;
    rateLimitPerMinute: number;
}

export const DEFAULT_TOREX_MAILBOXES: DefaultMailboxSeed[] = [
    // 1. Caixas de Atendentes / Equipa
    {
        address: 'dercio@torexjournal.com',
        displayName: 'Dércio Matsope',
        category: 'TEAM',
        ownerAdminEmail: 'dercio@torexjournal.com',
        departmentRole: 'TEAM',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 30,
    },
    {
        address: 'helidio@torexjournal.com',
        displayName: 'Helidio Cossa',
        category: 'TEAM',
        ownerAdminEmail: 'helidio@torexjournal.com',
        departmentRole: 'TEAM',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 30,
    },
    {
        address: 'bernado@torexjournal.com',
        displayName: 'Bernado · Torex Journal',
        category: 'TEAM',
        ownerAdminEmail: 'bernado@torexjournal.com',
        departmentRole: 'TEAM',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 30,
    },
    {
        address: 'team@torexjournal.com',
        displayName: 'Equipa Torex Journal',
        category: 'TEAM',
        ownerAdminEmail: null,
        departmentRole: 'TEAM',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 40,
    },

    // 2. Atendimento / Inbox Unificado
    {
        address: 'info@torexjournal.com',
        displayName: 'Torex Journal Info',
        category: 'SHARED_INBOX',
        departmentRole: 'SUPPORT',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 40,
    },
    {
        address: 'support@torexjournal.com',
        displayName: 'Suporte Torex Journal',
        category: 'SHARED_INBOX',
        departmentRole: 'SUPPORT',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 40,
    },
    {
        address: 'sales@torexjournal.com',
        displayName: 'Comercial Torex Journal',
        category: 'SHARED_INBOX',
        departmentRole: 'SALES',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 30,
    },
    {
        address: 'billing@torexjournal.com',
        displayName: 'Faturação Torex Journal',
        category: 'SHARED_INBOX',
        departmentRole: 'FINANCE',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 40,
    },
    {
        address: 'privacy@torexjournal.com',
        displayName: 'Privacidade Torex Journal',
        category: 'SHARED_INBOX',
        departmentRole: 'PRIVACY',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 20,
    },

    // 3. Autenticação & Segurança (Envio prioritário + logs mascarados)
    {
        address: 'noreply@torexjournal.com',
        displayName: 'Torex Journal Auth',
        category: 'AUTH_SECURITY',
        departmentRole: 'SECURITY',
        canReceiveImap: false,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: true,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 120,
    },
    {
        address: 'security@torexjournal.com',
        displayName: 'Segurança Torex Journal',
        category: 'AUTH_SECURITY',
        departmentRole: 'SECURITY',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: true,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 100,
    },

    // 4. Transacionais, Relatórios & Módulos da Plataforma
    {
        address: 'notifications@torexjournal.com',
        displayName: 'Notificações Torex Journal',
        category: 'TRANSACTIONAL_SYSTEM',
        departmentRole: 'SYSTEM',
        canReceiveImap: false,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 80,
    },
    {
        address: 'reports@torexjournal.com',
        displayName: 'Relatórios Torex Journal',
        category: 'TRANSACTIONAL_SYSTEM',
        departmentRole: 'SYSTEM',
        canReceiveImap: true,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 60,
    },
    {
        address: 'ai@torexjournal.com',
        displayName: 'Torex Journal AI',
        category: 'TRANSACTIONAL_SYSTEM',
        departmentRole: 'SYSTEM',
        canReceiveImap: false,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 60,
    },
    {
        address: 'backtest@torexjournal.com',
        displayName: 'Torex Journal Backtest',
        category: 'TRANSACTIONAL_SYSTEM',
        departmentRole: 'SYSTEM',
        canReceiveImap: false,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 60,
    },

    // 5. Marketing / Newsletter (Subdomínio Isolado)
    {
        address: 'news@news.torexjournal.com',
        displayName: 'Torex Journal Newsletter',
        category: 'MARKETING',
        departmentRole: 'MARKETING',
        canReceiveImap: false,
        canSendSmtp: true,
        isSendOnly: true,
        maskSensitiveBody: false,
        dkimDomain: 'news.torexjournal.com',
        rateLimitPerMinute: 20,
    },
    {
        address: 'unsubscribe@torexjournal.com',
        displayName: 'Torex Unsubscribe Handler',
        category: 'MARKETING',
        departmentRole: 'MARKETING',
        canReceiveImap: true,
        canSendSmtp: false,
        isSendOnly: false,
        maskSensitiveBody: false,
        dkimDomain: 'torexjournal.com',
        rateLimitPerMinute: 10,
    },
];

const DEFAULT_QUICK_REPLIES = [
    {
        title: 'Boas-vindas & Confirmação de Receção',
        shortcut: '/recebido',
        category: 'SUPPORT',
        body: 'Olá,\n\nRecebemos a sua mensagem e já abrimos o seu atendimento na equipa Torex Journal. Em breve retornaremos com uma atualização completa.\n\nCumprimentos,\nEquipa Torex Journal',
    },
    {
        title: 'Suporte Sincronização MT5',
        shortcut: '/mt5',
        category: 'SUPPORT',
        body: 'Olá,\n\nPara verificarmos a ligação do seu terminal MT5, confirme por favor:\n1. O número da conta (Login) e o servidor da corretora;\n2. Se a senha usada é a senha de investidor (somente leitura);\n3. Se o terminal está com a opção de AutoTrading/WebRequest ativa (caso use o EA).\n\nAssim que confirmar, validamos de imediato.\n\nCumprimentos,\nSuporte Torex Journal',
    },
    {
        title: 'Esclarecimento de Faturação / Recibo',
        shortcut: '/faturacao',
        category: 'FINANCE',
        body: 'Olá,\n\nObrigado pelo seu contacto com o departamento financeiro da Torex Journal. Por favor indique o e-mail associado à sua conta e a referência do pagamento para emitirmos o comprovativo ou validarmos a renovação do seu plano.\n\nCumprimentos,\nFaturação Torex Journal',
    },
    {
        title: 'Privacidade e Dados (RGPD)',
        shortcut: '/privacidade',
        category: 'PRIVACY',
        body: 'Olá,\n\nO seu pedido relacionado com privacidade e proteção de dados foi registado pela equipa da Torex Journal. Responderemos dentro do prazo legal com a confirmação da ação solicitada.\n\nCumprimentos,\nPrivacidade Torex Journal',
    },
];

@Injectable()
export class MailAccountsService implements OnModuleInit {
    private readonly logger = new Logger(MailAccountsService.name);

    constructor(
        @InjectRepository(MailAccountEntity)
        private readonly accountRepo: Repository<MailAccountEntity>,
        @InjectRepository(MailAccountPermissionEntity)
        private readonly permRepo: Repository<MailAccountPermissionEntity>,
        @InjectRepository(MailQuickReplyEntity)
        private readonly quickReplyRepo: Repository<MailQuickReplyEntity>,
        private readonly configService: ConfigService,
    ) {}

    async onModuleInit(): Promise<void> {
        await this.seedDefaultAccounts().catch((err) => {
            this.logger.warn(`Failed seeding default mail accounts: ${err?.message || err}`);
        });
        await this.seedDefaultQuickReplies().catch((err) => {
            this.logger.warn(`Failed seeding default quick replies: ${err?.message || err}`);
        });
    }

    async seedDefaultAccounts(): Promise<void> {
        const defaultImapHost =
            this.configService.get<string>('MAIL_IMAP_HOST') || 'mail.torexjournal.com';
        const defaultImapPort = Number(this.configService.get<string>('MAIL_IMAP_PORT') || 993);
        const defaultSmtpHost =
            this.configService.get<string>('MAIL_DEFAULT_SMTP_HOST') ||
            this.configService.get<string>('MAIL_HOST') ||
            'mail.torexjournal.com';
        const defaultSmtpPort = Number(
            this.configService.get<string>('MAIL_DEFAULT_SMTP_PORT') ||
                this.configService.get<string>('MAIL_PORT') ||
                587,
        );

        for (const seed of DEFAULT_TOREX_MAILBOXES) {
            const exists = await this.accountRepo.findOne({ where: { address: seed.address } });
            if (exists) continue;
            const entity = this.accountRepo.create({
                address: seed.address,
                displayName: seed.displayName,
                category: seed.category,
                ownerAdminEmail: seed.ownerAdminEmail ?? null,
                departmentRole: seed.departmentRole ?? null,
                canReceiveImap: seed.canReceiveImap,
                canSendSmtp: seed.canSendSmtp,
                isSendOnly: seed.isSendOnly,
                maskSensitiveBody: seed.maskSensitiveBody,
                imapHost: defaultImapHost,
                imapPort: defaultImapPort,
                imapSecure: defaultImapPort === 993,
                imapUser: seed.address,
                smtpHost: defaultSmtpHost,
                smtpPort: defaultSmtpPort,
                smtpSecure: defaultSmtpPort === 465,
                smtpUser: seed.address,
                returnPath: seed.address,
                dkimDomain: seed.dkimDomain,
                rateLimitPerMinute: seed.rateLimitPerMinute,
                isActive: true,
            });
            await this.accountRepo.save(entity);
        }
    }

    async seedDefaultQuickReplies(): Promise<void> {
        const count = await this.quickReplyRepo.count();
        if (count > 0) return;
        for (const item of DEFAULT_QUICK_REPLIES) {
            await this.quickReplyRepo.save(
                this.quickReplyRepo.create({
                    ...item,
                    accountId: null,
                    createdBy: 'system',
                }),
            );
        }
    }

    encryptCredential(plaintext: string, accountAddress: string): string {
        const keyring = getMailCredentialKeyring(this.configService);
        return CryptoUtil.encrypt(plaintext, keyring, {
            aad: `mail-cred:${accountAddress.trim().toLowerCase()}`,
        });
    }

    decryptCredential(ciphertext: string | null | undefined, accountAddress: string): string | null {
        if (!ciphertext) return null;
        try {
            const keyring = getMailCredentialKeyring(this.configService);
            return CryptoUtil.decrypt(ciphertext, keyring, {
                aad: `mail-cred:${accountAddress.trim().toLowerCase()}`,
            });
        } catch (err: any) {
            this.logger.error(
                `Failed decrypting mail credential for ${accountAddress}: ${err?.message || err}`,
            );
            return null;
        }
    }

    private resolveEnvPasswordFallback(address: string, kind: 'imap' | 'smtp'): string | null {
        const localPart = address.split('@')[0].replace(/[^a-z0-9]/gi, '_').toUpperCase();
        const specificEnv =
            this.configService.get<string>(`MAIL_${kind.toUpperCase()}_PASS_${localPart}`) ||
            this.configService.get<string>(`MAIL_PASS_${localPart}`);
        if (specificEnv && specificEnv.trim()) return specificEnv.trim();

        if (address.includes('@news.')) {
            const mktPass = this.configService.get<string>('MAIL_MARKETING_PASS');
            if (mktPass && mktPass.trim()) return mktPass.trim();
        }

        const primaryUser = (this.configService.get<string>('MAIL_USER') || '').trim().toLowerCase();
        if (primaryUser === address.toLowerCase()) {
            const primaryPass = this.configService.get<string>('MAIL_PASS');
            if (primaryPass && primaryPass.trim()) return primaryPass.trim();
        }

        return null;
    }

    resolveImapCredentials(account: MailAccountEntity): {
        host: string;
        port: number;
        secure: boolean;
        user: string;
        pass: string | null;
    } {
        const dbPass = this.decryptCredential(account.imapPassEncrypted, account.address);
        const pass = dbPass || this.resolveEnvPasswordFallback(account.address, 'imap');
        return {
            host: account.imapHost || 'mail.torexjournal.com',
            port: Number(account.imapPort || 993),
            secure: Boolean(account.imapSecure),
            user: (account.imapUser || account.address).trim(),
            pass,
        };
    }

    resolveSmtpCredentials(account: MailAccountEntity): {
        host: string;
        port: number;
        secure: boolean;
        user: string;
        pass: string | null;
    } {
        const dbPass = this.decryptCredential(account.smtpPassEncrypted, account.address);
        const pass = dbPass || this.resolveEnvPasswordFallback(account.address, 'smtp');
        return {
            host: account.smtpHost || 'mail.torexjournal.com',
            port: Number(account.smtpPort || 587),
            secure: Boolean(account.smtpSecure),
            user: (account.smtpUser || account.address).trim(),
            pass,
        };
    }

    sanitizeAccount(
        account: MailAccountEntity,
        perm?: { canRead: boolean; canSend: boolean; canAssign: boolean; canManage: boolean; role: string },
    ): SanitizedMailAccount {
        const imapCreds = this.resolveImapCredentials(account);
        const smtpCreds = this.resolveSmtpCredentials(account);
        return {
            id: account.id,
            address: account.address,
            displayName: account.displayName,
            category: account.category,
            ownerAdminEmail: account.ownerAdminEmail,
            departmentRole: account.departmentRole,
            canReceiveImap: account.canReceiveImap,
            canSendSmtp: account.canSendSmtp,
            isSendOnly: account.isSendOnly,
            maskSensitiveBody: account.maskSensitiveBody,
            imapHost: account.imapHost,
            imapPort: account.imapPort,
            imapSecure: account.imapSecure,
            imapUser: account.imapUser,
            hasImapCredentials: Boolean(imapCreds.user && imapCreds.pass),
            smtpHost: account.smtpHost,
            smtpPort: account.smtpPort,
            smtpSecure: account.smtpSecure,
            smtpUser: account.smtpUser,
            hasSmtpCredentials: Boolean(smtpCreds.user && smtpCreds.pass),
            returnPath: account.returnPath,
            dkimDomain: account.dkimDomain,
            rateLimitPerMinute: account.rateLimitPerMinute,
            lastSyncedUid: Number(account.lastSyncedUid || 0),
            lastSyncedAt: account.lastSyncedAt,
            lastSyncError: account.lastSyncError,
            isActive: account.isActive,
            ...(perm ? { permissions: perm } : {}),
        };
    }

    async findById(id: string): Promise<MailAccountEntity | null> {
        return this.accountRepo.findOne({ where: { id } });
    }

    async findByAddress(address: string): Promise<MailAccountEntity | null> {
        const clean = String(address || '').trim().toLowerCase();
        if (!clean) return null;
        return this.accountRepo.findOne({ where: { address: clean } });
    }

    async listAllActiveImapAccounts(): Promise<MailAccountEntity[]> {
        return this.accountRepo.find({
            where: { isActive: true, canReceiveImap: true },
            order: { category: 'ASC', address: 'ASC' },
        });
    }

    async getEffectivePermission(
        actor: AdminActorContext,
        account: MailAccountEntity,
    ): Promise<{
        canRead: boolean;
        canSend: boolean;
        canAssign: boolean;
        canManage: boolean;
        role: string;
    }> {
        const email = String(actor?.email || '').trim().toLowerCase();
        const adminType = String(actor?.adminType || '').toUpperCase();

        if (adminType === 'SUPER_ADMIN') {
            return {
                canRead: true,
                canSend: account.canSendSmtp && !account.isSendOnly,
                canAssign: true,
                canManage: true,
                role: 'ADMIN',
            };
        }

        // Shared TEAM mailbox rules:
        // - team@torexjournal.com is visible to ALL authenticated users
        // - personal TEAM mailboxes are visible ONLY to their owner (unless explicitly granted below)
        if (account.category === 'TEAM') {
            const addr = account.address.toLowerCase();
            if (addr === 'team@torexjournal.com') {
                return {
                    canRead: true,
                    canSend: adminType !== 'AUDITOR' && account.canSendSmtp && !account.isSendOnly,
                    canAssign: adminType !== 'AUDITOR',
                    canManage: false,
                    role: adminType === 'AUDITOR' ? 'VIEWER' : 'AGENT',
                };
            }
            const isOwner =
                (account.ownerAdminEmail && account.ownerAdminEmail.toLowerCase() === email) ||
                addr === email;
            if (isOwner) {
                return {
                    canRead: true,
                    canSend: adminType !== 'AUDITOR' && account.canSendSmtp,
                    canAssign: adminType !== 'AUDITOR',
                    canManage: false,
                    role: 'OWNER',
                };
            }
            const explicitTeam = await this.permRepo.findOne({
                where: { accountId: account.id, adminEmail: email },
            });
            if (!explicitTeam) {
                return {
                    canRead: false,
                    canSend: false,
                    canAssign: false,
                    canManage: false,
                    role: 'NONE',
                };
            }
            return {
                canRead: Boolean(explicitTeam.canRead),
                canSend:
                    adminType !== 'AUDITOR' &&
                    Boolean(explicitTeam.canSend && account.canSendSmtp && !account.isSendOnly),
                canAssign: adminType !== 'AUDITOR' && Boolean(explicitTeam.canAssign),
                canManage: adminType !== 'AUDITOR' && Boolean(explicitTeam.canManage),
                role: adminType === 'AUDITOR' ? 'VIEWER' : explicitTeam.role,
            };
        }

        if (adminType === 'AUDITOR') {
            return {
                canRead: true,
                canSend: false,
                canAssign: false,
                canManage: false,
                role: 'VIEWER',
            };
        }

        const explicit = await this.permRepo.findOne({
            where: { accountId: account.id, adminEmail: email },
        });
        if (!explicit) {
            return {
                canRead: false,
                canSend: false,
                canAssign: false,
                canManage: false,
                role: 'NONE',
            };
        }

        return {
            canRead: Boolean(explicit.canRead),
            canSend: Boolean(explicit.canSend && account.canSendSmtp && !account.isSendOnly),
            canAssign: Boolean(explicit.canAssign),
            canManage: Boolean(explicit.canManage),
            role: explicit.role,
        };
    }

    async getAccessibleAccounts(actor: AdminActorContext): Promise<SanitizedMailAccount[]> {
        const accounts = await this.accountRepo.find({
            order: { category: 'ASC', address: 'ASC' },
        });
        const result: SanitizedMailAccount[] = [];
        for (const acc of accounts) {
            const perm = await this.getEffectivePermission(actor, acc);
            if (perm.canRead || perm.canManage) {
                result.push(this.sanitizeAccount(acc, perm));
            }
        }
        return result;
    }

    async getAccessibleAccountIds(actor: AdminActorContext): Promise<string[]> {
        const list = await this.getAccessibleAccounts(actor);
        return list.map((a) => a.id);
    }

    async assertAccountAccess(
        actor: AdminActorContext,
        accountId: string,
        action: 'read' | 'send' | 'assign' | 'manage',
    ): Promise<MailAccountEntity> {
        const account = await this.accountRepo.findOne({ where: { id: accountId } });
        if (!account) {
            throw new NotFoundException('Caixa de e-mail não encontrada.');
        }

        const perm = await this.getEffectivePermission(actor, account);
        const allowed =
            action === 'read'
                ? perm.canRead
                : action === 'send'
                  ? perm.canSend
                  : action === 'assign'
                    ? perm.canAssign
                    : perm.canManage;

        if (!allowed) {
            throw new ForbiddenException(
                `Sem permissão (${action}) para a caixa ${account.address}.`,
            );
        }

        return account;
    }

    async updateAccountConfig(
        actor: AdminActorContext,
        accountId: string,
        dto: {
            displayName?: string;
            imapHost?: string;
            imapPort?: number;
            imapSecure?: boolean;
            imapUser?: string;
            imapPassword?: string;
            smtpHost?: string;
            smtpPort?: number;
            smtpSecure?: boolean;
            smtpUser?: string;
            smtpPassword?: string;
            returnPath?: string;
            dkimDomain?: string;
            rateLimitPerMinute?: number;
            canReceiveImap?: boolean;
            isActive?: boolean;
            ownerAdminEmail?: string | null;
            departmentRole?: string | null;
        },
    ): Promise<SanitizedMailAccount> {
        const account = await this.assertAccountAccess(actor, accountId, 'manage');

        if (dto.displayName !== undefined) {
            account.displayName = String(dto.displayName).trim().slice(0, 160) || account.displayName;
        }
        if (dto.imapHost !== undefined) account.imapHost = String(dto.imapHost).trim().slice(0, 255);
        if (dto.imapPort !== undefined) {
            const p = Number(dto.imapPort);
            if (!Number.isInteger(p) || p < 1 || p > 65535) {
                throw new BadRequestException('Porta IMAP inválida.');
            }
            account.imapPort = p;
        }
        if (dto.imapSecure !== undefined) account.imapSecure = Boolean(dto.imapSecure);
        if (dto.imapUser !== undefined) account.imapUser = String(dto.imapUser).trim() || null;
        if (dto.imapPassword && dto.imapPassword.trim().length > 0) {
            account.imapPassEncrypted = this.encryptCredential(dto.imapPassword.trim(), account.address);
        }

        if (dto.smtpHost !== undefined) account.smtpHost = String(dto.smtpHost).trim().slice(0, 255);
        if (dto.smtpPort !== undefined) {
            const p = Number(dto.smtpPort);
            if (!Number.isInteger(p) || p < 1 || p > 65535) {
                throw new BadRequestException('Porta SMTP inválida.');
            }
            account.smtpPort = p;
        }
        if (dto.smtpSecure !== undefined) account.smtpSecure = Boolean(dto.smtpSecure);
        if (dto.smtpUser !== undefined) account.smtpUser = String(dto.smtpUser).trim() || null;
        if (dto.smtpPassword && dto.smtpPassword.trim().length > 0) {
            account.smtpPassEncrypted = this.encryptCredential(dto.smtpPassword.trim(), account.address);
        }

        if (dto.returnPath !== undefined) account.returnPath = String(dto.returnPath).trim().toLowerCase() || null;
        if (dto.dkimDomain !== undefined) account.dkimDomain = String(dto.dkimDomain).trim().toLowerCase() || null;
        if (dto.rateLimitPerMinute !== undefined) {
            const rl = Number(dto.rateLimitPerMinute);
            account.rateLimitPerMinute = Math.min(500, Math.max(1, Math.floor(rl || 30)));
        }
        if (dto.canReceiveImap !== undefined) account.canReceiveImap = Boolean(dto.canReceiveImap);
        if (dto.isActive !== undefined) account.isActive = Boolean(dto.isActive);
        if (dto.ownerAdminEmail !== undefined) {
            account.ownerAdminEmail = dto.ownerAdminEmail
                ? String(dto.ownerAdminEmail).trim().toLowerCase()
                : null;
        }
        if (dto.departmentRole !== undefined) {
            account.departmentRole = dto.departmentRole ? String(dto.departmentRole).trim() : null;
        }

        const saved = await this.accountRepo.save(account);
        const perm = await this.getEffectivePermission(actor, saved);
        return this.sanitizeAccount(saved, perm);
    }

    async listPermissions(actor: AdminActorContext, accountId: string) {
        await this.assertAccountAccess(actor, accountId, 'manage');
        return this.permRepo.find({
            where: { accountId },
            order: { adminEmail: 'ASC' },
        });
    }

    async upsertPermission(
        actor: AdminActorContext,
        accountId: string,
        dto: {
            adminEmail: string;
            role: MailPermissionRole;
            canRead?: boolean;
            canSend?: boolean;
            canAssign?: boolean;
            canManage?: boolean;
        },
    ) {
        await this.assertAccountAccess(actor, accountId, 'manage');
        const cleanEmail = String(dto.adminEmail || '').trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException('E-mail do atendente inválido.');
        }

        let row = await this.permRepo.findOne({
            where: { accountId, adminEmail: cleanEmail },
        });
        if (!row) {
            row = this.permRepo.create({
                accountId,
                adminEmail: cleanEmail,
            });
        }
        row.role = dto.role || 'AGENT';
        row.canRead = dto.canRead !== false;
        row.canSend = Boolean(dto.canSend);
        row.canAssign = Boolean(dto.canAssign);
        row.canManage = Boolean(dto.canManage);
        return this.permRepo.save(row);
    }

    async deletePermission(actor: AdminActorContext, accountId: string, permId: string) {
        await this.assertAccountAccess(actor, accountId, 'manage');
        const res = await this.permRepo.delete({ id: permId, accountId });
        if (!res.affected) {
            throw new NotFoundException('Permissão não encontrada.');
        }
        return { deleted: true, id: permId };
    }
}
