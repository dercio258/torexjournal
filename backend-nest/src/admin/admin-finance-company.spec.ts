import { computeEffectiveExchangeRate } from '../payment/exchange-rate.service';
import {
    buildEarningsCalendarMonth,
    computeCfoHealthMetrics,
} from './admin-finance.service';
import { computeCompanyWaterfallAndSplits } from './admin-company.service';
import {
    getSubscriptionBillingCategory,
    isManualOrFreeTierSubscription,
    isNonPaidRevenueSubscription,
    isTrialOrFreeLegacyPayment,
    isTrialSubscription,
    resolveAuthoritativeGateway,
    resolveSubscriptionPaidAmountUsd,
} from '../payment/subscription-revenue.util';
import {
    computeFinancialLedgerEntryHash,
    verifyLedgerChain,
} from '../payment/financial-ledger.service';
import { SubscriptionCycle } from '../payment/subscription.entity';

describe('Admin Finance, FX, CFO Health & Company Governance Math', () => {
    describe('computeEffectiveExchangeRate', () => {
        it('uses manualRate verbatim when mode is MANUAL', () => {
            const res = computeEffectiveExchangeRate({
                mode: 'MANUAL',
                manualRate: 76.5,
                marketRate: 63.9,
                spreadPercent: 10,
                fallbackRate: 74,
            });
            expect(res).toEqual({ effectiveRate: 76.5, source: 'admin_manual' });
        });

        it('applies spreadPercent on marketRate when mode is AUTO', () => {
            const res = computeEffectiveExchangeRate({
                mode: 'AUTO',
                manualRate: null,
                marketRate: 5.5,
                spreadPercent: 4,
                fallbackRate: 5.8,
            });
            expect(res).toEqual({ effectiveRate: 5.72, source: 'live_market' });
        });

        it('falls back cleanly when marketRate is absent', () => {
            const res = computeEffectiveExchangeRate({
                mode: 'AUTO',
                marketRate: null,
                spreadPercent: 0,
                fallbackRate: 18.2,
            });
            expect(res).toEqual({ effectiveRate: 18.2, source: 'fallback' });
        });
    });

    describe('computeCfoHealthMetrics', () => {
        it('computes MRR, Cash Balance, Burn Rate, Runway, Financial Churn, Delinquency & Approval Rate in USD', () => {
            const res = computeCfoHealthMetrics({
                mrrUsd: 1200,
                activePaidSubscribers: 60,
                openingCashBalanceUsd: 5000,
                allTimeSucceededUsd: 4000,
                allTimePaidExpensesUsd: 1000,
                allTimePaidPayoutsUsd: 500,
                gatewayFeePercent: 5, // 5% of 4000 = 200
                monthlyRecurringExpensesUsd: 800,
                monthlyOneTimeExpensesUsd: 200,
                monthlyFixedSalariesUsd: 1000,
                currentMonthRevenueUsd: 1000, // currentMonthFees = 50 -> grossBurn = 2050, netBurn = 1050
                periodSucceededUsd: 1000,
                periodSucceededCount: 40,
                periodPendingUsd: 150,
                periodPendingCount: 5,
                periodFailedUsd: 100,
                periodFailedCount: 5,
                overdueInvoicesUsd: 50,
                overdueInvoicesCount: 2,
                churnedMrrUsd: 300,
                churnedSubscribersCount: 15,
            });

            expect(res.mrrUsd).toBe(1200);
            expect(res.arrUsd).toBe(14400);
            expect(res.arpuUsd).toBe(20);

            // Cash balance: 5000 + 4000 - (1000 + 500 + 200) = 7300
            expect(res.cashBalanceUsd).toBe(7300);
            expect(res.grossBurnRateUsd).toBe(2050);
            expect(res.netBurnRateUsd).toBe(1050);
            expect(res.isCashFlowPositive).toBe(false);
            expect(res.runwayMonths).toBeCloseTo(7.0, 1);
            expect(res.zeroRevenueRunwayMonths).toBeCloseTo(3.6, 1);

            // Churn: 300 / (1200 + 300) = 20%
            expect(res.financialChurnRatePct).toBe(20);
            // Logo churn: 15 / (60 + 15) = 20%
            expect(res.logoChurnRatePct).toBe(20);

            // Delinquency: 150 + 100 + 50 = 300 over (1000 + 300) = 23.08%
            expect(res.delinquencyUsd).toBe(300);
            expect(res.delinquencyCount).toBe(12);
            expect(res.delinquencyRatePct).toBe(23.08);

            // Succeeded payments: 40 / (40 + 5 + 5) = 80%, avgTicket = 1000/40 = 25
            expect(res.paymentSuccessRatePct).toBe(80);
            expect(res.avgTicketUsd).toBe(25);
        });

        it('reports cash-flow positive (null runway) when revenue covers gross burn', () => {
            const res = computeCfoHealthMetrics({
                mrrUsd: 5000,
                activePaidSubscribers: 100,
                openingCashBalanceUsd: 2000,
                allTimeSucceededUsd: 5000,
                allTimePaidExpensesUsd: 500,
                allTimePaidPayoutsUsd: 500,
                gatewayFeePercent: 4,
                monthlyRecurringExpensesUsd: 500,
                monthlyOneTimeExpensesUsd: 0,
                monthlyFixedSalariesUsd: 500,
                currentMonthRevenueUsd: 5000, // fees = 200 -> gross burn = 1200 -> surplus = 3800
                periodSucceededUsd: 5000,
                periodSucceededCount: 100,
                periodPendingUsd: 0,
                periodPendingCount: 0,
                periodFailedUsd: 0,
                periodFailedCount: 0,
                overdueInvoicesUsd: 0,
                overdueInvoicesCount: 0,
                churnedMrrUsd: 0,
                churnedSubscribersCount: 0,
            });

            expect(res.isCashFlowPositive).toBe(true);
            expect(res.netBurnRateUsd).toBe(0);
            expect(res.monthlySurplusUsd).toBe(3800);
            expect(res.runwayMonths).toBeNull();
        });
    });

    describe('computeCompanyWaterfallAndSplits', () => {
        it('calculates waterfall, PARTNER_POOL, NET_PROFIT, GROSS_REVENUE and local FX payout', () => {
            const result = computeCompanyWaterfallAndSplits({
                grossRevenueUsd: 10000,
                gatewayFeePercent: 5, // 500
                expensesUsd: 1500,
                members: [
                    {
                        id: 'm1',
                        name: 'Sócio A',
                        memberType: 'PARTNER',
                        roleTitle: 'CEO',
                        fixedSalaryUsd: 1000,
                        profitSharePercent: 60,
                        shareBase: 'PARTNER_POOL',
                        payoutDay: 5,
                        preferredCurrency: 'MZN',
                        isActive: true,
                    },
                    {
                        id: 'm2',
                        name: 'Comercial B',
                        memberType: 'EMPLOYEE',
                        roleTitle: 'Vendas',
                        fixedSalaryUsd: 500,
                        profitSharePercent: 10,
                        shareBase: 'GROSS_REVENUE',
                        payoutDay: 5,
                        preferredCurrency: 'USD',
                        isActive: true,
                    },
                ],
                allocations: [
                    {
                        id: 'a1',
                        name: 'Pool Sócios',
                        category: 'PARTNER_POOL',
                        percentage: 50,
                        calculationBase: 'NET_PROFIT',
                        color: '#10b981',
                        isActive: true,
                    },
                    {
                        id: 'a2',
                        name: 'Reserva',
                        category: 'RESERVE',
                        percentage: 50,
                        calculationBase: 'NET_PROFIT',
                        color: '#3b82f6',
                        isActive: true,
                    },
                ],
                rates: { USD: 1, MZN: 74, BRL: 5.8, ZAR: 18.2, EUR: 0.92 },
            });

            // Net profit = 10000 - 500 - 1500 - (1000 + 500) = 6500
            expect(result.waterfall.gatewayFeesUsd).toBe(500);
            expect(result.waterfall.totalFixedSalariesUsd).toBe(1500);
            expect(result.waterfall.netProfitUsd).toBe(6500);
            expect(result.waterfall.partnerPoolUsd).toBe(3250);

            const socioA = result.members.find((m) => m.id === 'm1')!;
            // 60% of 3250 = 1950 + 1000 fixed = 2950 USD -> 2950 * 74 = 218300 MZN
            expect(socioA.shareAmountUsd).toBe(1950);
            expect(socioA.totalUsd).toBe(2950);
            expect(socioA.totalLocal).toBe(218300);

            const devB = result.members.find((m) => m.id === 'm2')!;
            // 10% of 10000 = 1000 + 500 fixed = 1500 USD
            expect(devB.shareAmountUsd).toBe(1000);
            expect(devB.totalUsd).toBe(1500);
        });
    });

    describe('buildEarningsCalendarMonth', () => {
        it('buckets daily realized USD, scheduled USD, expenses USD, and computes weekly totals', () => {
            const realizedMap = new Map<string, any[]>();
            realizedMap.set('2026-12-01', [
                {
                    id: '1',
                    customerName: 'Trader 1',
                    customerEmail: 't1@test.com',
                    tier: 'PRO',
                    cycle: 'MONTHLY',
                    amountUsd: 19.99,
                    paymentMethod: 'crypto',
                    type: 'NEW',
                },
            ]);
            realizedMap.set('2026-12-10', [
                {
                    id: '2',
                    customerName: 'Trader 2',
                    customerEmail: 't2@test.com',
                    tier: 'PREMIUM',
                    cycle: 'MONTHLY',
                    amountUsd: 39.99,
                    paymentMethod: 'mpesa',
                    type: 'RENEWAL',
                },
            ]);

            const scheduledMap = new Map<string, any[]>();
            scheduledMap.set('2026-12-15', [
                {
                    id: 's1',
                    kind: 'INVOICE',
                    customerName: 'Trader 3',
                    customerEmail: 't3@test.com',
                    tier: 'PRO',
                    amountUsd: 19.99,
                    status: 'PENDING',
                },
            ]);

            const expensesMap = new Map<string, any[]>();
            expensesMap.set('2026-12-05', [
                {
                    id: 'e1',
                    kind: 'PAYOUT',
                    title: 'Folha',
                    category: 'EMPLOYEE',
                    amountUsd: 500,
                    status: 'PROJECTED',
                },
            ]);

            const cal = buildEarningsCalendarMonth({
                monthKey: '2026-12',
                realizedItemsByDate: realizedMap,
                scheduledItemsByDate: scheduledMap,
                expensesItemsByDate: expensesMap,
                monthlyGoalUsd: 1000,
            });

            expect(cal.days).toHaveLength(31);
            expect(cal.summary.totalRealizedUsd).toBe(59.98);
            expect(cal.summary.totalScheduledRemainingUsd).toBe(19.99);
            expect(cal.summary.totalExpensesUsd).toBe(500);
            expect(cal.summary.bestDay).toEqual({ date: '2026-12-10', amountUsd: 39.99 });
            expect(cal.weeks.length).toBeGreaterThanOrEqual(4);
        });
    });

    describe('subscription-revenue trial exclusion helpers', () => {
        it('forces $0.00 revenue on TRIAL, free_trial, referral_credits, and $0/trial legacy rows', () => {
            expect(isTrialSubscription({ paymentMethod: 'TRIAL' })).toBe(true);
            expect(isTrialSubscription({ paymentReference: 'TRIAL_PRO_14D_999' })).toBe(true);
            expect(isNonPaidRevenueSubscription({ paymentMethod: 'referral_credits' })).toBe(true);
            expect(isNonPaidRevenueSubscription({ paymentMethod: 'stripe', amountUsd: 0 })).toBe(true);
            expect(
                resolveSubscriptionPaidAmountUsd(
                    {
                        paymentMethod: 'TRIAL',
                        cycle: SubscriptionCycle.MONTHLY,
                        planConfig: { monthlyPrice: 19.99 },
                    },
                    () => 19.99,
                ),
            ).toBe(0);
            expect(
                resolveSubscriptionPaidAmountUsd({
                    paymentMethod: 'card',
                    amountUsd: 19.99,
                    cycle: SubscriptionCycle.MONTHLY,
                }),
            ).toBe(19.99);
            expect(isTrialOrFreeLegacyPayment({ produto: 'Trial Gratuito PRO', preco: 99 })).toBe(true);
            expect(isTrialOrFreeLegacyPayment({ produto: 'Plano PRO', preco: 0 })).toBe(true);
            expect(isTrialOrFreeLegacyPayment({ produto: 'Plano PRO Mensal', preco: 19.99 })).toBe(false);
        });

        it('forces FREE_TIER and $0.00 recognized revenue on manual grants & manual approvals even with non-zero amountUsd', () => {
            const adminManualSub = {
                paymentMethod: 'ADMIN_MANUAL',
                paymentReference: 'ADMIN_PRO_1790000',
                amountUsd: 19.99,
                cycle: SubscriptionCycle.MONTHLY,
                planConfig: { monthlyPrice: 19.99 },
            };
            expect(isManualOrFreeTierSubscription(adminManualSub)).toBe(true);
            expect(getSubscriptionBillingCategory(adminManualSub)).toBe('FREE_TIER');
            expect(isNonPaidRevenueSubscription(adminManualSub)).toBe(true);
            expect(resolveSubscriptionPaidAmountUsd(adminManualSub, () => 19.99)).toBe(0);

            const manualApprovalSub = {
                paymentMethod: 'mpesa',
                paymentGateway: 'debitopay',
                paymentReference: 'ADMIN_REC_999',
                amountUsd: 39.99,
                gatewayMetadata: { manualApproval: true, reconciledManually: true },
                cycle: SubscriptionCycle.MONTHLY,
                planConfig: { monthlyPrice: 39.99 },
            };
            expect(isManualOrFreeTierSubscription(manualApprovalSub)).toBe(true);
            expect(getSubscriptionBillingCategory(manualApprovalSub)).toBe('FREE_TIER');
            expect(resolveSubscriptionPaidAmountUsd(manualApprovalSub, () => 39.99)).toBe(0);

            const crmPaidSub = {
                paymentMethod: 'mpesa',
                paymentReference: 'CRM_PAID_ABC123',
                amountUsd: 29.99,
                gatewayMetadata: { manualGrant: true },
            };
            expect(isManualOrFreeTierSubscription(crmPaidSub)).toBe(true);
            expect(getSubscriptionBillingCategory(crmPaidSub)).toBe('FREE_TIER');
            expect(resolveSubscriptionPaidAmountUsd(crmPaidSub)).toBe(0);
        });
    });

    describe('resolveAuthoritativeGateway (immutable legacy gateway resolution)', () => {
        it('maps legacy M-Pesa, e-Mola, Card, and PayFast with NULL paymentGateway to debitopay (never epay or stripe)', () => {
            expect(resolveAuthoritativeGateway({ paymentMethod: 'mpesa', paymentGateway: null })).toBe('debitopay');
            expect(resolveAuthoritativeGateway({ paymentMethod: 'emola', paymentGateway: null })).toBe('debitopay');
            expect(resolveAuthoritativeGateway({ paymentMethod: 'card', paymentGateway: null })).toBe('debitopay');
            expect(resolveAuthoritativeGateway({ paymentMethod: 'payfast', paymentGateway: null })).toBe('debitopay');
        });

        it('maps legacy PIX with NULL paymentGateway to hubbly', () => {
            expect(resolveAuthoritativeGateway({ paymentMethod: 'pix', paymentGateway: null })).toBe('hubbly');
        });

        it('preserves explicit paymentGateway verbatim without overwriting', () => {
            expect(resolveAuthoritativeGateway({ paymentMethod: 'mpesa', paymentGateway: 'epay' })).toBe('epay');
            expect(resolveAuthoritativeGateway({ paymentMethod: 'mpesa', paymentGateway: 'debitopay' })).toBe('debitopay');
            expect(resolveAuthoritativeGateway({ paymentMethod: 'card', paymentGateway: 'stripe' })).toBe('stripe');
        });

        it('detects Stripe from externalTransactionId prefixes and ePay from epayTransactionId metadata when gateway was null', () => {
            expect(
                resolveAuthoritativeGateway({
                    paymentMethod: 'card',
                    paymentGateway: null,
                    externalTransactionId: 'cs_test_abc123',
                }),
            ).toBe('stripe');
            expect(
                resolveAuthoritativeGateway({
                    paymentMethod: 'pix',
                    paymentGateway: null,
                    externalTransactionId: 'pi_3Abc123',
                }),
            ).toBe('stripe');
            expect(
                resolveAuthoritativeGateway({
                    paymentMethod: 'mpesa',
                    paymentGateway: null,
                    gatewayMetadata: { epayTransactionId: 'epay_123' },
                }),
            ).toBe('epay');
        });
    });

    describe('Immutable Financial Ledger hash-chain verification', () => {
        it('validates intact SHA-256 chain and detects tampering in paymentGateway or recognizedRevenueUsd', () => {
            const genesis = '0'.repeat(64);
            const t1 = '2026-12-01T10:00:00.000Z';
            const h1 = computeFinancialLedgerEntryHash({
                prevHash: genesis,
                occurredAt: t1,
                eventType: 'CHECKOUT_INITIATED',
                billingCategory: 'PAID',
                sourceType: 'SUBSCRIPTION',
                subscriptionId: 'sub-1',
                userId: 'user-1',
                paymentMethod: 'mpesa',
                paymentGateway: 'debitopay',
                paymentReference: 'TOREX1',
                nominalAmountUsd: 19.99,
                recognizedRevenueUsd: 0,
            });
            const t2 = '2026-12-01T10:05:00.000Z';
            const h2 = computeFinancialLedgerEntryHash({
                prevHash: h1,
                occurredAt: t2,
                eventType: 'MANUAL_APPROVAL',
                billingCategory: 'FREE_TIER',
                sourceType: 'SUBSCRIPTION',
                subscriptionId: 'sub-1',
                userId: 'user-1',
                paymentMethod: 'mpesa',
                paymentGateway: 'debitopay',
                paymentReference: 'TOREX1',
                nominalAmountUsd: 19.99,
                recognizedRevenueUsd: 0,
            });

            const entries = [
                {
                    id: 'e1',
                    prevHash: genesis,
                    entryHash: h1,
                    occurredAt: t1,
                    createdAt: t1,
                    eventType: 'CHECKOUT_INITIATED',
                    billingCategory: 'PAID',
                    sourceType: 'SUBSCRIPTION',
                    subscriptionId: 'sub-1',
                    userId: 'user-1',
                    paymentMethod: 'mpesa',
                    paymentGateway: 'debitopay',
                    paymentReference: 'TOREX1',
                    nominalAmountUsd: 19.99,
                    recognizedRevenueUsd: 0,
                },
                {
                    id: 'e2',
                    prevHash: h1,
                    entryHash: h2,
                    occurredAt: t2,
                    createdAt: t2,
                    eventType: 'MANUAL_APPROVAL',
                    billingCategory: 'FREE_TIER',
                    sourceType: 'SUBSCRIPTION',
                    subscriptionId: 'sub-1',
                    userId: 'user-1',
                    paymentMethod: 'mpesa',
                    paymentGateway: 'debitopay',
                    paymentReference: 'TOREX1',
                    nominalAmountUsd: 19.99,
                    recognizedRevenueUsd: 0,
                },
            ];

            expect(verifyLedgerChain(entries)).toEqual({ valid: true, checked: 2 });

            const tamperedGateway = entries.map((e, idx) =>
                idx === 0 ? { ...e, paymentGateway: 'epay' } : e,
            );
            expect(verifyLedgerChain(tamperedGateway)).toEqual({
                valid: false,
                checked: 2,
                brokenAtId: 'e1',
            });

            const tamperedRevenue = entries.map((e, idx) =>
                idx === 1 ? { ...e, recognizedRevenueUsd: 19.99 } : e,
            );
            expect(verifyLedgerChain(tamperedRevenue)).toEqual({
                valid: false,
                checked: 2,
                brokenAtId: 'e2',
            });
        });
    });
});
