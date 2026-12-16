import { BadRequestException } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { Subscription, SubscriptionCycle, SubscriptionStatus } from './subscription.entity';
import { SubscriptionPlanConfig } from './subscription-plan.entity';
import { isNonPaidRevenueSubscription } from './subscription-revenue.util';

describe('Subscription lifecycle, proportional upgrade engine, free-choice renewal & 7-day refund', () => {
    function matchCondition(val: any, cond: any): boolean {
        if (cond === undefined) return true;
        if (cond && typeof cond === 'object' && '@instanceof' in cond) {
            const type = cond.type ?? cond._type;
            const target = cond.value ?? cond._value;
            if (type === 'in' && Array.isArray(target)) {
                return target.includes(val);
            }
            if (type === 'not') {
                return val !== target;
            }
        }
        return val === cond;
    }

    function createHarness(
        initialSubs: any[] = [],
        opts: {
            planOverrides?: Record<string, any>;
            invoices?: any[];
            configOverrides?: Record<string, string | undefined>;
            superAdmins?: Array<{ email: string }>;
        } = {},
    ) {
        const planConfigs: Record<string, any> = {
            'plan-basic': {
                id: 'plan-basic',
                tier: 'BASIC',
                monthlyPrice: 5.99,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 5,
                annualDiscountPercent: 25,
                biennialDiscountPercent: 29,
                usdToMznRate: 74,
                isActive: true,
                ...(opts.planOverrides?.BASIC || {}),
            },
            'plan-pro': {
                id: 'plan-pro',
                tier: 'PRO',
                monthlyPrice: 9.99,
                annualMonthlyPrice: 6.499,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 9,
                annualDiscountPercent: 0,
                biennialDiscountPercent: 44,
                usdToMznRate: 74,
                isActive: true,
                ...(opts.planOverrides?.PRO || {}),
            },
            'plan-premium': {
                id: 'plan-premium',
                tier: 'PREMIUM',
                monthlyPrice: 39.99,
                annualMonthlyPrice: 20,
                monthlyDiscountPercent: 0,
                quarterlyDiscountPercent: 19,
                annualDiscountPercent: 0,
                biennialDiscountPercent: 51,
                usdToMznRate: 74,
                isActive: true,
                ...(opts.planOverrides?.PREMIUM || {}),
            },
        };

        const subs: any[] = initialSubs.map((s, i) => ({
            id: s.id || `sub-init-${i + 1}`,
            createdAt: s.createdAt || new Date(),
            ...s,
            planConfig: s.planConfig || planConfigs[`plan-${String(s.tier || '').toLowerCase()}`] || planConfigs[s.planConfigId],
        }));

        const invoices: any[] = [...(opts.invoices || [])];
        const redisStore = new Map<string, any>();

        const matchesWhere = (row: any, where: any): boolean => {
            if (!where) return true;
            if (Array.isArray(where)) {
                return where.some((w) => matchesWhere(row, w));
            }
            return Object.entries(where).every(([k, cond]) => matchCondition(row[k], cond));
        };

        const sortRows = (rows: any[], order: any): any[] => {
            if (!order) return rows;
            const entries = Object.entries(order);
            return [...rows].sort((a, b) => {
                for (const [k, dir] of entries) {
                    const av = a[k] instanceof Date ? a[k].getTime() : a[k] ?? 0;
                    const bv = b[k] instanceof Date ? b[k].getTime() : b[k] ?? 0;
                    if (av !== bv) {
                        return dir === 'DESC' ? (bv > av ? 1 : -1) : av > bv ? 1 : -1;
                    }
                }
                return 0;
            });
        };

        const findManySubs = (findOpts: any = {}) => {
            const filtered = subs.filter((s) => matchesWhere(s, findOpts.where));
            for (const s of filtered) {
                if (!s.planConfig && s.planConfigId) {
                    s.planConfig = Object.values(planConfigs).find((p) => p.id === s.planConfigId);
                }
            }
            return sortRows(filtered, findOpts.order);
        };

        const findManyPlans = (findOpts: any = {}) => {
            return Object.values(planConfigs).filter((p) => matchesWhere(p, findOpts.where));
        };

        const saveEntity = async (entityOrClass: any, maybeEntity?: any) => {
            const target = maybeEntity || entityOrClass;
            if (!target.id) {
                target.id = `sub-gen-${subs.length + 1}`;
            }
            if (!target.createdAt) {
                target.createdAt = new Date();
            }
            if (!target.planConfig && target.planConfigId) {
                target.planConfig = Object.values(planConfigs).find((p) => p.id === target.planConfigId);
            }
            const idx = subs.findIndex((s) => s.id === target.id);
            if (idx >= 0) {
                Object.assign(subs[idx], target);
                return subs[idx];
            }
            subs.push(target);
            return target;
        };

        const manager: any = {
            findOne: jest.fn(async (entity: any, findOpts: any) => {
                if (entity === SubscriptionPlanConfig) {
                    return findManyPlans(findOpts)[0] || null;
                }
                return findManySubs(findOpts)[0] || null;
            }),
            find: jest.fn(async (entity: any, findOpts: any) => {
                if (entity === SubscriptionPlanConfig) {
                    return findManyPlans(findOpts);
                }
                return findManySubs(findOpts);
            }),
            save: jest.fn(saveEntity),
        };

        const planConfigRepo: any = {
            findOne: jest.fn(async (findOpts: any) => findManyPlans(findOpts)[0] || null),
            find: jest.fn(async (findOpts: any) => findManyPlans(findOpts)),
            manager,
        };

        const subscriptionRepo: any = {
            create: jest.fn((obj: any) => ({ ...obj })),
            findOne: jest.fn(async (findOpts: any) => findManySubs(findOpts)[0] || null),
            find: jest.fn(async (findOpts: any) => findManySubs(findOpts)),
            save: jest.fn(async (target: any) => saveEntity(Subscription, target)),
            manager: {
                transaction: jest.fn(async (cb: any) => cb(manager)),
                query: jest.fn(async () => opts.superAdmins || []),
            },
        };

        const renewalInvoiceRepo: any = {
            findOne: jest.fn(async (findOpts: any) => invoices.find((inv) => matchesWhere(inv, findOpts?.where)) || null),
            save: jest.fn(async (inv: any) => {
                const idx = invoices.findIndex((i) => i.id === inv.id);
                if (idx >= 0) Object.assign(invoices[idx], inv);
                else invoices.push(inv);
                return inv;
            }),
        };

        const cacheManager: any = {
            get: jest.fn(async (key: string) => redisStore.get(key) ?? null),
            set: jest.fn(async (key: string, val: any) => {
                redisStore.set(key, val);
            }),
            del: jest.fn(async (key: string) => {
                redisStore.delete(key);
            }),
        };

        const subscriptionQueue: any = {
            add: jest.fn(async () => ({})),
            getJob: jest.fn(async () => null),
        };

        const ePayService: any = {
            isConfigured: jest.fn(() => true),
            createPayment: jest.fn(async (req: any) => ({
                paymentId: `EPAY-${Date.now()}`,
                transactionId: `EPAY-TX-${Date.now()}`,
                channel: req.method,
                paymentType: req.method === 'emola' ? 'E' : 'M',
                message: 'Push dispatched',
            })),
        };

        const emailProducer: any = {
            enqueue: jest.fn(async () => true),
        };
        const configService: any = {
            get: jest.fn((key: string) => opts.configOverrides?.[key]),
        };

        const service = new SubscriptionService(
            configService, // ConfigService
            { create: jest.fn(async () => ({})) } as any, // AlertsService
            { create: jest.fn(async () => ({})) } as any, // NotificationsService
            emailProducer, // EmailProducerService
            planConfigRepo,
            subscriptionRepo,
            {
                findOne: jest.fn(async ({ where }: any) => ({
                    id: where?.id || 'user-1',
                    email: 'trader@torex.test',
                    name: 'Trader',
                    referralCreditsUsd: 0,
                })),
                update: jest.fn(async () => ({})),
            } as any, // userRepo
            cacheManager,
            subscriptionQueue,
            { recordAuthOrBillingConversion: jest.fn() } as any, // analyticsService
            { unlockPendingCreditsOnPaidPlan: jest.fn(async () => {}), processPaidConversion: jest.fn(async () => {}), consumeReferralCredits: jest.fn(async () => true) } as any, // referralService
            undefined, // cryptoSessionRepo
            undefined, // nowPaymentsService
            undefined, // pixSessionRepo
            undefined, // stripeService
            undefined, // debitoPayService
            renewalInvoiceRepo,
            undefined, // exchangeRateService
            ePayService,
        );

        return { service, subs, invoices, redisStore, planConfigs, ePayService, emailProducer };
    }

    it('1. blocks downgrades while paid plan is active, permits TRIAL users, and permits free choice in renewal', async () => {
        const now = Date.now();
        const activePaidPro = {
            id: 'sub-pro-paid',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'stripe',
            amountUsd: 9.99,
            createdAt: new Date(now - 5 * 86_400_000),
            currentPeriodEnd: new Date(now + 25 * 86_400_000),
        };
        const trialPro = {
            id: 'sub-pro-trial',
            userId: 'user-trial',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'TRIAL',
            paymentReference: 'TRIAL_PRO_14D',
            amountUsd: 0,
            createdAt: new Date(now - 2 * 86_400_000),
            currentPeriodEnd: new Date(now + 12 * 86_400_000),
        };
        const invoice = {
            id: 'inv-1',
            token: 'a'.repeat(32),
            subscriptionId: 'sub-pro-paid',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            tier: 'PRO',
            cycle: SubscriptionCycle.MONTHLY,
            amountUsd: 9.99,
            status: 'PENDING',
            dueDate: new Date(now + 86_400_000),
            expiresAt: new Date(now + 5 * 86_400_000),
        };

        const { service, ePayService } = createHarness([activePaidPro, trialPro], {
            invoices: [invoice],
        });

        const previewDowngrade = await service.getUpgradePricingPreview(
            'user-1',
            'BASIC',
            SubscriptionCycle.MONTHLY,
        );
        expect(previewDowngrade.allowed).toBe(false);

        await expect(
            service.createMobileSubscription('user-1', 'BASIC', SubscriptionCycle.MONTHLY, 'mpesa', '841234567'),
        ).rejects.toBeInstanceOf(BadRequestException);

        // Trial user can pick BASIC freely without block or credit
        const trialPreview = await service.getUpgradePricingPreview(
            'user-trial',
            'BASIC',
            SubscriptionCycle.MONTHLY,
        );
        expect(trialPreview.allowed).toBe(true);
        expect(trialPreview.mode).toBe('STANDARD');
        expect(trialPreview.payableUsd).toBe(5.99);

        // Renewal allows picking ANY plan (even downgrade to BASIC) at full catalog price
        await service.payRenewalInvoice(invoice.token, {
            tier: 'BASIC',
            cycle: 'MONTHLY',
            paymentMethod: 'mpesa',
            phoneNumber: '841234567',
        });
        expect(invoice.tier).toBe('BASIC');
        expect(invoice.amountUsd).toBe(5.99);
        expect(ePayService.createPayment).toHaveBeenCalledWith(
            expect.objectContaining({
                amountMzn: Number((5.99 * 74).toFixed(2)),
            }),
        );
    });

    it('2. calculates 90% unused credit from actual historical amountUsd (not catalog) for short tier upgrade & converts USD->MZN', async () => {
        const now = Date.now();
        // Customer paid $2.99 for BASIC 15 days ago (catalog price later rose to $5.99)
        const paidBasic = {
            id: 'sub-basic-299',
            userId: 'user-1',
            planConfigId: 'plan-basic',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'mpesa',
            amountUsd: 2.99,
            createdAt: new Date(now - 15 * 86_400_000),
            currentPeriodEnd: new Date(now + 15 * 86_400_000),
            gatewayMetadata: {
                periodStartAt: new Date(now - 15 * 86_400_000).toISOString(),
            },
        };

        const { service, ePayService, subs } = createHarness([paidBasic]);
        const preview = await service.getUpgradePricingPreview(
            'user-1',
            'PRO',
            SubscriptionCycle.MONTHLY,
        );

        expect(preview.allowed).toBe(true);
        expect(preview.mode).toBe('UPGRADE_DISCOUNT');
        expect(preview.catalogUsd).toBe(9.99);
        // 2.99 * (15/30) * 0.90 = 1.3455 -> 1.35 credit => 9.99 - 1.35 = 8.64 USD
        expect(preview.payableUsd).toBe(8.64);
        expect(preview.hasSpecialPrice).toBe(true);
        expect(preview.bonusDays).toBe(0);

        await service.createMobileSubscription(
            'user-1',
            'PRO',
            SubscriptionCycle.MONTHLY,
            'mpesa',
            '841234567',
        );

        expect(ePayService.createPayment).toHaveBeenCalledWith(
            expect.objectContaining({
                amountMzn: Number((8.64 * 74).toFixed(2)),
            }),
        );
        const createdPro = subs.find((s) => s.planConfigId === 'plan-pro');
        expect(createdPro.amountUsd).toBe(8.64);
        expect(createdPro.gatewayMetadata?.upgradeAudit?.sourcePaidUsd).toBe(2.99);
        expect(createdPro.gatewayMetadata?.upgradeAudit?.appliedPriceDiscountUsd).toBe(1.35);
    });

    it('3. applies upgrade discount on same-tier cycle expansion (PRO MONTHLY -> PRO YEARLY) and starts fresh 1-year cycle on activation', async () => {
        const now = Date.now();
        const paidProMonthly = {
            id: 'sub-pro-mo',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'stripe',
            amountUsd: 9.99,
            createdAt: new Date(now - 15 * 86_400_000),
            currentPeriodEnd: new Date(now + 15 * 86_400_000),
            gatewayMetadata: {
                periodStartAt: new Date(now - 15 * 86_400_000).toISOString(),
            },
        };

        const { service, subs } = createHarness([paidProMonthly]);
        const preview = await service.getUpgradePricingPreview(
            'user-1',
            'PRO',
            SubscriptionCycle.YEARLY,
        );

        expect(preview.mode).toBe('UPGRADE_DISCOUNT');
        expect(preview.catalogUsd).toBe(77.99);
        // 9.99 * 0.5 * 0.90 = 4.4955 -> 4.50 => 77.99 - 4.50 = 73.49 USD
        expect(preview.payableUsd).toBe(73.49);

        await service.createMobileSubscription(
            'user-1',
            'PRO',
            SubscriptionCycle.YEARLY,
            'mpesa',
            '841234567',
        );
        const pendingYearly = subs.find((s) => s.cycle === SubscriptionCycle.YEARLY);
        await (service as any).activateSubscription(pendingYearly, pendingYearly.paymentReference);

        expect(pendingYearly.status).toBe(SubscriptionStatus.ACTIVE);
        expect(subs.find((s) => s.id === 'sub-pro-mo')?.status).toBe(
            SubscriptionStatus.CANCELLED,
        );
        // Fresh 1-year cycle (~365d), NOT 365 + 15 days
        const diffDays =
            (pendingYearly.currentPeriodEnd.getTime() - Date.now()) / 86_400_000;
        expect(diffDays).toBeGreaterThanOrEqual(364);
        expect(diffDays).toBeLessThanOrEqual(367);
    });

    it('4. converts long-plan upgrade (PRO YEARLY $156, 6mo remaining -> PREMIUM YEARLY $240) to bonusDays without monetary discount', async () => {
        const now = Date.now();
        const halfYearMs = 182.5 * 86_400_000;
        const paidProYearly = {
            id: 'sub-pro-yr',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.YEARLY,
            paymentMethod: 'stripe',
            amountUsd: 156,
            createdAt: new Date(now - halfYearMs),
            currentPeriodEnd: new Date(now + halfYearMs),
            gatewayMetadata: {
                periodStartAt: new Date(now - halfYearMs).toISOString(),
            },
        };

        const { service, subs } = createHarness([paidProYearly]);
        const preview = await service.getUpgradePricingPreview(
            'user-1',
            'PREMIUM',
            SubscriptionCycle.YEARLY,
        );

        expect(preview.mode).toBe('UPGRADE_BONUS_DAYS');
        expect(preview.catalogUsd).toBe(240);
        expect(preview.payableUsd).toBe(240);
        expect(preview.hasSpecialPrice).toBe(false);
        expect(preview.hasBonusPeriod).toBe(true);
        // 156 * 0.5 * 0.90 = 70.20; (70.20 / (240 / 365)) * 0.85 = 90.74 -> floor 90 days
        expect(preview.bonusDays).toBe(90);

        await service.createMobileSubscription(
            'user-1',
            'PREMIUM',
            SubscriptionCycle.YEARLY,
            'mpesa',
            '841234567',
        );
        const pendingPrem = subs.find((s) => s.planConfigId === 'plan-premium');
        await (service as any).activateSubscription(pendingPrem, pendingPrem.paymentReference);

        const diffDays =
            (pendingPrem.currentPeriodEnd.getTime() - Date.now()) / 86_400_000;
        expect(diffDays).toBeGreaterThanOrEqual(454);
        expect(diffDays).toBeLessThanOrEqual(457);
    });

    it('5. excludes referral-credit / free-trial active subscriptions from generating upgrade discount or bonus days', async () => {
        const now = Date.now();
        const refCreditBasic = {
            id: 'sub-ref-basic',
            userId: 'user-ref',
            planConfigId: 'plan-basic',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'referral_credits',
            amountUsd: 5.99,
            createdAt: new Date(now - 5 * 86_400_000),
            currentPeriodEnd: new Date(now + 25 * 86_400_000),
        };

        const { service } = createHarness([refCreditBasic]);
        const preview = await service.getUpgradePricingPreview(
            'user-ref',
            'PRO',
            SubscriptionCycle.MONTHLY,
        );

        expect(preview.allowed).toBe(true);
        expect(preview.mode).toBe('STANDARD');
        expect(preview.payableUsd).toBe(9.99);
        expect(preview.hasSpecialPrice).toBe(false);
        expect(preview.bonusDays).toBe(0);
    });

    it('6. never leaks internal credit, percentage, sourcePaidUsd, or formula keys in getUpgradePricingPreview', async () => {
        const now = Date.now();
        const paidBasic = {
            id: 'sub-basic-sec',
            userId: 'user-sec',
            planConfigId: 'plan-basic',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'stripe',
            amountUsd: 2.99,
            createdAt: new Date(now - 10 * 86_400_000),
            currentPeriodEnd: new Date(now + 20 * 86_400_000),
        };

        const { service } = createHarness([paidBasic]);
        const preview = await service.getUpgradePricingPreview(
            'user-sec',
            'PRO',
            SubscriptionCycle.MONTHLY,
        );

        const keys = Object.keys(preview);
        expect(keys.sort()).toEqual([
            'allowed',
            'bonusDays',
            'catalogUsd',
            'hasBonusPeriod',
            'hasSpecialPrice',
            'mode',
            'payableUsd',
        ]);
        const serialized = JSON.stringify(preview).toLowerCase();
        expect(serialized).not.toContain('credit');
        expect(serialized).not.toContain('sourcepaid');
        expect(serialized).not.toContain('unusedratio');
        expect(serialized).not.toContain('audit');
    });

    it('7. stacks duration onto currentPeriodEnd for same-tier same-cycle extensions', async () => {
        const now = Date.now();
        const remainingEnd = new Date(now + 18 * 86_400_000);
        const existingPro = {
            id: 'sub-pro-active',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'mpesa',
            amountUsd: 9.99,
            createdAt: new Date(now - 12 * 86_400_000),
            currentPeriodEnd: remainingEnd,
        };

        const { service, subs } = createHarness([existingPro]);
        const preview = await service.getUpgradePricingPreview(
            'user-1',
            'PRO',
            SubscriptionCycle.MONTHLY,
        );
        expect(preview.mode).toBe('EXTENSION');
        expect(preview.payableUsd).toBe(9.99);

        await service.createMobileSubscription(
            'user-1',
            'PRO',
            SubscriptionCycle.MONTHLY,
            'mpesa',
            '841234567',
        );
        const ext = subs.find((s) => s.id !== 'sub-pro-active');
        await (service as any).activateSubscription(ext, ext.paymentReference);

        const expectedExtendedEnd = new Date(remainingEnd);
        expectedExtendedEnd.setMonth(expectedExtendedEnd.getMonth() + 1);

        expect(ext.status).toBe(SubscriptionStatus.ACTIVE);
        expect(ext.currentPeriodEnd.getTime()).toBe(expectedExtendedEnd.getTime());
        expect(subs.find((s) => s.id === 'sub-pro-active')?.status).toBe(
            SubscriptionStatus.CANCELLED,
        );
    });

    it('8. enforces 7-day window in adminRefundAndRevokeSubscription: revokes within 7d, rejects older or trial plans', async () => {
        const now = Date.now();
        const recentPaid = {
            id: 'sub-refund-ok',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'stripe',
            paymentReference: 'REF-RECENT',
            amountUsd: 9.99,
            currentPeriodEnd: new Date(now + 25 * 86_400_000),
            createdAt: new Date(now - 2 * 86_400_000),
        };
        const oldPaid = {
            id: 'sub-refund-expired',
            userId: 'user-2',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'stripe',
            paymentReference: 'REF-OLD',
            amountUsd: 9.99,
            currentPeriodEnd: new Date(now + 10 * 86_400_000),
            createdAt: new Date(now - 9 * 86_400_000),
        };
        const trialSub = {
            id: 'sub-trial',
            userId: 'user-3',
            planConfigId: 'plan-basic',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'TRIAL',
            paymentReference: 'TRIAL-USER-3',
            amountUsd: 0,
            currentPeriodEnd: new Date(now + 10 * 86_400_000),
            createdAt: new Date(now - 1 * 86_400_000),
        };

        const { service, subs, redisStore } = createHarness([recentPaid, oldPaid, trialSub]);

        const result = await service.adminRefundAndRevokeSubscription('sub-refund-ok', {
            reason: 'Cliente solicitou reembolso no dia 2',
            adminEmail: 'super@torex.test',
        });

        expect(result.success).toBe(true);
        expect(result.refundedAmountUsd).toBe(9.99);
        const revoked = subs.find((s) => s.id === 'sub-refund-ok');
        expect(revoked.status).toBe(SubscriptionStatus.CANCELLED);
        expect(revoked.currentPeriodEnd.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
        expect(revoked.gatewayMetadata?.refund?.refunded).toBe(true);
        expect(isNonPaidRevenueSubscription(revoked)).toBe(true);
        expect(redisStore.get('sub_refunded:sub-refund-ok')).toBe('1');

        await expect(
            service.adminRefundAndRevokeSubscription('sub-refund-expired', {
                reason: 'Fora do prazo',
                adminEmail: 'super@torex.test',
            }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(subs.find((s) => s.id === 'sub-refund-expired').status).toBe(
            SubscriptionStatus.ACTIVE,
        );

        await expect(
            service.adminRefundAndRevokeSubscription('sub-trial', {
                adminEmail: 'super@torex.test',
            }),
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('9. enqueues ADMIN_PAYMENT_RECEIVED to deduplicated admin recipients on paid activation and skips non-paid plans', async () => {
        const now = Date.now();
        const paidUpgrade = {
            id: 'sub-paid-adm-1',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            status: SubscriptionStatus.APPROVAL_PENDING,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            amountUsd: 8.64,
            chargedAmount: 639.36,
            chargedCurrency: 'MZN',
            paymentReference: 'REF-ADM-PAID',
            gatewayMetadata: {
                upgradePolicy: 'UPGRADE_DISCOUNT',
                upgradeBonusDays: 0,
            },
            createdAt: new Date(now),
        };
        const referralSub = {
            id: 'sub-ref-only',
            userId: 'user-2',
            planConfigId: 'plan-basic',
            status: SubscriptionStatus.APPROVAL_PENDING,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'referral_credits',
            amountUsd: 5.99,
            paymentReference: 'REF-CREDITS-FREE',
            createdAt: new Date(now),
        };

        const { service, emailProducer } = createHarness([paidUpgrade, referralSub], {
            configOverrides: {
                ADMIN_EMAIL: 'ceo@torexjournal.com',
                ADMIN_NOTIFICATION_EMAILS: 'finance@torexjournal.com, CEO@torexjournal.com',
            },
            superAdmins: [{ email: 'audit-super@torexjournal.com' }, { email: 'finance@torexjournal.com' }],
        });

        await (service as any).activateSubscription(paidUpgrade, 'REF-ADM-PAID');

        const adminCalls = emailProducer.enqueue.mock.calls.filter(
            (call: any[]) => call[1] === 'ADMIN_PAYMENT_RECEIVED',
        );
        expect(adminCalls).toHaveLength(3);
        const recipients = adminCalls.map((c: any[]) => c[0]).sort();
        expect(recipients).toEqual([
            'audit-super@torexjournal.com',
            'ceo@torexjournal.com',
            'finance@torexjournal.com',
        ]);
        expect(adminCalls[0][2]).toEqual(
            expect.objectContaining({
                customerEmail: 'trader@torex.test',
                plan: 'PRO',
                cycle: 'Mensal',
                amountUsd: 8.64,
                chargedAmount: 639.36,
                chargedCurrency: 'MZN',
                paymentMethod: 'mpesa',
                paymentGateway: 'epay',
                reference: 'REF-ADM-PAID',
                transactionKind: 'UPGRADE',
            }),
        );

        emailProducer.enqueue.mockClear();
        await (service as any).activateSubscription(referralSub, 'REF-CREDITS-FREE');
        const referralAdminCalls = emailProducer.enqueue.mock.calls.filter(
            (call: any[]) => call[1] === 'ADMIN_PAYMENT_RECEIVED',
        );
        expect(referralAdminCalls).toHaveLength(0);
    });
});
