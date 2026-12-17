import { AdminFinanceService } from './admin-finance.service';
import { SubscriptionCycle, SubscriptionStatus } from '../payment/subscription.entity';

describe('AdminFinanceService — Non-Destructive KPI Reset & Restore', () => {
    function createHarness() {
        const settings: Array<any> = [
            {
                monthKey: 'GLOBAL',
                monthlyGoalUsd: 1000,
                gatewayFeePercent: 3.5,
                openingCashBalanceUsd: 250,
                executiveNote: null,
                kpiResetAt: null,
                updatedBy: 'system_seed',
            },
        ];
        const subscriptions: Array<any> = [];
        const expenses: Array<any> = [];
        const members: Array<any> = [];
        const payouts: Array<any> = [];
        const auditEvents: Array<any> = [];
        let statsCacheInvalidations = 0;

        const settingRepo: any = {
            findOne: jest.fn(async ({ where }: any) => {
                return settings.find((s) => s.monthKey === where?.monthKey) || null;
            }),
            create: jest.fn((data: any) => ({ ...data })),
            save: jest.fn(async (entity: any) => {
                const idx = settings.findIndex((s) => s.monthKey === entity.monthKey);
                if (idx >= 0) {
                    settings[idx] = { ...settings[idx], ...entity };
                    return settings[idx];
                }
                settings.push({ ...entity });
                return entity;
            }),
            manager: {
                query: jest.fn(async () => []),
            },
        };

        const subscriptionRepo: any = {
            find: jest.fn(async () => [...subscriptions]),
        };
        const planConfigRepo: any = {
            find: jest.fn(async () => []),
        };
        const renewalInvoiceRepo: any = {
            find: jest.fn(async () => []),
        };
        const paymentRepo: any = {
            find: jest.fn(async () => []),
        };
        const cryptoSessionRepo: any = {
            find: jest.fn(async () => []),
        };
        const pixSessionRepo: any = {
            find: jest.fn(async () => []),
        };
        const userRepo: any = {
            count: jest.fn(async () => 42),
            findByIds: jest.fn(async () => []),
        };
        const expenseRepo: any = {
            find: jest.fn(async () => [...expenses]),
        };
        const memberRepo: any = {
            find: jest.fn(async () => [...members]),
        };
        const payoutRepo: any = {
            find: jest.fn(async () => [...payouts]),
        };
        const exchangeRateService: any = {
            getRatesMap: jest.fn(async () => ({
                USD: 1,
                MZN: 74,
                BRL: 5.8,
                ZAR: 18.2,
                EUR: 0.92,
            })),
        };
        const subscriptionService: any = {
            invalidateFinancialStatsCache: jest.fn(async () => {
                statsCacheInvalidations += 1;
            }),
        };
        const adminAuditService: any = {
            record: jest.fn(async (evt: any) => {
                auditEvents.push(evt);
            }),
        };

        const service = new AdminFinanceService(
            subscriptionRepo,
            planConfigRepo,
            renewalInvoiceRepo,
            paymentRepo,
            cryptoSessionRepo,
            pixSessionRepo,
            userRepo,
            settingRepo,
            expenseRepo,
            memberRepo,
            payoutRepo,
            exchangeRateService,
            subscriptionService,
            adminAuditService,
            undefined,
        );

        return {
            service,
            settings,
            subscriptions,
            expenses,
            auditEvents,
            getStatsCacheInvalidations: () => statsCacheInvalidations,
        };
    }

    it('zeros all financial KPIs and charts while preserving 100% of historical transactions, and supports restoring history', async () => {
        const h = createHarness();
        const pastDate = new Date(Date.now() - 5 * 86_400_000);
        const futurePeriodEnd = new Date(Date.now() + 25 * 86_400_000);

        h.subscriptions.push({
            id: 'sub-hist-1',
            userId: 'user-1',
            cycle: SubscriptionCycle.MONTHLY,
            status: SubscriptionStatus.ACTIVE,
            amountUsd: 49.0,
            paymentMethod: 'card',
            paymentGateway: 'stripe',
            paymentReference: 'pi_hist_001',
            externalTransactionId: 'pi_hist_001',
            createdAt: pastDate,
            updatedAt: pastDate,
            currentPeriodEnd: futurePeriodEnd,
            planConfig: { tier: 'PRO', monthlyPrice: 49.0 },
            user: {
                id: 'user-1',
                name: 'Trader Alpha',
                username: 'alpha',
                email: 'alpha@torex.io',
                whatsapp: null,
            },
        });

        h.expenses.push({
            id: 'exp-hist-1',
            title: 'Cloud Server',
            category: 'INFRASTRUCTURE',
            amountUsd: 20,
            recurrence: 'MONTHLY',
            monthKey: null,
            dueDay: 5,
            status: 'PAID',
            isActive: true,
            createdAt: pastDate,
            updatedAt: pastDate,
        });

        // 1. Before reset: metrics reflect historical subscription, opening cash & expense
        const before = await h.service.getOverview({ range: 'all_time' });
        expect(before.kpis.mrrUsd).toBe(49);
        expect(before.kpis.succeededPaymentsUsd).toBe(49);
        expect(before.kpis.cashBalanceUsd).toBeGreaterThan(0);
        expect(before.kpis.grossBurnRateUsd).toBeGreaterThan(0);
        expect(before.settings.kpiResetAt).toBeNull();

        const txBefore = await h.service.listTransactions({});
        expect(txBefore.total).toBe(1);
        expect(txBefore.items[0].paymentReference).toBe('pi_hist_001');

        // 2. Reset KPIs without deleting transactions
        const resetRes = await h.service.resetFinanceKpis('super@torex.com', '127.0.0.1');
        expect(resetRes.success).toBe(true);
        expect(resetRes.transactionsPreserved).toBe(true);
        expect(typeof resetRes.kpiResetAt).toBe('string');
        expect(h.getStatsCacheInvalidations()).toBe(1);
        expect(h.auditEvents.some((e) => e.action === 'FINANCE_KPIS_RESET')).toBe(true);

        const afterReset = await h.service.getOverview({ range: 'all_time' });
        expect(afterReset.kpis.mrrUsd).toBe(0);
        expect(afterReset.kpis.arrUsd).toBe(0);
        expect(afterReset.kpis.cashBalanceUsd).toBe(0);
        expect(afterReset.kpis.cumulativeInflowUsd).toBe(0);
        expect(afterReset.kpis.cumulativeOutflowUsd).toBe(0);
        expect(afterReset.kpis.succeededPaymentsUsd).toBe(0);
        expect(afterReset.kpis.delinquencyUsd).toBe(0);
        expect(afterReset.kpis.grossBurnRateUsd).toBe(0);
        expect(afterReset.kpis.activePaidSubscribers).toBe(0);
        expect(afterReset.dailySeries).toEqual([]);
        expect(afterReset.revenueByGateway).toEqual([]);
        expect(afterReset.settings.kpiResetAt).toBe(resetRes.kpiResetAt);

        // Historical transaction list MUST stay intact!
        const txAfterReset = await h.service.listTransactions({});
        expect(txAfterReset.total).toBe(1);
        expect(txAfterReset.items[0].paymentReference).toBe('pi_hist_001');

        // 3. New subscription created AFTER reset immediately counts in KPIs
        const postResetDate = new Date(new Date(resetRes.kpiResetAt).getTime() + 2000);
        h.subscriptions.push({
            id: 'sub-post-2',
            userId: 'user-2',
            cycle: SubscriptionCycle.MONTHLY,
            status: SubscriptionStatus.ACTIVE,
            amountUsd: 29.0,
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            paymentReference: 'EPAY_POST_002',
            externalTransactionId: 'EPAY_POST_002',
            createdAt: postResetDate,
            updatedAt: postResetDate,
            currentPeriodEnd: futurePeriodEnd,
            planConfig: { tier: 'BASIC', monthlyPrice: 29.0 },
            user: {
                id: 'user-2',
                name: 'Trader Beta',
                username: 'beta',
                email: 'beta@torex.io',
                whatsapp: null,
            },
        });

        const afterNewSub = await h.service.getOverview({ range: 'all_time' });
        expect(afterNewSub.kpis.mrrUsd).toBe(29);
        expect(afterNewSub.kpis.succeededPaymentsUsd).toBe(29);
        expect(afterNewSub.kpis.activePaidSubscribers).toBe(1);
        expect(afterNewSub.dailySeries).toHaveLength(1);

        // 4. Restore history brings both subscriptions back into KPIs
        const restoreRes = await h.service.restoreFinanceKpis('super@torex.com', '127.0.0.1');
        expect(restoreRes.success).toBe(true);
        expect(restoreRes.kpiResetAt).toBeNull();
        expect(h.auditEvents.some((e) => e.action === 'FINANCE_KPIS_RESTORED')).toBe(true);

        const afterRestore = await h.service.getOverview({ range: 'all_time' });
        expect(afterRestore.kpis.mrrUsd).toBe(78);
        expect(afterRestore.kpis.succeededPaymentsUsd).toBe(78);
        expect(afterRestore.kpis.activePaidSubscribers).toBe(2);
        expect(afterRestore.settings.kpiResetAt).toBeNull();
    });
});
