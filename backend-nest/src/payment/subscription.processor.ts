import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository } from 'typeorm';
import { Job, Queue } from 'bullmq';
import { sanitizeBullMqJobId } from '../common/queues/bullmq.util';
import { Subscription, SubscriptionStatus } from './subscription.entity';
import { SubscriptionService } from './subscription.service';
import { AlertsService } from '../alerts/alerts.service';
import { AlertType, AlertSeverity } from '../alerts/alert.entity';
import { EmailProducerService } from '../email/email-producer.service';
import { RedisSecurityService } from '../common/security/redis-security.service';

@Injectable()
@Processor('subscription-queue', { concurrency: 4 })
export class SubscriptionProcessor extends WorkerHost {
    private readonly logger = new Logger(SubscriptionProcessor.name);

    constructor(
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
        private readonly subscriptionService: SubscriptionService,
        private readonly alertsService: AlertsService,
        private readonly emailProducer: EmailProducerService,
        private readonly redisSecurity: RedisSecurityService,
        @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
        @InjectQueue('subscription-queue')
        private readonly subscriptionQueue: Queue,
    ) {
        super();
    }

    async process(job: Job<any>): Promise<any> {
        switch (job.name) {
            case 'check-pending':
                return this.handleCheckPending(job);
            case 'expiration-warning':
                return this.handleExpirationWarning(job);
            case 'renewal-charge':
                return this.handleRenewalCharge(job);
            case 'remarketing-followup':
                return this.handleRemarketingFollowup(job);
            default:
                this.logger.warn(`Unknown subscription-queue job name "${job.name}" (id=${job.id})`);
                return;
        }
    }

    async handleCheckPending(job: Job) {
        const { subscriptionId, reference, pollType, startTime, timeoutMs } = job.data;

        const sub = await this.subscriptionRepo.findOne({
            where: { id: subscriptionId },
            relations: ['user', 'planConfig'],
        });

        if (!sub) {
            this.logger.warn(`Subscription ${subscriptionId} not found in check-pending job`);
            return;
        }

        if (sub.status !== SubscriptionStatus.APPROVAL_PENDING) {
            this.logger.log(
                `Subscription ${subscriptionId} (Ref: ${reference}) resolved to ${sub.status}. Stopping polling.`,
            );
            return;
        }

        const elapsed = Date.now() - startTime;
        if (elapsed >= timeoutMs) {
            this.logger.log(
                `Pending payment timeout reached for subscription ${subscriptionId} (Ref: ${reference}). Cancelling.`,
            );
            sub.status = SubscriptionStatus.CANCELLED;
            await this.subscriptionRepo.save(sub);

            if (sub.user?.email) {
                await this.emailProducer.enqueue(
                    sub.user.email,
                    'PAYMENT_FAILED',
                    {
                        userName: sub.user.name || undefined,
                        plan: sub.planConfig?.tier,
                        reference,
                        reason: 'O tempo limite de confirmação da transação expirou.',
                    },
                    { jobId: `payment-failed:${sub.id}` },
                );
            }

            await this.subscriptionQueue.add(
                'remarketing-followup',
                { subscriptionId: sub.id },
                {
                    delay: 2 * 24 * 60 * 60 * 1000,
                    jobId: sanitizeBullMqJobId(`remarketing-trigger:${sub.id}`),
                },
            );

            return;
        }

        try {
            await this.subscriptionService.checkPaymentStatus(reference);
        } catch (err: any) {
            this.logger.error(
                `Error in check-pending status update for reference ${reference}: ${err?.message || err}`,
            );
        }

        const updatedSub = await this.subscriptionRepo.findOne({ where: { id: subscriptionId } });
        if (updatedSub && updatedSub.status === SubscriptionStatus.APPROVAL_PENDING) {
            let nextDelay = 10000;
            if (pollType === 'card' || pollType === 'payfast') {
                nextDelay = elapsed < 5 * 60 * 1000 ? 30000 : 120000;
            } else if (pollType === 'crypto') {
                nextDelay = elapsed < 10 * 60 * 1000 ? 20000 : 60000;
            } else if (pollType === 'pix') {
                nextDelay = elapsed < 5 * 60 * 1000 ? 15000 : 45000;
            }
            await this.subscriptionQueue.add('check-pending', job.data, { delay: nextDelay });
        }
    }

    async handleExpirationWarning(job: Job) {
        const { subscriptionId } = job.data;

        const sub = await this.subscriptionRepo.findOne({
            where: { id: subscriptionId },
            relations: ['user', 'planConfig'],
        });

        if (!sub || sub.status !== SubscriptionStatus.ACTIVE) {
            return;
        }

        const dedupAcquired = await this.redisSecurity.setIfAbsent(
            `sub_exp_warn_5d:${sub.id}`,
            '1',
            6 * 24 * 60 * 60 * 1000,
        );
        if (!dedupAcquired) {
            this.logger.log(
                `Skipping duplicate 5-day expiration warning for subscription ${subscriptionId}`,
            );
            return;
        }

        this.logger.log(
            `Processing 5-day expiration warning for subscription ${subscriptionId} (user=${sub.userId})`,
        );

        if (sub.user) {
            const planName = sub.planConfig?.tier || 'Profissional';
            await this.alertsService.create(sub.userId, {
                type: AlertType.SYSTEM,
                severity: AlertSeverity.WARNING,
                title: 'Assinatura próxima do vencimento (5 dias)',
                description: `Sua assinatura do plano ${planName} encerra em 5 dias. Renove antecipadamente para manter o acesso contínuo.`,
                metadata: { expiryDate: sub.currentPeriodEnd, subId: sub.id },
            });

            // Deterministic jobId shared with NotificationsCronService prevents duplicate emails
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

    async handleRenewalCharge(job: Job) {
        const { subscriptionId } = job.data;
        const outcome = await this.subscriptionService.renewSubscriptionById(subscriptionId);

        if (
            outcome.action === 'noop' ||
            outcome.action === 'rescheduled' ||
            outcome.action === 'superseded' ||
            outcome.action === 'renewal_initiated'
        ) {
            if (outcome.action === 'renewal_initiated') {
                this.logger.log(
                    `Automatic renewal push initiated for sub ${subscriptionId} (ref=${outcome.reference}).`,
                );
            }
            return;
        }

        const sub = outcome.sub;
        if (!sub || sub.status !== SubscriptionStatus.ACTIVE) {
            return;
        }

        // Guard against expiring manually extended plans
        if (
            sub.currentPeriodEnd &&
            new Date(sub.currentPeriodEnd).getTime() > Date.now() + 5 * 60 * 1000
        ) {
            return;
        }

        this.logger.warn(
            `Automatic renewal ended (${outcome.action}) for sub ${sub.id}: ${outcome.reason || 'unavailable'}. Expiring subscription.`,
        );

        sub.status = SubscriptionStatus.EXPIRED;
        await this.subscriptionRepo.save(sub);
        await this.cacheManager.del(`user_plan_tier:${sub.userId}`).catch(() => {});
        await this.cacheManager.del(`user_subscription_status:${sub.userId}`).catch(() => {});
        await this.cacheManager.del('admin:financial_stats').catch(() => {});

        if (sub.user) {
            const planName = sub.planConfig?.tier || 'Profissional';
            await this.alertsService.create(sub.userId, {
                type: AlertType.SYSTEM,
                severity: AlertSeverity.WARNING,
                title: 'Assinatura Expirada',
                description: `A vigência do plano ${planName} encerrou. Renove sua assinatura para recuperar o acesso completo.`,
                metadata: { subId: sub.id },
            });

            if (sub.user.email) {
                await this.emailProducer.enqueue(
                    sub.user.email,
                    'SUBSCRIPTION_EXPIRED',
                    {
                        userName: sub.user.name || undefined,
                        plan: String(planName),
                        expiredAt: new Date(sub.currentPeriodEnd || new Date()).toISOString(),
                    },
                    { jobId: `sub-expired:${sub.id}` },
                );
            }

            await this.subscriptionQueue.add(
                'remarketing-followup',
                { subscriptionId: sub.id },
                {
                    delay: 2 * 24 * 60 * 60 * 1000,
                    jobId: sanitizeBullMqJobId(`remarketing-trigger:${sub.id}`),
                },
            );
        }
    }

    async handleRemarketingFollowup(job: Job) {
        const { subscriptionId } = job.data;

        const sub = await this.subscriptionRepo.findOne({
            where: { id: subscriptionId },
        });

        if (!sub) return;

        if (
            sub.status !== SubscriptionStatus.CANCELLED &&
            sub.status !== SubscriptionStatus.EXPIRED
        ) {
            return;
        }

        if (sub.followUpSent) {
            return;
        }

        try {
            await this.subscriptionService.sendFollowUpEmail(sub.id);
        } catch (err: any) {
            this.logger.error(
                `Failed to enqueue follow-up for sub ${sub.id}: ${err?.message || err}`,
            );
        }
    }
}
