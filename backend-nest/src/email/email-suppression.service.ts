import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RedisSecurityService } from '../common/security/redis-security.service';
import {
    EmailSuppressionEntity,
    EmailSuppressionReason,
    EmailSuppressionScope,
} from '../mail-center/entities/email-suppression.entity';
import { EmailChannelClass, maskEmailForPublicDisplay } from './email-deliverability.util';

const SUPPRESSION_REDIS_TTL_MS = 365 * 24 * 60 * 60 * 1000;

@Injectable()
export class EmailSuppressionService {
    private readonly logger = new Logger(EmailSuppressionService.name);

    constructor(
        @Optional()
        @InjectRepository(EmailSuppressionEntity)
        private readonly suppressionRepo?: Repository<EmailSuppressionEntity>,
        @Optional()
        private readonly redisSecurity?: RedisSecurityService,
    ) {}

    private async syncRedisKeys(
        email: string,
        reason: EmailSuppressionReason,
        scope: EmailSuppressionScope,
        isActive: boolean,
    ): Promise<void> {
        if (!this.redisSecurity) return;
        const clean = email.trim().toLowerCase();
        if (!clean) return;

        const setOrDel = async (key: string, active: boolean) => {
            if (active) {
                await this.redisSecurity!.setValue(key, '1', SUPPRESSION_REDIS_TTL_MS).catch(() => {});
            } else {
                await this.redisSecurity!.deleteKey(key).catch(() => {});
            }
        };

        if (reason === 'HARD_BOUNCE') {
            await setOrDel(`email:hardbounce:${clean}`, isActive);
            await setOrDel(`email:optout:all:${clean}`, isActive);
        } else if (scope === 'ALL' || reason === 'OPT_OUT_ALL' || reason === 'COMPLAINT' || reason === 'MANUAL_BLOCK') {
            await setOrDel(`email:optout:all:${clean}`, isActive);
            await setOrDel(`email:optout:marketing:${clean}`, isActive);
            await setOrDel(`email:optout:digests:${clean}`, isActive);
        } else if (scope === 'MARKETING' || reason === 'OPT_OUT_MARKETING') {
            await setOrDel(`email:optout:marketing:${clean}`, isActive);
        } else if (scope === 'DIGEST' || reason === 'OPT_OUT_DIGEST') {
            await setOrDel(`email:optout:digests:${clean}`, isActive);
        }
    }

    async recordSuppression(input: {
        email: string;
        reason: EmailSuppressionReason;
        scope?: EmailSuppressionScope;
        source?: string;
        smtpCode?: number | null;
        diagnosticMessage?: string | null;
        createdBy?: string | null;
    }): Promise<EmailSuppressionEntity | null> {
        const clean = String(input.email || '').trim().toLowerCase();
        if (!clean || !clean.includes('@')) return null;

        const scope: EmailSuppressionScope =
            input.scope ||
            (input.reason === 'HARD_BOUNCE' ||
            input.reason === 'OPT_OUT_ALL' ||
            input.reason === 'COMPLAINT' ||
            input.reason === 'MANUAL_BLOCK'
                ? 'ALL'
                : input.reason === 'OPT_OUT_DIGEST'
                  ? 'DIGEST'
                  : 'MARKETING');

        await this.syncRedisKeys(clean, input.reason, scope, true);

        if (!this.suppressionRepo) return null;

        const existing = await this.suppressionRepo.findOne({ where: { email: clean } });
        if (existing) {
            // Do not downgrade HARD_BOUNCE to a softer reason automatically
            if (existing.reason === 'HARD_BOUNCE' && existing.isActive && input.reason !== 'HARD_BOUNCE') {
                return existing;
            }
            existing.reason = input.reason;
            existing.scope = scope;
            existing.source = input.source || existing.source || 'SYSTEM';
            if (input.smtpCode !== undefined) existing.smtpCode = input.smtpCode;
            if (input.diagnosticMessage !== undefined) {
                existing.diagnosticMessage = input.diagnosticMessage
                    ? String(input.diagnosticMessage).slice(0, 1000)
                    : null;
            }
            existing.isActive = true;
            if (input.createdBy) existing.createdBy = input.createdBy;
            return this.suppressionRepo.save(existing);
        }

        const entity = this.suppressionRepo.create({
            email: clean,
            reason: input.reason,
            scope,
            source: input.source || 'SYSTEM',
            smtpCode: input.smtpCode ?? null,
            diagnosticMessage: input.diagnosticMessage
                ? String(input.diagnosticMessage).slice(0, 1000)
                : null,
            isActive: true,
            createdBy: input.createdBy || null,
        });

        this.logger.warn(
            `Recorded email suppression (${input.reason}/${scope}) for ${maskEmailForPublicDisplay(clean)} via ${entity.source}`,
        );
        return this.suppressionRepo.save(entity);
    }

    async isSuppressed(
        email: string,
        channel: EmailChannelClass,
        options?: { allowAuthHardBounceAttempt?: boolean },
    ): Promise<{ suppressed: boolean; reason?: string; scope?: string }> {
        const clean = String(email || '').trim().toLowerCase();
        if (!clean || !clean.includes('@')) return { suppressed: false };

        if (this.redisSecurity) {
            const hardBounce = await this.redisSecurity
                .getValue(`email:hardbounce:${clean}`)
                .catch(() => null);
            if (hardBounce === '1') {
                if (channel === 'transactional' && options?.allowAuthHardBounceAttempt) {
                    return { suppressed: false };
                }
                return { suppressed: true, reason: 'HARD_BOUNCE', scope: 'ALL' };
            }
            if (channel !== 'transactional') {
                const catKey = channel === 'digest' ? 'digests' : 'marketing';
                const [allOut, catOut] = await Promise.all([
                    this.redisSecurity.getValue(`email:optout:all:${clean}`).catch(() => null),
                    this.redisSecurity.getValue(`email:optout:${catKey}:${clean}`).catch(() => null),
                ]);
                if (allOut === '1') {
                    return { suppressed: true, reason: 'OPT_OUT_ALL', scope: 'ALL' };
                }
                if (catOut === '1') {
                    return {
                        suppressed: true,
                        reason: channel === 'digest' ? 'OPT_OUT_DIGEST' : 'OPT_OUT_MARKETING',
                        scope: channel === 'digest' ? 'DIGEST' : 'MARKETING',
                    };
                }
            }
        }

        if (!this.suppressionRepo) return { suppressed: false };

        const row = await this.suppressionRepo
            .findOne({ where: { email: clean, isActive: true } })
            .catch(() => null);
        if (!row) return { suppressed: false };

        if (row.reason === 'HARD_BOUNCE') {
            if (channel === 'transactional' && options?.allowAuthHardBounceAttempt) {
                return { suppressed: false };
            }
            return { suppressed: true, reason: row.reason, scope: row.scope };
        }

        if (channel === 'transactional') {
            return { suppressed: false };
        }

        if (row.scope === 'ALL') {
            return { suppressed: true, reason: row.reason, scope: row.scope };
        }
        if (channel === 'marketing' && row.scope === 'MARKETING') {
            return { suppressed: true, reason: row.reason, scope: row.scope };
        }
        if (channel === 'digest' && row.scope === 'DIGEST') {
            return { suppressed: true, reason: row.reason, scope: row.scope };
        }

        return { suppressed: false };
    }

    async deactivateById(id: string): Promise<{ ok: boolean; email?: string }> {
        if (!this.suppressionRepo) return { ok: false };
        const row = await this.suppressionRepo.findOne({ where: { id } });
        if (!row) return { ok: false };
        row.isActive = false;
        await this.suppressionRepo.save(row);
        await this.syncRedisKeys(row.email, row.reason, row.scope, false);
        return { ok: true, email: row.email };
    }

    async deactivateByEmail(email: string): Promise<void> {
        const clean = String(email || '').trim().toLowerCase();
        if (!clean) return;
        if (this.suppressionRepo) {
            const row = await this.suppressionRepo.findOne({ where: { email: clean } });
            if (row && row.isActive && row.reason !== 'HARD_BOUNCE') {
                row.isActive = false;
                await this.suppressionRepo.save(row);
                await this.syncRedisKeys(clean, row.reason, row.scope, false);
            }
        }
    }

    async list(params: {
        search?: string;
        reason?: string;
        activeOnly?: boolean;
        page?: number;
        limit?: number;
    }) {
        if (!this.suppressionRepo) {
            return { items: [], total: 0, page: 1, limit: 25 };
        }
        const page = Math.max(1, Number(params.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
        const qb = this.suppressionRepo.createQueryBuilder('s');

        if (params.activeOnly !== false) {
            qb.andWhere('s.is_active = true');
        }
        if (params.reason && params.reason !== 'ALL') {
            qb.andWhere('s.reason = :reason', { reason: params.reason });
        }
        if (params.search && params.search.trim()) {
            qb.andWhere(
                '(LOWER(s.email) LIKE :q OR LOWER(COALESCE(s.diagnostic_message, \'\')) LIKE :q)',
                { q: `%${params.search.trim().toLowerCase()}%` },
            );
        }

        qb.orderBy('s.updated_at', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [items, total] = await qb.getManyAndCount();
        return { items, total, page, limit };
    }

    async countActive(): Promise<number> {
        if (!this.suppressionRepo) return 0;
        return this.suppressionRepo.count({ where: { isActive: true } }).catch(() => 0);
    }
}
