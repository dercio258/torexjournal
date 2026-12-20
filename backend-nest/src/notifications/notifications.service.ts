import { Injectable, NotFoundException, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationEntity, NotificationType } from './notification.entity';
import { AccountEntity } from '../account/account.entity';
import { UserEntity } from '../users/user.entity';
import { EmailProducerService } from '../email/email-producer.service';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { RedisSecurityService } from '../common/security/redis-security.service';

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

    constructor(
        @InjectRepository(NotificationEntity)
        private notificationRepo: Repository<NotificationEntity>,
        @InjectRepository(AccountEntity)
        private accountRepo: Repository<AccountEntity>,
        @InjectRepository(UserEntity)
        private userRepo: Repository<UserEntity>,
        private emailProducer: EmailProducerService,
        private readonly eventEmitter: EventEmitter2,
        @Optional()
        private readonly redisSecurity?: RedisSecurityService,
    ) {}

    async findAll(
        userId: string,
        options?: { page?: number; limit?: number; paginated?: boolean },
    ) {
        const account = await this.getAccount(userId);
        const page = Math.max(1, Number(options?.page) || 1);
        const limit = Math.min(200, Math.max(1, Number(options?.limit) || 50));

        if (options?.paginated) {
            const [items, total] = await this.notificationRepo.findAndCount({
                where: { accountId: account.id },
                order: { createdAt: 'DESC' },
                skip: (page - 1) * limit,
                take: limit,
            });
            return {
                items,
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            };
        }

        return this.notificationRepo.find({
            where: { accountId: account.id },
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });
    }

    async markAllAsRead(userId: string) {
        const account = await this.getAccount(userId);
        const res = await this.notificationRepo
            .createQueryBuilder()
            .update(NotificationEntity)
            .set({ isRead: true })
            .where('account_id = :accountId AND "isRead" = false', { accountId: account.id })
            .execute();
        return { success: true, updated: res.affected || 0 };
    }

    async create(
        userId: string,
        data: {
            title: string;
            message: string;
            type?: NotificationType;
            actionUrl?: string;
            actionLabel?: string;
            metadata?: Record<string, any> | null;
        },
        options: { skipEmail?: boolean; skipExternal?: boolean } = {},
    ) {
        const account = await this.accountRepo.findOne({ where: { userId } });

        let saved: NotificationEntity | null = null;
        if (account) {
            const notification = this.notificationRepo.create({
                accountId: account.id,
                title: data.title,
                message: data.message,
                type: data.type || NotificationType.SYSTEM,
                metadata: data.metadata ?? null,
            });
            saved = await this.notificationRepo.save(notification);
        }

        if (!options.skipExternal) {
            const user = await this.userRepo.findOne({ where: { id: userId } });

            if (user) {
                const prefs = user.notificationPreferences || {};
                const notifType = saved?.type || data.type || NotificationType.SYSTEM;
                const isAlertEnabled =
                    prefs[notifType] !== false &&
                    (account ? account.notificationsEnabled !== false : true);

                if (isAlertEnabled) {
                    // Redis Queue Email Dispatch (100% non-blocking)
                    if (user.email && !options.skipEmail) {
                        const isSocialNotification =
                            data.metadata?.source === 'network' ||
                            data.metadata?.source === 'community' ||
                            String(data.actionUrl || '').startsWith('/network');
                        await this.emailProducer.enqueue(
                            user.email,
                            'SYSTEM_ALERT',
                            {
                                userName: user.name || undefined,
                                title: data.title,
                                message: data.message,
                                type: notifType,
                                actionUrl: data.actionUrl,
                                actionLabel: data.actionLabel,
                            },
                            {
                                jobId: `notif-alert:${saved?.id || `${userId}:${Date.now()}`}`,
                                ...(isSocialNotification
                                    ? { senderRole: 'notifications_noreply' as const }
                                    : {}),
                            },
                        );
                    }
                }
            }
        }

        if (saved) {
            // Emit local event to propagate to WebSockets (PWA notifications)
            this.eventEmitter.emit('notification.created', { userId, notification: saved });
        }

        return saved;
    }

    async markAsRead(id: string, userId: string) {
        const account = await this.getAccount(userId);
        const notification = await this.notificationRepo.findOne({
            where: { id, accountId: account.id },
        });

        if (!notification) throw new NotFoundException('Notification not found');

        notification.isRead = true;
        return this.notificationRepo.save(notification);
    }

    async remove(id: string, userId: string) {
        const account = await this.getAccount(userId);
        const notification = await this.notificationRepo.findOne({
            where: { id, accountId: account.id },
        });

        if (!notification) throw new NotFoundException('Notification not found');

        return this.notificationRepo.remove(notification);
    }

    async updateSettings(
        userId: string,
        settings: {
            notificationsEnabled?: boolean;
            notificationPreferences?: any;
        },
    ) {
        const account = await this.getAccount(userId);
        const user = await this.userRepo.findOne({ where: { id: userId } });

        if (settings.notificationsEnabled !== undefined) {
            account.notificationsEnabled = settings.notificationsEnabled;
        }

        await this.accountRepo.save(account);

        if (user) {
            if (settings.notificationPreferences) {
                user.notificationPreferences = {
                    ...user.notificationPreferences,
                    ...settings.notificationPreferences,
                };
            }
            await this.userRepo.save(user);
        }

        return {
            success: true,
            notificationsEnabled: account.notificationsEnabled,
            notificationPreferences: user?.notificationPreferences || {},
        };
    }

    @OnEvent('network.lesson.published', { async: true })
    async handleLessonPublished(event: {
        lessonId: string;
        title: string;
        description?: string;
        category?: string;
        durationLabel?: string | null;
        thumbnailUrl?: string | null;
    }) {
        if (!event?.lessonId || !event?.title) return;

        if (this.redisSecurity) {
            const firstRun = await this.redisSecurity
                .setIfAbsent(`notif:lesson_pub:${event.lessonId}`, '1', 30 * 24 * 3600_000)
                .catch(() => true);
            if (!firstRun) return;
        }

        const [users, accounts] = await Promise.all([
            this.userRepo.find({
                where: { isBlocked: false },
                select: ['id', 'preferredLocale', 'notificationPreferences'],
            }),
            this.accountRepo.find({
                select: ['id', 'userId', 'isPrimary', 'notificationsEnabled'],
            }),
        ]);

        const primaryAccountByUser = new Map<string, AccountEntity>();
        for (const acc of accounts) {
            if (!acc.userId) continue;
            const prev = primaryAccountByUser.get(acc.userId);
            if (!prev || (!prev.isPrimary && acc.isPrimary)) {
                primaryAccountByUser.set(acc.userId, acc);
            }
        }

        const cleanTitle = String(event.title || '').trim().slice(0, 120);
        const category = String(event.category || 'Formação Principal').trim();
        const duration = event.durationLabel ? String(event.durationLabel).trim() : '';

        const toInsert: { userId: string; entity: NotificationEntity }[] = [];
        for (const user of users) {
            const account = primaryAccountByUser.get(user.id);
            if (!account || account.notificationsEnabled === false) continue;

            const prefs = (user.notificationPreferences || {}) as Record<string, any>;
            if (prefs[NotificationType.SYSTEM] === false) continue;

            const isEn = user.preferredLocale === 'en';
            const title = (isEn
                ? `New video published: ${cleanTitle}`
                : `Novo vídeo publicado: ${cleanTitle}`
            ).slice(0, 120);
            const message = isEn
                ? `The lesson "${cleanTitle}" (${category}${duration ? ` · ${duration}` : ''}) is now live in Torex Academy. Tap to watch.`
                : `A aula "${cleanTitle}" (${category}${duration ? ` · ${duration}` : ''}) já está disponível na Academia Torex. Toque para assistir.`;

            const entity = this.notificationRepo.create({
                accountId: account.id,
                title,
                message,
                type: NotificationType.SYSTEM,
                metadata: {
                    kind: 'video_lesson_published',
                    lessonId: event.lessonId,
                    category,
                    durationLabel: event.durationLabel || null,
                    thumbnailUrl: event.thumbnailUrl || null,
                    actionUrl: `/network/watch/${event.lessonId}`,
                    actionLabel: isEn ? 'Watch Video' : 'Assistir Vídeo',
                },
            });
            toInsert.push({ userId: user.id, entity });
        }

        const BATCH_SIZE = 200;
        let savedTotal = 0;
        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            const slice = toInsert.slice(i, i + BATCH_SIZE);
            const savedRows = await this.notificationRepo.save(slice.map((s) => s.entity));
            savedTotal += savedRows.length;
            for (let j = 0; j < savedRows.length; j++) {
                this.eventEmitter.emit('notification.created', {
                    userId: slice[j].userId,
                    notification: savedRows[j],
                });
            }
        }

        this.logger.log(
            `Notified ${savedTotal} users in-app for published video lesson ${event.lessonId} ("${cleanTitle}")`,
        );
    }

    private async getAccount(userId: string) {
        const account = await this.accountRepo.findOne({ where: { userId } });
        if (!account) throw new NotFoundException('Account not found');
        return account;
    }
}
