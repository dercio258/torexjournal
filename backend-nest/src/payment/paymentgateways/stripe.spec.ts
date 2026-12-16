import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import {
    StripeService,
    validateCpfOrCnpj,
} from './stripe.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('StripeService', () => {
    function createService(overrides: Record<string, string> = {}) {
        const env: Record<string, string> = {
            STRIPE_SECRET_KEY: 'sk_test_12345',
            STRIPE_PUBLISHABLE_KEY: 'pk_test_12345',
            STRIPE_WEBHOOK_SECRET: 'whsec_test_secret',
            ...overrides,
        };
        const configService: any = {
            get: jest.fn((key: string) => env[key]),
        };
        return new StripeService(configService);
    }

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('validates CPF and CNPJ check digits and normalizes Portuguese phones & methods', () => {
        const service = createService();
        expect(validateCpfOrCnpj('52998224725').valid).toBe(true);
        expect(validateCpfOrCnpj('52998224725').type).toBe('CPF');
        expect(validateCpfOrCnpj('11111111111').valid).toBe(false);
        expect(validateCpfOrCnpj('11222333000181').valid).toBe(true);
        expect(validateCpfOrCnpj('11222333000181').type).toBe('CNPJ');

        expect(service.normalizePortuguesePhone('912345678')).toBe('+351912345678');
        expect(service.normalizePortuguesePhone('+351 961 234 567')).toBe('+351961234567');
        expect(service.normalizePortuguesePhone('841234567')).toBeNull();

        expect(service.normalizeStripeMethod('mbway')).toBe('mb_way');
        expect(service.normalizeStripeMethod('amazonpay')).toBe('amazon_pay');
        expect(service.normalizeStripeMethod('card_eur')).toBe('card');
    });

    it('creates Stripe Checkout Session for cards with metadata', async () => {
        const service = createService();
        mockedAxios.post.mockResolvedValueOnce({
            data: {
                id: 'cs_test_123',
                url: 'https://checkout.stripe.com/pay/cs_test_123',
                payment_intent: 'pi_test_123',
            },
        } as any);

        const res = await service.createCheckoutSession({
            amount: 19.99,
            currency: 'USD',
            paymentMethod: 'card',
            reference: 'TOREX-CARD-1',
            customerEmail: 'user@torex.com',
            successUrl: 'https://app.torex.com/success',
            cancelUrl: 'https://app.torex.com/cancel',
        });

        expect(res.sessionId).toBe('cs_test_123');
        expect(res.checkoutUrl).toBe('https://checkout.stripe.com/pay/cs_test_123');
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'https://api.stripe.com/v1/checkout/sessions',
            expect.stringContaining('payment_method_types%5B0%5D=card'),
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer sk_test_12345',
                }),
            }),
        );
    });

    it('creates PIX PaymentIntent returning EMV code and QR Code image', async () => {
        const service = createService();
        mockedAxios.post.mockResolvedValueOnce({
            data: {
                id: 'pi_pix_1',
                client_secret: 'pi_pix_1_secret',
                status: 'requires_action',
                next_action: {
                    pix_display_qr_code: {
                        data: '00020126580014br.gov.bcb.pix',
                        image_url_png: 'https://stripe.com/qr/pix_1.png',
                        expires_at: Math.floor(Date.now() / 1000) + 1800,
                    },
                },
            },
        } as any);

        const res = await service.createPixPaymentIntent({
            amountBrl: 115.5,
            reference: 'TOREX-PIX-1',
            customerEmail: 'br@torex.com',
            customerName: 'Carlos Silva',
            taxId: '52998224725',
        });

        expect(res.paymentIntentId).toBe('pi_pix_1');
        expect(res.emvCode).toBe('00020126580014br.gov.bcb.pix');
        expect(res.qrCodeDataUrl).toBe('https://stripe.com/qr/pix_1.png');
    });

    it('creates MB WAY push PaymentIntent and validates EPS bank selection', async () => {
        const service = createService();
        mockedAxios.post.mockResolvedValueOnce({
            data: {
                id: 'pi_mbway_1',
                status: 'requires_action',
            },
        } as any);

        const mbRes = await service.createMbWayPaymentIntent({
            amountEur: 18.5,
            phone: '912345678',
            reference: 'TOREX-MBW-1',
            customerEmail: 'pt@torex.com',
            customerName: 'Ana Costa',
        });

        expect(mbRes.paymentIntentId).toBe('pi_mbway_1');
        expect(mbRes.phone).toBe('+351912345678');

        await expect(
            service.createDirectRedirectPaymentIntent({
                amount: 18.5,
                currency: 'EUR',
                paymentMethod: 'eps',
                epsBank: 'invalid_bank_code',
                reference: 'TOREX-EPS-1',
                customerEmail: 'at@torex.com',
                returnUrl: 'https://app.torex.com/success',
            }),
        ).rejects.toThrow(BadRequestException);

        mockedAxios.post.mockResolvedValueOnce({
            data: {
                id: 'pi_eps_1',
                status: 'requires_action',
                next_action: {
                    redirect_to_url: { url: 'https://hooks.stripe.com/redirect/eps_1' },
                },
            },
        } as any);

        const epsRes = await service.createDirectRedirectPaymentIntent({
            amount: 18.5,
            currency: 'EUR',
            paymentMethod: 'eps',
            epsBank: 'bank_austria',
            reference: 'TOREX-EPS-1',
            customerEmail: 'at@torex.com',
            returnUrl: 'https://app.torex.com/success',
        });
        expect(epsRes.checkoutUrl).toBe('https://hooks.stripe.com/redirect/eps_1');
    });

    it('creates on-site card PaymentIntent (inline_elements) and resolves publishable key cleanly', async () => {
        const service = createService();
        const fallbackService = createService({
            STRIPE_PUBLISHABLE_KEY: '',
            STRIPE_EUR_PUBLISHABLE_KEY: 'pk_test_eur_fallback',
        });

        expect(service.getPublicPublishableKey()).toBe('pk_test_12345');
        expect(fallbackService.getPublicPublishableKey()).toBe('pk_test_eur_fallback');

        mockedAxios.post.mockResolvedValueOnce({
            data: {
                id: 'pi_card_inline_1',
                client_secret: 'pi_card_inline_1_secret_xyz',
                status: 'requires_payment_method',
            },
        } as any);

        const res = await service.createCardPaymentIntent({
            amount: 29.99,
            currency: 'USD',
            reference: 'TOREX-INLINE-1',
            publicId: 'usr_123',
            productName: 'Torex Journal PRO',
            customerEmail: 'trader@torex.com',
            customerName: 'Maria Silva',
        });

        expect(res.mode).toBe('inline_elements');
        expect(res.paymentIntentId).toBe('pi_card_inline_1');
        expect(res.clientSecret).toBe('pi_card_inline_1_secret_xyz');
        expect(res.publishableKey).toBe('pk_test_12345');
        expect(mockedAxios.post).toHaveBeenCalledWith(
            'https://api.stripe.com/v1/payment_intents',
            expect.stringContaining('payment_method_types%5B0%5D=card'),
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer sk_test_12345',
                }),
            }),
        );
    });

    it('verifies Stripe-Signature HMAC-SHA256 webhooks', () => {
        const service = createService();
        const rawBody = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded' });
        const ts = Math.floor(Date.now() / 1000);
        const sig = crypto
            .createHmac('sha256', 'whsec_test_secret')
            .update(`${ts}.${rawBody}`)
            .digest('hex');

        expect(service.verifyWebhookSignature(rawBody, `t=${ts},v1=${sig}`)).toEqual({ valid: true });
        expect(service.verifyWebhookSignature(rawBody, `t=${ts},v1=wrong`)).toEqual({
            valid: false,
            reason: 'invalid_signature',
        });
    });
});
