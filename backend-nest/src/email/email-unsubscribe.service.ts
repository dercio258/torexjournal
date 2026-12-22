import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getEmailUnsubscribeSecret } from '../common/security/security.config';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { UserEntity } from '../users/user.entity';
import {
    EmailChannelClass,
    EmailUnsubscribeCategory,
    maskEmailForPublicDisplay,
    signUnsubscribeToken,
    verifyUnsubscribeToken,
} from './email-deliverability.util';
import { EmailSuppressionService } from './email-suppression.service';
import { EmailLocale, normalizeEmailLocale, resolveFrontendUrl } from './templates';

const OPTOUT_REDIS_TTL_MS = 365 * 24 * 60 * 60 * 1000;

@Injectable()
export class EmailUnsubscribeService {
    private readonly logger = new Logger(EmailUnsubscribeService.name);

    constructor(
        private readonly configService: ConfigService,
        @Optional()
        @InjectRepository(UserEntity)
        private readonly userRepo?: Repository<UserEntity>,
        @Optional()
        private readonly redisSecurity?: RedisSecurityService,
        @Optional()
        private readonly suppressionService?: EmailSuppressionService,
    ) {}

    private getSecret(): string {
        return getEmailUnsubscribeSecret(this.configService);
    }

    private resolveApiBaseUrl(): string {
        const raw =
            this.configService.get<string>('BASE_URL') ||
            process.env.BASE_URL ||
            this.configService.get<string>('FRONTEND_URL') ||
            process.env.FRONTEND_URL ||
            'https://torexjournal.com';
        return raw.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
    }

    createTokenForRecipient(params: {
        email: string;
        userId?: string | null;
        category: EmailUnsubscribeCategory;
        locale?: EmailLocale;
    }): string {
        return signUnsubscribeToken(params, this.getSecret());
    }

    buildUrlsForRecipient(params: {
        email: string;
        userId?: string | null;
        category: EmailUnsubscribeCategory;
        locale?: EmailLocale;
    }): {
        token: string;
        oneClickApiUrl: string;
        browserManageUrl: string;
    } {
        const locale = normalizeEmailLocale(params.locale);
        const token = this.createTokenForRecipient({ ...params, locale });
        const encoded = encodeURIComponent(token);
        const apiBase = this.resolveApiBaseUrl();
        const frontendBase = resolveFrontendUrl(
            this.configService.get<string>('FRONTEND_URL'),
        );
        const localePrefix = locale === 'en' ? '/en' : '';

        return {
            token,
            oneClickApiUrl: `${apiBase}/api/email/unsubscribe?token=${encoded}`,
            browserManageUrl: `${frontendBase}${localePrefix}/unsubscribe?token=${encoded}`,
        };
    }

    verifyToken(token: string) {
        return verifyUnsubscribeToken(token, this.getSecret());
    }

    private async findRecipientUser(email: string, userId?: string | null): Promise<UserEntity | null> {
        if (!this.userRepo) return null;
        if (userId) {
            const byId = await this.userRepo.findOne({ where: { id: userId } });
            if (byId) return byId;
        }
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return null;
        return this.userRepo
            .createQueryBuilder('u')
            .where('LOWER(u.email) = :email', { email: cleanEmail })
            .getOne();
    }

    private normalizePreferencesSnapshot(prefs: Record<string, any> | null | undefined) {
        const safe = prefs && typeof prefs === 'object' ? prefs : {};
        return {
            marketingEmails: safe.marketingEmails !== false,
            digestEmails: safe.digestEmails !== false && safe.weeklySummaryEmails !== false,
            allNonEssentialEmails: safe.allNonEssentialEmails !== false,
        };
    }

    private async syncRedisOptOutKeys(
        email: string,
        prefs: {
            marketingEmails: boolean;
            digestEmails: boolean;
            allNonEssentialEmails: boolean;
        },
    ): Promise<void> {
        if (!this.redisSecurity) return;
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return;

        const applyKey = async (category: EmailUnsubscribeCategory, optedOut: boolean) => {
            const key = `email:optout:${category}:${cleanEmail}`;
            if (optedOut) {
                await this.redisSecurity!.setValue(key, '1', OPTOUT_REDIS_TTL_MS);
            } else {
                await this.redisSecurity!.deleteKey(key);
            }
        };

        await applyKey('marketing', !prefs.marketingEmails);
        await applyKey('digests', !prefs.digestEmails);
        await applyKey('all', !prefs.allNonEssentialEmails);
    }

    async processOneClickUnsubscribe(
        token: string,
        overrideCategory?: EmailUnsubscribeCategory,
    ) {
        const verified = this.verifyToken(token);
        if (!verified) {
            throw new BadRequestException('Invalid or expired unsubscribe token.');
        }

        const category: EmailUnsubscribeCategory =
            overrideCategory || verified.category || 'marketing';
        const user = await this.findRecipientUser(verified.email, verified.userId);
        const nextPrefs: Record<string, boolean> = {
            ...((user?.notificationPreferences as Record<string, boolean> | undefined) || {}),
        };

        if (category === 'all') {
            nextPrefs.allNonEssentialEmails = false;
            nextPrefs.marketingEmails = false;
            nextPrefs.digestEmails = false;
            nextPrefs.weeklySummaryEmails = false;
        } else if (category === 'digests') {
            nextPrefs.digestEmails = false;
            nextPrefs.weeklySummaryEmails = false;
        } else {
            nextPrefs.marketingEmails = false;
        }

        if (user && this.userRepo) {
            user.notificationPreferences = nextPrefs;
            await this.userRepo.save(user);
        }

        const snapshot = this.normalizePreferencesSnapshot(nextPrefs);
        await this.syncRedisOptOutKeys(verified.email, snapshot);
        if (this.suppressionService) {
            const reason =
                category === 'all'
                    ? 'OPT_OUT_ALL'
                    : category === 'digests'
                      ? 'OPT_OUT_DIGEST'
                      : 'OPT_OUT_MARKETING';
            const scope =
                category === 'all' ? 'ALL' : category === 'digests' ? 'DIGEST' : 'MARKETING';
            await this.suppressionService
                .recordSuppression({
                    email: verified.email,
                    reason,
                    scope,
                    source: 'ONE_CLICK_UNSUBSCRIBE',
                })
                .catch(() => {});
        }

        return {
            ok: true,
            unsubscribed: true,
            category,
            emailMasked: maskEmailForPublicDisplay(verified.email),
            locale: verified.locale,
            preferences: snapshot,
        };
    }

    async getPreferenceStatus(token: string) {
        const verified = this.verifyToken(token);
        if (!verified) {
            throw new BadRequestException('Invalid or expired unsubscribe token.');
        }

        const user = await this.findRecipientUser(verified.email, verified.userId);
        const basePrefs: Record<string, any> = {
            ...((user?.notificationPreferences as Record<string, any> | undefined) || {}),
        };

        if (this.redisSecurity) {
            const cleanEmail = verified.email;
            const [mktOut, digOut, allOut] = await Promise.all([
                this.redisSecurity.getValue(`email:optout:marketing:${cleanEmail}`),
                this.redisSecurity.getValue(`email:optout:digests:${cleanEmail}`),
                this.redisSecurity.getValue(`email:optout:all:${cleanEmail}`),
            ]);
            if (mktOut === '1') basePrefs.marketingEmails = false;
            if (digOut === '1') {
                basePrefs.digestEmails = false;
                basePrefs.weeklySummaryEmails = false;
            }
            if (allOut === '1') basePrefs.allNonEssentialEmails = false;
        }

        return {
            valid: true,
            emailMasked: maskEmailForPublicDisplay(verified.email),
            category: verified.category,
            locale: verified.locale,
            preferences: this.normalizePreferencesSnapshot(basePrefs),
        };
    }

    async updatePreferencesByToken(
        token: string,
        patch: {
            marketingEmails?: boolean;
            digestEmails?: boolean;
            allNonEssentialEmails?: boolean;
        },
    ) {
        const verified = this.verifyToken(token);
        if (!verified) {
            throw new BadRequestException('Invalid or expired unsubscribe token.');
        }

        const user = await this.findRecipientUser(verified.email, verified.userId);
        const nextPrefs: Record<string, boolean> = {
            ...((user?.notificationPreferences as Record<string, boolean> | undefined) || {}),
        };

        if (typeof patch.allNonEssentialEmails === 'boolean') {
            nextPrefs.allNonEssentialEmails = patch.allNonEssentialEmails;
            if (patch.allNonEssentialEmails === false) {
                nextPrefs.marketingEmails = false;
                nextPrefs.digestEmails = false;
                nextPrefs.weeklySummaryEmails = false;
            }
        }
        if (typeof patch.marketingEmails === 'boolean') {
            nextPrefs.marketingEmails = patch.marketingEmails;
            if (patch.marketingEmails) {
                nextPrefs.allNonEssentialEmails = true;
            }
        }
        if (typeof patch.digestEmails === 'boolean') {
            nextPrefs.digestEmails = patch.digestEmails;
            nextPrefs.weeklySummaryEmails = patch.digestEmails;
            if (patch.digestEmails) {
                nextPrefs.allNonEssentialEmails = true;
            }
        }

        if (user && this.userRepo) {
            user.notificationPreferences = nextPrefs;
            await this.userRepo.save(user);
        }

        const snapshot = this.normalizePreferencesSnapshot(nextPrefs);
        await this.syncRedisOptOutKeys(verified.email, snapshot);
        if (this.suppressionService) {
            if (!snapshot.allNonEssentialEmails) {
                await this.suppressionService
                    .recordSuppression({
                        email: verified.email,
                        reason: 'OPT_OUT_ALL',
                        scope: 'ALL',
                        source: 'PREFERENCES_PAGE',
                    })
                    .catch(() => {});
            } else if (!snapshot.marketingEmails) {
                await this.suppressionService
                    .recordSuppression({
                        email: verified.email,
                        reason: 'OPT_OUT_MARKETING',
                        scope: 'MARKETING',
                        source: 'PREFERENCES_PAGE',
                    })
                    .catch(() => {});
            } else if (!snapshot.digestEmails) {
                await this.suppressionService
                    .recordSuppression({
                        email: verified.email,
                        reason: 'OPT_OUT_DIGEST',
                        scope: 'DIGEST',
                        source: 'PREFERENCES_PAGE',
                    })
                    .catch(() => {});
            } else {
                await this.suppressionService.deactivateByEmail(verified.email).catch(() => {});
            }
        }

        return {
            ok: true,
            valid: true,
            emailMasked: maskEmailForPublicDisplay(verified.email),
            category: verified.category,
            locale: verified.locale,
            preferences: snapshot,
        };
    }

    async isEmailOptedOutInRedis(email: string, channel: EmailChannelClass): Promise<boolean> {
        if (channel === 'transactional' || !this.redisSecurity) return false;
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return false;

        const categoryKey = channel === 'digest' ? 'digests' : 'marketing';
        const [allVal, catVal] = await Promise.all([
            this.redisSecurity.getValue(`email:optout:all:${cleanEmail}`),
            this.redisSecurity.getValue(`email:optout:${categoryKey}:${cleanEmail}`),
        ]);
        return allVal === '1' || catVal === '1';
    }

    async markHardBounce(email: string, userId?: string | null): Promise<void> {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return;

        if (this.redisSecurity) {
            await this.redisSecurity
                .setValue(`email:hardbounce:${cleanEmail}`, '1', OPTOUT_REDIS_TTL_MS)
                .catch(() => {});
        }

        if (this.suppressionService) {
            await this.suppressionService
                .recordSuppression({
                    email: cleanEmail,
                    reason: 'HARD_BOUNCE',
                    scope: 'ALL',
                    source: 'SMTP_550',
                    smtpCode: 550,
                })
                .catch(() => {});
        }

        const user = await this.findRecipientUser(cleanEmail, userId).catch(() => null);
        if (user && this.userRepo) {
            const prefs: Record<string, boolean> = {
                ...((user.notificationPreferences as Record<string, boolean> | undefined) || {}),
                emailHardBounced: true,
                marketingEmails: false,
                digestEmails: false,
                allNonEssentialEmails: false,
            };
            user.notificationPreferences = prefs;
            await this.userRepo.save(user).catch(() => {});
        }

        this.logger.warn(`Marked permanent hard bounce suppression for ${maskEmailForPublicDisplay(cleanEmail)}`);
    }

    async isHardBounced(email: string): Promise<boolean> {
        if (!this.redisSecurity) return false;
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return false;
        const val = await this.redisSecurity.getValue(`email:hardbounce:${cleanEmail}`);
        return val === '1';
    }
}
