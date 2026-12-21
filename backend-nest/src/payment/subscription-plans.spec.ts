import { ForbiddenException } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import {
    AI_DAILY_CREDITS_BY_TIER,
    PlanTier,
} from './plan-permission.service';
import {
    AccountService,
    BASIC_PLAN_MAX_ACTIVE_TRADING_ACCOUNTS,
} from '../account/account.service';
import { AccountType } from '../account/account.entity';

describe('Subscription plans catalog (7d/14d/30d/3m/12m), Basic credits & 3-account cap', () => {
    it('seedDefaultPlans migrates legacy Basic/Pro/Premium rows to exact canonical multi-cycle prices', async () => {
        const storedPlans: any[] = [
            {
                id: 'legacy-basic-10',
                tier: 'BASIC',
                monthlyPrice: 10,
                compareAtPrice: 10,
                usdToMznRate: 74,
                monthlyDiscountPercent: 20,
                quarterlyDiscountPercent: 5,
                annualDiscountPercent: 25,
                maxTradingAccounts: 1,
                monthlyBacktestsLimit: 0,
                aiDailyCredits: 100,
                isActive: true,
                description: 'Para quem está começando no trading',
                features: ['1 Conta de Trading ativa', '100 Créditos AI / mês'],
                createdAt: new Date('2026-01-01T00:00:00Z'),
            },
            {
                id: 'canonical-basic',
                tier: 'BASIC',
                monthlyPrice: 11.99,
                compareAtPrice: 11.99,
                usdToMznRate: 74,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 10,
                annualDiscountPercent: 25,
                maxTradingAccounts: 1,
                monthlyBacktestsLimit: 0,
                aiDailyCredits: 0,
                isActive: true,
                description: 'Para quem está começando no trading',
                features: [
                    '1 Conta de Trading ativa',
                    '0 Créditos AI / mês',
                    'Relatórios operacionais no site (visualizar e baixar)',
                ],
                createdAt: new Date('2026-02-01T00:00:00Z'),
            },
            {
                id: 'pro-row',
                tier: 'PRO',
                monthlyPrice: 19.99,
                compareAtPrice: 19.99,
                usdToMznRate: 74,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 15,
                annualDiscountPercent: 35,
                maxTradingAccounts: -1,
                monthlyBacktestsLimit: 10,
                aiDailyCredits: 1500,
                isActive: true,
                description: 'Para traders ativos e consistentes',
                features: ['Modo Offline (exceto Trade Replay)'],
                createdAt: new Date('2026-02-01T00:00:00Z'),
            },
            {
                id: 'premium-row',
                tier: 'PREMIUM',
                monthlyPrice: 39.99,
                compareAtPrice: 39.99,
                usdToMznRate: 74,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 20,
                annualDiscountPercent: 49,
                maxTradingAccounts: -1,
                monthlyBacktestsLimit: 100,
                aiDailyCredits: 4000,
                isActive: true,
                description: 'Performance máxima com IA e backteste avançado',
                features: ['100 Automated Backtesting Runs / month'],
                createdAt: new Date('2026-02-01T00:00:00Z'),
            },
        ];

        const planConfigRepo: any = {
            find: jest.fn().mockImplementation(async (opts?: any) => {
                if (opts?.where?.isActive === true) {
                    return storedPlans.filter((p) => p.isActive);
                }
                return [...storedPlans];
            }),
            save: jest.fn().mockImplementation(async (entity: any) => {
                const idx = storedPlans.findIndex((p) => p.id && p.id === entity.id);
                if (idx >= 0) {
                    storedPlans[idx] = { ...storedPlans[idx], ...entity };
                    return storedPlans[idx];
                }
                const created = { id: `new-${storedPlans.length + 1}`, ...entity };
                storedPlans.push(created);
                return created;
            }),
        };

        const service = new SubscriptionService(
            { get: jest.fn((_k: string, d?: any) => d) } as any,
            {} as any,
            {} as any,
            { enqueue: jest.fn() } as any,
            planConfigRepo,
            { find: jest.fn() } as any,
            { findOne: jest.fn() } as any,
            { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any,
            { add: jest.fn(), getJobs: jest.fn() } as any,
        );

        await service.seedDefaultPlans();
        const activePlans = await service.getActivePlans();

        expect(activePlans.map((p) => p.tier)).toEqual(['BASIC', 'PRO', 'PREMIUM']);
        expect(storedPlans.find((p) => p.id === 'legacy-basic-10')?.isActive).toBe(false);

        const [basic, pro, premium] = activePlans;
        expect(basic).toMatchObject({
            weeklyPrice: 4.99,
            biweeklyPrice: 7.99,
            monthlyPrice: 11.99,
            quarterlyPrice: 29.99,
            annualPrice: 99.99,
            biweeklyDiscountPercent: 2,
            monthlyDiscountPercent: 19,
            aiDailyCredits: 100,
            maxTradingAccounts: 3,
        });
        expect(pro).toMatchObject({
            weeklyPrice: 7.99,
            biweeklyPrice: 12.99,
            monthlyPrice: 19.99,
            quarterlyPrice: 53.99,
            annualPrice: 199.99,
            biweeklyDiscountPercent: 2,
            monthlyDiscountPercent: 19,
        });
        expect(premium).toMatchObject({
            weeklyPrice: 12.99,
            biweeklyPrice: 19.99,
            monthlyPrice: 29.99,
            quarterlyPrice: 74.99,
            annualPrice: 259.99,
            biweeklyDiscountPercent: 2,
            monthlyDiscountPercent: 19,
        });

        // getAmountUsd MUST return exact final payable prices (no double-discounting monthlyPrice!)
        expect(service.getAmountUsd(basic as any, 'WEEKLY' as any)).toBe(4.99);
        expect(service.getAmountUsd(basic as any, 'BIWEEKLY' as any)).toBe(7.99);
        expect(service.getAmountUsd(basic as any, 'MONTHLY' as any)).toBe(11.99);
        expect(service.getAmountUsd(basic as any, 'QUARTERLY' as any)).toBe(29.99);
        expect(service.getAmountUsd(basic as any, 'YEARLY' as any)).toBe(99.99);

        expect(service.getAmountUsd(pro as any, 'WEEKLY' as any)).toBe(7.99);
        expect(service.getAmountUsd(pro as any, 'BIWEEKLY' as any)).toBe(12.99);
        expect(service.getAmountUsd(pro as any, 'MONTHLY' as any)).toBe(19.99);
        expect(service.getAmountUsd(pro as any, 'QUARTERLY' as any)).toBe(53.99);
        expect(service.getAmountUsd(pro as any, 'YEARLY' as any)).toBe(199.99);

        expect(service.getAmountUsd(premium as any, 'WEEKLY' as any)).toBe(12.99);
        expect(service.getAmountUsd(premium as any, 'BIWEEKLY' as any)).toBe(19.99);
        expect(service.getAmountUsd(premium as any, 'MONTHLY' as any)).toBe(29.99);
        expect(service.getAmountUsd(premium as any, 'QUARTERLY' as any)).toBe(74.99);
        expect(service.getAmountUsd(premium as any, 'YEARLY' as any)).toBe(259.99);

        expect(basic.features).toContain('3 Contas de Trading ativas');
        expect(basic.features).toContain('100 Créditos AI / mês');
        expect(basic.features.join(' ')).not.toContain('visualizar e baixar');
        expect(pro.features.join(' ')).not.toContain('exceto Trade Replay');
        expect(premium.features.join(' ')).not.toContain('Automated Backtesting');
        expect(AI_DAILY_CREDITS_BY_TIER[PlanTier.BASIC]).toBe(100);
    });

    it('AccountService enforces up to 3 active trading accounts on BASIC tier', async () => {
        expect(BASIC_PLAN_MAX_ACTIVE_TRADING_ACCOUNTS).toBe(3);

        let activeCount = 0;
        const accountRepo: any = {
            count: jest.fn().mockImplementation(async () => activeCount),
            create: jest.fn((data: any) => ({ ...data })),
            save: jest.fn().mockImplementation(async (data: any) => ({
                id: `acc-${activeCount + 1}`,
                ...data,
            })),
        };

        const accountService = new AccountService(
            accountRepo,
            { create: jest.fn(), save: jest.fn() } as any,
            {} as any,
            {} as any,
            {} as any,
            { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any,
            { getUserPlan: jest.fn().mockResolvedValue(PlanTier.BASIC) } as any,
        );

        for (let i = 0; i < 3; i++) {
            const created = await accountService.createAccount('user-basic-1', {
                name: `Conta ${i + 1}`,
                broker: 'IC Markets',
                type: AccountType.LIVE,
                currency: 'USD',
            });
            expect(created.name).toBe(`Conta ${i + 1}`);
            activeCount += 1;
        }

        await expect(
            accountService.createAccount('user-basic-1', {
                name: 'Conta 4',
                broker: 'IC Markets',
                type: AccountType.LIVE,
                currency: 'USD',
            }),
        ).rejects.toThrow(ForbiddenException);
    });

    it('getActiveCryptoPayment returns canonical active BASIC plan with exact annual price $99.99', async () => {
        const storedPlans = [
            {
                id: 'legacy-basic-old',
                tier: 'BASIC',
                monthlyPrice: 2.99,
                isActive: false,
            },
            {
                id: 'canonical-basic-new',
                tier: 'BASIC',
                weeklyPrice: 4.99,
                biweeklyPrice: 7.99,
                monthlyPrice: 11.99,
                quarterlyPrice: 29.99,
                annualPrice: 99.99,
                biweeklyDiscountPercent: 2,
                monthlyDiscountPercent: 19,
                quarterlyDiscountPercent: 17,
                annualDiscountPercent: 31,
                isActive: true,
            },
        ];

        const planConfigRepo: any = {
            find: jest.fn().mockImplementation(async (opts?: any) => {
                const clauses = Array.isArray(opts?.where) ? opts.where : opts?.where ? [opts.where] : [{}];
                return storedPlans.filter((row) =>
                    clauses.some((clause: any) =>
                        Object.entries(clause).every(([k, v]) => (row as any)[k] === v),
                    ),
                );
            }),
        };

        const cryptoSessionRepo: any = {
            findOne: jest.fn().mockResolvedValue({
                id: 'sess-1',
                userId: 'user-1',
                subscriptionId: 'sub-1',
                paymentReference: 'TOREX2026TEST',
                providerPaymentId: 'np-123',
                tier: 'BASIC',
                cycle: 'YEARLY',
                fiatAmountUsd: 99.99,
                fiatCurrency: 'USD',
                cryptoCurrency: 'BNB.BSC',
                payCurrencyCode: 'bnbbsc',
                displayName: 'Binance Coin',
                network: 'BSC',
                walletAddress: '0xabc',
                cryptoAmount: '0.15',
                qrCodeDataUrl: 'data:image/png;base64,test',
                providerStatus: 'waiting',
                expiresAt: new Date(Date.now() + 30 * 60 * 1000),
            }),
        };

        const subRepo: any = {
            findOne: jest.fn().mockResolvedValue({
                id: 'sub-1',
                userId: 'user-1',
                status: 'APPROVAL_PENDING',
            }),
        };

        const nowPaymentsService: any = {
            isConfirmedPaidStatus: jest.fn().mockReturnValue(false),
            isFailedOrExpiredStatus: jest.fn().mockReturnValue(false),
            generateSlipSignature: jest.fn().mockReturnValue('sig-123'),
        };

        const service = new SubscriptionService(
            { get: jest.fn((_k: string, d?: any) => d) } as any,
            {} as any,
            {} as any,
            { enqueue: jest.fn() } as any,
            planConfigRepo,
            subRepo,
            { findOne: jest.fn() } as any,
            { get: jest.fn().mockResolvedValue('cached'), set: jest.fn(), del: jest.fn() } as any,
            { add: jest.fn(), getJobs: jest.fn() } as any,
            undefined,
            undefined,
            cryptoSessionRepo,
            nowPaymentsService,
        );

        const active = await service.getActiveCryptoPayment('user-1');
        expect(active.active).toBe(true);
        expect(active.plan?.id).toBe('canonical-basic-new');
        expect(active.plan?.monthlyPrice).toBe(11.99);
        expect(service.getAmountUsd(active.plan as any, 'YEARLY' as any)).toBe(99.99);
    });

    it('preserves valid custom Admin prices once explicit multi-cycle prices are configured', async () => {
        const storedPlans: any[] = [
            {
                id: 'basic-1',
                tier: 'BASIC',
                weeklyPrice: 4.99,
                biweeklyPrice: 7.99,
                monthlyPrice: 11.99,
                quarterlyPrice: 29.99,
                annualPrice: 99.99,
                weeklyPriceMzn: 369.26,
                biweeklyPriceMzn: 591.26,
                monthlyPriceMzn: 887.26,
                quarterlyPriceMzn: 2219.26,
                annualPriceMzn: 7399.26,
                usdToMznRate: 74,
                biweeklyDiscountPercent: 2,
                monthlyDiscountPercent: 19,
                quarterlyDiscountPercent: 17,
                annualDiscountPercent: 31,
                maxTradingAccounts: 3,
                monthlyBacktestsLimit: 0,
                aiDailyCredits: 100,
                isActive: true,
                description: 'Para quem está começando no trading',
                features: ['3 Contas de Trading ativas'],
                createdAt: new Date('2026-01-01T00:00:00Z'),
            },
            {
                id: 'pro-1',
                tier: 'PRO',
                weeklyPrice: 9.99,
                biweeklyPrice: 15.99,
                monthlyPrice: 24.99, // Custom admin price
                quarterlyPrice: 64.99,
                annualPrice: 229.99,
                weeklyPriceMzn: 739.26,
                biweeklyPriceMzn: 1183.26,
                monthlyPriceMzn: 1849.26,
                quarterlyPriceMzn: 4809.26,
                annualPriceMzn: 17019.26,
                usdToMznRate: 74,
                biweeklyDiscountPercent: 2,
                monthlyDiscountPercent: 19,
                quarterlyDiscountPercent: 13,
                annualDiscountPercent: 23,
                maxTradingAccounts: -1,
                monthlyBacktestsLimit: 10,
                aiDailyCredits: 1500,
                isActive: true,
                description: 'Plano Pro customizado',
                features: ['AI Coach'],
                createdAt: new Date('2026-01-01T00:00:00Z'),
            },
            {
                id: 'premium-1',
                tier: 'PREMIUM',
                weeklyPrice: 12.99,
                biweeklyPrice: 19.99,
                monthlyPrice: 29.99,
                quarterlyPrice: 74.99,
                annualPrice: 259.99,
                weeklyPriceMzn: 961.26,
                biweeklyPriceMzn: 1479.26,
                monthlyPriceMzn: 2219.26,
                quarterlyPriceMzn: 5549.26,
                annualPriceMzn: 19239.26,
                usdToMznRate: 74,
                biweeklyDiscountPercent: 2,
                monthlyDiscountPercent: 19,
                quarterlyDiscountPercent: 17,
                annualDiscountPercent: 28,
                maxTradingAccounts: -1,
                monthlyBacktestsLimit: 100,
                aiDailyCredits: 4000,
                isActive: true,
                description: 'Performance máxima',
                features: ['AI Coach'],
                createdAt: new Date('2026-01-01T00:00:00Z'),
            },
        ];

        const planConfigRepo: any = {
            find: jest.fn().mockImplementation(async (opts?: any) => {
                if (opts?.where?.isActive === true) return storedPlans.filter((p) => p.isActive);
                return [...storedPlans];
            }),
            save: jest.fn().mockImplementation(async (entity: any) => {
                const idx = storedPlans.findIndex((p) => p.id === entity.id);
                if (idx >= 0) {
                    storedPlans[idx] = { ...storedPlans[idx], ...entity };
                    return storedPlans[idx];
                }
                storedPlans.push(entity);
                return entity;
            }),
        };

        const service = new SubscriptionService(
            { get: jest.fn((_k: string, d?: any) => d) } as any,
            {} as any,
            {} as any,
            { enqueue: jest.fn() } as any,
            planConfigRepo,
            { find: jest.fn() } as any,
            { findOne: jest.fn() } as any,
            { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any,
            { add: jest.fn(), getJobs: jest.fn() } as any,
        );

        await service.seedDefaultPlans();
        const activePlans = await service.getActivePlans();
        const pro = activePlans.find((p) => p.tier === 'PRO')!;

        expect(pro.weeklyPrice).toBe(9.99);
        expect(pro.biweeklyPrice).toBe(15.99);
        expect(pro.monthlyPrice).toBe(24.99);
        expect(pro.quarterlyPrice).toBe(64.99);
        expect(pro.annualPrice).toBe(229.99);
    });
});
