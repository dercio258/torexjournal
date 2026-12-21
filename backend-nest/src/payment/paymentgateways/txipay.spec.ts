import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';
import {
    TxiPayService,
    sanitizeTxiPayCustomerName,
    sanitizeTxiPayMetadata,
} from './txipay.service';
import { resolveAuthoritativeGateway } from '../subscription-revenue.util';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

function signTxiPayWebhook(secret: string, rawBody: string, ts?: number): string {
    const timestamp = ts ?? Math.floor(Date.now() / 1000);
    const sig = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${rawBody}`)
        .digest('hex');
    return `t=${timestamp},v1=${sig}`;
}

describe('TxiPay Payment Gateway Service', () => {
    const WEBHOOK_SECRET = 'txipay-test-webhook-secret-32chars';

    const createConfig = (overrides: Record<string, string> = {}) =>
        ({
            get: (key: string) => {
                const map: Record<string, string> = {
                    TXIPAY_BASE_URL: 'https://pay.txipay.co.mz/',
                    TXIPAY_API_KEY: 'txp_live_test_key_123',
                    TXIPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
                    MOBILE_PAYMENT_GATEWAY: 'txipay',
                    ...overrides,
                };
                return map[key];
            },
        }) as unknown as ConfigService;

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('normalizes Mozambican phone numbers and validates strict operator prefixes (84/85, 86/87/88)', async () => {
        const service = new TxiPayService(createConfig());
        expect(service.isConfigured()).toBe(true);
        expect(service.isPrimaryForMobile()).toBe(true);

        expect(service.formatPhone('+258 84 123 4567')).toBe('841234567');
        expect(service.formatPhone('00258861234567')).toBe('861234567');
        expect(service.formatPhone('258881234567')).toBe('881234567');
        expect(service.formatPhone('0851234567')).toBe('851234567');

        // Rejects E-Mola prefix on M-Pesa
        await expect(
            service.createPayment({
                amountMzn: 250,
                reference: 'REF-BAD-MPESA',
                phoneNumber: '861234567',
                method: 'mpesa',
            }),
        ).rejects.toThrow(BadRequestException);

        // Rejects M-Pesa prefix on E-Mola
        await expect(
            service.createPayment({
                amountMzn: 250,
                reference: 'REF-BAD-EMOLA',
                phoneNumber: '841234567',
                method: 'emola',
            }),
        ).rejects.toThrow(BadRequestException);

        // Accepts 88 prefix for E-Mola
        mockedAxios.post.mockResolvedValueOnce({
            status: 201,
            data: {
                id: 'pay_emola_88',
                status: 'awaiting_pin',
                amount: '250.00',
                amount_minor: 25000,
                currency: 'MZN',
            },
        } as any);

        const emolaRes = await service.createPayment({
            amountMzn: 250,
            reference: 'TOREX-EMOLA-88',
            phoneNumber: '+258 88 555 4433',
            method: 'emola',
            customerName: 'Alberto Xipenete',
        });

        expect(emolaRes).toMatchObject({
            success: true,
            paymentId: 'pay_emola_88',
            channel: 'txipay_api',
            paymentType: 'E',
            status: 'awaiting_pin',
            checkoutUrl: null,
        });
    });

    it('sanitizes customer names and clamps metadata to depth 3, max 50 keys, and <= 16 KB', () => {
        expect(sanitizeTxiPayCustomerName('Alberto_Xipenete 123!')).toBe('Alberto Xipenete');
        expect(sanitizeTxiPayCustomerName('99')).toBe('Cliente Torex');

        const deepMeta = {
            order_id: 'ORD-1',
            nested: {
                lvl2: {
                    lvl3: { tooDeep: 'drop' },
                    ok: 'keep',
                },
            },
        };
        const sanitized = sanitizeTxiPayMetadata(deepMeta);
        expect(sanitized).toEqual({
            order_id: 'ORD-1',
            nested: { lvl2: { ok: 'keep' } },
        });

        const manyKeys: Record<string, string> = {};
        for (let i = 0; i < 65; i++) {
            manyKeys[`k_${i}`] = `v_${i}`;
        }
        expect(Object.keys(sanitizeTxiPayMetadata(manyKeys) || {}).length).toBe(50);

        const hugeMeta = {
            a: 'x'.repeat(10000),
            b: 'y'.repeat(10000),
        };
        const trimmed = sanitizeTxiPayMetadata(hugeMeta);
        expect(trimmed).toEqual({ a: 'x'.repeat(10000) });
        expect(Buffer.byteLength(JSON.stringify(trimmed), 'utf8')).toBeLessThanOrEqual(16 * 1024);
    });

    it('creates payment with Bearer auth, Idempotency-Key, string amount, no customer_email, and retries HTTP 429 preserving Idempotency-Key', async () => {
        const service = new TxiPayService(createConfig());

        mockedAxios.post
            .mockRejectedValueOnce({
                response: {
                    status: 429,
                    headers: {
                        'retry-after': '0.01',
                        'x-ratelimit-limit': '60',
                        'x-ratelimit-remaining': '0',
                    },
                    data: { message: 'Too Many Requests' },
                },
            })
            .mockResolvedValueOnce({
                status: 201,
                headers: {
                    'x-ratelimit-limit': '60',
                    'x-ratelimit-remaining': '59',
                },
                data: {
                    id: 'txp_pay_001',
                    external_reference: 'PEDIDO-1024',
                    method: 'emola',
                    amount: '250.00',
                    amount_minor: 25000,
                    currency: 'MZN',
                    status: 'awaiting_pin',
                },
            } as any);

        const res = await service.createPayment({
            amountMzn: 250,
            reference: 'PEDIDO-1024',
            phoneNumber: '861234567',
            method: 'emola',
            customerName: 'Alberto Xipenete',
            metadata: { order_id: 'ORD-1024', plan: 'PRO' },
        });

        expect(res).toMatchObject({
            success: true,
            paymentId: 'txp_pay_001',
            transactionId: 'txp_pay_001',
            channel: 'txipay_api',
            paymentType: 'E',
            amountMzn: 250,
            status: 'awaiting_pin',
            checkoutUrl: null,
        });

        expect(mockedAxios.post).toHaveBeenCalledTimes(2);
        const [url1, body1, cfg1] = mockedAxios.post.mock.calls[0];
        const [, , cfg2] = mockedAxios.post.mock.calls[1];

        expect(url1).toBe('https://pay.txipay.co.mz/v1/payments');
        expect(url1).not.toContain('api_key');
        expect(body1).toEqual({
            method: 'emola',
            amount: '250.00',
            customer_name: 'Alberto Xipenete',
            customer_phone: '861234567',
            external_reference: 'PEDIDO-1024',
            metadata: { order_id: 'ORD-1024', plan: 'PRO' },
        });
        expect((body1 as any).customer_email).toBeUndefined();
        expect(cfg1?.headers?.Authorization).toBe('Bearer txp_live_test_key_123');
        expect(cfg1?.headers?.['Idempotency-Key']).toBeTruthy();
        expect(cfg2?.headers?.['Idempotency-Key']).toBe(cfg1?.headers?.['Idempotency-Key']);
    });

    it('checks payment status with ?sync=true across all public states and 404', async () => {
        const service = new TxiPayService(createConfig());

        mockedAxios.get.mockResolvedValueOnce({
            status: 200,
            data: { id: 'p1', status: 'paid', amount_minor: 25000, currency: 'MZN' },
        } as any);
        const paid = await service.checkStatus('p1');
        expect(mockedAxios.get).toHaveBeenCalledWith(
            'https://pay.txipay.co.mz/v1/payments/p1?sync=true',
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer txp_live_test_key_123',
                }),
            }),
        );
        expect(paid).toMatchObject({ success: true, isPaid: true, isFailed: false, isPending: false, amount: 250 });

        for (const pendingState of ['pending', 'awaiting_pin']) {
            mockedAxios.get.mockResolvedValueOnce({
                status: 200,
                data: { id: 'p_wait', status: pendingState },
            } as any);
            const r = await service.checkStatus('p_wait');
            expect(r).toMatchObject({ isPaid: false, isFailed: false, isPending: true });
        }

        for (const failState of ['failed', 'timeout', 'cancelled']) {
            mockedAxios.get.mockResolvedValueOnce({
                status: 200,
                data: { id: 'p_fail', status: failState },
            } as any);
            const r = await service.checkStatus('p_fail');
            expect(r).toMatchObject({ isPaid: false, isFailed: true, isPending: false });
            if (failState === 'timeout') {
                expect(r.failureCode).toBe('customer_timeout');
            }
        }

        mockedAxios.get.mockResolvedValueOnce({ status: 404, data: {} } as any);
        const notFound = await service.checkStatus('missing_id');
        expect(notFound).toMatchObject({ success: false, status: 'NOT_FOUND', isPending: true });
    });

    it('verifies X-TxiPay-Signature HMAC-SHA256 on raw body with constant-time comparison and replay check', () => {
        const service = new TxiPayService(createConfig());
        const rawBody = JSON.stringify({
            event: 'payment.paid',
            data: { id: 'txp_pay_001', status: 'paid' },
        });
        const sig = signTxiPayWebhook(WEBHOOK_SECRET, rawBody);

        expect(
            service.verifyWebhookSignature({ 'x-txipay-signature': sig }, rawBody),
        ).toEqual({ valid: true });

        expect(
            service.verifyWebhookSignature(
                { 'X-TxiPay-Signature': sig },
                Buffer.from(rawBody, 'utf8'),
            ),
        ).toEqual({ valid: true });

        // Tampered raw body
        expect(
            service.verifyWebhookSignature({ 'x-txipay-signature': sig }, `${rawBody} `),
        ).toEqual({ valid: false, reason: 'invalid_signature' });

        // Expired timestamp (> 5 minutes)
        const oldSig = signTxiPayWebhook(
            WEBHOOK_SECRET,
            rawBody,
            Math.floor(Date.now() / 1000) - 600,
        );
        expect(
            service.verifyWebhookSignature({ 'x-txipay-signature': oldSig }, rawBody),
        ).toEqual({ valid: false, reason: 'expired_timestamp' });

        // Missing header
        expect(service.verifyWebhookSignature({}, rawBody)).toEqual({
            valid: false,
            reason: 'missing_headers',
        });

        // Malformed v1 (non-hex / odd length)
        expect(
            service.verifyWebhookSignature(
                { 'x-txipay-signature': `t=${Math.floor(Date.now() / 1000)},v1=not-hex!` },
                rawBody,
            ),
        ).toEqual({ valid: false, reason: 'invalid_format' });

        // Missing secret
        const noSecretService = new TxiPayService(createConfig({ TXIPAY_WEBHOOK_SECRET: '' }));
        expect(
            noSecretService.verifyWebhookSignature({ 'x-txipay-signature': sig }, rawBody),
        ).toEqual({ valid: false, reason: 'missing_secret' });

        // Authoritative gateway recognition
        expect(
            resolveAuthoritativeGateway(
                { gatewayMetadata: { txipayPaymentId: 'txp_pay_001' } } as any,
                'emola',
            ),
        ).toBe('txipay');
        expect(
            resolveAuthoritativeGateway(
                { gatewayMetadata: { channel: 'txipay_api' } } as any,
                'mpesa',
            ),
        ).toBe('txipay');
    });
});
