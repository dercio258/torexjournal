import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
import { PaymentEntity } from '../payment/payment.entity';
import { CryptoPaymentSession } from '../payment/crypto-payment-session.entity';
import { PixPaymentSession } from '../payment/pix-payment-session.entity';
import { ExchangeRateService } from '../payment/exchange-rate.service';
import { SubscriptionService } from '../payment/subscription.service';
import { UserEntity } from '../users/user.entity';
import { FinanceMonthlySettingEntity } from './entities/finance-monthly-setting.entity';
import { CompanyExpenseEntity } from './entities/company-expense.entity';
import { CompanyMemberEntity } from './entities/company-member.entity';
import { CompanyMonthlyPayoutEntity } from './entities/company-monthly-payout.entity';
import { AdminAuditService } from './admin-audit.service';
import {
    getSubscriptionBillingCategory,
    isManualOrFreeTierSubscription,
    isNonPaidRevenueSubscription,
    isTrialOrFreeLegacyPayment,
    isTrialSubscription,
    resolveAuthoritativeGateway,
    resolveSubscriptionPaidAmountUsd,
    SubscriptionBillingCategory,
} from '../payment/subscription-revenue.util';
import { FinancialLedgerService } from '../payment/financial-ledger.service';

export interface UnifiedTransactionRow {
    id: string;
    sourceType: 'SUBSCRIPTION' | 'INVOICE' | 'LEGACY_PAYMENT';
    subscriptionId: string | null;
    invoiceId: string | null;
    userId: string | null;
    customerName: string;
    customerEmail: string;
    customerWhatsapp: string | null;
    tier: string;
    cycle: string;
    transactionType: 'NEW' | 'RENEWAL' | 'UPGRADE' | 'TRIAL' | 'FREE_TIER' | 'INVOICE' | 'DIRECT';
    amountUsd: number;
    monthlyEquivalentUsd: number;
    localAmount: number | null;
    localCurrency: string | null;
    fxRate: number | null;
    paymentMethod: string;
    paymentGateway: string;
    paymentReference: string | null;
    externalTransactionId: string | null;
    status: 'PAID' | 'SCHEDULED' | 'PENDING' | 'FAILED' | 'EXPIRED' | 'CANCELLED' | 'TRIAL' | 'FREE_TIER';
    isTrial: boolean;
    isFreeTier: boolean;
    billingCategory: SubscriptionBillingCategory;
    ledgerEntryId?: string | null;
    ledgerImmutable?: boolean;
    createdAt: string;
    paidAt: string | null;
    expiresAt: string | null;
    metadata?: Record<string, any> | null;
}

export interface CfoMetricsInput {
    mrrUsd: number;
    activePaidSubscribers: number;
    openingCashBalanceUsd: number;
    allTimeSucceededUsd: number;
    allTimePaidExpensesUsd: number;
    allTimePaidPayoutsUsd: number;
    gatewayFeePercent: number;
    monthlyRecurringExpensesUsd: number;
    monthlyOneTimeExpensesUsd: number;
    monthlyFixedSalariesUsd: number;
    currentMonthRevenueUsd: number;
    periodSucceededUsd: number;
    periodSucceededCount: number;
    periodPendingUsd: number;
    periodPendingCount: number;
    periodFailedUsd: number;
    periodFailedCount: number;
    overdueInvoicesUsd: number;
    overdueInvoicesCount: number;
    churnedMrrUsd: number;
    churnedSubscribersCount: number;
}

export interface CfoHealthMetrics {
    mrrUsd: number;
    arrUsd: number;
    arpuUsd: number;
    cashBalanceUsd: number;
    openingCashBalanceUsd: number;
    cumulativeInflowUsd: number;
    cumulativeOutflowUsd: number;
    grossBurnRateUsd: number;
    netBurnRateUsd: number;
    monthlySurplusUsd: number;
    isCashFlowPositive: boolean;
    runwayMonths: number | null;
    zeroRevenueRunwayMonths: number | null;
    financialChurnRatePct: number;
    churnedMrrUsd: number;
    logoChurnRatePct: number;
    churnedSubscribersCount: number;
    delinquencyUsd: number;
    delinquencyRatePct: number;
    delinquencyCount: number;
    pendingPaymentsCount: number;
    pendingPaymentsUsd: number;
    failedPaymentsCount: number;
    failedPaymentsUsd: number;
    overdueInvoicesCount: number;
    overdueInvoicesUsd: number;
    succeededPaymentsCount: number;
    succeededPaymentsUsd: number;
    allTimeSucceededUsd: number;
    avgTicketUsd: number;
    paymentSuccessRatePct: number;
}

const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));
const round1 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(1));

export function computeCfoHealthMetrics(input: CfoMetricsInput): CfoHealthMetrics {
    const mrrUsd = round2(Math.max(0, input.mrrUsd));
    const arrUsd = round2(mrrUsd * 12);
    const arpuUsd =
        input.activePaidSubscribers > 0
            ? round2(mrrUsd / input.activePaidSubscribers)
            : 0;

    const feeRatio = Math.max(0, Math.min(0.3, (input.gatewayFeePercent || 0) / 100));
    const allTimeGatewayFees = round2(input.allTimeSucceededUsd * feeRatio);
    const cumulativeInflowUsd = round2(input.allTimeSucceededUsd);
    const cumulativeOutflowUsd = round2(
        input.allTimePaidExpensesUsd + input.allTimePaidPayoutsUsd + allTimeGatewayFees,
    );
    const cashBalanceUsd = round2(
        input.openingCashBalanceUsd + cumulativeInflowUsd - cumulativeOutflowUsd,
    );

    const currentMonthFees = round2(input.currentMonthRevenueUsd * feeRatio);
    const grossBurnRateUsd = round2(
        Math.max(
            0,
            input.monthlyRecurringExpensesUsd +
                input.monthlyOneTimeExpensesUsd +
                input.monthlyFixedSalariesUsd +
                currentMonthFees,
        ),
    );
    const netBurnDiff = grossBurnRateUsd - input.currentMonthRevenueUsd;
    const isCashFlowPositive = netBurnDiff <= 0;
    const netBurnRateUsd = isCashFlowPositive ? 0 : round2(netBurnDiff);
    const monthlySurplusUsd = isCashFlowPositive ? round2(Math.abs(netBurnDiff)) : 0;

    const runwayMonths =
        netBurnRateUsd > 0 && cashBalanceUsd > 0
            ? round1(cashBalanceUsd / netBurnRateUsd)
            : netBurnRateUsd > 0
              ? 0
              : null;

    const zeroRevenueRunwayMonths =
        grossBurnRateUsd > 0 && cashBalanceUsd > 0
            ? round1(cashBalanceUsd / grossBurnRateUsd)
            : grossBurnRateUsd > 0
              ? 0
              : null;

    const churnBaseMrr = mrrUsd + Math.max(0, input.churnedMrrUsd);
    const financialChurnRatePct =
        churnBaseMrr > 0 ? round2((input.churnedMrrUsd / churnBaseMrr) * 100) : 0;

    const logoBase = input.activePaidSubscribers + input.churnedSubscribersCount;
    const logoChurnRatePct =
        logoBase > 0 ? round2((input.churnedSubscribersCount / logoBase) * 100) : 0;

    const delinquencyUsd = round2(
        Math.max(0, input.periodPendingUsd + input.periodFailedUsd + input.overdueInvoicesUsd),
    );
    const delinquencyCount =
        input.periodPendingCount + input.periodFailedCount + input.overdueInvoicesCount;

    const totalAttemptedUsd = input.periodSucceededUsd + delinquencyUsd;
    const delinquencyRatePct =
        totalAttemptedUsd > 0 ? round2((delinquencyUsd / totalAttemptedUsd) * 100) : 0;

    const totalAttemptedCount =
        input.periodSucceededCount + input.periodPendingCount + input.periodFailedCount;
    const paymentSuccessRatePct =
        totalAttemptedCount > 0
            ? round2((input.periodSucceededCount / totalAttemptedCount) * 100)
            : 100;

    const avgTicketUsd =
        input.periodSucceededCount > 0
            ? round2(input.periodSucceededUsd / input.periodSucceededCount)
            : 0;

    return {
        mrrUsd,
        arrUsd,
        arpuUsd,
        cashBalanceUsd,
        openingCashBalanceUsd: round2(input.openingCashBalanceUsd),
        cumulativeInflowUsd,
        cumulativeOutflowUsd,
        grossBurnRateUsd,
        netBurnRateUsd,
        monthlySurplusUsd,
        isCashFlowPositive,
        runwayMonths,
        zeroRevenueRunwayMonths,
        financialChurnRatePct,
        churnedMrrUsd: round2(input.churnedMrrUsd),
        logoChurnRatePct,
        churnedSubscribersCount: input.churnedSubscribersCount,
        delinquencyUsd,
        delinquencyRatePct,
        delinquencyCount,
        pendingPaymentsCount: input.periodPendingCount,
        pendingPaymentsUsd: round2(input.periodPendingUsd),
        failedPaymentsCount: input.periodFailedCount,
        failedPaymentsUsd: round2(input.periodFailedUsd),
        overdueInvoicesCount: input.overdueInvoicesCount,
        overdueInvoicesUsd: round2(input.overdueInvoicesUsd),
        succeededPaymentsCount: input.periodSucceededCount,
        succeededPaymentsUsd: round2(input.periodSucceededUsd),
        allTimeSucceededUsd: round2(input.allTimeSucceededUsd),
        avgTicketUsd,
        paymentSuccessRatePct,
    };
}

export interface CalendarDayBucket {
    date: string;
    day: number;
    dayOfWeek: number;
    realizedUsd: number;
    realizedCount: number;
    realizedItems: Array<{
        id: string;
        customerName: string;
        customerEmail: string;
        tier: string;
        cycle: string;
        amountUsd: number;
        paymentMethod: string;
        type: string;
    }>;
    scheduledRevenueUsd: number;
    scheduledCount: number;
    scheduledItems: Array<{
        id: string;
        kind: 'RENEWAL' | 'INVOICE';
        customerName: string;
        customerEmail: string;
        tier: string;
        amountUsd: number;
        status: string;
    }>;
    expensesUsd: number;
    expensesItems: Array<{
        id: string;
        kind: 'EXPENSE' | 'PAYOUT';
        title: string;
        category: string;
        amountUsd: number;
        status: string;
    }>;
    netDayUsd: number;
}

export function buildEarningsCalendarMonth(params: {
    monthKey: string;
    realizedItemsByDate: Map<string, CalendarDayBucket['realizedItems']>;
    scheduledItemsByDate: Map<string, CalendarDayBucket['scheduledItems']>;
    expensesItemsByDate: Map<string, CalendarDayBucket['expensesItems']>;
    monthlyGoalUsd: number;
}) {
    const [yearStr, monthStr] = params.monthKey.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

    const days: CalendarDayBucket[] = [];
    let totalRealizedUsd = 0;
    let totalScheduledUsd = 0;
    let totalExpensesUsd = 0;
    let bestDay: { date: string; amountUsd: number } | null = null;

    for (let d = 1; d <= daysInMonth; d++) {
        const dd = String(d).padStart(2, '0');
        const dateKey = `${params.monthKey}-${dd}`;
        const dt = new Date(Date.UTC(year, monthIdx, d));
        const dayOfWeek = dt.getUTCDay();

        const realizedItems = params.realizedItemsByDate.get(dateKey) || [];
        const scheduledItems = params.scheduledItemsByDate.get(dateKey) || [];
        const expensesItems = params.expensesItemsByDate.get(dateKey) || [];

        const realizedUsd = round2(realizedItems.reduce((s, i) => s + i.amountUsd, 0));
        const scheduledRevenueUsd = round2(
            scheduledItems.reduce((s, i) => s + i.amountUsd, 0),
        );
        const expensesUsd = round2(expensesItems.reduce((s, i) => s + i.amountUsd, 0));
        const netDayUsd = round2(realizedUsd - expensesUsd);

        totalRealizedUsd = round2(totalRealizedUsd + realizedUsd);
        totalScheduledUsd = round2(totalScheduledUsd + scheduledRevenueUsd);
        totalExpensesUsd = round2(totalExpensesUsd + expensesUsd);

        if (!bestDay || realizedUsd > bestDay.amountUsd) {
            bestDay = { date: dateKey, amountUsd: realizedUsd };
        }

        days.push({
            date: dateKey,
            day: d,
            dayOfWeek,
            realizedUsd,
            realizedCount: realizedItems.length,
            realizedItems,
            scheduledRevenueUsd,
            scheduledCount: scheduledItems.length,
            scheduledItems,
            expensesUsd,
            expensesItems,
            netDayUsd,
        });
    }

    // Group into Monday-first weeks
    const weeks: Array<{
        weekIndex: number;
        startDate: string;
        endDate: string;
        realizedUsd: number;
        scheduledRevenueUsd: number;
        expensesUsd: number;
        netUsd: number;
    }> = [];

    let curWeekDays: CalendarDayBucket[] = [];
    for (const day of days) {
        curWeekDays.push(day);
        if (day.dayOfWeek === 0 || day.day === daysInMonth) {
            const realized = round2(curWeekDays.reduce((s, x) => s + x.realizedUsd, 0));
            const scheduled = round2(
                curWeekDays.reduce((s, x) => s + x.scheduledRevenueUsd, 0),
            );
            const expenses = round2(curWeekDays.reduce((s, x) => s + x.expensesUsd, 0));
            weeks.push({
                weekIndex: weeks.length + 1,
                startDate: curWeekDays[0].date,
                endDate: curWeekDays[curWeekDays.length - 1].date,
                realizedUsd: realized,
                scheduledRevenueUsd: scheduled,
                expensesUsd: expenses,
                netUsd: round2(realized - expenses),
            });
            curWeekDays = [];
        }
    }

    const projectedNetUsd = round2(totalRealizedUsd + totalScheduledUsd - totalExpensesUsd);
    const goalProgressPct =
        params.monthlyGoalUsd > 0
            ? round1((totalRealizedUsd / params.monthlyGoalUsd) * 100)
            : 0;

    return {
        monthKey: params.monthKey,
        days,
        weeks,
        summary: {
            totalRealizedUsd,
            totalScheduledRemainingUsd: totalScheduledUsd,
            totalExpensesUsd,
            projectedNetUsd,
            bestDay: bestDay && bestDay.amountUsd > 0 ? bestDay : null,
            dailyAverageUsd: daysInMonth > 0 ? round2(totalRealizedUsd / daysInMonth) : 0,
            monthlyGoalUsd: round2(params.monthlyGoalUsd),
            goalProgressPct,
        },
    };
}

@Injectable()
export class AdminFinanceService implements OnModuleInit {
    private readonly logger = new Logger(AdminFinanceService.name);

    constructor(
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
        @InjectRepository(SubscriptionPlanConfig)
        private readonly planConfigRepo: Repository<SubscriptionPlanConfig>,
        @InjectRepository(SubscriptionRenewalInvoice)
        private readonly renewalInvoiceRepo: Repository<SubscriptionRenewalInvoice>,
        @InjectRepository(PaymentEntity)
        private readonly paymentRepo: Repository<PaymentEntity>,
        @InjectRepository(CryptoPaymentSession)
        private readonly cryptoSessionRepo: Repository<CryptoPaymentSession>,
        @InjectRepository(PixPaymentSession)
        private readonly pixSessionRepo: Repository<PixPaymentSession>,
        @InjectRepository(UserEntity)
        private readonly userRepo: Repository<UserEntity>,
        @InjectRepository(FinanceMonthlySettingEntity)
        private readonly settingRepo: Repository<FinanceMonthlySettingEntity>,
        @InjectRepository(CompanyExpenseEntity)
        private readonly expenseRepo: Repository<CompanyExpenseEntity>,
        @InjectRepository(CompanyMemberEntity)
        private readonly memberRepo: Repository<CompanyMemberEntity>,
        @InjectRepository(CompanyMonthlyPayoutEntity)
        private readonly payoutRepo: Repository<CompanyMonthlyPayoutEntity>,
        private readonly exchangeRateService: ExchangeRateService,
        private readonly subscriptionService: SubscriptionService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
        @Optional() private readonly financialLedgerService?: FinancialLedgerService,
    ) {}

    async onModuleInit() {
        try {
            await this.settingRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "finance_monthly_settings" (
                    "month_key" character varying(10) NOT NULL,
                    "monthly_goal_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "gateway_fee_percent" numeric(5,2) NOT NULL DEFAULT 3.5,
                    "opening_cash_balance_usd" numeric(14,2) NOT NULL DEFAULT 0,
                    "executive_note" text,
                    "updated_by" character varying(160),
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_finance_monthly_settings" PRIMARY KEY ("month_key")
                )
            `);
            await this.settingRepo.manager.query(`
                ALTER TABLE "finance_monthly_settings"
                ADD COLUMN IF NOT EXISTS "kpi_reset_at" TIMESTAMP WITH TIME ZONE
            `);
            const globalRow = await this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } });
            if (!globalRow) {
                await this.settingRepo.save(
                    this.settingRepo.create({
                        monthKey: 'GLOBAL',
                        monthlyGoalUsd: 0,
                        gatewayFeePercent: 3.5,
                        openingCashBalanceUsd: 0,
                        updatedBy: 'system_seed',
                    }),
                );
            }
        } catch (err: any) {
            this.logger.warn(`AdminFinanceService DDL warning: ${err?.message || err}`);
        }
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

    private inferPaymentMethod(sub: Subscription): string {
        const raw = String(sub.paymentMethod || '').trim().toLowerCase();
        if (
            raw &&
            [
                'mpesa',
                'emola',
                'card',
                'payfast',
                'pix',
                'crypto',
                'mb_way',
                'satispay',
                'bancontact',
                'eps',
                'amazon_pay',
                'referral_credits',
                'admin_manual',
                'trial',
            ].includes(raw)
        ) {
            return raw;
        }
        const ref = String(sub.paymentReference || '').toLowerCase();
        if (ref.includes('mpesa')) return 'mpesa';
        if (ref.includes('emola')) return 'emola';
        if (ref.includes('payfast')) return 'payfast';
        if (ref.includes('pix')) return 'pix';
        if (ref.includes('crypto')) return 'crypto';
        if (ref.startsWith('trial') || ref.startsWith('admin')) return ref.startsWith('trial') ? 'trial' : 'admin_manual';
        return raw || 'card';
    }

    private inferPaymentGateway(sub: Subscription, method: string): string {
        return resolveAuthoritativeGateway(sub, method);
    }

    private formatGatewayLabel(gateway: string): string {
        const map: Record<string, string> = {
            stripe: 'Stripe',
            epay: 'ePay (Moçambique)',
            nowpayments: 'NOWPayments (Crypto)',
            debitopay: 'DebitoPay',
            hubbly: 'Hubbly (PIX Legado)',
            internal: 'Interno / Manual',
            legacy: 'Legado',
        };
        const key = String(gateway || '').trim().toLowerCase();
        return map[key] || key.toUpperCase() || 'Desconhecido';
    }

    private isTrialSubscription(sub: Subscription): boolean {
        return isTrialSubscription(sub);
    }

    private isFreeTierSubscription(sub: Subscription): boolean {
        return isManualOrFreeTierSubscription(sub);
    }

    private isNonPaidRevenue(sub: Subscription): boolean {
        return isNonPaidRevenueSubscription(sub);
    }

    private mapSubscriptionStatus(
        status: SubscriptionStatus,
        isTrial: boolean,
        isFreeTier = false,
    ): UnifiedTransactionRow['status'] {
        if (isTrial && (status === SubscriptionStatus.ACTIVE || status === SubscriptionStatus.APPROVED)) {
            return 'TRIAL';
        }
        if (isFreeTier && (status === SubscriptionStatus.ACTIVE || status === SubscriptionStatus.APPROVED)) {
            return 'FREE_TIER';
        }
        if (status === SubscriptionStatus.ACTIVE || status === SubscriptionStatus.APPROVED) {
            return 'PAID';
        }
        if (status === SubscriptionStatus.SCHEDULED) {
            return 'SCHEDULED';
        }
        if (status === SubscriptionStatus.APPROVAL_PENDING) {
            return 'PENDING';
        }
        if (status === SubscriptionStatus.EXPIRED) {
            return 'EXPIRED';
        }
        return 'CANCELLED';
    }

    private isSucceededPaymentRow(status?: string | null): boolean {
        const s = String(status || '').trim().toLowerCase();
        return ['aprovada', 'approved', 'paid', 'completed', 'active'].includes(s);
    }

    private isFailedPaymentRow(status?: string | null): boolean {
        const s = String(status || '').trim().toLowerCase();
        return ['falhou', 'failed', 'cancelled', 'canceled', 'rejected', 'expired', 'recusada'].includes(s);
    }

    private getSubAmountUsd(sub: Subscription): number {
        return resolveSubscriptionPaidAmountUsd(sub, (cfg, cycle) =>
            this.subscriptionService.getAmountUsd(cfg, cycle),
        );
    }

    private formatMethodLabel(method: string): string {
        const map: Record<string, string> = {
            mpesa: 'M-Pesa',
            emola: 'e-Mola',
            card: 'Visa / Mastercard',
            payfast: 'PayFast',
            pix: 'PIX (BRL)',
            crypto: 'Cripto (USDT)',
            mb_way: 'MB WAY (PT)',
            satispay: 'Satispay (IT)',
            bancontact: 'Bancontact (BE)',
            eps: 'EPS (AT)',
            amazon_pay: 'Amazon Pay',
            referral_credits: 'Créditos Afiliado',
            admin_manual: 'Manual / CRM',
            trial: 'Trial Gratuito',
        };
        return map[method] || method.toUpperCase();
    }

    async buildUnifiedLedger(ratesMap?: Record<string, number>): Promise<{
        rows: UnifiedTransactionRow[];
        subscriptions: Subscription[];
        invoices: SubscriptionRenewalInvoice[];
        legacyPayments: PaymentEntity[];
        rates: Record<string, number>;
    }> {
        const rates = ratesMap || (await this.exchangeRateService.getRatesMap());
        const [subscriptions, invoices, legacyPayments, cryptoSessions, pixSessions, frozenLedgerMap] =
            await Promise.all([
                this.subscriptionRepo.find({
                    relations: ['user', 'planConfig'],
                    order: { createdAt: 'DESC' },
                }),
                this.renewalInvoiceRepo.find({
                    order: { createdAt: 'DESC' },
                }),
                this.paymentRepo.find({
                    order: { dataHora: 'DESC' },
                }),
                this.cryptoSessionRepo.find(),
                this.pixSessionRepo.find(),
                this.financialLedgerService
                    ? this.financialLedgerService.getFrozenSnapshotsBySubscriptionIds().catch(() => null)
                    : Promise.resolve(null),
            ]);

        const usersMap = new Map<string, UserEntity>();
        for (const s of subscriptions) {
            if (s.user) usersMap.set(s.userId, s.user);
        }
        const missingUserIds = Array.from(
            new Set(
                invoices
                    .map((i) => i.userId)
                    .filter((uid) => uid && !usersMap.has(uid)),
            ),
        );
        if (missingUserIds.length > 0) {
            const extraUsers = await this.userRepo.findByIds(missingUserIds);
            for (const u of extraUsers) usersMap.set(u.id, u);
        }

        const cryptoBySub = new Map<string, CryptoPaymentSession>();
        for (const c of cryptoSessions) cryptoBySub.set(c.subscriptionId, c);
        const pixBySub = new Map<string, PixPaymentSession>();
        for (const p of pixSessions) pixBySub.set(p.subscriptionId, p);

        // Classify subscription history per user (NEW / RENEWAL / UPGRADE)
        const tierRank: Record<string, number> = {
            FREE: 0,
            BASIC: 1,
            BASICO: 1,
            PRO: 2,
            PREMIUM: 3,
        };
        const subsByUser = new Map<string, Subscription[]>();
        for (const s of subscriptions) {
            const arr = subsByUser.get(s.userId) || [];
            arr.push(s);
            subsByUser.set(s.userId, arr);
        }
        const txTypeMap = new Map<string, UnifiedTransactionRow['transactionType']>();
        for (const [, userSubs] of subsByUser.entries()) {
            const sorted = [...userSubs].sort(
                (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
            );
            let maxRank = 0;
            let seenPaid = false;
            for (const s of sorted) {
                if (this.isTrialSubscription(s)) {
                    txTypeMap.set(s.id, 'TRIAL');
                    continue;
                }
                if (this.isFreeTierSubscription(s)) {
                    txTypeMap.set(s.id, 'FREE_TIER');
                    continue;
                }
                const rank = tierRank[String(s.planConfig?.tier || 'BASIC').toUpperCase()] ?? 1;
                if (!seenPaid) {
                    txTypeMap.set(s.id, 'NEW');
                    if (
                        !this.isNonPaidRevenue(s) &&
                        (s.status === SubscriptionStatus.ACTIVE ||
                            s.status === SubscriptionStatus.APPROVED ||
                            s.status === SubscriptionStatus.EXPIRED)
                    ) {
                        seenPaid = true;
                        maxRank = Math.max(maxRank, rank);
                    }
                } else if (rank > maxRank) {
                    txTypeMap.set(s.id, 'UPGRADE');
                    maxRank = rank;
                } else {
                    txTypeMap.set(s.id, 'RENEWAL');
                }
            }
        }

        const rows: UnifiedTransactionRow[] = [];
        const knownRefs = new Set<string>();

        for (const s of subscriptions) {
            if (s.paymentReference) knownRefs.add(s.paymentReference.trim().toLowerCase());
            if (s.externalTransactionId) knownRefs.add(s.externalTransactionId.trim().toLowerCase());

            const isTrial = this.isTrialSubscription(s);
            const isFreeTier = !isTrial && this.isFreeTierSubscription(s);
            const billingCategory = getSubscriptionBillingCategory(s);
            const isNonPaid = this.isNonPaidRevenue(s);
            const frozen = frozenLedgerMap?.get(s.id) || null;
            const method = isTrial ? 'trial' : this.inferPaymentMethod(s);
            const gateway =
                frozen?.paymentGateway ||
                resolveAuthoritativeGateway(s, method);
            const crypto = cryptoBySub.get(s.id);
            const pix = pixBySub.get(s.id);
            const amountUsd =
                isTrial || isFreeTier || isNonPaid
                    ? 0
                    : this.getSubAmountUsd(s) > 0
                      ? this.getSubAmountUsd(s)
                      : crypto
                        ? Number(crypto.fiatAmountUsd || 0)
                        : pix
                          ? Number(pix.amountUsd || 0)
                          : 0;
            const months = this.getCycleMonths(s.cycle);
            const monthlyEq =
                !isTrial && !isFreeTier && !isNonPaid && amountUsd > 0
                    ? round2(amountUsd / months)
                    : 0;

            let localAmount: number | null = null;
            let localCurrency: string | null = null;
            let fxRate: number | null = null;
            if (!isTrial && !isFreeTier && !isNonPaid && amountUsd > 0) {
                if (s.chargedAmount != null && s.chargedCurrency) {
                    localAmount = Number(s.chargedAmount);
                    localCurrency = s.chargedCurrency;
                    fxRate = s.fxRateUsed != null ? Number(s.fxRateUsed) : null;
                } else if (pix) {
                    localAmount = Number(pix.amountBrl || 0);
                    localCurrency = 'BRL';
                    fxRate = Number(pix.usdToBrlRate || rates.BRL || 5.8);
                } else if (crypto) {
                    localAmount = Number(crypto.cryptoAmount || 0);
                    localCurrency = crypto.cryptoCurrency;
                    fxRate = null;
                } else if (method === 'mpesa' || method === 'emola') {
                    fxRate = rates.MZN || 74;
                    localAmount = round2(amountUsd * fxRate);
                    localCurrency = 'MZN';
                } else if (method === 'payfast') {
                    fxRate = rates.ZAR || 18.2;
                    localAmount = round2(amountUsd * fxRate);
                    localCurrency = 'ZAR';
                } else if (['mb_way', 'satispay', 'bancontact', 'eps', 'amazon_pay'].includes(method)) {
                    fxRate = rates.EUR || 0.92;
                    localAmount = round2(amountUsd * fxRate);
                    localCurrency = 'EUR';
                }
            }

            const mappedStatus = this.mapSubscriptionStatus(s.status, isTrial, isFreeTier);
            const isPaidOrEnded =
                mappedStatus === 'PAID' ||
                mappedStatus === 'SCHEDULED' ||
                mappedStatus === 'TRIAL' ||
                mappedStatus === 'FREE_TIER' ||
                mappedStatus === 'EXPIRED';

            const mergedMeta: Record<string, any> | null =
                s.gatewayMetadata || crypto || pix
                    ? {
                          ...(s.gatewayMetadata || {}),
                          ...(crypto
                              ? {
                                    cryptoCurrency: crypto.cryptoCurrency,
                                    network: crypto.network,
                                    providerStatus: crypto.providerStatus,
                                }
                              : {}),
                          ...(pix
                              ? {
                                    payerDocumentMasked: pix.payerDocumentMasked,
                                    providerStatus: pix.providerStatus,
                                }
                              : {}),
                      }
                    : null;

            rows.push({
                id: `sub_${s.id}`,
                sourceType: 'SUBSCRIPTION',
                subscriptionId: s.id,
                invoiceId: null,
                userId: s.userId,
                customerName: s.user?.name || s.user?.username || 'Sem Nome',
                customerEmail: s.user?.email || '-',
                customerWhatsapp: s.user?.whatsapp || null,
                tier: s.planConfig?.tier || 'BASIC',
                cycle: s.cycle,
                transactionType: txTypeMap.get(s.id) || (isFreeTier ? 'FREE_TIER' : 'NEW'),
                amountUsd: round2(amountUsd),
                monthlyEquivalentUsd: monthlyEq,
                localAmount,
                localCurrency,
                fxRate,
                paymentMethod: method,
                paymentGateway: gateway,
                paymentReference: s.paymentReference || null,
                externalTransactionId: s.externalTransactionId || null,
                status: mappedStatus,
                isTrial,
                isFreeTier,
                billingCategory,
                ledgerEntryId: frozen?.ledgerEntryId || null,
                ledgerImmutable: Boolean(frozen),
                createdAt: new Date(s.createdAt).toISOString(),
                paidAt: !isTrial && !isFreeTier && !isNonPaid && isPaidOrEnded ? new Date(s.createdAt).toISOString() : null,
                expiresAt: s.currentPeriodEnd ? new Date(s.currentPeriodEnd).toISOString() : null,
                metadata: mergedMeta,
            });
        }

        // Add unpaid/expired/cancelled CRM & Renewal Invoices as separate pending/overdue ledger items
        for (const inv of invoices) {
            if (inv.status === RenewalInvoiceStatus.PAID) continue;
            const user = usersMap.get(inv.userId);
            const amountUsd = Number(inv.amountUsd || 0);
            const statusMap: Record<string, UnifiedTransactionRow['status']> = {
                PENDING: 'PENDING',
                EXPIRED: 'EXPIRED',
                CANCELLED: 'CANCELLED',
            };
            rows.push({
                id: `inv_${inv.id}`,
                sourceType: 'INVOICE',
                subscriptionId: inv.paidSubscriptionId || inv.subscriptionId || null,
                invoiceId: inv.id,
                userId: inv.userId,
                customerName: user?.name || user?.username || 'Cliente',
                customerEmail: user?.email || '-',
                customerWhatsapp: user?.whatsapp || null,
                tier: inv.tier,
                cycle: inv.cycle,
                transactionType: 'INVOICE',
                amountUsd: round2(amountUsd),
                monthlyEquivalentUsd: round2(amountUsd / this.getCycleMonths(inv.cycle)),
                localAmount: round2(amountUsd * (rates.MZN || 74)),
                localCurrency: 'MZN',
                fxRate: rates.MZN || 74,
                paymentMethod: inv.paymentMethod || 'admin_manual',
                paymentGateway: 'internal',
                paymentReference: inv.paymentReference || `INV-${inv.token.slice(0, 10).toUpperCase()}`,
                externalTransactionId: null,
                status: statusMap[inv.status] || 'PENDING',
                isTrial: false,
                isFreeTier: false,
                billingCategory: 'PAID',
                ledgerImmutable: false,
                createdAt: new Date(inv.createdAt).toISOString(),
                paidAt: null,
                expiresAt: inv.dueDate ? new Date(inv.dueDate).toISOString() : null,
                metadata: {
                    source: inv.source,
                    notes: inv.notes,
                    token: inv.token,
                },
            });
        }

        // Deduplicated legacy `payments` rows not present in `subscriptions` (excluding trial / $0 rows)
        for (const p of legacyPayments) {
            if (isTrialOrFreeLegacyPayment(p)) continue;
            const vendaKey = String(p.vendaId || '').trim().toLowerCase();
            if (vendaKey && knownRefs.has(vendaKey)) continue;

            const isPaid = this.isSucceededPaymentRow(p.status);
            const isFailed = this.isFailedPaymentRow(p.status);
            const status: UnifiedTransactionRow['status'] = isPaid
                ? 'PAID'
                : isFailed
                  ? 'FAILED'
                  : 'PENDING';
            const amountUsd = Number(p.preco || 0);

            rows.push({
                id: `pay_${p.id}`,
                sourceType: 'LEGACY_PAYMENT',
                subscriptionId: null,
                invoiceId: null,
                userId: null,
                customerName: p.nomeCliente || 'Cliente',
                customerEmail: p.email || '-',
                customerWhatsapp: null,
                tier: p.produto || 'PRO',
                cycle: 'MONTHLY',
                transactionType: 'DIRECT',
                amountUsd: round2(amountUsd),
                monthlyEquivalentUsd: round2(amountUsd),
                localAmount: round2(amountUsd * (rates.MZN || 74)),
                localCurrency: 'MZN',
                fxRate: rates.MZN || 74,
                paymentMethod: 'card',
                paymentGateway: 'legacy',
                paymentReference: p.vendaId,
                externalTransactionId: null,
                status,
                isTrial: false,
                isFreeTier: false,
                billingCategory: 'PAID',
                ledgerImmutable: false,
                createdAt: new Date(p.dataHora || p.createdAt).toISOString(),
                paidAt: isPaid ? new Date(p.dataHora || p.createdAt).toISOString() : null,
                expiresAt: null,
            });
        }

        rows.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );

        return { rows, subscriptions, invoices, legacyPayments, rates };
    }

    private resolveRangeBounds(
        range = 'this_month',
        startDate?: string,
        endDate?: string,
    ): { start: Date | null; end: Date | null } {
        const now = new Date();
        if (startDate || endDate) {
            return {
                start: startDate ? new Date(`${startDate}T00:00:00.000Z`) : null,
                end: endDate ? new Date(`${endDate}T23:59:59.999Z`) : null,
            };
        }
        if (range === 'all_time') return { start: null, end: null };
        if (range === 'this_year') {
            return {
                start: new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0)),
                end: now,
            };
        }
        if (range === 'last_90d') {
            return {
                start: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000),
                end: now,
            };
        }
        if (range === 'last_30d') {
            return {
                start: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
                end: now,
            };
        }
        // Default: this_month
        return {
            start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)),
            end: now,
        };
    }

    async getOverview(query: {
        range?: string;
        startDate?: string;
        endDate?: string;
    }) {
        const now = new Date();
        const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        const range = query.range || 'this_month';
        const { start, end } = this.resolveRangeBounds(range, query.startDate, query.endDate);

        const [
            ledger,
            totalUsers,
            globalSetting,
            monthSetting,
            expenses,
            members,
            payouts,
            ledgerSummary,
        ] = await Promise.all([
            this.buildUnifiedLedger(),
            this.userRepo.count(),
            this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } }),
            this.settingRepo.findOne({ where: { monthKey: currentMonthKey } }),
            this.expenseRepo.find({ where: { isActive: true } }),
            this.memberRepo.find({ where: { isActive: true } }),
            this.payoutRepo.find(),
            this.financialLedgerService
                ? this.financialLedgerService.getSummary().catch(() => null)
                : Promise.resolve(null),
        ]);

        const gatewayFeePercent = Number(
            monthSetting?.gatewayFeePercent ?? globalSetting?.gatewayFeePercent ?? 3.5,
        );
        const monthlyGoalUsd = Number(monthSetting?.monthlyGoalUsd ?? 0);
        const openingCashBalanceUsd = Number(globalSetting?.openingCashBalanceUsd ?? 0);
        const kpiResetAt = globalSetting?.kpiResetAt ? new Date(globalSetting.kpiResetAt) : null;
        const kpiResetTs =
            kpiResetAt && Number.isFinite(kpiResetAt.getTime()) ? kpiResetAt.getTime() : null;
        const isOnOrAfterReset = (value?: Date | string | null) => {
            if (kpiResetTs === null) return true;
            if (!value) return false;
            const ts = new Date(value).getTime();
            return Number.isFinite(ts) && ts >= kpiResetTs;
        };

        // Active MRR & active subscriber counts
        let mrrUsd = 0;
        let activePaidSubscribers = 0;
        let activeTrialSubscribers = 0;
        let activeFreeTierSubscribers = 0;
        const revenueByTierMap = new Map<
            string,
            { tier: string; activeCount: number; totalCount: number; revenueUsd: number; mrrUsd: number }
        >();

        for (const s of ledger.subscriptions) {
            if (kpiResetTs !== null && !isOnOrAfterReset(s.createdAt)) continue;
            const tier = String(s.planConfig?.tier || 'BASIC').toUpperCase();
            if (!revenueByTierMap.has(tier)) {
                revenueByTierMap.set(tier, {
                    tier,
                    activeCount: 0,
                    totalCount: 0,
                    revenueUsd: 0,
                    mrrUsd: 0,
                });
            }
            const tEntry = revenueByTierMap.get(tier)!;
            const isTrialOrZero =
                this.isTrialSubscription(s) ||
                this.isFreeTierSubscription(s) ||
                this.isNonPaidRevenue(s);
            if (!isTrialOrZero) {
                tEntry.totalCount += 1;
            }

            const isActive =
                (s.status === SubscriptionStatus.ACTIVE || s.status === SubscriptionStatus.APPROVED) &&
                (!s.currentPeriodEnd || new Date(s.currentPeriodEnd).getTime() > now.getTime());

            if (isActive) {
                if (this.isTrialSubscription(s)) {
                    activeTrialSubscribers += 1;
                } else if (this.isFreeTierSubscription(s)) {
                    activeFreeTierSubscribers += 1;
                } else if (!this.isNonPaidRevenue(s)) {
                    activePaidSubscribers += 1;
                    const amountUsd = this.getSubAmountUsd(s);
                    const monthlyEq = round2(amountUsd / this.getCycleMonths(s.cycle));
                    mrrUsd = round2(mrrUsd + monthlyEq);
                    tEntry.activeCount += 1;
                    tEntry.mrrUsd = round2(tEntry.mrrUsd + monthlyEq);
                }
            }
        }

        // Cumulative all-time succeeded USD & current month realized USD
        const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
        let allTimeSucceededUsd = 0;
        let currentMonthRevenueUsd = 0;

        // Period-scoped counters
        let periodSucceededUsd = 0;
        let periodSucceededCount = 0;
        let periodPendingUsd = 0;
        let periodPendingCount = 0;
        let periodFailedUsd = 0;
        let periodFailedCount = 0;
        let overdueInvoicesUsd = 0;
        let overdueInvoicesCount = 0;

        const revenueByMethodMap = new Map<
            string,
            { method: string; label: string; count: number; revenueUsd: number }
        >();
        const revenueByGatewayMap = new Map<
            string,
            { gateway: string; label: string; count: number; revenueUsd: number }
        >();
        const dailyMap = new Map<
            string,
            {
                date: string;
                revenueUsd: number;
                transactionsCount: number;
                newSubscriptions: number;
                renewals: number;
                upgrades: number;
            }
        >();

        const inRange = (iso: string) => {
            const ts = new Date(iso).getTime();
            if (start && ts < start.getTime()) return false;
            if (end && ts > end.getTime()) return false;
            return true;
        };

        for (const row of ledger.rows) {
            if (kpiResetTs !== null && !isOnOrAfterReset(row.createdAt)) continue;
            if (row.isTrial || row.isFreeTier) continue;
            if (row.sourceType === 'SUBSCRIPTION' && row.amountUsd <= 0) continue;

            const isSucceeded =
                row.sourceType === 'SUBSCRIPTION'
                    ? row.status === 'PAID' ||
                      row.status === 'SCHEDULED' ||
                      (row.status === 'EXPIRED' && row.amountUsd > 0)
                    : row.status === 'PAID';

            if (isSucceeded) {
                allTimeSucceededUsd = round2(allTimeSucceededUsd + row.amountUsd);
                if (new Date(row.createdAt).getTime() >= monthStart.getTime()) {
                    currentMonthRevenueUsd = round2(currentMonthRevenueUsd + row.amountUsd);
                }
            }

            if (!inRange(row.createdAt)) continue;

            const dayKey = row.createdAt.slice(0, 10);
            if (!dailyMap.has(dayKey)) {
                dailyMap.set(dayKey, {
                    date: dayKey,
                    revenueUsd: 0,
                    transactionsCount: 0,
                    newSubscriptions: 0,
                    renewals: 0,
                    upgrades: 0,
                });
            }
            const dayEntry = dailyMap.get(dayKey)!;

            if (row.sourceType === 'INVOICE') {
                if (row.status === 'PENDING' || row.status === 'EXPIRED') {
                    overdueInvoicesCount += 1;
                    overdueInvoicesUsd = round2(overdueInvoicesUsd + row.amountUsd);
                }
                continue;
            }

            if (isSucceeded) {
                periodSucceededCount += 1;
                periodSucceededUsd = round2(periodSucceededUsd + row.amountUsd);

                dayEntry.revenueUsd = round2(dayEntry.revenueUsd + row.amountUsd);
                dayEntry.transactionsCount += 1;
                if (row.transactionType === 'NEW') dayEntry.newSubscriptions += 1;
                else if (row.transactionType === 'RENEWAL') dayEntry.renewals += 1;
                else if (row.transactionType === 'UPGRADE') dayEntry.upgrades += 1;

                const mEntry = revenueByMethodMap.get(row.paymentMethod) || {
                    method: row.paymentMethod,
                    label: this.formatMethodLabel(row.paymentMethod),
                    count: 0,
                    revenueUsd: 0,
                };
                mEntry.count += 1;
                mEntry.revenueUsd = round2(mEntry.revenueUsd + row.amountUsd);
                revenueByMethodMap.set(row.paymentMethod, mEntry);

                const gwKey = row.paymentGateway || 'internal';
                const gwEntry = revenueByGatewayMap.get(gwKey) || {
                    gateway: gwKey,
                    label: this.formatGatewayLabel(gwKey),
                    count: 0,
                    revenueUsd: 0,
                };
                gwEntry.count += 1;
                gwEntry.revenueUsd = round2(gwEntry.revenueUsd + row.amountUsd);
                revenueByGatewayMap.set(gwKey, gwEntry);

                const tierKey = String(row.tier || 'BASIC').toUpperCase();
                if (revenueByTierMap.has(tierKey)) {
                    const t = revenueByTierMap.get(tierKey)!;
                    t.revenueUsd = round2(t.revenueUsd + row.amountUsd);
                }
            } else if (row.status === 'PENDING') {
                periodPendingCount += 1;
                periodPendingUsd = round2(periodPendingUsd + row.amountUsd);
            } else if (row.status === 'FAILED' || row.status === 'CANCELLED') {
                periodFailedCount += 1;
                periodFailedUsd = round2(periodFailedUsd + row.amountUsd);
            }
        }

        // Financial churn: paid subs that expired/cancelled in range whose user does NOT currently have an active paid sub
        const activePaidUsers = new Set(
            ledger.subscriptions
                .filter(
                    (s) =>
                        isOnOrAfterReset(s.createdAt) &&
                        !this.isTrialSubscription(s) &&
                        !this.isNonPaidRevenue(s) &&
                        (s.status === SubscriptionStatus.ACTIVE ||
                            s.status === SubscriptionStatus.APPROVED) &&
                        (!s.currentPeriodEnd ||
                            new Date(s.currentPeriodEnd).getTime() > now.getTime()),
                )
                .map((s) => s.userId),
        );

        let churnedMrrUsd = 0;
        const churnedUserSet = new Set<string>();
        for (const s of ledger.subscriptions) {
            if (!isOnOrAfterReset(s.createdAt)) continue;
            if (this.isNonPaidRevenue(s)) continue;
            if (activePaidUsers.has(s.userId)) continue;
            const endedAt = s.currentPeriodEnd || s.updatedAt || s.createdAt;
            const endedIso = new Date(endedAt).toISOString();
            const isEndedPaid =
                s.status === SubscriptionStatus.EXPIRED ||
                (s.status === SubscriptionStatus.CANCELLED && Boolean(s.currentPeriodEnd));
            if (isEndedPaid && isOnOrAfterReset(endedAt) && inRange(endedIso)) {
                if (!churnedUserSet.has(s.userId)) {
                    churnedUserSet.add(s.userId);
                    const amt = this.getSubAmountUsd(s);
                    churnedMrrUsd = round2(churnedMrrUsd + amt / this.getCycleMonths(s.cycle));
                }
            }
        }

        // Expenses & salaries for burn rate + cumulative cash balance
        const allTimePaidExpensesUsd = round2(
            expenses
                .filter(
                    (e) =>
                        e.status === 'PAID' &&
                        isOnOrAfterReset(e.updatedAt || e.createdAt),
                )
                .reduce((sum, e) => sum + Number(e.amountUsd || 0), 0),
        );
        const allTimePaidPayoutsUsd = round2(
            payouts
                .filter(
                    (p) =>
                        p.status === 'PAID' &&
                        isOnOrAfterReset(p.paidAt || p.updatedAt || p.createdAt),
                )
                .reduce((sum, p) => sum + Number(p.totalUsd || 0), 0),
        );
        const monthlyRecurringExpensesUsd = round2(
            expenses
                .filter(
                    (e) =>
                        e.recurrence === 'MONTHLY' &&
                        (!e.monthKey || e.monthKey <= currentMonthKey) &&
                        isOnOrAfterReset(e.updatedAt || e.createdAt),
                )
                .reduce((sum, e) => sum + Number(e.amountUsd || 0), 0),
        );
        const monthlyOneTimeExpensesUsd = round2(
            expenses
                .filter(
                    (e) =>
                        e.recurrence === 'ONE_TIME' &&
                        e.monthKey === currentMonthKey &&
                        isOnOrAfterReset(e.updatedAt || e.createdAt),
                )
                .reduce((sum, e) => sum + Number(e.amountUsd || 0), 0),
        );
        const monthlyFixedSalariesUsd = round2(
            members
                .filter((m) => isOnOrAfterReset(m.updatedAt || m.createdAt))
                .reduce((sum, m) => sum + Number(m.fixedSalaryUsd || 0), 0),
        );

        const kpis = computeCfoHealthMetrics({
            mrrUsd,
            activePaidSubscribers,
            openingCashBalanceUsd,
            allTimeSucceededUsd,
            allTimePaidExpensesUsd,
            allTimePaidPayoutsUsd,
            gatewayFeePercent,
            monthlyRecurringExpensesUsd,
            monthlyOneTimeExpensesUsd,
            monthlyFixedSalariesUsd,
            currentMonthRevenueUsd,
            periodSucceededUsd,
            periodSucceededCount,
            periodPendingUsd,
            periodPendingCount,
            periodFailedUsd,
            periodFailedCount,
            overdueInvoicesUsd,
            overdueInvoicesCount,
            churnedMrrUsd,
            churnedSubscribersCount: churnedUserSet.size,
        });

        const totalMethodUsd = Array.from(revenueByMethodMap.values()).reduce(
            (s, m) => s + m.revenueUsd,
            0,
        );
        const revenueByMethod = Array.from(revenueByMethodMap.values())
            .sort((a, b) => b.revenueUsd - a.revenueUsd)
            .map((m) => ({
                ...m,
                sharePct: totalMethodUsd > 0 ? round1((m.revenueUsd / totalMethodUsd) * 100) : 0,
            }));

        const totalGatewayUsd = Array.from(revenueByGatewayMap.values()).reduce(
            (s, g) => s + g.revenueUsd,
            0,
        );
        const revenueByGateway = Array.from(revenueByGatewayMap.values())
            .sort((a, b) => b.revenueUsd - a.revenueUsd)
            .map((g) => ({
                ...g,
                sharePct: totalGatewayUsd > 0 ? round1((g.revenueUsd / totalGatewayUsd) * 100) : 0,
            }));

        const revenueByTier = Array.from(revenueByTierMap.values()).sort(
            (a, b) => b.mrrUsd - a.mrrUsd,
        );

        const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
            a.date.localeCompare(b.date),
        );

        return {
            range,
            currency: 'USD',
            kpis: {
                ...kpis,
                realizedRevenueUsd: kpis.succeededPaymentsUsd,
                activePaidSubscribers,
                activeTrialSubscribers,
                activeFreeTierSubscribers,
                totalUsers,
            },
            ledgerIntegrity: ledgerSummary?.chainIntegrity || null,
            statuses: {
                succeeded: periodSucceededCount,
                pending: periodPendingCount,
                failed: periodFailedCount,
                overdueInvoices: overdueInvoicesCount,
            },
            revenueByMethod,
            revenueByGateway,
            revenueByTier,
            dailySeries,
            settings: {
                monthKey: currentMonthKey,
                monthlyGoalUsd,
                gatewayFeePercent,
                openingCashBalanceUsd,
                executiveNote: monthSetting?.executiveNote || globalSetting?.executiveNote || null,
                kpiResetAt: kpiResetAt ? kpiResetAt.toISOString() : null,
            },
            exchangeRates: ledger.rates,
        };
    }

    async listTransactions(query: {
        page?: number;
        limit?: number;
        search?: string;
        status?: string;
        method?: string;
        gateway?: string;
        tier?: string;
        type?: string;
        startDate?: string;
        endDate?: string;
    }) {
        const ledger = await this.buildUnifiedLedger();
        const search = String(query.search || '').trim().toLowerCase();
        const status = String(query.status || '').trim().toUpperCase();
        const method = String(query.method || '').trim().toLowerCase();
        const gateway = String(query.gateway || '').trim().toLowerCase();
        const tier = String(query.tier || '').trim().toUpperCase();
        const type = String(query.type || '').trim().toUpperCase();
        const startTs = query.startDate ? new Date(`${query.startDate}T00:00:00.000Z`).getTime() : null;
        const endTs = query.endDate ? new Date(`${query.endDate}T23:59:59.999Z`).getTime() : null;

        const filtered = ledger.rows.filter((r) => {
            if (status && status !== 'ALL' && r.status !== status) return false;
            if (method && method !== 'all' && r.paymentMethod !== method) return false;
            if (gateway && gateway !== 'all' && r.paymentGateway !== gateway) return false;
            if (tier && tier !== 'ALL' && String(r.tier || '').toUpperCase() !== tier) return false;
            if (type && type !== 'ALL' && r.transactionType !== type) return false;
            if (startTs || endTs) {
                const ts = new Date(r.createdAt).getTime();
                if (startTs && ts < startTs) return false;
                if (endTs && ts > endTs) return false;
            }
            if (search) {
                const hay = [
                    r.customerName,
                    r.customerEmail,
                    r.paymentReference || '',
                    r.externalTransactionId || '',
                    r.tier,
                    r.paymentMethod,
                    r.paymentGateway,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        let totalPaidUsd = 0;
        let totalPendingUsd = 0;
        let totalFailedUsd = 0;
        let paidCount = 0;
        let pendingCount = 0;
        let failedCount = 0;
        let freeTierCount = 0;
        let trialCount = 0;
        for (const r of filtered) {
            if (r.isTrial) {
                trialCount += 1;
                continue;
            }
            if (r.isFreeTier) {
                freeTierCount += 1;
                continue;
            }
            if (
                r.status === 'PAID' ||
                r.status === 'SCHEDULED' ||
                (r.sourceType === 'SUBSCRIPTION' && r.status === 'EXPIRED' && r.amountUsd > 0)
            ) {
                totalPaidUsd = round2(totalPaidUsd + r.amountUsd);
                paidCount += 1;
            } else if (r.status === 'PENDING') {
                totalPendingUsd = round2(totalPendingUsd + r.amountUsd);
                pendingCount += 1;
            } else if (r.status === 'FAILED' || r.status === 'CANCELLED') {
                totalFailedUsd = round2(totalFailedUsd + r.amountUsd);
                failedCount += 1;
            }
        }

        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(5, Number(query.limit) || 25));
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const items = filtered.slice((page - 1) * limit, page * limit);

        return {
            items,
            total,
            page,
            limit,
            totalPages,
            summary: {
                totalCount: total,
                totalPaidUsd,
                totalPendingUsd,
                totalFailedUsd,
                paidCount,
                pendingCount,
                failedCount,
                freeTierCount,
                trialCount,
            },
            exchangeRates: ledger.rates,
        };
    }

    async verifySubscriptionTransaction(subscriptionId: string) {
        const sub = await this.subscriptionRepo.findOne({ where: { id: subscriptionId } });
        if (!sub) {
            throw new NotFoundException('Assinatura/transação não encontrada.');
        }
        if (!sub.paymentReference) {
            return {
                found: true,
                status: sub.status,
                message: 'Esta transação não possui referência de gateway externo.',
            };
        }
        return this.subscriptionService.checkPaymentStatus(sub.paymentReference, sub.userId, {
            forceRemote: true,
        });
    }

    async reconcileSubscriptionTransaction(
        subscriptionId: string,
        dto: { paymentMethod?: string; reason?: string },
        adminEmail?: string,
        ip?: string | null,
    ) {
        const sub = await this.subscriptionRepo.findOne({
            where: { id: subscriptionId },
            relations: ['planConfig', 'user'],
        });
        if (!sub) {
            throw new NotFoundException('Assinatura/transação não encontrada.');
        }
        if (sub.status === SubscriptionStatus.ACTIVE) {
            return { success: true, alreadyActive: true, subscription: sub };
        }

        // Preserve original gateway attribution cleanly if null, and NEVER overwrite an existing gateway
        const originalGateway = resolveAuthoritativeGateway(
            sub,
            sub.paymentMethod || dto.paymentMethod,
        );
        const originalAttemptedAmountUsd =
            sub.amountUsd != null ? round2(Number(sub.amountUsd)) : 0;

        const now = new Date();
        const expiry = new Date(now);
        if (sub.cycle === SubscriptionCycle.BIENNIAL) expiry.setFullYear(now.getFullYear() + 2);
        else if (sub.cycle === SubscriptionCycle.YEARLY) expiry.setFullYear(now.getFullYear() + 1);
        else if (sub.cycle === SubscriptionCycle.QUARTERLY) expiry.setMonth(now.getMonth() + 3);
        else if (sub.cycle === SubscriptionCycle.BIWEEKLY) expiry.setDate(now.getDate() + 14);
        else if (sub.cycle === SubscriptionCycle.WEEKLY) expiry.setDate(now.getDate() + 7);
        else expiry.setMonth(now.getMonth() + 1);

        if (!sub.paymentGateway) {
            sub.paymentGateway = originalGateway;
        }
        sub.status = SubscriptionStatus.ACTIVE;
        sub.currentPeriodEnd = expiry;
        // Manual approval is recorded as Free Tier ($0.00) so finance metrics are never inflated
        sub.amountUsd = 0;
        sub.chargedAmount = 0;
        sub.chargedCurrency = 'USD';
        sub.gatewayMetadata = {
            ...(sub.gatewayMetadata || {}),
            originalGateway,
            originalMethod: sub.paymentMethod || null,
            originalAttemptedAmountUsd,
            billingCategory: 'FREE_TIER',
            manualApproval: true,
            manualGrant: true,
            reconciledManually: true,
            declaredMethod: dto.paymentMethod || sub.paymentMethod || null,
            approvedByAdmin: adminEmail || 'admin',
            approvalReason: dto.reason || 'Aprovação manual administrativa (Free Tier)',
            approvedAt: now.toISOString(),
        };
        if (!sub.paymentReference) {
            sub.paymentReference = `ADMIN_REC_${Date.now().toString(36).toUpperCase()}`;
        }
        const saved = await this.subscriptionRepo.save(sub);

        if (this.financialLedgerService) {
            await this.financialLedgerService
                .appendEntry({
                    entryKey: `manual_approval:sub:${sub.id}`,
                    eventType: 'MANUAL_APPROVAL',
                    billingCategory: 'FREE_TIER',
                    countsAsRevenue: false,
                    sourceType: 'SUBSCRIPTION',
                    subscriptionId: sub.id,
                    userId: sub.userId,
                    customerName: sub.user?.name || sub.user?.username || 'Cliente',
                    customerEmail: sub.user?.email || '-',
                    tier: sub.planConfig?.tier || 'BASIC',
                    cycle: sub.cycle,
                    paymentMethod: sub.paymentMethod || dto.paymentMethod || 'admin_manual',
                    paymentGateway: originalGateway,
                    paymentReference: saved.paymentReference,
                    externalTransactionId: sub.externalTransactionId || null,
                    nominalAmountUsd: originalAttemptedAmountUsd,
                    recognizedRevenueUsd: 0,
                    actorType: 'ADMIN',
                    actorEmail: adminEmail || 'admin',
                    notes: dto.reason || 'Aprovação manual administrativa (Free Tier · $0.00)',
                    occurredAt: now,
                })
                .catch(() => {});
        }

        await this.subscriptionService.invalidateUserPlanCaches?.(sub.userId)?.catch?.(() => {});
        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_RECONCILE_TRANSACTION',
            targetType: 'subscription',
            targetId: sub.id,
            ip: ip || null,
            details: {
                userId: sub.userId,
                tier: sub.planConfig?.tier,
                paymentMethod: sub.paymentMethod,
                originalGateway,
                billingCategory: 'FREE_TIER',
                recognizedRevenueUsd: 0,
                reason: dto.reason || null,
            },
        });

        return { success: true, billingCategory: 'FREE_TIER', subscription: saved };
    }

    async cancelSubscriptionTransaction(
        subscriptionId: string,
        reason?: string,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const sub = await this.subscriptionRepo.findOne({
            where: { id: subscriptionId },
            relations: ['planConfig', 'user'],
        });
        if (!sub) {
            throw new NotFoundException('Transação não encontrada.');
        }
        const preservedGateway = resolveAuthoritativeGateway(sub, sub.paymentMethod);
        if (!sub.paymentGateway) {
            sub.paymentGateway = preservedGateway;
        }
        sub.status = SubscriptionStatus.CANCELLED;
        const saved = await this.subscriptionRepo.save(sub);

        if (this.financialLedgerService) {
            await this.financialLedgerService
                .appendEntry({
                    entryKey: `cancel:sub:${sub.id}:${Date.now()}`,
                    eventType: 'CANCELLATION',
                    billingCategory: getSubscriptionBillingCategory(sub),
                    countsAsRevenue: false,
                    sourceType: 'SUBSCRIPTION',
                    subscriptionId: sub.id,
                    userId: sub.userId,
                    customerName: sub.user?.name || sub.user?.username || 'Cliente',
                    customerEmail: sub.user?.email || '-',
                    tier: sub.planConfig?.tier || 'BASIC',
                    cycle: sub.cycle,
                    paymentMethod: sub.paymentMethod || 'card',
                    paymentGateway: preservedGateway,
                    paymentReference: sub.paymentReference || null,
                    externalTransactionId: sub.externalTransactionId || null,
                    nominalAmountUsd: Number(sub.amountUsd || 0),
                    recognizedRevenueUsd: 0,
                    actorType: 'ADMIN',
                    actorEmail: adminEmail || 'admin',
                    notes: reason || 'Transação cancelada pelo admin no ledger financeiro',
                    occurredAt: new Date(),
                })
                .catch(() => {});
        }
        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_CANCEL_TRANSACTION',
            targetType: 'subscription',
            targetId: sub.id,
            ip: ip || null,
            details: { userId: sub.userId, reason: reason || null },
        });
        return { success: true, subscription: saved };
    }

    async refundSubscriptionTransaction(
        subscriptionId: string,
        reason?: string,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const result = await this.subscriptionService.adminRefundAndRevokeSubscription(
            subscriptionId,
            {
                reason,
                adminEmail,
            },
        );

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_REFUND_REVOKE_SUBSCRIPTION',
            targetType: 'subscription',
            targetId: subscriptionId,
            ip: ip || null,
            details: {
                userId: result.userId,
                refundedAmountUsd: result.refundedAmountUsd,
                refundedAt: result.refundedAt,
                reason: reason || null,
            },
        });

        return result;
    }

    async getEarningsCalendar(month?: string) {
        const now = new Date();
        const defaultMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        const monthKey = month && /^\d{4}-\d{2}$/.test(month) ? month : defaultMonthKey;

        const [ledger, setting, globalSetting, expenses, members, payouts] =
            await Promise.all([
                this.buildUnifiedLedger(),
                this.settingRepo.findOne({ where: { monthKey } }),
                this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } }),
                this.expenseRepo.find({ where: { isActive: true } }),
                this.memberRepo.find({ where: { isActive: true } }),
                this.payoutRepo.find({ where: { monthKey } }),
            ]);

        const [yearStr, mStr] = monthKey.split('-');
        const daysInMonth = new Date(Date.UTC(Number(yearStr), Number(mStr), 0)).getUTCDate();
        const clampDay = (d: number) => Math.min(Math.max(1, d || 1), daysInMonth);

        const realizedItemsByDate = new Map<string, CalendarDayBucket['realizedItems']>();
        const scheduledItemsByDate = new Map<string, CalendarDayBucket['scheduledItems']>();
        const expensesItemsByDate = new Map<string, CalendarDayBucket['expensesItems']>();

        for (const row of ledger.rows) {
            if (row.isTrial || row.isFreeTier || row.amountUsd <= 0) continue;
            const isRealized =
                row.sourceType === 'SUBSCRIPTION'
                    ? row.status === 'PAID' || row.status === 'SCHEDULED' || row.status === 'EXPIRED'
                    : row.status === 'PAID';
            if (isRealized && row.createdAt.startsWith(monthKey)) {
                const dateKey = row.createdAt.slice(0, 10);
                const list = realizedItemsByDate.get(dateKey) || [];
                list.push({
                    id: row.id,
                    customerName: row.customerName,
                    customerEmail: row.customerEmail,
                    tier: row.tier,
                    cycle: row.cycle,
                    amountUsd: row.amountUsd,
                    paymentMethod: row.paymentMethod,
                    type: row.transactionType,
                });
                realizedItemsByDate.set(dateKey, list);
            }
        }

        // Scheduled renewals from active paid subs ending in this month
        const usersById = new Map<string, UserEntity>();
        for (const s of ledger.subscriptions) {
            if (s.user) usersById.set(s.userId, s.user);
            if (this.isTrialSubscription(s) || this.isFreeTierSubscription(s) || this.isNonPaidRevenue(s)) continue;
            if (s.status !== SubscriptionStatus.ACTIVE && s.status !== SubscriptionStatus.APPROVED) {
                continue;
            }
            if (!s.currentPeriodEnd) continue;
            const endIso = new Date(s.currentPeriodEnd).toISOString();
            if (!endIso.startsWith(monthKey)) continue;
            const dateKey = endIso.slice(0, 10);
            const list = scheduledItemsByDate.get(dateKey) || [];
            list.push({
                id: `ren_${s.id}`,
                kind: 'RENEWAL',
                customerName: s.user?.name || s.user?.username || 'Assinante',
                customerEmail: s.user?.email || '-',
                tier: s.planConfig?.tier || 'BASIC',
                amountUsd: this.getSubAmountUsd(s),
                status: 'SCHEDULED',
            });
            scheduledItemsByDate.set(dateKey, list);
        }

        // Pending invoices due in this month
        for (const inv of ledger.invoices) {
            if (inv.status !== RenewalInvoiceStatus.PENDING) continue;
            const dueIso = new Date(inv.dueDate).toISOString();
            if (!dueIso.startsWith(monthKey)) continue;
            const dateKey = dueIso.slice(0, 10);
            const user = usersById.get(inv.userId);
            const list = scheduledItemsByDate.get(dateKey) || [];
            list.push({
                id: `inv_${inv.id}`,
                kind: 'INVOICE',
                customerName: user?.name || user?.username || 'Cliente',
                customerEmail: user?.email || '-',
                tier: inv.tier,
                amountUsd: round2(Number(inv.amountUsd || 0)),
                status: inv.status,
            });
            scheduledItemsByDate.set(dateKey, list);
        }

        // Expenses due in this month
        for (const exp of expenses) {
            const matchesMonth =
                exp.recurrence === 'MONTHLY'
                    ? !exp.monthKey || exp.monthKey <= monthKey
                    : exp.monthKey === monthKey;
            if (!matchesMonth) continue;
            const dd = String(clampDay(exp.dueDay)).padStart(2, '0');
            const dateKey = `${monthKey}-${dd}`;
            const list = expensesItemsByDate.get(dateKey) || [];
            list.push({
                id: `exp_${exp.id}`,
                kind: 'EXPENSE',
                title: exp.title,
                category: exp.category,
                amountUsd: round2(Number(exp.amountUsd || 0)),
                status: exp.status,
            });
            expensesItemsByDate.set(dateKey, list);
        }

        // Payroll payouts or active fixed salaries due in this month
        const payoutByMember = new Map<string, CompanyMonthlyPayoutEntity>();
        for (const p of payouts) payoutByMember.set(p.memberId, p);

        for (const m of members) {
            const p = payoutByMember.get(m.id);
            const amt = p ? Number(p.totalUsd || 0) : Number(m.fixedSalaryUsd || 0);
            if (amt <= 0) continue;
            const dd = String(clampDay(m.payoutDay)).padStart(2, '0');
            const dateKey = `${monthKey}-${dd}`;
            const list = expensesItemsByDate.get(dateKey) || [];
            list.push({
                id: `pay_${m.id}`,
                kind: 'PAYOUT',
                title: `${m.name} (${m.roleTitle})`,
                category: m.memberType,
                amountUsd: round2(amt),
                status: p?.status || 'PROJECTED',
            });
            expensesItemsByDate.set(dateKey, list);
        }

        const monthlyGoalUsd = Number(setting?.monthlyGoalUsd ?? globalSetting?.monthlyGoalUsd ?? 0);
        const calendar = buildEarningsCalendarMonth({
            monthKey,
            realizedItemsByDate,
            scheduledItemsByDate,
            expensesItemsByDate,
            monthlyGoalUsd,
        });

        return {
            ...calendar,
            currency: 'USD',
            gatewayFeePercent: Number(
                setting?.gatewayFeePercent ?? globalSetting?.gatewayFeePercent ?? 3.5,
            ),
            executiveNote: setting?.executiveNote || null,
            exchangeRates: ledger.rates,
        };
    }

    async updateSettings(
        dto: {
            monthKey?: string;
            monthlyGoalUsd?: number;
            gatewayFeePercent?: number;
            openingCashBalanceUsd?: number;
            executiveNote?: string;
        },
        adminEmail?: string,
        ip?: string | null,
    ) {
        const targetMonth = dto.monthKey || 'GLOBAL';
        let row = await this.settingRepo.findOne({ where: { monthKey: targetMonth } });
        if (!row) {
            row = this.settingRepo.create({
                monthKey: targetMonth,
                monthlyGoalUsd: 0,
                gatewayFeePercent: 3.5,
                openingCashBalanceUsd: 0,
            });
        }
        if (dto.monthlyGoalUsd !== undefined) row.monthlyGoalUsd = round2(dto.monthlyGoalUsd);
        if (dto.gatewayFeePercent !== undefined) row.gatewayFeePercent = round2(dto.gatewayFeePercent);
        if (dto.executiveNote !== undefined) row.executiveNote = dto.executiveNote || null;
        row.updatedBy = adminEmail || 'admin';
        const saved = await this.settingRepo.save(row);

        // Opening cash balance always lives on GLOBAL row so Treasury Balance stays coherent across months
        if (dto.openingCashBalanceUsd !== undefined) {
            let globalRow = await this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } });
            if (!globalRow) {
                globalRow = this.settingRepo.create({
                    monthKey: 'GLOBAL',
                    monthlyGoalUsd: 0,
                    gatewayFeePercent: 3.5,
                    openingCashBalanceUsd: 0,
                });
            }
            globalRow.openingCashBalanceUsd = round2(dto.openingCashBalanceUsd);
            globalRow.updatedBy = adminEmail || 'admin';
            await this.settingRepo.save(globalRow);
        }

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_UPDATE_SETTINGS',
            targetType: 'finance_settings',
            targetId: targetMonth,
            ip: ip || null,
            details: dto as any,
        });

        return saved;
    }

    async resetFinanceKpis(adminEmail?: string, ip?: string | null) {
        const now = new Date();
        let globalRow = await this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } });
        if (!globalRow) {
            globalRow = this.settingRepo.create({
                monthKey: 'GLOBAL',
                monthlyGoalUsd: 0,
                gatewayFeePercent: 3.5,
                openingCashBalanceUsd: 0,
            });
        }
        globalRow.kpiResetAt = now;
        globalRow.openingCashBalanceUsd = 0;
        globalRow.updatedBy = adminEmail || 'admin';
        await this.settingRepo.save(globalRow);

        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_KPIS_RESET',
            targetType: 'finance_settings',
            targetId: 'GLOBAL',
            ip: ip || null,
            details: {
                kpiResetAt: now.toISOString(),
                transactionsPreserved: true,
            },
        });

        const overview = await this.getOverview({ range: 'this_month' });
        return {
            success: true,
            kpiResetAt: now.toISOString(),
            transactionsPreserved: true,
            kpis: overview.kpis,
        };
    }

    async restoreFinanceKpis(adminEmail?: string, ip?: string | null) {
        const globalRow = await this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } });
        if (globalRow) {
            globalRow.kpiResetAt = null;
            globalRow.updatedBy = adminEmail || 'admin';
            await this.settingRepo.save(globalRow);
        }

        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});

        void this.adminAuditService?.record({
            adminEmail,
            action: 'FINANCE_KPIS_RESTORED',
            targetType: 'finance_settings',
            targetId: 'GLOBAL',
            ip: ip || null,
            details: { kpiResetAt: null },
        });

        const overview = await this.getOverview({ range: 'this_month' });
        return {
            success: true,
            kpiResetAt: null,
            kpis: overview.kpis,
        };
    }

    async getExchangeRatesAndPriceMatrix() {
        const [rates, ratesMap, plans] = await Promise.all([
            this.exchangeRateService.listRates(),
            this.exchangeRateService.getRatesMap(),
            this.planConfigRepo.find({ where: { isActive: true }, order: { monthlyPrice: 'ASC' } }),
        ]);

        const cycles: Array<{ cycle: SubscriptionCycle; label: string; months: number }> = [
            { cycle: SubscriptionCycle.WEEKLY, label: 'Semanal (7d)', months: 7 / 30 },
            { cycle: SubscriptionCycle.BIWEEKLY, label: 'Bissemanal (14d)', months: 14 / 30 },
            { cycle: SubscriptionCycle.MONTHLY, label: 'Mensal (30d)', months: 1 },
            { cycle: SubscriptionCycle.QUARTERLY, label: 'Trimestral (3m)', months: 3 },
            { cycle: SubscriptionCycle.YEARLY, label: 'Anual (12m)', months: 12 },
        ];

        const planPricingMatrix = plans.map((plan) => ({
            planId: plan.id,
            tier: plan.tier,
            monthlyBaseUsd: Number(plan.monthlyPrice || 0),
            cycles: cycles.map((c) => {
                const totalUsd = this.subscriptionService.getAmountUsd(plan, c.cycle);
                const effectiveMonthlyUsd = round2(totalUsd / c.months);
                return {
                    cycle: c.cycle,
                    label: c.label,
                    months: c.months,
                    totalUsd,
                    effectiveMonthlyUsd,
                    totalMzn: round2(totalUsd * (ratesMap.MZN || 74)),
                    totalBrl: round2(totalUsd * (ratesMap.BRL || 5.8)),
                    totalZar: round2(totalUsd * (ratesMap.ZAR || 18.2)),
                    totalEur: round2(totalUsd * (ratesMap.EUR || 0.92)),
                };
            }),
        }));

        return {
            baseCurrency: 'USD',
            rates,
            ratesMap,
            planPricingMatrix,
        };
    }

    async updateExchangeRate(
        code: string,
        dto: {
            mode?: 'AUTO' | 'MANUAL';
            manualRate?: number | null;
            spreadPercent?: number;
            isActive?: boolean;
            notes?: string;
            syncPlansMzn?: boolean;
        },
        adminEmail?: string,
        ip?: string | null,
    ) {
        const updated = await this.exchangeRateService.updateRate(code, dto, adminEmail);
        if (updated.code === 'MZN' && dto.syncPlansMzn) {
            const allPlans = await this.planConfigRepo.find();
            for (const plan of allPlans) {
                await this.subscriptionService.updatePlanConfig(plan.id, {
                    usdToMznRate: Number(updated.effectiveRate),
                });
            }
        }
        void this.adminAuditService?.record({
            adminEmail,
            action: 'UPDATE_EXCHANGE_RATE',
            targetType: 'currency',
            targetId: updated.code,
            ip: ip || null,
            details: {
                mode: updated.mode,
                effectiveRate: updated.effectiveRate,
                spreadPercent: updated.spreadPercent,
                syncPlansMzn: Boolean(dto.syncPlansMzn),
            },
        });
        return this.getExchangeRatesAndPriceMatrix();
    }

    async syncExchangeRates(adminEmail?: string, ip?: string | null) {
        const result = await this.exchangeRateService.syncMarketRates(adminEmail);
        void this.adminAuditService?.record({
            adminEmail,
            action: 'SYNC_EXCHANGE_RATES',
            targetType: 'currency',
            targetId: 'ALL',
            ip: ip || null,
            details: { provider: result.provider, syncedAt: result.syncedAt },
        });
        return {
            ...result,
            ...(await this.getExchangeRatesAndPriceMatrix()),
        };
    }

    async sanitizeTrialAndFinancialData(adminEmail?: string, ip?: string | null) {
        // 1. Normalize Trial subscriptions to $0.00 (without overwriting non-null payment_gateway)
        const trialUpdateResult = await this.subscriptionRepo.manager.query(
            `UPDATE "subscriptions"
             SET "amount_usd" = 0,
                 "charged_amount" = 0,
                 "charged_currency" = 'USD',
                 "payment_gateway" = COALESCE("payment_gateway", 'internal')
             WHERE (
                 LOWER(COALESCE("paymentMethod", '')) LIKE '%trial%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'trial%'
             )
             AND (
                 COALESCE("amount_usd", -1) <> 0
                 OR COALESCE("charged_amount", -1) <> 0
                 OR "payment_gateway" IS NULL
             )`,
        );

        // 2. Normalize Free Tier / Manual Grants & Manual Approvals to $0.00 (NEVER changing an existing payment_gateway!)
        const freeTierUpdateResult = await this.subscriptionRepo.manager.query(
            `UPDATE "subscriptions"
             SET "amount_usd" = 0,
                 "charged_amount" = 0,
                 "charged_currency" = 'USD',
                 "payment_gateway" = COALESCE("payment_gateway", 'internal')
             WHERE (
                 LOWER(COALESCE("paymentMethod", '')) IN ('admin_manual', 'manual', 'manual_approval', 'free_tier', 'free', 'complimentary', 'cortesia', 'comp', 'referral_credits', 'bonus')
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'admin_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'crm_paid_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'free_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'comp_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'manual_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'bonus_%'
                 OR LOWER(COALESCE("paymentReference", '')) LIKE 'ref_%'
                 OR ("gateway_metadata"->>'manualApproval') = 'true'
                 OR ("gateway_metadata"->>'manualGrant') = 'true'
                 OR ("gateway_metadata"->>'reconciledManually') = 'true'
                 OR UPPER(COALESCE("gateway_metadata"->>'billingCategory', '')) = 'FREE_TIER'
             )
             AND (
                 COALESCE("amount_usd", -1) <> 0
                 OR COALESCE("charged_amount", -1) <> 0
                 OR "payment_gateway" IS NULL
             )`,
        );

        // 3. Backfill missing historical gateway stamps (ONLY WHERE NULL) and append missing immutable ledger entries
        const backfillRes = this.financialLedgerService
            ? await this.financialLedgerService.backfillMissingEntries()
            : { stampedLegacyGateways: 0, backfilledEntries: 0 };

        const normalizedTrialCount = Number(trialUpdateResult?.[1] ?? 0);
        const normalizedFreeTierCount = Number(freeTierUpdateResult?.[1] ?? 0);
        await this.subscriptionService.invalidateFinancialStatsCache?.().catch?.(() => {});
        const overview = await this.getOverview({ range: 'this_month' });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'SANITIZE_TRIAL_FINANCE_DATA',
            targetType: 'finance_ledger',
            targetId: 'TRIAL_FREE_TIER_EXCLUSION',
            ip: ip || null,
            details: {
                normalizedTrialCount,
                normalizedFreeTierCount,
                stampedLegacyGateways: backfillRes.stampedLegacyGateways,
                backfilledLedgerCount: backfillRes.backfilledEntries,
                cleanMrrUsd: overview.kpis.mrrUsd,
                activePaidSubscribers: overview.kpis.activePaidSubscribers,
                activeTrialSubscribers: overview.kpis.activeTrialSubscribers,
                activeFreeTierSubscribers: overview.kpis.activeFreeTierSubscribers,
            },
        });

        return {
            success: true,
            normalizedTrialCount,
            normalizedFreeTierCount,
            stampedLegacyGateways: backfillRes.stampedLegacyGateways,
            backfilledLedgerCount: backfillRes.backfilledEntries,
            activePaidSubscribers: overview.kpis.activePaidSubscribers,
            activeTrialSubscribers: overview.kpis.activeTrialSubscribers,
            activeFreeTierSubscribers: overview.kpis.activeFreeTierSubscribers,
            cleanMrrUsd: overview.kpis.mrrUsd,
        };
    }

    async listImmutableLedger(query: {
        page?: number;
        limit?: number;
        search?: string;
        eventType?: string;
        billingCategory?: string;
        gateway?: string;
        startDate?: string;
        endDate?: string;
    }) {
        if (!this.financialLedgerService) {
            return {
                items: [],
                total: 0,
                page: 1,
                limit: 25,
                totalPages: 1,
                summary: {
                    totalEntries: 0,
                    paidRevenueUsd: 0,
                    refundedUsd: 0,
                    freeTierEvents: 0,
                    trialEvents: 0,
                },
                chainIntegrity: { valid: true, checked: 0 },
            };
        }
        return this.financialLedgerService.listEntries(query);
    }
}
