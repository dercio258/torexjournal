import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
    PaySuiteService,
    sanitizePaySuitePayerName,
} from './paysuite.service';
import { resolveAuthoritativeGateway } from '../subscription-revenue.util';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const parser = require('./paysuite/src/paysuiteParser');

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('PaySuite Permanent Link Playwright Service & Parser', () => {
    const createConfig = (overrides: Record<string, string> = {}) =>
        ({
            get: (key: string) => {
                const map: Record<string, string> = {
                    PAYSUITE_LOCAL_API_URL: 'http://localhost:3010',
                    PAYSUITE_API_SECRET_KEY: 'paysuite-internal-test-secret-32chars',
                    PAYSUITE_PAYMENT_LINK_URL: 'https://paysuite.tech/l/xawkeo6mgiik',
                    MOBILE_PAYMENT_GATEWAY: 'paysuite',
                    PORT: '3000',
                    ...overrides,
                };
                return map[key];
            },
        }) as unknown as ConfigService;

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('extracts checkout ULIDs, sanitizes payer names, and normalizes Mozambican phones', () => {
        expect(
            parser.extractCheckoutId('https://paysuite.tech/checkout/01MA8JKA7YA3704T0VQM4GVCNN'),
        ).toBe('01MA8JKA7YA3704T0VQM4GVCNN');
        expect(
            parser.extractCheckoutId(
                'https://paysuite.tech/checkout/01MA8FRTCFN7VYYF0FEHQ5V6XP/success',
            ),
        ).toBe('01MA8FRTCFN7VYYF0FEHQ5V6XP');

        expect(parser.sanitizePayerName('Carlos Silva 123!')).toBe('Carlos Silva');
        expect(sanitizePaySuitePayerName('Dércio_Matsope-99')).toBe('Dércio Matsope');
        expect(parser.sanitizePayerName('12345')).toBe('Cliente Torex');

        expect(parser.normalizeMozPhone('+258 84 123 4567')).toBe('841234567');
        expect(parser.normalizeMozPhone('00258861234567')).toBe('861234567');
        expect(parser.normalizeMozPhone('871234567')).toBe('871234567');
    });

    it('classifies PT and EN DOM states accurately for paid, failed, timeout, and waiting', () => {
        expect(
            parser.classifyPaySuiteDomState({
                url: 'https://paysuite.tech/checkout/01MA8FRTCFN7VYYF0FEHQ5V6XP/success',
                dataPageComponent: 'Checkout/Success',
                bodyText: 'Payment completed successfully!',
            }).state,
        ).toBe('paid');

        expect(
            parser.classifyPaySuiteDomState({
                url: 'https://paysuite.tech/checkout/01MA8JKA7YA3704T0VQM4GVCNN',
                bodyText: 'Pagamento Realizado com Sucesso!',
            }).state,
        ).toBe('paid');

        expect(
            parser.classifyPaySuiteDomState({
                url: 'https://paysuite.tech/checkout/01ABC',
                alertText: 'Pagamento não aprovado',
            }),
        ).toMatchObject({ state: 'failed', failureCode: 'operator_declined' });

        expect(
            parser.classifyPaySuiteDomState({
                url: 'https://paysuite.tech/checkout/01ABC',
                bodyText: 'Waiting time exceeded. Please try again.',
            }),
        ).toMatchObject({ state: 'timeout', failureCode: 'customer_timeout' });

        expect(
            parser.classifyPaySuiteDomState({
                url: 'https://paysuite.tech/checkout/01ABC',
                bodyText: 'Aguardando confirmação...',
            }).state,
        ).toBe('waiting');
    });

    it('verifies HMAC-SHA256 round-trip between microservice signer and PaySuiteService', () => {
        const service = new PaySuiteService(createConfig());
        const rawBody = JSON.stringify({
            event: 'payment.paid',
            checkout_id: '01MA8JKA7YA3704T0VQM4GVCNN',
            status: 'paid',
        });
        const sig = parser.signInternalCallback('paysuite-internal-test-secret-32chars', rawBody);

        expect(
            service.verifyInternalSignature(
                { 'x-paysuite-internal-signature': sig },
                rawBody,
            ),
        ).toEqual({ valid: true });

        expect(
            service.verifyInternalSignature(
                { 'x-paysuite-internal-signature': sig },
                `${rawBody} `,
            ),
        ).toEqual({ valid: false, reason: 'invalid_signature' });

        const oldSig = parser.signInternalCallback(
            'paysuite-internal-test-secret-32chars',
            rawBody,
            Math.floor(Date.now() / 1000) - 600,
        );
        expect(
            service.verifyInternalSignature(
                { 'x-paysuite-internal-signature': oldSig },
                rawBody,
            ),
        ).toEqual({ valid: false, reason: 'expired_timestamp' });
    });

    it('validates phone prefixes per method and calls microservice without exposing checkoutUrl', async () => {
        const service = new PaySuiteService(createConfig());
        expect(service.isPrimaryForMobile()).toBe(true);

        // Wrong prefix for M-Pesa (86 belongs to E-Mola)
        await expect(
            service.createPayment({
                amountMzn: 100,
                reference: 'REF-BAD-1',
                phoneNumber: '861234567',
                method: 'mpesa',
            }),
        ).rejects.toThrow(BadRequestException);

        // Wrong prefix for E-Mola (84 belongs to M-Pesa)
        await expect(
            service.createPayment({
                amountMzn: 100,
                reference: 'REF-BAD-2',
                phoneNumber: '841234567',
                method: 'emola',
            }),
        ).rejects.toThrow(BadRequestException);

        mockedAxios.post.mockResolvedValueOnce({
            status: 201,
            data: {
                status: 'success',
                checkout_id: '01MA8JKA7YA3704T0VQM4GVCNN',
                transaction_id: '01MA8JKA7YA3704T0VQM4GVCNN',
                checkout_url: 'https://paysuite.tech/checkout/01MA8JKA7YA3704T0VQM4GVCNN',
                message: 'Pedido enviado para o seu telemóvel.',
            },
        } as any);

        const res = await service.createPayment({
            amountMzn: 250,
            reference: 'TOREX-PS-01',
            phoneNumber: '+258 84 555 6677',
            method: 'mpesa',
            customerName: 'Rafael_Júnior 2026',
            customerEmail: 'rafael@example.com',
        });

        expect(res).toMatchObject({
            success: true,
            paymentId: '01MA8JKA7YA3704T0VQM4GVCNN',
            channel: 'paysuite_playwright',
            paymentType: 'M',
            checkoutUrl: null,
        });
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'http://localhost:3010/api/v1/checkout',
            expect.objectContaining({
                amount: 250,
                method: 'mpesa',
                buyer_name: 'Rafael Júnior',
                buyer_email: 'rafael@example.com',
                billing_phone: '845556677',
                payment_link_url: 'https://paysuite.tech/l/xawkeo6mgiik',
                callback_url: 'http://127.0.0.1:3000/api/webhook/paysuite',
            }),
            expect.any(Object),
        );

        // Status polling check
        mockedAxios.get.mockResolvedValueOnce({
            status: 200,
            data: {
                checkout_id: '01MA8JKA7YA3704T0VQM4GVCNN',
                status: 'paid',
                amount: 250,
                currency: 'MZN',
            },
        } as any);
        const status = await service.checkStatus('01MA8JKA7YA3704T0VQM4GVCNN');
        expect(status.isPaid).toBe(true);
        expect(status.isFailed).toBe(false);

        // Revenue util authoritative gateway recognition
        expect(
            resolveAuthoritativeGateway(
                { gatewayMetadata: { paysuiteCheckoutId: '01MA8JKA7YA3704T0VQM4GVCNN' } } as any,
                'mpesa',
            ),
        ).toBe('paysuite');
    });
});
