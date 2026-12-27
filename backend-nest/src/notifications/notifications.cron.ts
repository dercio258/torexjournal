import { Injectable, Logger, Inject, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, In, MoreThanOrEqual } from 'typeorm';
import { TradeEntity } from '../mt5/trade.entity';
import { NotificationsService } from './notifications.service';
import { TechnicalJournal } from '../dashboard/technical-journal.entity';
import { AccountEntity } from '../account/account.entity';
import { AlertsService } from '../alerts/alerts.service';
import { AlertType, AlertSeverity } from '../alerts/alert.entity';
import { UserEntity } from '../users/user.entity';
import { Subscription, SubscriptionStatus } from '../payment/subscription.entity';
import { BroadcastingService } from './broadcast.service';
import { BroadcastNotificationEntity, BroadcastStatus } from './broadcast-notification.entity';
import { EmailProducerService } from '../email/email-producer.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { PushSubscriptionEntity } from './push/push-subscription.entity';
import { PushProducerService } from './push/push-producer.service';
import { LifecycleAutomationService } from './lifecycle-automation.service';
import { isAutomatedChannelInCooldown } from './channel-cadence.util';
import {
    EconomicEvent,
    EconomicEventImpact,
    EconomicEventStatus,
} from '../economic-calendar/entities/economic-event.entity';

@Injectable()
export class NotificationsCronService {
    private readonly logger = new Logger(NotificationsCronService.name);

    constructor(
        @InjectRepository(TradeEntity)
        private tradeRepo: Repository<TradeEntity>,
        @InjectRepository(TechnicalJournal)
        private journalRepo: Repository<TechnicalJournal>,
        @InjectRepository(AccountEntity)
        private accountRepo: Repository<AccountEntity>,
        @InjectRepository(UserEntity)
        private userRepo: Repository<UserEntity>,
        @InjectRepository(Subscription)
        private subscriptionRepo: Repository<Subscription>,
        @InjectRepository(BroadcastNotificationEntity)
        private broadcastRepo: Repository<BroadcastNotificationEntity>,
        @InjectRepository(PushSubscriptionEntity)
        private pushSubRepo: Repository<PushSubscriptionEntity>,
        private alertsService: AlertsService,
        private notificationsService: NotificationsService,
        private broadcastingService: BroadcastingService,
        private emailProducer: EmailProducerService,
        private redisSecurity: RedisSecurityService,
        @Inject(CACHE_MANAGER) private cacheManager: Cache,
        @Optional() private pushProducer?: PushProducerService,
        @Optional() private lifecycleAutomation?: LifecycleAutomationService,
        @Optional()
        @InjectRepository(EconomicEvent)
        private economicEventRepo?: Repository<EconomicEvent>,
    ) {}

    // Runs weekdays (Mon-Fri) at 08:30 UTC (staggered from retention & macro news)
    @Cron('30 8 * * 1-5')
    async checkPendingJournals() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:pending_journals', 10 * 60 * 1000, async () => {
            this.logger.log('Starting daily check for pending journals...');

            const startOfYesterday = new Date();
            startOfYesterday.setUTCDate(startOfYesterday.getUTCDate() - 1);
            startOfYesterday.setUTCHours(0, 0, 0, 0);

            const endOfYesterday = new Date(startOfYesterday);
            endOfYesterday.setUTCHours(23, 59, 59, 999);

            try {
                const tradesYesterday = await this.tradeRepo.find({
                    where: {
                        closeTime: Between(startOfYesterday, endOfYesterday),
                    },
                });

                if (tradesYesterday.length === 0) return;

                const accountIds = [...new Set(tradesYesterday.map((t) => t.accountId))];
                // Format dateStr using UTC calendar date aligned to JournalService
                const dateStr = `${startOfYesterday.getUTCFullYear()}-${String(startOfYesterday.getUTCMonth() + 1).padStart(2, '0')}-${String(startOfYesterday.getUTCDate()).padStart(2, '0')}`;

                for (const accountId of accountIds) {
                    const journal = await this.journalRepo.findOne({
                        where: { accountId, date: dateStr },
                    });

                    if (!journal) {
                        const account = await this.accountRepo.findOne({ where: { id: accountId } });
                        if (account && account.userId) {
                            const tradesCount = tradesYesterday.filter(
                                (t) => t.accountId === accountId,
                            ).length;
                            await this.alertsService.create(account.userId, {
                                type: AlertType.JOURNAL,
                                severity: AlertSeverity.WARNING,
                                title: 'Diário Técnico Pendente',
                                description:
                                    'Você encerrou operações ontem sem preencher o diário técnico. Mantenha seus registros atualizados para preservar a precisão das métricas.',
                                metadata: {
                                    date: dateStr,
                                    tradesCount,
                                },
                            });

                            if (this.lifecycleAutomation) {
                                const user = await this.userRepo.findOne({
                                    where: { id: account.userId },
                                });
                                if (user) {
                                    await this.lifecycleAutomation
                                        .dispatchTriggerForUser('BEHAVIOR_JOURNAL_GAP', user, {
                                            tradesCount,
                                            accountName:
                                                account.name || account.mt5Id || 'Principal',
                                            date: dateStr,
                                        })
                                        .catch(() => {});
                                }
                            }
                        }
                    }
                }

                this.logger.log('Journal check complete.');
            } catch (error) {
                this.logger.error('Failed to run checkPendingJournals cron', error);
            }
        });
    }

    // Runs every Sunday at 09:00 PM
    @Cron('0 21 * * 0')
    async checkBehavioralPatterns() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:behavioral_patterns', 15 * 60 * 1000, async () => {
            this.logger.log('Starting weekly behavioral pattern analysis...');

            const lastWeek = new Date();
            lastWeek.setDate(lastWeek.getDate() - 7);

            try {
                const lastWeekTrades = await this.tradeRepo.find({
                    where: {
                        closeTime: Between(lastWeek, new Date()),
                    },
                });

                const accountStats = new Map<
                    string,
                    { total: number; lateTotal: number; lateLosses: number }
                >();

                lastWeekTrades.forEach((trade) => {
                    const accId = trade.accountId;
                    if (!accountStats.has(accId)) {
                        accountStats.set(accId, { total: 0, lateTotal: 0, lateLosses: 0 });
                    }
                    const stats = accountStats.get(accId)!;
                    stats.total++;

                    if (trade.closeTime && trade.closeTime.getHours() >= 16) {
                        stats.lateTotal++;
                        if (Number(trade.profit) <= 0) {
                            stats.lateLosses++;
                        }
                    }
                });

                for (const [accId, stats] of accountStats.entries()) {
                    const account = await this.accountRepo.findOne({ where: { id: accId } });
                    if (!account || !account.userId) continue;

                    if (stats.lateTotal >= 3 && stats.lateLosses / stats.lateTotal > 0.7) {
                        await this.alertsService.create(account.userId, {
                            type: AlertType.PSYCHOLOGY,
                            severity: AlertSeverity.WARNING,
                            title: 'Padrão Comportamental Detectado',
                            description:
                                'Sua taxa de perda supera 70% em operações encerradas após as 16:00. Avalie restringir sua janela operacional.',
                            metadata: {
                                lateTrades: stats.lateTotal,
                                lossRate: `${((stats.lateLosses / stats.lateTotal) * 100).toFixed(0)}%`,
                            },
                        });
                    }

                    const setups = [
                        ...new Set(
                            lastWeekTrades.filter((t) => t.accountId === accId).map((t) => t.setup),
                        ),
                    ].filter(Boolean);
                    for (const setupName of setups) {
                        const setupTrades = lastWeekTrades.filter(
                            (t) => t.accountId === accId && t.setup === setupName,
                        );
                        const losses = setupTrades.filter((t) => Number(t.profit) < 0).length;
                        if (setupTrades.length >= 4 && losses / setupTrades.length >= 0.75) {
                            await this.alertsService.create(account.userId, {
                                type: AlertType.PERFORMANCE,
                                severity: AlertSeverity.INFO,
                                title: `Revisão de Setup: ${setupName}`,
                                description: `O setup "${setupName}" registrou taxa de perda superior a 75% nos últimos 7 dias.`,
                                metadata: {
                                    setup: setupName,
                                    trades: setupTrades.length,
                                    lossRate: '75%+',
                                },
                            });
                        }
                    }
                }
            } catch (error) {
                this.logger.error('Failed to run checkBehavioralPatterns cron', error);
            }
        });
    }

    // Runs Mon, Wed, Fri at 10:00 UTC (staggered from Push engagement & Trading Coach days)
    @Cron('0 10 * * 1,3,5')
    async checkMarketingForInactiveUsers() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:marketing_inactive_users', 10 * 60 * 1000, async () => {
            this.logger.log('Starting daily check for inactive user onboarding & 7-day retention...');

            try {
                if (this.lifecycleAutomation) {
                    const summary = await this.lifecycleAutomation.runDailyRetentionAndSyncSweep();
                    this.logger.log(
                        `Daily CRM retention/sync sweep complete: evaluated=${summary.evaluatedUsers}, dispatched=${summary.totalDispatched}`,
                    );
                    return;
                }

                await this.sendMarketingAlertsForDaysAgo(
                    3,
                    'Complete sua configuração operacional',
                    'Vincule sua conta de negociação ou escolha um plano profissional para habilitar relatórios automáticos e auditoria de risco.',
                );

                await this.sendMarketingAlertsForDaysAgo(
                    7,
                    'Recursos avançados disponíveis no Torex Journal',
                    'Ative um plano para liberar sincronização contínua, backtesting gráfico e indicadores comportamentais.',
                );
            } catch (error) {
                this.logger.error('Failed to run checkMarketingForInactiveUsers cron', error);
            }
        });
    }

    private async sendMarketingAlertsForDaysAgo(
        daysAgo: number,
        title: string,
        description: string,
    ) {
        const targetDateStart = new Date();
        targetDateStart.setDate(targetDateStart.getDate() - daysAgo);
        targetDateStart.setHours(0, 0, 0, 0);

        const targetDateEnd = new Date(targetDateStart);
        targetDateEnd.setHours(23, 59, 59, 999);

        const usersToNotify = await this.userRepo.find({
            where: {
                createdAt: Between(targetDateStart, targetDateEnd),
            },
        });

        for (const user of usersToNotify) {
            const activeSub = await this.subscriptionRepo.findOne({
                where: {
                    userId: user.id,
                    status: SubscriptionStatus.ACTIVE,
                },
            });

            if (!activeSub) {
                await this.alertsService.create(user.id, {
                    type: AlertType.MARKETING,
                    severity: AlertSeverity.INFO,
                    title,
                    description,
                    metadata: { marketingCampaign: `inactive_${daysAgo}_days` },
                });
            }
        }
    }

    // Runs every minute to check for scheduled broadcasts
    @Cron(CronExpression.EVERY_MINUTE)
    async processScheduledBroadcasts() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:scheduled_broadcasts', 55 * 1000, async () => {
            const now = new Date();

            const pendingBroadcasts = await this.broadcastRepo.find({
                where: {
                    status: BroadcastStatus.SCHEDULED,
                    nextRunAt: LessThanOrEqual(now),
                },
            });

            for (const broadcast of pendingBroadcasts) {
                try {
                    await this.broadcastingService.executeBroadcast(broadcast.id);
                } catch (error) {
                    this.logger.error(`Failed to execute broadcast ${broadcast.id}`, error);
                }
            }
        });
    }

    // Runs every day at 09:00 AM
    @Cron(CronExpression.EVERY_DAY_AT_9AM)
    async checkSubscriptionExpirations() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:sub_expirations_5d', 10 * 60 * 1000, async () => {
            this.logger.log('Checking for subscriptions expiring in 5 days...');

            const fiveDaysFromNowStart = new Date();
            fiveDaysFromNowStart.setDate(fiveDaysFromNowStart.getDate() + 5);
            fiveDaysFromNowStart.setHours(0, 0, 0, 0);

            const fiveDaysFromNowEnd = new Date(fiveDaysFromNowStart);
            fiveDaysFromNowEnd.setHours(23, 59, 59, 999);

            try {
                const expiringSubs = await this.subscriptionRepo.find({
                    where: {
                        status: SubscriptionStatus.ACTIVE,
                        currentPeriodEnd: Between(fiveDaysFromNowStart, fiveDaysFromNowEnd),
                    },
                    relations: ['user', 'planConfig'],
                });

                for (const sub of expiringSubs) {
                    const dedup = await this.redisSecurity.setIfAbsent(
                        `sub_exp_warn_5d:${sub.id}`,
                        '1',
                        6 * 24 * 60 * 60 * 1000,
                    );
                    if (!dedup) continue;

                    if (sub.user) {
                        const planName = sub.planConfig?.tier || 'Profissional';
                        await this.alertsService.create(sub.userId, {
                            type: AlertType.SYSTEM,
                            severity: AlertSeverity.WARNING,
                            title: 'Assinatura próxima do vencimento (5 dias)',
                            description: `Sua assinatura do plano ${planName} encerra em 5 dias. Renove antecipadamente para manter o acesso contínuo.`,
                            metadata: { expiryDate: sub.currentPeriodEnd, subId: sub.id },
                        });

                        // Shared deterministic jobId prevents duplicates with SubscriptionProcessor
                        if (sub.user.email) {
                            await this.emailProducer.enqueue(
                                sub.user.email,
                                'SUBSCRIPTION_EXPIRING',
                                {
                                    userName: sub.user.name || undefined,
                                    plan: String(planName),
                                    daysRemaining: 5,
                                    expiryDate: new Date(sub.currentPeriodEnd).toISOString(),
                                },
                                { jobId: `sub-expiring-5d:${sub.id}` },
                            );
                        }
                    }
                }
                this.logger.log(`Expiration check complete. Processed ${expiringSubs.length} subscriptions.`);
            } catch (error) {
                this.logger.error('Failed to run checkSubscriptionExpirations cron', error);
            }
        });
    }

    // Runs every 5 minutes to check and expire subscriptions in database and Redis
    @Cron(CronExpression.EVERY_5_MINUTES)
    async checkExpiredSubscriptions() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock('cron:expired_subscriptions', 4 * 60 * 1000, async () => {
            const now = new Date();
            // 5-minute grace window so Bull's scheduled renewal-charge runs ahead of fallback expiration
            const cutoff = new Date(now.getTime() - 5 * 60 * 1000);
            try {
                const expiredActiveSubs = await this.subscriptionRepo.find({
                    where: {
                        status: SubscriptionStatus.ACTIVE,
                        currentPeriodEnd: LessThanOrEqual(cutoff),
                    },
                    relations: ['user', 'planConfig'],
                });

                if (expiredActiveSubs.length === 0) return;

                this.logger.log(
                    `Expiring ${expiredActiveSubs.length} subscriptions past period end...`,
                );

                for (const sub of expiredActiveSubs) {
                    sub.status = SubscriptionStatus.EXPIRED;
                    await this.subscriptionRepo.save(sub);

                    await this.cacheManager.del(`user_plan_tier:${sub.userId}`).catch(() => {});
                    await this.cacheManager
                        .del(`user_subscription_status:${sub.userId}`)
                        .catch(() => {});
                    await this.cacheManager.del('admin:financial_stats').catch(() => {});

                    if (sub.user) {
                        const planName = sub.planConfig?.tier || 'Profissional';
                        await this.alertsService.create(sub.userId, {
                            type: AlertType.SYSTEM,
                            severity: AlertSeverity.WARNING,
                            title: 'Assinatura Expirada',
                            description: `A vigência do plano ${planName} encerrou. Reative sua assinatura para retomar os recursos completos.`,
                            metadata: { subId: sub.id },
                        });

                        if (sub.user.email) {
                            await this.emailProducer.enqueue(
                                sub.user.email,
                                'SUBSCRIPTION_EXPIRED',
                                {
                                    userName: sub.user.name || undefined,
                                    plan: String(planName),
                                    expiredAt: new Date(sub.currentPeriodEnd || now).toISOString(),
                                },
                                { jobId: `sub-expired:${sub.id}` },
                            );
                        }
                    }
                }
            } catch (error) {
                this.logger.error('Failed to run checkExpiredSubscriptions cron', error);
            }
        });
    }

    /**
     * Ciclo inteligente de retenção, conexão transparente (+20 corretoras) e curiosidades reais via Web Push.
     * Ter, Qui, Sáb às 14:00 UTC (dias distintos da retenção por e-mail Seg/Qua/Sex).
     */
    @Cron('0 14 * * 2,4,6')
    async handleSmartPushEngagement() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.pushProducer) return;

        await this.redisSecurity.withLock('cron:smart_push_engagement', 600_000, async () => {
            try {
                const activeSubs = await this.pushSubRepo.find({
                    where: { isActive: true },
                    select: ['userId'],
                });
                const uniqueUserIds = Array.from(new Set(activeSubs.map((s) => s.userId))).slice(0, 500);
                if (uniqueUserIds.length === 0) return;

                const users = await this.userRepo.find({
                    where: { id: In(uniqueUserIds), isBlocked: false },
                    select: ['id', 'preferredLocale', 'createdAt'],
                });
                const now = Date.now();
                const fourteenDaysAgo = new Date(now - 14 * 86_400_000);

                for (const user of users) {
                    const pushInCooldown = await isAutomatedChannelInCooldown(
                        this.redisSecurity,
                        user.id,
                        'push',
                    );
                    if (pushInCooldown) continue;

                    const accounts = await this.accountRepo.find({
                        where: { userId: user.id, isArchived: false },
                        select: ['id'],
                    });
                    const accountIds = accounts.map((a) => a.id);

                    const userAgeHours = (now - new Date(user.createdAt).getTime()) / 3_600_000;
                    if (accountIds.length === 0) {
                        if (userAgeHours >= 24) {
                            await this.pushProducer.sendRetentionBrokerConnect(user);
                        }
                        continue;
                    }

                    const latestTrade = await this.tradeRepo.findOne({
                        where: { accountId: In(accountIds) },
                        order: { closeTime: 'DESC' },
                        select: ['id', 'closeTime'],
                    });

                    if (!latestTrade) {
                        if (userAgeHours >= 24) {
                            await this.pushProducer.sendRetentionBrokerConnect(user);
                        }
                        continue;
                    }

                    const daysSinceLast = Math.floor(
                        (now - new Date(latestTrade.closeTime || user.createdAt).getTime()) / 86_400_000,
                    );
                    if (daysSinceLast >= 5) {
                        await this.pushProducer.sendStaleImportReminder(user, daysSinceLast);
                        continue;
                    }

                    const recentTrades = await this.tradeRepo.find({
                        where: {
                            accountId: In(accountIds),
                            closeTime: MoreThanOrEqual(fourteenDaysAgo),
                        },
                        select: ['symbol', 'profit'],
                        take: 250,
                    });

                    if (recentTrades.length >= 5) {
                        const bySymbol = new Map<string, { total: number; wins: number }>();
                        for (const t of recentTrades) {
                            const sym = (t.symbol || '').trim();
                            if (!sym) continue;
                            const stat = bySymbol.get(sym) || { total: 0, wins: 0 };
                            stat.total += 1;
                            if (Number(t.profit) > 0) stat.wins += 1;
                            bySymbol.set(sym, stat);
                        }
                        let bestSym = '';
                        let bestWr = 0;
                        for (const [sym, stat] of bySymbol.entries()) {
                            if (stat.total < 2) continue;
                            const wr = Math.round((stat.wins / stat.total) * 100);
                            if (wr >= bestWr) {
                                bestWr = wr;
                                bestSym = sym;
                            }
                        }
                        if (bestSym) {
                            await this.pushProducer.sendCuriosityInsight({
                                userId: user.id,
                                locale: user.preferredLocale,
                                topSymbol: bestSym,
                                topSymbolWinRate: bestWr,
                                totalRecentTrades: recentTrades.length,
                            });
                        }
                    }
                }
            } catch (error) {
                this.logger.error('Failed to run handleSmartPushEngagement cron', error);
            }
        });
    }

    /**
     * Varredura a cada 30m: onboarding incompleto (2h), recuperação de checkout pendente e trials perto de expirar.
     */
    @Cron('*/30 * * * *')
    async checkConversionRecoveryAndTrials() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.lifecycleAutomation) return;
        await this.redisSecurity.withLock('cron:conversion_recovery_30m', 25 * 60 * 1000, async () => {
            try {
                const res = await this.lifecycleAutomation!.runConversionSweep();
                if (
                    res.onboardingReminded > 0 ||
                    res.checkoutRecovered > 0 ||
                    res.trialsEndingNotified > 0
                ) {
                    this.logger.log(
                        `Conversion sweep complete: onboarding=${res.onboardingReminded}, checkout=${res.checkoutRecovered}, trial48h=${res.trialsEndingNotified}`,
                    );
                }
            } catch (error) {
                this.logger.error('Failed to run checkConversionRecoveryAndTrials cron', error);
            }

            try {
                const postImport =
                    await this.lifecycleAutomation!.runPostImportContextReviewSweep();
                if (postImport.sent > 0) {
                    this.logger.log(
                        `Post-import context review sweep complete: reviewed=${postImport.reviewed}, sent=${postImport.sent}`,
                    );
                }
            } catch (error) {
                this.logger.error('Failed to run runPostImportContextReviewSweep cron', error);
            }
        });
    }

    /**
     * Sexta-feira às 15:00 UTC: revisão comportamental pré-fim de semana sobre ritmo das entradas.
     */
    @Cron('0 15 * * 5')
    async checkPreWeekendEntryBehavior() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.lifecycleAutomation) return;
        await this.redisSecurity.withLock('cron:pre_weekend_behavior', 30 * 60 * 1000, async () => {
            try {
                const res = await this.lifecycleAutomation!.runPreWeekendEntryBehaviorReview();
                this.logger.log(
                    `Pre-weekend entry behavior review complete: reviewed=${res.reviewed}, sent=${res.sent}`,
                );
            } catch (error) {
                this.logger.error('Failed to run checkPreWeekendEntryBehavior cron', error);
            }
        });
    }

    /**
     * Dias úteis às 07:00 UTC: alerta de notícias de alto impacto do Calendário Económico.
     */
    @Cron('0 7 * * 1-5')
    async checkDailyEconomicCalendarAlerts() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.lifecycleAutomation || !this.economicEventRepo) return;

        await this.redisSecurity.withLock('cron:economic_calendar_daily', 20 * 60 * 1000, async () => {
            try {
                const now = new Date();
                const windowEnd = new Date(now.getTime() + 16 * 3_600_000);
                const highEvents = await this.economicEventRepo!.find({
                    where: {
                        impact: EconomicEventImpact.HIGH,
                        status: EconomicEventStatus.SCHEDULED,
                        eventDate: Between(now, windowEnd),
                    },
                    order: { eventDate: 'ASC' },
                    take: 5,
                });

                if (highEvents.length === 0) return;

                const primaryEvent = highEvents[0];
                const eventTime = new Date(primaryEvent.eventDate).toLocaleTimeString('pt-PT', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'UTC',
                }) + ' UTC';
                const extraTitle =
                    highEvents.length > 1
                        ? `${primaryEvent.title} (+${highEvents.length - 1})`
                        : primaryEvent.title;

                const activeSubs = await this.subscriptionRepo.find({
                    where: { status: SubscriptionStatus.ACTIVE },
                    relations: ['user'],
                });
                const seenUserIds = new Set<string>();
                let dispatched = 0;

                for (const sub of activeSubs) {
                    const user = sub.user;
                    if (!user || user.isBlocked || !user.email || seenUserIds.has(user.id)) continue;
                    seenUserIds.add(user.id);

                    const sent = await this.lifecycleAutomation!.dispatchTriggerForUser(
                        'ECONOMIC_CALENDAR_HIGH_IMPACT',
                        user,
                        {
                            eventTitle: extraTitle,
                            eventCurrency: String(primaryEvent.currency || 'USD').toUpperCase(),
                            eventTime,
                        },
                        { enforceDailyCap: false },
                    );
                    if (sent) dispatched++;
                }

                this.logger.log(
                    `Economic calendar high-impact alert complete: event="${extraTitle}", usersNotified=${dispatched}`,
                );
            } catch (error) {
                this.logger.error('Failed to run checkDailyEconomicCalendarAlerts cron', error);
            }
        });
    }

    /**
     * Terça e quinta às 18:30 UTC: avalia sinais de tendência, volatilidade, ATR, FOMO e disciplina
     * (dias distintos da retenção Seg/Qua/Sex e da revisão pré-fim de semana na sexta).
     */
    @Cron('30 18 * * 2,4')
    async checkTradingCoachSignals() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.lifecycleAutomation) return;
        await this.redisSecurity.withLock('cron:trading_coach_daily', 15 * 60 * 1000, async () => {
            try {
                const res = await this.lifecycleAutomation!.runTradingCoachDailySweep();
                this.logger.log(
                    `Trading coach daily sweep complete: evaluated=${res.evaluatedUsers}, dispatched=${res.totalDispatched}`,
                );
            } catch (error) {
                this.logger.error('Failed to run checkTradingCoachSignals cron', error);
            }
        });
    }

    /**
     * Domingo às 20:00 UTC: envia o Pulso Semanal de Consistência, Tendência e Foco.
     */
    @Cron('0 20 * * 0')
    async sendWeeklyPerformancePulse() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        if (!this.lifecycleAutomation) return;
        await this.redisSecurity.withLock(
            'cron:weekly_performance_pulse',
            20 * 60 * 1000,
            async () => {
                try {
                    const res =
                        await this.lifecycleAutomation!.runWeeklyPerformancePulseSweep();
                    this.logger.log(
                        `Weekly performance pulse complete: evaluated=${res.evaluatedUsers}, sent=${res.sent}`,
                    );
                } catch (error) {
                    this.logger.error('Failed to run sendWeeklyPerformancePulse cron', error);
                }
            },
        );
    }

    /**
     * 15 a 31 de Dezembro às 14:00 UTC: notifica automaticamente (1x por ano) traders
     * com pelo menos 10 operações fechadas em 3+ dias ativos e ativo válido que o Torex Wrapped do ano está pronto.
     */
    @Cron('0 14 15-31 12 *')
    async notifyYearEndTradingWrapped() {
        if (process.env.MT5_DEDICATED_SERVER === 'true') return;
        await this.redisSecurity.withLock(
            'cron:year_end_wrapped',
            20 * 60 * 1000,
            async () => {
                const year = new Date().getUTCFullYear();
                const startUtc = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
                const endUtc = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
                const ttlMs = 45 * 24 * 60 * 60 * 1000;

                try {
                    const rows: Array<{ user_id: string; trades_count: number | string }> =
                        await this.tradeRepo.query(
                            `SELECT a.user_id AS user_id, COUNT(t.id)::int AS trades_count
                             FROM trades t
                             INNER JOIN accounts a ON a.id = t.account_id
                             WHERE t.status = 'CLOSED'
                               AND t.close_time >= $1
                               AND t.close_time < $2
                               AND t.symbol IS NOT NULL
                               AND TRIM(t.symbol) <> ''
                               AND a.is_archived = false
                               AND a.user_id IS NOT NULL
                             GROUP BY a.user_id
                             HAVING COUNT(t.id) >= 10
                                AND COUNT(DISTINCT DATE(t.close_time)) >= 3`,
                            [startUtc, endUtc],
                        );

                    let notified = 0;
                    for (const row of rows) {
                        const userId = String(row.user_id || '').trim();
                        if (!userId) continue;
                        const dedupeKey = `wrapped:notified:${year}:${userId}`;
                        const already = await this.redisSecurity.getValue(dedupeKey).catch(() => null);
                        if (already) continue;

                        const tradesCount = Number(row.trades_count || 0);
                        await this.alertsService.create(userId, {
                            type: AlertType.PERFORMANCE,
                            severity: AlertSeverity.INFO,
                            title: `Seu Torex Wrapped ${year} está pronto`,
                            description: `Consolidamos suas ${tradesCount} operações de ${year} em cartões visuais prontos para rever e compartilhar.`,
                            metadata: {
                                route: '/wrapped',
                                year,
                                tradesCount,
                            },
                        });
                        await this.redisSecurity
                            .setValue(dedupeKey, '1', ttlMs)
                            .catch(() => {});
                        notified += 1;
                    }

                    this.logger.log(
                        `Year-end Trading Wrapped sweep complete: year=${year}, eligible=${rows.length}, notified=${notified}`,
                    );
                } catch (error) {
                    this.logger.error('Failed to run notifyYearEndTradingWrapped cron', error);
                }
            },
        );
    }
}
