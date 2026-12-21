import * as crypto from 'crypto';
import { WebhookController } from './webhook.controller';
import { SubscriptionService } from './subscription.service';
import { SubscriptionCycle, SubscriptionStatus } from './subscription.entity';
import { RedisSecurityService } from '../common/security/redis-security.service';

describe('Phase 4 Payments, Webhook Dedup Resilience & Refund Integrity', () => {
    function createWebhookControllerHarness() {
        const configService: any = {
            get: jest.fn((key: string, fallback?: any) => {
                if (key === 'NODE_ENV') return 'production';
                if (key === 'WEBHOOK_SECRET') return 'test-webhook-secret';
                return fallback;
            }),
        };
        const redisSecurity = new RedisSecurityService({
            get: jest.fn(() => undefined),
        } as any);

        const subscriptionService: any = {
            processPaymentWebhook: jest.fn(),
            processNowPaymentsWebhook: jest.fn(),
            processStripeWebhook: jest.fn(),
            processEpayWebhook: jest.fn(),
            processTxiPayWebhook: jest.fn(),
        };
        const nowPaymentsService: any = {
            verifyIpnSignature: jest.fn(() => ({ valid: true })),
        };
        const stripeService: any = {
            verifyWebhookSignature: jest.fn(() => ({ valid: true })),
        };
        const debitoPayService: any = {
            verifyWebhookSignature: jest.fn(() => ({ valid: true })),
        };
        const ePayService: any = {
            verifySignature: jest.fn(() => ({ valid: true })),
        };
        const txiPayService: any = {
            verifyWebhookSignature: jest.fn(() => ({ valid: true })),
        };

        const controller = new WebhookController(
            subscriptionService,
            configService,
            redisSecurity,
            nowPaymentsService,
            stripeService,
            debitoPayService,
            ePayService,
            txiPayService,
        );

        return {
            controller,
            subscriptionService,
            redisSecurity,
        };
    }

    it('WebhookController releases dedup key on transient failure so retries succeed, while blocking duplicate after success', async () => {
        const { controller, subscriptionService } = createWebhookControllerHarness();
        const body = { event_id: 'evt-retry-1', reference: 'TOREX-100', status: 'success' };
        const rawBody = Buffer.from(JSON.stringify(body), 'utf8');
        const sig = crypto
            .createHmac('sha256', 'test-webhook-secret')
            .update(rawBody)
            .digest('hex');

        subscriptionService.processPaymentWebhook
            .mockRejectedValueOnce(new Error('ETIMEDOUT transient DB error'))
            .mockResolvedValueOnce(undefined);

        await expect(
            controller.handleWebhook({ rawBody } as any, body, sig),
        ).rejects.toThrow('ETIMEDOUT');

        const retryRes = await controller.handleWebhook({ rawBody } as any, body, sig);
        expect(retryRes).toEqual({ success: true });
        expect(subscriptionService.processPaymentWebhook).toHaveBeenCalledTimes(2);

        const dupRes = await controller.handleWebhook({ rawBody } as any, body, sig);
        expect(dupRes).toEqual({ success: true, duplicate: true });
        expect(subscriptionService.processPaymentWebhook).toHaveBeenCalledTimes(2);
    });

    it('WebhookController also releases NowPayments, Stripe & ePay dedup keys on handler failure', async () => {
        const { controller, subscriptionService } = createWebhookControllerHarness();

        subscriptionService.processNowPaymentsWebhook
            .mockRejectedValueOnce(new Error('NOWPayments temporary 502'))
            .mockResolvedValueOnce(undefined);

        const npBody = { payment_id: 'np-99', payment_status: 'finished', actually_paid: 19.99 };
        await expect(controller.handleNowPaymentsWebhook(npBody, 'sig')).rejects.toThrow('502');
        await expect(controller.handleNowPaymentsWebhook(npBody, 'sig')).resolves.toEqual({ success: true });
        await expect(controller.handleNowPaymentsWebhook(npBody, 'sig')).resolves.toEqual({
            success: true,
            duplicate: true,
        });

        subscriptionService.processStripeWebhook
            .mockRejectedValueOnce(new Error('Stripe temporary 502'))
            .mockResolvedValueOnce(undefined);

        const stripeBody = {
            id: 'evt_pix_99',
            type: 'payment_intent.succeeded',
            data: { object: { id: 'pi_pix_99', object: 'payment_intent', metadata: { reference: 'TOREX-PIX-99' } } },
        };
        await expect(
            controller.handleStripeWebhook({ rawBody: JSON.stringify(stripeBody) } as any, stripeBody, 't=1,v1=sig'),
        ).rejects.toThrow('502');
        await expect(
            controller.handleStripeWebhook({ rawBody: JSON.stringify(stripeBody) } as any, stripeBody, 't=1,v1=sig'),
        ).resolves.toEqual({ success: true });
        await expect(
            controller.handleStripeWebhook({ rawBody: JSON.stringify(stripeBody) } as any, stripeBody, 't=1,v1=sig'),
        ).resolves.toEqual({ success: true, duplicate: true });

        subscriptionService.processEpayWebhook
            .mockRejectedValueOnce(new Error('ePay temporary 502'))
            .mockResolvedValueOnce(undefined);

        const epayBody = { event: 'payment.paid', data: { external_reference: 'TOREX-EPAY-99', status: 'paid' } };
        await expect(
            controller.handleEpayWebhook({ rawBody: JSON.stringify(epayBody) } as any, epayBody, {}),
        ).rejects.toThrow('502');
        await expect(
            controller.handleEpayWebhook({ rawBody: JSON.stringify(epayBody) } as any, epayBody, {}),
        ).resolves.toEqual({ success: true });
        await expect(
            controller.handleEpayWebhook({ rawBody: JSON.stringify(epayBody) } as any, epayBody, {}),
        ).resolves.toEqual({ success: true, duplicate: true });

        subscriptionService.processTxiPayWebhook
            .mockRejectedValueOnce(new Error('TxiPay temporary 502'))
            .mockResolvedValueOnce(undefined);

        const txiBody = {
            event: 'payment.paid',
            data: { id: 'txp_pay_99', external_reference: 'TOREX-TXI-99', status: 'paid' },
        };
        const txiReq = {
            rawBody: JSON.stringify(txiBody),
            headers: {
                'x-txipay-event': 'payment.paid',
                'x-txipay-delivery-id': 'deliv-99',
                'x-txipay-signature': 't=1,v1=abcd',
            },
        } as any;
        await expect(controller.handleTxiPayWebhook(txiReq, txiBody)).rejects.toThrow('502');
        await expect(controller.handleTxiPayWebhook(txiReq, txiBody)).resolves.toEqual({
            success: true,
        });
        await expect(controller.handleTxiPayWebhook(txiReq, txiBody)).resolves.toEqual({
            success: true,
            duplicate: true,
        });
        expect(subscriptionService.processTxiPayWebhook).toHaveBeenCalledTimes(2);
    });

    function createSubscriptionHarness(opts: {
        subs?: any[];
        cryptoSessions?: any[];
        pixSessions?: any[];
        nowPaymentsRemote?: jest.Mock;
        stripeRemote?: jest.Mock;
    } = {}) {
        const subs = opts.subs || [];
        const cryptoSessions = opts.cryptoSessions || [];
        const pixSessions = opts.pixSessions || [];
        const cacheStore = new Map<string, any>();

        const cacheManager: any = {
            get: jest.fn(async (k: string) => cacheStore.get(k)),
            set: jest.fn(async (k: string, v: any) => {
                cacheStore.set(k, v);
            }),
            del: jest.fn(async (k: string) => {
                cacheStore.delete(k);
            }),
        };

        const matchWhere = (row: any, where: any): boolean => {
            if (!where) return true;
            const list = Array.isArray(where) ? where : [where];
            return list.some((clause) =>
                Object.entries(clause).every(([k, v]) => row[k] === v),
            );
        };

        const subscriptionRepo: any = {
            findOne: jest.fn(async ({ where }: any) => subs.find((s) => matchWhere(s, where)) || null),
            save: jest.fn(async (entity: any) => {
                const idx = subs.findIndex((s) => s.id === entity.id);
                if (idx >= 0) subs[idx] = entity;
                else subs.push(entity);
                return entity;
            }),
            manager: {
                transaction: jest.fn(async (cb: any) => {
                    const txManager = {
                        findOne: jest.fn(async (_cls: any, { where }: any) =>
                            subs.find((s) => matchWhere(s, where)) || null,
                        ),
                        find: jest.fn(async () => []),
                        save: jest.fn(async (_cls: any, entity: any) => {
                            const idx = subs.findIndex((s) => s.id === entity.id);
                            if (idx >= 0) subs[idx] = entity;
                            return entity;
                        }),
                    };
                    return cb(txManager);
                }),
            },
        };

        const cryptoSessionRepo: any = {
            findOne: jest.fn(async ({ where }: any) => cryptoSessions.find((s) => matchWhere(s, where)) || null),
            save: jest.fn(async (entity: any) => entity),
        };
        const pixSessionRepo: any = {
            findOne: jest.fn(async ({ where }: any) => pixSessions.find((s) => matchWhere(s, where)) || null),
            save: jest.fn(async (entity: any) => entity),
        };

        const nowPaymentsService: any = {
            isConfigured: jest.fn(() => true),
            getPaymentStatus: opts.nowPaymentsRemote || jest.fn(async () => null),
            isConfirmedPaidStatus: jest.fn((st: string) => ['finished', 'confirmed', 'paid'].includes(st)),
            isFailedOrExpiredStatus: jest.fn((st: string) => ['failed', 'expired', 'refunded'].includes(st)),
        };

        const stripeService: any = {
            isConfigured: jest.fn(() => true),
            retrievePaymentIntent: opts.stripeRemote || jest.fn(async () => ({ success: false, status: 'PENDING' })),
            retrieveCheckoutSession: jest.fn(async () => ({ success: false, status: 'PENDING' })),
        };
        const ePayService: any = {
            isConfigured: jest.fn(() => true),
            isPaymentApproved: jest.fn((p: any) => p?.event === 'payment.paid' || p?.data?.status === 'paid'),
            isPaymentFailed: jest.fn((p: any) => p?.event === 'payment.failed' || p?.data?.status === 'failed'),
            isRefundApproved: jest.fn((p: any) => p?.event === 'refund.approved'),
        };

        const notificationsService: any = { create: jest.fn(async () => undefined) };
        const alertsService: any = { create: jest.fn(async () => undefined) };
        const emailProducer: any = { enqueue: jest.fn(async () => true) };
        const subscriptionQueue: any = {
            add: jest.fn(async () => undefined),
            getJob: jest.fn(async () => null),
        };
        const userRepo: any = {
            findOne: jest.fn(async ({ where }: any) => ({
                id: where.id || 'u-1',
                email: 'buyer@torex.com',
                name: 'Buyer',
            })),
        };
        const planConfigRepo: any = { find: jest.fn(async () => []), findOne: jest.fn(async () => null) };
        const configService: any = { get: jest.fn(() => undefined) };

        const service = new SubscriptionService(
            configService,
            alertsService,
            notificationsService,
            emailProducer,
            planConfigRepo,
            subscriptionRepo,
            userRepo,
            cacheManager,
            subscriptionQueue,
            undefined,
            undefined,
            cryptoSessionRepo,
            nowPaymentsService,
            pixSessionRepo,
            stripeService,
            undefined,
            undefined,
            undefined,
            ePayService,
        );

        return { service, subs, notificationsService, emailProducer };
    }

    it('ignores delayed failed/expired webhooks on ACTIVE subscriptions and handles idempotent refund without reactivation', async () => {
        const sub: any = {
            id: 'sub-active-1',
            userId: 'user-1',
            planConfigId: 'plan-pro',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-ACT-1',
            externalTransactionId: 'ext-1',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'card',
            currentPeriodEnd: new Date(Date.now() + 25 * 86_400_000),
        };
        const h = createSubscriptionHarness({ subs: [sub] });

        // Out-of-order delayed failed webhook must NOT revoke an ACTIVE subscription
        await h.service.processPaymentWebhook({
            event: 'payment.failed',
            data: { reference: 'TOREX-ACT-1', status: 'failed' },
        });
        expect(sub.status).toBe(SubscriptionStatus.ACTIVE);

        // Refund webhook revokes ACTIVE subscription and notifies once
        await h.service.processPaymentWebhook({
            event: 'payment.refunded',
            data: { reference: 'TOREX-ACT-1', status: 'refunded' },
        });
        expect(sub.status).toBe(SubscriptionStatus.CANCELLED);
        expect(h.notificationsService.create).toHaveBeenCalledTimes(1);

        // Duplicate refund delivery must not send a second notification
        await h.service.processPaymentWebhook({
            event: 'payment.reversed',
            data: { reference: 'TOREX-ACT-1', status: 'reversed' },
        });
        expect(h.notificationsService.create).toHaveBeenCalledTimes(1);

        // Delayed success replay after refund must NEVER reactivate the refunded subscription
        await h.service.processPaymentWebhook({
            event: 'payment.completed',
            data: { reference: 'TOREX-ACT-1', status: 'success' },
        });
        expect(sub.status).toBe(SubscriptionStatus.CANCELLED);
    });

    it('revokes ACTIVE Crypto/PIX subscriptions on remote refund and blocks zero-amount payment bypass', async () => {
        const cryptoSub: any = {
            id: 'sub-np-1',
            userId: 'user-1',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-NP-1',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'crypto',
            currentPeriodEnd: new Date(Date.now() + 25 * 86_400_000),
        };
        const cryptoSess: any = {
            id: 'cs-1',
            subscriptionId: 'sub-np-1',
            paymentReference: 'TOREX-NP-1',
            providerPaymentId: 'np-pay-1',
            providerStatus: 'finished',
            cryptoAmount: '20',
            actuallyPaid: '20',
        };

        const pixSub: any = {
            id: 'sub-pix-1',
            userId: 'user-2',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-PIX-1',
            status: SubscriptionStatus.ACTIVE,
            cycle: SubscriptionCycle.MONTHLY,
            paymentMethod: 'pix',
            currentPeriodEnd: new Date(Date.now() + 25 * 86_400_000),
        };
        const pixSess: any = {
            id: 'px-1',
            subscriptionId: 'sub-pix-1',
            paymentReference: 'TOREX-PIX-1',
            providerTransactionId: 'pi_pix_1',
            providerStatus: 'paid',
            amountBrl: '100',
        };

        // Zero-amount pending crypto & pix sessions must NOT activate
        const pendingCryptoSub: any = {
            id: 'sub-np-zero',
            userId: 'user-3',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-NP-ZERO',
            status: SubscriptionStatus.APPROVAL_PENDING,
            cycle: SubscriptionCycle.MONTHLY,
        };
        const pendingCryptoSess: any = {
            id: 'cs-zero',
            subscriptionId: 'sub-np-zero',
            paymentReference: 'TOREX-NP-ZERO',
            providerPaymentId: 'np-pay-zero',
            providerStatus: 'waiting',
            cryptoAmount: '20',
        };
        const pendingPixSub: any = {
            id: 'sub-pix-zero',
            userId: 'user-4',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-PIX-ZERO',
            status: SubscriptionStatus.APPROVAL_PENDING,
            cycle: SubscriptionCycle.MONTHLY,
        };
        const pendingPixSess: any = {
            id: 'px-zero',
            subscriptionId: 'sub-pix-zero',
            paymentReference: 'TOREX-PIX-ZERO',
            providerTransactionId: 'pi_pix_zero',
            providerStatus: 'pending',
            amountBrl: '100',
        };

        const nowPaymentsRemote = jest.fn(async (pid: string) => {
            if (pid === 'np-pay-1') {
                return { payment_id: 'np-pay-1', order_id: 'TOREX-NP-1', payment_status: 'refunded' };
            }
            return {
                payment_id: 'np-pay-zero',
                order_id: 'TOREX-NP-ZERO',
                payment_status: 'finished',
                pay_amount: 20,
                actually_paid: 0,
            };
        });
        const stripeRemote = jest.fn(async (piId: string) => {
            if (piId === 'pi_pix_1') {
                return {
                    success: true,
                    status: 'APPROVED',
                    stripeStatus: 'succeeded',
                    amount: 100,
                    paymentIntentId: 'pi_pix_1',
                    reference: 'TOREX-PIX-1',
                    data: { charges: { data: [{ refunded: true }] } },
                };
            }
            return {
                success: true,
                status: 'APPROVED',
                stripeStatus: 'succeeded',
                amount: 0,
                paymentIntentId: 'pi_pix_zero',
                reference: 'TOREX-PIX-ZERO',
                data: {},
            };
        });

        const h = createSubscriptionHarness({
            subs: [cryptoSub, pixSub, pendingCryptoSub, pendingPixSub],
            cryptoSessions: [cryptoSess, pendingCryptoSess],
            pixSessions: [pixSess, pendingPixSess],
            nowPaymentsRemote,
            stripeRemote,
        });

        await h.service.processNowPaymentsWebhook({
            payment_id: 'np-pay-1',
            order_id: 'TOREX-NP-1',
            payment_status: 'refunded',
        });
        expect(cryptoSub.status).toBe(SubscriptionStatus.CANCELLED);

        await h.service.processStripeWebhook({
            type: 'charge.refunded',
            data: { object: { id: 'pi_pix_1', object: 'payment_intent', metadata: { reference: 'TOREX-PIX-1' } } },
        });
        expect(pixSub.status).toBe(SubscriptionStatus.CANCELLED);

        // Zero-amount paid notifications must NOT activate pending subscriptions
        await h.service.processNowPaymentsWebhook({
            payment_id: 'np-pay-zero',
            order_id: 'TOREX-NP-ZERO',
            payment_status: 'finished',
        });
        expect(pendingCryptoSub.status).toBe(SubscriptionStatus.APPROVAL_PENDING);

        await h.service.processStripeWebhook({
            type: 'payment_intent.succeeded',
            data: { object: { id: 'pi_pix_zero', object: 'payment_intent', metadata: { reference: 'TOREX-PIX-ZERO' } } },
        });
        expect(pendingPixSub.status).toBe(SubscriptionStatus.APPROVAL_PENDING);
    });

    it('processes ePay paid and refund webhooks idempotently', async () => {
        const sub: any = {
            id: 'sub-epay-1',
            userId: 'user-mz-1',
            planConfig: { id: 'plan-pro', tier: 'PRO', monthlyPrice: 19.99 },
            paymentReference: 'TOREX-EPAY-1',
            externalTransactionId: 'EPAY-TX-1',
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            status: SubscriptionStatus.APPROVAL_PENDING,
            cycle: SubscriptionCycle.MONTHLY,
        };
        const h = createSubscriptionHarness({ subs: [sub] });

        await h.service.processEpayWebhook({
            event: 'payment.paid',
            data: { external_reference: 'TOREX-EPAY-1', payment_id: 'EPAY-TX-1', status: 'paid' },
        });
        expect(sub.status).toBe(SubscriptionStatus.ACTIVE);

        await h.service.processEpayWebhook({
            event: 'refund.approved',
            data: { external_reference: 'TOREX-EPAY-1', payment_id: 'EPAY-TX-1', status: 'refunded' },
        });
        expect(sub.status).toBe(SubscriptionStatus.CANCELLED);
    });
});
