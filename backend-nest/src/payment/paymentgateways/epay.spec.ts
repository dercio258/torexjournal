import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { EPayService } from './epay.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('EPayService', () => {
    function createService(overrides: Record<string, string> = {}) {
        const env: Record<string, string> = {
            EPAY_LOCAL_API_URL: 'http://localhost:3005',
            EPAY_API_SECRET_KEY: 'local-secret',
            EPAY_BASE_URL: 'https://checkout.epay.co.mz/api/v1',
            EPAY_API_KEY: 'epay-api-key',
            EPAY_SECRET_KEY: 'epay-store-secret',
            EPAY_WEBHOOK_SECRET: 'epay-wh-secret',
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

    it('submits M-Pesa / e-Mola via primary Playwright microservice and maps payment_type', async () => {
        const service = createService();
        mockedAxios.post.mockResolvedValueOnce({
            status: 201,
            data: { transaction_id: 'EPAY-PW-101', message: 'Enviado' },
        } as any);

        const res = await service.createPayment({
            amountMzn: 1480,
            reference: 'TOREX-REF-1',
            phoneNumber: '+258861234567',
            method: 'emola',
            customerName: 'Joao',
            customerEmail: 'joao@torex.com',
        });

        expect(res.success).toBe(true);
        expect(res.channel).toBe('local_playwright');
        expect(res.paymentType).toBe('E');
        expect(res.transactionId).toBe('EPAY-PW-101');
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'http://localhost:3005/api/v1/checkout',
            expect.objectContaining({
                amount: 1480,
                currency: 'MZN',
                external_reference: 'TOREX-REF-1',
                buyer_phone: '861234567',
                payment_type: 'E',
            }),
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer local-secret',
                }),
            }),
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
            data: { data: { status: 'failed' } },
        } as any);

        const failed = await service.checkStatus('EPAY-2');
        expect(failed.isFailed).toBe(true);
        expect(failed.isPaid).toBe(false);
    });

    it('verifies X-Epay-Signature HMAC-SHA256 headers and rejects tampered or expired timestamps', () => {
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
