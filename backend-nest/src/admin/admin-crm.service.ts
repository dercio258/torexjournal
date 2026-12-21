import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { randomBytes } from 'crypto';
import { UserEntity } from '../users/user.entity';
import {
    Subscription,
    SubscriptionCycle,
    SubscriptionStatus,
} from '../payment/subscription.entity';
import { SubscriptionPlanConfig } from '../payment/subscription-plan.entity';
import {
    RenewalInvoiceStatus,
    SubscriptionRenewalInvoice,
} from '../payment/subscription-renewal-invoice.entity';
import { SubscriptionService } from '../payment/subscription.service';
import { ExchangeRateService } from '../payment/exchange-rate.service';
import { EmailProducerService } from '../email/email-producer.service';
import { buildAppUrl } from '../email/templates/utils';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminCrmActivityEntity } from './entities/admin-crm-activity.entity';
import { CompanyMemberEntity } from './entities/company-member.entity';
import { AdminAuditService } from './admin-audit.service';
import {
    isManualOrFreeTierSubscription,
    isNonPaidRevenueSubscription,
    isTrialSubscription,
    resolveSubscriptionPaidAmountUsd,
} from '../payment/subscription-revenue.util';
import { FinancialLedgerService } from '../payment/financial-ledger.service';
import {
    CreateCrmActivityDto,
    CreateManualInvoiceDto,
    MarkInvoicePaidDto,
    SendInvoiceReminderDto,
} from './dto/admin-crm.dto';

const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));

@Injectable()
export class AdminCrmService implements OnModuleInit {
    private readonly logger = new Logger(AdminCrmService.name);

    constructor(
        @InjectRepository(UserEntity)
        private readonly userRepo: Repository<UserEntity>,
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
        @InjectRepository(SubscriptionPlanConfig)
        private readonly planConfigRepo: Repository<SubscriptionPlanConfig>,
        @InjectRepository(SubscriptionRenewalInvoice)
        private readonly renewalInvoiceRepo: Repository<SubscriptionRenewalInvoice>,
        @InjectRepository(AdminCrmActivityEntity)
        private readonly activityRepo: Repository<AdminCrmActivityEntity>,
        @InjectRepository(CompanyMemberEntity)
        private readonly memberRepo: Repository<CompanyMemberEntity>,
        private readonly subscriptionService: SubscriptionService,
        private readonly exchangeRateService: ExchangeRateService,
        private readonly emailProducer: EmailProducerService,
        @Optional() private readonly notificationsService?: NotificationsService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
        @Optional() private readonly financialLedgerService?: FinancialLedgerService,
    ) {}

    async onModuleInit() {
        try {
            await this.activityRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "admin_crm_activities" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "user_id" uuid NOT NULL,
                    "invoice_id" uuid,
                    "subscription_id" uuid,
                    "activity_type" character varying(32) NOT NULL DEFAULT 'NOTE',
                    "crm_stage" character varying(32),
                    "summary" character varying(240) NOT NULL,
                    "details" text,
                    "next_follow_up_at" TIMESTAMPTZ,
                    "assigned_member_id" uuid,
                    "admin_email" character varying(160) NOT NULL DEFAULT 'admin',
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_admin_crm_activities" PRIMARY KEY ("id")
                )
            `);
        } catch (err: any) {
            this.logger.warn(`AdminCrmService DDL warning: ${err?.message || err}`);
        }
    }

    private isTrialSubscription(sub: Subscription): boolean {
        return isTrialSubscription(sub);
    }

    private buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
        const digits = String(phone || '').replace(/[^\d]/g, '');
        if (!digits || digits.length < 7) return null;
        return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
    }

    private getCycleMonths(cycle?: string | null): number {
        const c = String(cycle || '').toUpperCase();
        if (c === 'BIENNIAL') return 24;
        if (c === 'YEARLY' || c === 'ANNUAL') return 12;
        if (c === 'QUARTERLY') return 3;
        if (c === 'BIWEEKLY') return 14 / 30;
        if (c === 'WEEKLY') return 7 / 30;
        return 1;
    }

    async searchUsersForCrm(query: string) {
        const q = String(query || '').trim();
        if (!q) {
            const recent = await this.userRepo.find({
                order: { createdAt: 'DESC' },
                take: 15,
            });
            return recent.map((u) => ({
                id: u.id,
                name: u.name || u.username || 'Sem Nome',
                email: u.email,
                whatsapp: u.whatsapp || u.preferredMpesa || u.preferredEmola || null,
            }));
        }
        const matched = await this.userRepo.find({
            where: [
                { email: ILike(`%${q}%`) },
                { name: ILike(`%${q}%`) },
                { username: ILike(`%${q}%`) },
                { whatsapp: ILike(`%${q}%`) },
            ],
            take: 20,
            order: { createdAt: 'DESC' },
        });
        return matched.map((u) => ({
            id: u.id,
            name: u.name || u.username || 'Sem Nome',
            email: u.email,
            whatsapp: u.whatsapp || u.preferredMpesa || u.preferredEmola || null,
        }));
    }

    async getPipeline(query: {
        stage?: string;
        search?: string;
        page?: number;
        limit?: number;
    }) {
        const now = new Date();
        const nowMs = now.getTime();
        const DAY_MS = 24 * 60 * 60 * 1000;
        const stageFilter = String(query.stage || 'ALL').trim().toUpperCase();
        const search = String(query.search || '').trim().toLowerCase();

        const [users, subs, invoices, activities, rates, plans] = await Promise.all([
            this.userRepo.find({ order: { createdAt: 'DESC' } }),
            this.subscriptionRepo.find({
                relations: ['planConfig'],
                order: { createdAt: 'DESC' },
            }),
            this.renewalInvoiceRepo.find({ order: { createdAt: 'DESC' } }),
            this.activityRepo.find({ order: { createdAt: 'DESC' } }),
            this.exchangeRateService.getRatesMap(),
            this.planConfigRepo.find({ where: { isActive: true } }),
        ]);

        const planByTier = new Map<string, SubscriptionPlanConfig>();
        for (const p of plans) {
            planByTier.set(String(p.tier || '').toUpperCase(), p);
        }

        const subsByUser = new Map<string, Subscription[]>();
        for (const s of subs) {
            const arr = subsByUser.get(s.userId) || [];
            arr.push(s);
            subsByUser.set(s.userId, arr);
        }

        const invoicesByUser = new Map<string, SubscriptionRenewalInvoice[]>();
        for (const inv of invoices) {
            const arr = invoicesByUser.get(inv.userId) || [];
            arr.push(inv);
            invoicesByUser.set(inv.userId, arr);
        }

        const activitiesByUser = new Map<string, AdminCrmActivityEntity[]>();
        for (const act of activities) {
            const arr = activitiesByUser.get(act.userId) || [];
            arr.push(act);
            activitiesByUser.set(act.userId, arr);
        }

        const counts = {
            expiringSoon: 0,
            pendingInvoices: 0,
            overdueChurned: 0,
            abandonedCheckouts: 0,
            trialConversion: 0,
            activePaid: 0,
        };
        let recoverableUsd = 0;

        const items: any[] = [];

        for (const u of users) {
            const uSubs = subsByUser.get(u.id) || [];
            const uInvoices = invoicesByUser.get(u.id) || [];
            const uActivities = activitiesByUser.get(u.id) || [];

            const activeSub = uSubs.find(
                (s) =>
                    (s.status === SubscriptionStatus.ACTIVE ||
                        s.status === SubscriptionStatus.APPROVED) &&
                    (!s.currentPeriodEnd || new Date(s.currentPeriodEnd).getTime() > nowMs),
            );
            const pendingInvoice = uInvoices.find(
                (inv) =>
                    inv.status === RenewalInvoiceStatus.PENDING &&
                    (!inv.expiresAt || new Date(inv.expiresAt).getTime() > nowMs),
            );
            const latestInvoice = uInvoices[0] || null;
            const pendingCheckout = uSubs.find(
                (s) => s.status === SubscriptionStatus.APPROVAL_PENDING,
            );
            const pastSub = uSubs.find(
                (s) =>
                    !this.isTrialSubscription(s) &&
                    (s.status === SubscriptionStatus.EXPIRED ||
                        s.status === SubscriptionStatus.CANCELLED ||
                        ((s.status === SubscriptionStatus.ACTIVE ||
                            s.status === SubscriptionStatus.APPROVED) &&
                            s.currentPeriodEnd &&
                            new Date(s.currentPeriodEnd).getTime() <= nowMs)),
            );

            // Compute LTV USD strictly from real paid (non-trial, non-zero) subscriptions
            let ltvUsd = 0;
            for (const s of uSubs) {
                if (isNonPaidRevenueSubscription(s)) continue;
                if (
                    s.status === SubscriptionStatus.ACTIVE ||
                    s.status === SubscriptionStatus.APPROVED ||
                    s.status === SubscriptionStatus.EXPIRED
                ) {
                    ltvUsd += resolveSubscriptionPaidAmountUsd(s, (cfg, c) =>
                        this.subscriptionService.getAmountUsd(cfg, c),
                    );
                }
            }
            ltvUsd = round2(ltvUsd);

            let pipelineBucket: string | null = null;
            let expectedAmountUsd = 0;
            let daysLeft: number | null = null;
            let expiredDaysAgo: number | null = null;
            let planTier: string | null = null;
            let cycle: string | null = null;
            let expiresAt: string | null = null;
            let isTrial = false;

            if (activeSub) {
                isTrial = this.isTrialSubscription(activeSub);
                const isFreeTier = isManualOrFreeTierSubscription(activeSub);
                planTier = activeSub.planConfig?.tier || 'BASIC';
                cycle = activeSub.cycle;
                expiresAt = activeSub.currentPeriodEnd
                    ? new Date(activeSub.currentPeriodEnd).toISOString()
                    : null;
                daysLeft = activeSub.currentPeriodEnd
                    ? Math.max(
                          0,
                          Math.ceil((new Date(activeSub.currentPeriodEnd).getTime() - nowMs) / DAY_MS),
                      )
                    : null;
                expectedAmountUsd = activeSub.planConfig
                    ? this.subscriptionService.getAmountUsd(activeSub.planConfig, activeSub.cycle)
                    : 0;

                if (isTrial) {
                    counts.trialConversion += 1;
                    pipelineBucket = 'TRIAL_CONVERSION';
                } else if (!isFreeTier && !isNonPaidRevenueSubscription(activeSub)) {
                    counts.activePaid += 1;
                    if (daysLeft !== null && daysLeft <= 7) {
                        counts.expiringSoon += 1;
                        pipelineBucket = 'EXPIRING_SOON';
                    }
                }
            } else if (pendingInvoice) {
                planTier = pendingInvoice.tier;
                cycle = pendingInvoice.cycle;
                expectedAmountUsd = Number(pendingInvoice.amountUsd || 0);
                expiresAt = pendingInvoice.dueDate.toISOString();
                pipelineBucket = 'PENDING_INVOICES';
            } else if (pastSub) {
                planTier = pastSub.planConfig?.tier || 'BASIC';
                cycle = pastSub.cycle;
                expiresAt = pastSub.currentPeriodEnd
                    ? new Date(pastSub.currentPeriodEnd).toISOString()
                    : null;
                expiredDaysAgo = pastSub.currentPeriodEnd
                    ? Math.max(
                          0,
                          Math.floor((nowMs - new Date(pastSub.currentPeriodEnd).getTime()) / DAY_MS),
                      )
                    : 0;
                expectedAmountUsd = pastSub.planConfig
                    ? this.subscriptionService.getAmountUsd(pastSub.planConfig, pastSub.cycle)
                    : 0;
                counts.overdueChurned += 1;
                pipelineBucket = 'OVERDUE_CHURNED';
            } else if (pendingCheckout) {
                planTier = pendingCheckout.planConfig?.tier || 'BASIC';
                cycle = pendingCheckout.cycle;
                expectedAmountUsd = pendingCheckout.planConfig
                    ? this.subscriptionService.getAmountUsd(
                          pendingCheckout.planConfig,
                          pendingCheckout.cycle,
                      )
                    : 0;
                counts.abandonedCheckouts += 1;
                pipelineBucket = 'ABANDONED_CHECKOUTS';
            }

            if (pendingInvoice) {
                counts.pendingInvoices += 1;
                if (!pipelineBucket) pipelineBucket = 'PENDING_INVOICES';
            }

            if (
                pipelineBucket &&
                ['EXPIRING_SOON', 'PENDING_INVOICES', 'OVERDUE_CHURNED', 'ABANDONED_CHECKOUTS'].includes(
                    pipelineBucket,
                )
            ) {
                recoverableUsd = round2(recoverableUsd + expectedAmountUsd);
            }

            // Show actionable CRM entries in ALL view, or specific stage entries
            const includeInAll =
                pipelineBucket !== null || uInvoices.length > 0 || uActivities.length > 0;
            if (stageFilter === 'ALL') {
                if (!includeInAll) continue;
            } else if (stageFilter === 'PENDING_INVOICES') {
                if (!pendingInvoice) continue;
            } else if (pipelineBucket !== stageFilter) {
                continue;
            }

            const phone = u.whatsapp || u.preferredMpesa || u.preferredEmola || null;
            const customerName = u.name || u.username || 'Trader';
            const invoiceUrlPath = pendingInvoice
                ? `/subscription/payment/${pendingInvoice.token}`
                : latestInvoice && latestInvoice.status === RenewalInvoiceStatus.PENDING
                  ? `/subscription/payment/${latestInvoice.token}`
                  : null;
            const fullInvoiceUrl = invoiceUrlPath ? buildAppUrl(invoiceUrlPath) : buildAppUrl('/pricing');

            const fallbackPlanPrice = planTier
                ? Number(planByTier.get(planTier.toUpperCase())?.monthlyPrice || expectedAmountUsd || 0)
                : expectedAmountUsd;
            const displayUsd = expectedAmountUsd || fallbackPlanPrice;
            const displayMzn = round2(displayUsd * (rates.MZN || 74));

            const waMessage = invoiceUrlPath
                ? `Olá ${customerName}! Aqui é da equipe Torex Journal. Sua fatura do plano ${planTier || ''} (${cycle || 'MONTHLY'}) no valor de $${displayUsd.toFixed(2)} USD (~${displayMzn} MT) está pronta para pagamento seguro: ${fullInvoiceUrl}`
                : `Olá ${customerName}! Aqui é da equipe Torex Journal. Notamos que sua assinatura ${planTier || ''} precisa de atenção (${daysLeft !== null ? `vence em ${daysLeft} dia(s)` : 'renovação pendente'}). Podemos ajudar a concluir a ativação?`;

            const latestAct = uActivities[0] || null;

            const row = {
                userId: u.id,
                name: customerName,
                email: u.email,
                whatsapp: phone,
                preferredLocale: u.preferredLocale || 'pt',
                pipelineBucket: pipelineBucket || 'ACTIVE',
                planTier,
                cycle,
                isTrial,
                expiresAt,
                daysLeft,
                expiredDaysAgo,
                expectedAmountUsd: round2(displayUsd),
                expectedAmountMzn: displayMzn,
                ltvUsd,
                latestInvoice: latestInvoice
                    ? {
                          id: latestInvoice.id,
                          token: latestInvoice.token,
                          paymentUrl: `/subscription/payment/${latestInvoice.token}`,
                          amountUsd: Number(latestInvoice.amountUsd || 0),
                          status: latestInvoice.status,
                          dueDate: latestInvoice.dueDate,
                          expiresAt: latestInvoice.expiresAt,
                          reminderCount: latestInvoice.reminderCount,
                          lastRemindedAt: latestInvoice.lastRemindedAt,
                          source: latestInvoice.source,
                      }
                    : null,
                crmStage: latestAct?.crmStage || 'OPEN',
                lastNote: latestAct?.summary || null,
                lastContactAt: latestAct?.createdAt || null,
                nextFollowUpAt: latestAct?.nextFollowUpAt || null,
                assignedMemberId: latestAct?.assignedMemberId || null,
                whatsappUrl: this.buildWhatsAppUrl(phone, waMessage),
            };

            if (search) {
                const hay = [
                    row.name,
                    row.email,
                    row.whatsapp || '',
                    row.planTier || '',
                    row.lastNote || '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(search)) continue;
            }

            items.push(row);
        }

        // Priority sort: pending invoices & expiring soon first, then overdue
        const priorityRank: Record<string, number> = {
            PENDING_INVOICES: 1,
            EXPIRING_SOON: 2,
            OVERDUE_CHURNED: 3,
            ABANDONED_CHECKOUTS: 4,
            TRIAL_CONVERSION: 5,
            ACTIVE: 6,
        };
        items.sort((a, b) => {
            const ra = priorityRank[a.pipelineBucket] ?? 9;
            const rb = priorityRank[b.pipelineBucket] ?? 9;
            if (ra !== rb) return ra - rb;
            return b.expectedAmountUsd - a.expectedAmountUsd;
        });

        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(5, Number(query.limit) || 25));
        const total = items.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const paged = items.slice((page - 1) * limit, page * limit);

        return {
            counts,
            recoverableUsd,
            items: paged,
            total,
            page,
            limit,
            totalPages,
            exchangeRates: rates,
        };
    }

    async listInvoices(query: {
        status?: string;
        search?: string;
        page?: number;
        limit?: number;
    }) {
        const statusFilter = String(query.status || 'ALL').trim().toUpperCase();
        const search = String(query.search || '').trim().toLowerCase();
        const nowMs = Date.now();

        const [invoices, rates] = await Promise.all([
            this.renewalInvoiceRepo.find({ order: { createdAt: 'DESC' } }),
            this.exchangeRateService.getRatesMap(),
        ]);

        const userIds = Array.from(new Set(invoices.map((i) => i.userId).filter(Boolean)));
        const users = userIds.length > 0 ? await this.userRepo.findByIds(userIds) : [];
        const userMap = new Map<string, UserEntity>();
        for (const u of users) userMap.set(u.id, u);

        const mapped: any[] = [];
        for (const inv of invoices) {
            if (
                inv.status === RenewalInvoiceStatus.PENDING &&
                inv.expiresAt &&
                new Date(inv.expiresAt).getTime() < nowMs
            ) {
                inv.status = RenewalInvoiceStatus.EXPIRED;
                await this.renewalInvoiceRepo.save(inv).catch(() => {});
            }

            if (statusFilter !== 'ALL' && inv.status !== statusFilter) continue;

            const user = userMap.get(inv.userId);
            const customerName = user?.name || user?.username || 'Cliente';
            const customerEmail = user?.email || '-';
            const phone = user?.whatsapp || user?.preferredMpesa || user?.preferredEmola || null;
            const amountUsd = round2(Number(inv.amountUsd || 0));
            const amountMzn = round2(amountUsd * (rates.MZN || 74));
            const amountBrl = round2(amountUsd * (rates.BRL || 5.8));
            const paymentUrl = `/subscription/payment/${inv.token}`;
            const fullUrl = buildAppUrl(paymentUrl);

            const waMessage = `Olá ${customerName}! Segue o link da sua fatura Torex Journal (${inv.tier} - ${inv.cycle}) no valor de $${amountUsd.toFixed(2)} USD (~${amountMzn} MT): ${fullUrl}`;

            const item = {
                id: inv.id,
                token: inv.token,
                paymentUrl,
                fullUrl,
                userId: inv.userId,
                customerName,
                customerEmail,
                customerWhatsapp: phone,
                subscriptionId: inv.subscriptionId,
                paidSubscriptionId: inv.paidSubscriptionId,
                tier: inv.tier,
                cycle: inv.cycle,
                amountUsd,
                amountMzn,
                amountBrl,
                status: inv.status,
                source: inv.source || 'AUTO',
                notes: inv.notes || null,
                createdByAdmin: inv.createdByAdmin || null,
                dueDate: inv.dueDate,
                expiresAt: inv.expiresAt,
                paidAt: inv.paidAt,
                paymentMethod: inv.paymentMethod,
                paymentReference: inv.paymentReference,
                reminderCount: inv.reminderCount || 0,
                lastRemindedAt: inv.lastRemindedAt,
                createdAt: inv.createdAt,
                whatsappUrl: this.buildWhatsAppUrl(phone, waMessage),
            };

            if (search) {
                const hay = [
                    item.customerName,
                    item.customerEmail,
                    item.tier,
                    item.token,
                    item.paymentReference || '',
                    item.notes || '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(search)) continue;
            }
            mapped.push(item);
        }

        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(5, Number(query.limit) || 25));
        const total = mapped.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));

        const summary = {
            totalCount: total,
            pendingUsd: round2(
                mapped
                    .filter((i) => i.status === 'PENDING')
                    .reduce((s, i) => s + i.amountUsd, 0),
            ),
            paidUsd: round2(
                mapped
                    .filter((i) => i.status === 'PAID')
                    .reduce((s, i) => s + i.amountUsd, 0),
            ),
            expiredUsd: round2(
                mapped
                    .filter((i) => i.status === 'EXPIRED')
                    .reduce((s, i) => s + i.amountUsd, 0),
            ),
        };

        return {
            items: mapped.slice((page - 1) * limit, page * limit),
            total,
            page,
            limit,
            totalPages,
            summary,
            exchangeRates: rates,
        };
    }

    async createManualInvoice(
        dto: CreateManualInvoiceDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const user = await this.userRepo.findOne({ where: { id: dto.userId } });
        if (!user) throw new NotFoundException('Usuário não encontrado.');

        const tierUpper = String(dto.tier || '').trim().toUpperCase();
        const plan = await this.planConfigRepo.findOne({
            where: { tier: tierUpper, isActive: true },
        });
        const fallbackPlan =
            plan ||
            (await this.planConfigRepo.findOne({ where: { tier: tierUpper } })) ||
            (await this.planConfigRepo.findOne({ where: { isActive: true } }));

        if (!fallbackPlan) {
            throw new BadRequestException(`Plano "${dto.tier}" não encontrado.`);
        }

        const cycle = dto.cycle as SubscriptionCycle;
        const computedUsd = this.subscriptionService.getAmountUsd(fallbackPlan, cycle);
        const amountUsd =
            dto.amountUsd && Number(dto.amountUsd) > 0
                ? round2(Number(dto.amountUsd))
                : round2(computedUsd);

        const activeSub = await this.subscriptionRepo.findOne({
            where: { userId: user.id },
            order: { createdAt: 'DESC' },
        });

        const validDays = Math.max(1, Math.min(90, Number(dto.validDays || 7)));
        const dueDate = dto.dueDate ? new Date(dto.dueDate) : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        const expiresAt = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000);
        const token = randomBytes(32).toString('hex');

        const invoice = this.renewalInvoiceRepo.create({
            token,
            subscriptionId: activeSub?.id || null,
            userId: user.id,
            planConfigId: fallbackPlan.id,
            tier: fallbackPlan.tier,
            cycle,
            amountUsd,
            status: RenewalInvoiceStatus.PENDING,
            source: 'CRM_MANUAL',
            notes: dto.notes || null,
            createdByAdmin: adminEmail || 'admin',
            dueDate,
            expiresAt,
            reminderCount: dto.sendEmailNow ? 1 : 0,
            lastRemindedAt: dto.sendEmailNow ? new Date() : null,
        });

        const saved = await this.renewalInvoiceRepo.save(invoice);
        const paymentUrl = `/subscription/payment/${saved.token}`;
        const fullUrl = buildAppUrl(paymentUrl);

        if (dto.sendEmailNow && user.email) {
            const daysRemaining = Math.max(
                1,
                Math.ceil((dueDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
            );
            await this.emailProducer
                .enqueue(user.email, 'SUBSCRIPTION_EXPIRING', {
                    userName: user.name || undefined,
                    plan: fallbackPlan.tier,
                    daysRemaining,
                    expiryDate: dueDate.toISOString(),
                    renewalUrl: fullUrl,
                    subject: `Fatura disponível (${fallbackPlan.tier} · $${amountUsd.toFixed(2)} USD) — Torex Journal`,
                })
                .catch(() => {});

            if (this.notificationsService) {
                await this.notificationsService
                    .create(
                        user.id,
                        {
                            title: `Nova Fatura Disponível — ${fallbackPlan.tier}`,
                            message: `Foi emitida uma fatura de $${amountUsd.toFixed(2)} USD (${cycle}). Acesse o link de pagamento para concluir.`,
                            actionUrl: paymentUrl,
                            actionLabel: 'Pagar Fatura',
                        },
                        { skipEmail: true },
                    )
                    .catch(() => {});
            }
        }

        await this.activityRepo.save(
            this.activityRepo.create({
                userId: user.id,
                invoiceId: saved.id,
                subscriptionId: activeSub?.id || null,
                activityType: 'INVOICE_CREATED',
                crmStage: 'IN_CONTACT',
                summary: `Fatura CRM gerada: ${fallbackPlan.tier} (${cycle}) · $${amountUsd.toFixed(2)} USD`,
                details: dto.notes || `Link: ${fullUrl}`,
                adminEmail: adminEmail || 'admin',
            }),
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_CREATE_INVOICE',
            targetType: 'invoice',
            targetId: saved.id,
            ip: ip || null,
            details: { userId: user.id, tier: fallbackPlan.tier, cycle, amountUsd },
        });

        return {
            invoice: saved,
            paymentUrl,
            fullUrl,
        };
    }

    async sendInvoiceReminder(
        invoiceId: string,
        dto: SendInvoiceReminderDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const inv = await this.renewalInvoiceRepo.findOne({ where: { id: invoiceId } });
        if (!inv) throw new NotFoundException('Fatura não encontrada.');
        if (inv.status !== RenewalInvoiceStatus.PENDING) {
            throw new BadRequestException('Apenas faturas pendentes podem receber lembrete.');
        }

        const user = await this.userRepo.findOne({ where: { id: inv.userId } });
        if (!user) throw new NotFoundException('Cliente não encontrado.');

        const paymentUrl = `/subscription/payment/${inv.token}`;
        const fullUrl = buildAppUrl(paymentUrl);
        const channel = dto.channel || 'BOTH';
        const amountUsd = round2(Number(inv.amountUsd || 0));

        if ((channel === 'EMAIL' || channel === 'BOTH') && user.email) {
            const daysRemaining = Math.max(
                0,
                Math.ceil((new Date(inv.dueDate).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
            );
            await this.emailProducer.enqueue(user.email, 'SUBSCRIPTION_EXPIRING', {
                userName: user.name || undefined,
                plan: inv.tier,
                daysRemaining,
                expiryDate: new Date(inv.dueDate).toISOString(),
                renewalUrl: fullUrl,
                subject: `Lembrete de Fatura Pendente (${inv.tier} · $${amountUsd.toFixed(2)} USD) — Torex Journal`,
            });
        }

        if ((channel === 'IN_APP' || channel === 'BOTH') && this.notificationsService) {
            await this.notificationsService.create(
                user.id,
                {
                    title: `Lembrete de Pagamento — Plano ${inv.tier}`,
                    message:
                        dto.customMessage ||
                        `Sua fatura de $${amountUsd.toFixed(2)} USD aguarda confirmação. Clique para pagar com segurança.`,
                    actionUrl: paymentUrl,
                    actionLabel: 'Pagar Agora',
                },
                { skipEmail: true },
            );
        }

        inv.reminderCount = (inv.reminderCount || 0) + 1;
        inv.lastRemindedAt = new Date();
        await this.renewalInvoiceRepo.save(inv);

        await this.activityRepo.save(
            this.activityRepo.create({
                userId: user.id,
                invoiceId: inv.id,
                activityType: 'INVOICE_SENT',
                crmStage: 'IN_CONTACT',
                summary: `Lembrete de cobrança enviado (${channel}) · Fatura $${amountUsd.toFixed(2)} USD`,
                details: dto.customMessage || null,
                adminEmail: adminEmail || 'admin',
            }),
        );

        const rates = await this.exchangeRateService.getRatesMap();
        const phone = user.whatsapp || user.preferredMpesa || user.preferredEmola || null;
        const mzn = round2(amountUsd * (rates.MZN || 74));
        const waUrl = this.buildWhatsAppUrl(
            phone,
            `Olá ${user.name || 'Trader'}! Lembrando da sua fatura Torex Journal (${inv.tier}) de $${amountUsd.toFixed(2)} USD (~${mzn} MT). Link direto: ${fullUrl}`,
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_SEND_INVOICE_REMINDER',
            targetType: 'invoice',
            targetId: inv.id,
            ip: ip || null,
            details: { channel, reminderCount: inv.reminderCount },
        });

        return {
            success: true,
            reminderCount: inv.reminderCount,
            lastRemindedAt: inv.lastRemindedAt,
            whatsappUrl: waUrl,
            fullUrl,
        };
    }

    async markInvoicePaid(
        invoiceId: string,
        dto: MarkInvoicePaidDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const inv = await this.renewalInvoiceRepo.findOne({ where: { id: invoiceId } });
        if (!inv) throw new NotFoundException('Fatura não encontrada.');
        if (inv.status === RenewalInvoiceStatus.PAID) {
            return { success: true, alreadyPaid: true, invoice: inv };
        }

        const user = await this.userRepo.findOne({ where: { id: inv.userId } });
        if (!user) throw new NotFoundException('Usuário não encontrado.');

        const now = new Date();
        const declaredMethod = dto.paymentMethod || 'admin_manual';
        const ref =
            dto.paymentReference || `CRM_PAID_${Date.now().toString(36).toUpperCase()}`;
        const nominalInvoiceAmountUsd = round2(Number(inv.amountUsd || 0));

        // Create and activate a dedicated Free Tier / manual approval subscription record ($0.00 recognized cash inflow)
        const cycle = (inv.cycle || SubscriptionCycle.MONTHLY) as SubscriptionCycle;
        const expiry = new Date(now);
        if (cycle === SubscriptionCycle.BIENNIAL) expiry.setFullYear(now.getFullYear() + 2);
        else if (cycle === SubscriptionCycle.YEARLY) expiry.setFullYear(now.getFullYear() + 1);
        else if (cycle === SubscriptionCycle.QUARTERLY) expiry.setMonth(now.getMonth() + 3);
        else if (cycle === SubscriptionCycle.BIWEEKLY) expiry.setDate(now.getDate() + 14);
        else if (cycle === SubscriptionCycle.WEEKLY) expiry.setDate(now.getDate() + 7);
        else expiry.setMonth(now.getMonth() + 1);

        // Supersede previous active/pending subscriptions cleanly
        const existingActive = await this.subscriptionRepo.find({
            where: { userId: user.id, status: SubscriptionStatus.ACTIVE },
        });
        for (const prev of existingActive) {
            prev.status = SubscriptionStatus.CANCELLED;
            prev.currentPeriodEnd = now;
            await this.subscriptionRepo.save(prev);
        }

        const newSub = this.subscriptionRepo.create({
            userId: user.id,
            planConfigId: inv.planConfigId,
            cycle,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodEnd: expiry,
            paymentMethod: 'ADMIN_MANUAL',
            paymentGateway: 'internal',
            amountUsd: 0,
            chargedAmount: 0,
            chargedCurrency: 'USD',
            paymentReference: ref,
            gatewayMetadata: {
                billingCategory: 'FREE_TIER',
                manualApproval: true,
                manualGrant: true,
                crmInvoiceId: inv.id,
                nominalInvoiceAmountUsd,
                declaredMethod,
                approvedByAdmin: adminEmail || 'admin',
                approvedAt: now.toISOString(),
            },
        });
        const savedSub = await this.subscriptionRepo.save(newSub);

        inv.status = RenewalInvoiceStatus.PAID;
        inv.paidAt = now;
        inv.paidSubscriptionId = savedSub.id;
        inv.paymentMethod = 'admin_manual';
        inv.paymentReference = ref;
        if (dto.notes) inv.notes = [inv.notes, dto.notes].filter(Boolean).join('\n');
        await this.renewalInvoiceRepo.save(inv);

        if (this.financialLedgerService) {
            await this.financialLedgerService
                .appendEntry({
                    entryKey: `manual_approval:sub:${savedSub.id}`,
                    eventType: 'MANUAL_APPROVAL',
                    billingCategory: 'FREE_TIER',
                    countsAsRevenue: false,
                    sourceType: 'INVOICE',
                    subscriptionId: savedSub.id,
                    invoiceId: inv.id,
                    userId: user.id,
                    customerName: user.name || user.username || 'Cliente',
                    customerEmail: user.email || '-',
                    tier: inv.tier,
                    cycle,
                    paymentMethod: 'admin_manual',
                    paymentGateway: 'internal',
                    paymentReference: ref,
                    nominalAmountUsd: nominalInvoiceAmountUsd,
                    recognizedRevenueUsd: 0,
                    actorType: 'ADMIN',
                    actorEmail: adminEmail || 'admin',
                    notes: dto.notes || `Fatura CRM liquidada manualmente (Free Tier · método declarado: ${declaredMethod})`,
                    occurredAt: now,
                })
                .catch(() => {});
        }
        await this.subscriptionService.invalidateUserPlanCaches?.(user.id)?.catch?.(() => {});
        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});

        if (user.email) {
            await this.emailProducer
                .enqueue(user.email, 'PAYMENT_SUCCESS', {
                    userName: user.name || undefined,
                    plan: inv.tier,
                    cycle: inv.cycle,
                    amount: Number(inv.amountUsd).toFixed(2),
                    currency: 'USD',
                    reference: ref,
                    expiryDate: expiry.toISOString(),
                })
                .catch(() => {});
        }

        await this.activityRepo.save(
            this.activityRepo.create({
                userId: user.id,
                invoiceId: inv.id,
                subscriptionId: savedSub.id,
                activityType: 'PAYMENT_CONFIRMED',
                crmStage: 'RECOVERED',
                summary: `Fatura aprovada manualmente (Free Tier · método declarado: ${declaredMethod})`,
                details: dto.notes || `Ref: ${ref}`,
                adminEmail: adminEmail || 'admin',
            }),
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_MARK_INVOICE_PAID',
            targetType: 'invoice',
            targetId: inv.id,
            ip: ip || null,
            details: {
                userId: user.id,
                subscriptionId: savedSub.id,
                nominalAmountUsd: nominalInvoiceAmountUsd,
                recognizedRevenueUsd: 0,
                billingCategory: 'FREE_TIER',
                paymentMethod: 'admin_manual',
                declaredMethod,
                reference: ref,
            },
        });

        return { success: true, invoice: inv, subscription: savedSub };
    }

    async cancelInvoice(invoiceId: string, adminEmail?: string, ip?: string | null) {
        const inv = await this.renewalInvoiceRepo.findOne({ where: { id: invoiceId } });
        if (!inv) throw new NotFoundException('Fatura não encontrada.');
        inv.status = RenewalInvoiceStatus.CANCELLED;
        await this.renewalInvoiceRepo.save(inv);

        await this.activityRepo.save(
            this.activityRepo.create({
                userId: inv.userId,
                invoiceId: inv.id,
                activityType: 'STATUS_CHANGE',
                summary: `Fatura ${inv.tier} ($${Number(inv.amountUsd).toFixed(2)} USD) cancelada`,
                adminEmail: adminEmail || 'admin',
            }),
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_CANCEL_INVOICE',
            targetType: 'invoice',
            targetId: inv.id,
            ip: ip || null,
        });

        return { success: true, invoice: inv };
    }

    async reissueInvoice(invoiceId: string, adminEmail?: string, ip?: string | null) {
        const oldInv = await this.renewalInvoiceRepo.findOne({ where: { id: invoiceId } });
        if (!oldInv) throw new NotFoundException('Fatura não encontrada.');

        if (oldInv.status === RenewalInvoiceStatus.PENDING) {
            oldInv.status = RenewalInvoiceStatus.EXPIRED;
            await this.renewalInvoiceRepo.save(oldInv);
        }

        const token = randomBytes(32).toString('hex');
        const dueDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const fresh = this.renewalInvoiceRepo.create({
            token,
            subscriptionId: oldInv.subscriptionId,
            userId: oldInv.userId,
            planConfigId: oldInv.planConfigId,
            tier: oldInv.tier,
            cycle: oldInv.cycle,
            amountUsd: oldInv.amountUsd,
            status: RenewalInvoiceStatus.PENDING,
            source: 'CRM_MANUAL',
            notes: oldInv.notes,
            createdByAdmin: adminEmail || 'admin',
            dueDate,
            expiresAt,
        });
        const saved = await this.renewalInvoiceRepo.save(fresh);

        await this.activityRepo.save(
            this.activityRepo.create({
                userId: oldInv.userId,
                invoiceId: saved.id,
                activityType: 'INVOICE_CREATED',
                crmStage: 'IN_CONTACT',
                summary: `Fatura reemitida ($${Number(saved.amountUsd).toFixed(2)} USD)`,
                adminEmail: adminEmail || 'admin',
            }),
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_REISSUE_INVOICE',
            targetType: 'invoice',
            targetId: saved.id,
            ip: ip || null,
            details: { replacedInvoiceId: oldInv.id },
        });

        return {
            invoice: saved,
            paymentUrl: `/subscription/payment/${saved.token}`,
            fullUrl: buildAppUrl(`/subscription/payment/${saved.token}`),
        };
    }

    async getCustomer360(userId: string) {
        const [user, subscriptions, invoices, activities, members, rates] = await Promise.all([
            this.userRepo.findOne({ where: { id: userId } }),
            this.subscriptionRepo.find({
                where: { userId },
                relations: ['planConfig'],
                order: { createdAt: 'DESC' },
            }),
            this.renewalInvoiceRepo.find({
                where: { userId },
                order: { createdAt: 'DESC' },
            }),
            this.activityRepo.find({
                where: { userId },
                order: { createdAt: 'DESC' },
            }),
            this.memberRepo.find({ where: { isActive: true }, order: { name: 'ASC' } }),
            this.exchangeRateService.getRatesMap(),
        ]);

        if (!user) throw new NotFoundException('Cliente não encontrado.');

        let ltvUsd = 0;
        for (const s of subscriptions) {
            if (isNonPaidRevenueSubscription(s)) continue;
            if (
                s.status === SubscriptionStatus.ACTIVE ||
                s.status === SubscriptionStatus.APPROVED ||
                s.status === SubscriptionStatus.EXPIRED
            ) {
                ltvUsd += resolveSubscriptionPaidAmountUsd(s, (cfg, c) =>
                    this.subscriptionService.getAmountUsd(cfg, c),
                );
            }
        }

        return {
            user: {
                id: user.id,
                name: user.name || user.username || 'Sem Nome',
                email: user.email,
                whatsapp: user.whatsapp || user.preferredMpesa || user.preferredEmola || null,
                preferredMpesa: user.preferredMpesa || null,
                preferredEmola: user.preferredEmola || null,
                preferredLocale: user.preferredLocale || 'pt',
                createdAt: user.createdAt,
            },
            ltvUsd: round2(ltvUsd),
            subscriptions: subscriptions.map((s) => {
                const paidUsd = resolveSubscriptionPaidAmountUsd(s, (cfg, c) =>
                    this.subscriptionService.getAmountUsd(cfg, c),
                );
                return {
                    id: s.id,
                    tier: s.planConfig?.tier || 'BASIC',
                    cycle: s.cycle,
                    status: s.status,
                    amountUsd: paidUsd,
                    monthlyEquivalentUsd:
                        paidUsd > 0 ? round2(paidUsd / this.getCycleMonths(s.cycle)) : 0,
                    paymentMethod: s.paymentMethod,
                    paymentGateway: s.paymentGateway || null,
                    paymentReference: s.paymentReference,
                    currentPeriodEnd: s.currentPeriodEnd,
                    createdAt: s.createdAt,
                };
            }),
            invoices: invoices.map((inv) => ({
                ...inv,
                amountUsd: Number(inv.amountUsd || 0),
                paymentUrl: `/subscription/payment/${inv.token}`,
                fullUrl: buildAppUrl(`/subscription/payment/${inv.token}`),
            })),
            activities,
            teamMembers: members.map((m) => ({
                id: m.id,
                name: m.name,
                roleTitle: m.roleTitle,
                memberType: m.memberType,
            })),
            exchangeRates: rates,
        };
    }

    async addCustomerActivity(
        userId: string,
        dto: CreateCrmActivityDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const user = await this.userRepo.findOne({ where: { id: userId } });
        if (!user) throw new NotFoundException('Cliente não encontrado.');

        const entity = this.activityRepo.create({
            userId,
            invoiceId: dto.invoiceId || null,
            activityType: dto.activityType,
            crmStage: dto.crmStage || null,
            summary: dto.summary,
            details: dto.details || null,
            nextFollowUpAt: dto.nextFollowUpAt ? new Date(dto.nextFollowUpAt) : null,
            assignedMemberId: dto.assignedMemberId || null,
            adminEmail: adminEmail || 'admin',
        });

        const saved = await this.activityRepo.save(entity);

        void this.adminAuditService?.record({
            adminEmail,
            action: 'CRM_ADD_ACTIVITY',
            targetType: 'user',
            targetId: userId,
            ip: ip || null,
            details: {
                activityType: dto.activityType,
                crmStage: dto.crmStage || null,
                summary: dto.summary,
            },
        });

        return saved;
    }
}
