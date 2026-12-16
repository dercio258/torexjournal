import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { EPayService } from './epay.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('EPayService', () => {
    function createService(overrides: Record<string, string | undefined> = {}) {
        const env: Record<string, string | undefined> = {
            EPAY_LOCAL_API_URL: 'http://localhost:3009',
            EPAY_LOCAL_PORT: '3009',
            EPAY_API_SECRET_KEY: 'local-secret',
            EPAY_BASE_URL: 'https://checkout.epay.co.mz/api/v1',
            EPAY_API_KEY: 'epay-api-key',
            EPAY_SECRET_KEY: 'epay-store-secret',
            EPAY_WEBHOOK_SECRET: 'epay-wh-secret',
            EPAY_CALLBACK_URL: 'https://api.torexjournal.com/api/webhook/epay',
            EPAY_RETURN_URL: 'https://torexjournal.com/subscription/success',
            ...overrides,
        };
        const configService: any = {
            get: jest.fn((key: string) => env[key]),
        };
        return new EPayService(configService);
    }

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('normalizes Mozambican phone numbers correctly', () => {
        const service = createService();
        expect(service.formatPhone('+258 84 123 4567')).toBe('841234567');
        expect(service.formatPhone('00258861234567')).toBe('861234567');
        expect(service.formatPhone('871234567')).toBe('871234567');
    });

    it('submits full payload to primary Playwright microservice on default port 3009 without returning checkout link', async () => {
        const service = createService({ EPAY_LOCAL_API_URL: undefined, EPAY_LOCAL_PORT: undefined });
        mockedAxios.post.mockResolvedValueOnce({
            status: 201,
            data: {
                payment_id: '01m_canonical_id',
                transaction_id: 'EPAY-PW-101',
                checkout_url: 'https://checkout.epay.co.mz/p/should_be_stripped',
                message: 'Enviado',
            },
        } as any);

        const res = await service.createPayment({
            amountMzn: 1480,
            reference: 'TOREX-REF-1',
            phoneNumber: '+258861234567',
            method: 'emola',
            customerName: 'Joao',
            customerEmail: 'joao@torex.com',
            description: 'Torex Journal PRO (Mensal)',
        });

        expect(res.success).toBe(true);
        expect(res.channel).toBe('local_playwright');
        expect(res.paymentType).toBe('E');
        expect(res.paymentId).toBe('01m_canonical_id');
        expect(res.transactionId).toBe('EPAY-PW-101');
        expect(res.checkoutUrl).toBeNull();
        expect(res.rawData).not.toHaveProperty('checkout_url');
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'http://localhost:3009/api/v1/checkout',
            expect.objectContaining({
                amount: 1480,
                currency: 'MZN',
                description: 'Torex Journal PRO (Mensal)',
                external_reference: 'TOREX-REF-1',
                payment_type: 'E',
                method: 'emola',
                buyer_name: 'Joao',
                buyer_phone: '861234567',
                buyer_email: 'joao@torex.com',
                customer_name: 'Joao',
                customer_phone: '861234567',
                customer_email: 'joao@torex.com',
                callback_url: 'https://api.torexjournal.com/api/webhook/epay',
                return_url: 'https://torexjournal.com/subscription/success',
            }),
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer local-secret',
                    'x-api-key': 'local-secret',
                    'Idempotency-Key': 'TOREX-REF-1',
                }),
            }),
        );
    });

    it('respects custom EPAY_LOCAL_PORT when EPAY_LOCAL_API_URL is omitted', async () => {
        const service = createService({ EPAY_LOCAL_API_URL: undefined, EPAY_LOCAL_PORT: '3019' });
        mockedAxios.post.mockResolvedValueOnce({
            status: 201,
            data: { transaction_id: 'EPAY-PW-3019' },
        } as any);

        await service.createPayment({
            amountMzn: 740,
            reference: 'TOREX-REF-PORT',
            phoneNumber: '841234567',
            method: 'mpesa',
        });

        expect(mockedAxios.post).toHaveBeenCalledWith(
            'http://localhost:3019/api/v1/checkout',
            expect.any(Object),
            expect.any(Object),
        );
    });

    it('falls back to direct ePay REST API when Playwright microservice fails', async () => {
        const service = createService();
        mockedAxios.post
            .mockRejectedValueOnce(new Error('ECONNREFUSED 127.0.0.1:3005'))
            .mockResolvedValueOnce({
                status: 200,
                data: {
                    data: {
                        payment_id: 'EPAY-DIR-202',
                        status: 'pending',
                    },
                },
            } as any);

        const res = await service.createPayment({
            amountMzn: 740,
            reference: 'TOREX-REF-2',
            phoneNumber: '841234567',
            method: 'mpesa',
        });

        expect(res.channel).toBe('direct_api');
        expect(res.paymentType).toBe('M');
        expect(res.transactionId).toBe('EPAY-DIR-202');
        expect(mockedAxios.post).toHaveBeenNthCalledWith(
            2,
            'https://checkout.epay.co.mz/api/v1/payments',
            expect.objectContaining({
                payment_type: 'M',
                amount: 740,
                customer_phone: '841234567',
            }),
            expect.any(Object),
        );
    });

    it('rejects invalid Mozambican numbers before calling gateway', async () => {
        const service = createService();
        await expect(
            service.createPayment({
                amountMzn: 740,
                reference: 'REF',
                phoneNumber: '911234567',
                method: 'mpesa',
            }),
        ).rejects.toThrow(BadRequestException);
        expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('checks remote ePay status for paid and failed states', async () => {
        const service = createService();
        mockedAxios.get.mockResolvedValueOnce({
            status: 200,
            data: {
                data: { status: 'paid', amount: 1480, currency: 'MZN', external_reference: 'REF-1' },
            },
        } as any);

        const paid = await service.checkStatus('EPAY-1');
        expect(paid.isPaid).toBe(true);
        expect(paid.isFailed).toBe(false);

        mockedAxios.get.mockResolvedValueOnce({
            status: 200,
            data: {
                data: {
                    status: 'failed',
                    failure_code: 'insufficient_funds',
                    failure_cause: 'Customer wallet balance below amount',
                    failure_message: 'Saldo insuficiente na carteira',
                },
            },
        } as any);

        const failed = await service.checkStatus('EPAY-2');
        expect(failed.isFailed).toBe(true);
        expect(failed.isPaid).toBe(false);
        expect(failed.failureCode).toBe('insufficient_funds');
        expect(failed.failureCause).toBe('Customer wallet balance below amount');
        expect(failed.failureMessage).toContain('Saldo insuficiente');

        mockedAxios.get.mockResolvedValueOnce({
            status: 200,
            data: {
                status: 'failed',
                failure_code: 'customer_timeout',
            },
        } as any);

        const timedOut = await service.checkStatus('EPAY-3');
        expect(timedOut.isFailed).toBe(true);
        expect(timedOut.failureCode).toBe('customer_timeout');
        expect(timedOut.failureMessage).toContain('expir');
    });

    it('uses EPAY_SECRET_KEY in direct API fallback with Idempotency-Key and callback_url', async () => {
        const service = createService({
            EPAY_LOCAL_API_URL: '',
            EPAY_API_KEY: '',
            EPAY_SECRET_KEY: 'sk_live_store_only',
            EPAY_CALLBACK_URL: 'https://api.torexjournal.com/api/webhook/epay',
        });

        mockedAxios.post
            .mockResolvedValueOnce({
                status: 201,
                data: { id: '01j9x7a_direct', status: 'pending' },
            } as any);

        const res = await service.createPayment({
            amountMzn: 1480,
            reference: 'TOREX-REF-3',
            phoneNumber: '841234567',
            method: 'mpesa',
        });

        expect(res.channel).toBe('direct_api');
        expect(res.paymentId).toBe('01j9x7a_direct');
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'https://checkout.epay.co.mz/api/v1/payments',
            expect.objectContaining({
                external_reference: 'TOREX-REF-3',
                callback_url: 'https://api.torexjournal.com/api/webhook/epay',
            }),
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer sk_live_store_only',
                    'Idempotency-Key': 'TOREX-REF-3',
                }),
            }),
        );
    });

    it('verifies X-Epay-Signature and X-EducavelPay-Signature HMAC-SHA256 headers', () => {
        const service = createService();
        const rawBody = JSON.stringify({ event: 'payment.paid', data: { payment_id: 'p1' } });
        const ts = Math.floor(Date.now() / 1000);
        const sig = crypto
            .createHmac('sha256', 'epay-wh-secret')
            .update(`${ts}.${rawBody}`)
            .digest('hex');

        expect(
            service.verifySignature({ 'x-epay-signature': `t=${ts},v1=${sig}` }, rawBody),
        ).toEqual({ valid: true });

        const cbSig = crypto
            .createHmac('sha256', 'epay-store-secret')
            .update(rawBody)
            .digest('hex');

        expect(
            service.verifySignature({ 'x-educavelpay-signature': cbSig }, rawBody),
        ).toEqual({ valid: true });

        expect(
            service.verifySignature({ 'x-epay-signature': `t=${ts},v1=deadbeef` }, rawBody),
        ).toEqual({ valid: false, reason: 'invalid_signature' });

        const oldTs = ts - 900;
        const oldSig = crypto
            .createHmac('sha256', 'epay-wh-secret')
            .update(`${oldTs}.${rawBody}`)
            .digest('hex');
        expect(
            service.verifySignature({ 'x-epay-signature': `t=${oldTs},v1=${oldSig}` }, rawBody),
        ).toEqual({ valid: false, reason: 'expired_timestamp' });
    });
});
