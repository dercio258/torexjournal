import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';

export interface EpsBankOption {
    code: string;
    label: string;
}

export const EPS_BANKS: EpsBankOption[] = [
    { code: 'erste_bank_und_sparkassen', label: 'Erste Bank und Sparkassen' },
    { code: 'raiffeisen_bankengruppe_osterreich', label: 'Raiffeisen Bankengruppe Österreich' },
    { code: 'bank_austria', label: 'Bank Austria' },
    { code: 'bawag_psk_ag', label: 'BAWAG P.S.K. AG' },
    { code: 'volksbank_gruppe', label: 'Volksbank Gruppe' },
    { code: 'easybank_ag', label: 'Easybank AG' },
    { code: 'oberbank_ag', label: 'Oberbank AG' },
    { code: 'bks_bank_ag', label: 'BKS Bank AG' },
    { code: 'btv_vier_lander_bank', label: 'BTV Vier Länder Bank' },
    { code: 'arzte_und_apotheker_bank', label: 'Ärzte- und Apothekerbank' },
    { code: 'austrian_anadi_bank_ag', label: 'Austrian Anadi Bank AG' },
    { code: 'bankhaus_carl_spangler', label: 'Bankhaus Carl Spängler' },
    { code: 'bankhaus_schelhammer_und_schattera_ag', label: 'Bankhaus Schelhammer & Schattera AG' },
    { code: 'brull_kallmus_bank_ag', label: 'Brüll Kallmus Bank AG' },
    { code: 'capital_bank_grawe_gruppe_ag', label: 'Capital Bank Grawe Gruppe AG' },
    { code: 'deutsche_bank_ag', label: 'Deutsche Bank AG' },
    { code: 'dolomitenbank', label: 'Dolomitenbank' },
    { code: 'hypo_alpeadriabank_international_ag', label: 'Hypo Alpe-Adria-Bank International AG' },
    { code: 'hypo_bank_burgenland_aktiengesellschaft', label: 'Hypo-Bank Burgenland AG' },
    { code: 'hypo_noe_lb_fur_niederosterreich_u_wien', label: 'HYPO NOE Landesbank für NÖ und Wien' },
    { code: 'hypo_oberosterreich_salzburg_steiermark', label: 'HYPO Oberösterreich, Salzburg, Steiermark' },
    { code: 'hypo_tirol_bank_ag', label: 'Hypo Tirol Bank AG' },
    { code: 'hypo_vorarlberg_bank_ag', label: 'Hypo Vorarlberg Bank AG' },
    { code: 'marchfelder_bank', label: 'Marchfelder Bank' },
    { code: 'schoellerbank_ag', label: 'Schoellerbank AG' },
    { code: 'sparda_bank_wien', label: 'Sparda-Bank Wien' },
    { code: 'volkskreditbank_ag', label: 'Volkskreditbank AG' },
    { code: 'vr_bank_braunau', label: 'VR-Bank Braunau' },
];

export const STRIPE_EURO_REDIRECT_METHODS = [
    'bancontact',
    'satispay',
    'eps',
    'amazon_pay',
] as const;

export const STRIPE_PUSH_METHODS = ['mb_way'] as const;

export function sanitizeBrazilianDocument(raw?: string | null): string {
    return String(raw || '').replace(/\D/g, '');
}

export function isValidCpf(raw: string): boolean {
    const digits = sanitizeBrazilianDocument(raw);
    if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
        return false;
    }

    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += Number(digits[i]) * (10 - i);
    }
    let rem = (sum * 10) % 11;
    if (rem === 10) rem = 0;
    if (rem !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) {
        sum += Number(digits[i]) * (11 - i);
    }
    rem = (sum * 10) % 11;
    if (rem === 10) rem = 0;
    return rem === Number(digits[10]);
}

export function isValidCnpj(raw: string): boolean {
    const digits = sanitizeBrazilianDocument(raw);
    if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) {
        return false;
    }

    const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        sum += Number(digits[i]) * weights1[i];
    }
    let rem = sum % 11;
    const d1 = rem < 2 ? 0 : 11 - rem;
    if (d1 !== Number(digits[12])) return false;

    const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    sum = 0;
    for (let i = 0; i < 13; i++) {
        sum += Number(digits[i]) * weights2[i];
    }
    rem = sum % 11;
    const d2 = rem < 2 ? 0 : 11 - rem;
    return d2 === Number(digits[13]);
}

export function validateCpfOrCnpj(raw: string): {
    valid: boolean;
    digits: string;
    type: 'CPF' | 'CNPJ' | null;
    masked: string;
} {
    const digits = sanitizeBrazilianDocument(raw);
    if (digits.length === 11 && isValidCpf(digits)) {
        return {
            valid: true,
            digits,
            type: 'CPF',
            masked: `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`,
        };
    }
    if (digits.length === 14 && isValidCnpj(digits)) {
        return {
            valid: true,
            digits,
            type: 'CNPJ',
            masked: `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-**`,
        };
    }
    return {
        valid: false,
        digits,
        type: null,
        masked: '',
    };
}

export interface StripeWebhookVerificationResult {
    valid: boolean;
    reason?: 'missing_secret' | 'missing_header' | 'invalid_format' | 'expired_timestamp' | 'invalid_signature';
}

@Injectable()
export class StripeService {
    private readonly logger = new Logger(StripeService.name);
    private readonly timeoutMs = 30000;
    private readonly supportedCardCurrencies = ['USD', 'EUR', 'AOA', 'BRL', 'MZN', 'ZAR'];

    constructor(private readonly configService: ConfigService) {}

    private getBaseUrl(): string {
        return String(
            this.configService.get<string>('STRIPE_API_URL') || 'https://api.stripe.com/v1',
        )
            .trim()
            .replace(/\/$/, '');
    }

    private getSecretKey(): string {
        return String(this.configService.get<string>('STRIPE_SECRET_KEY') || '').trim();
    }

    getPublicPublishableKey(): string {
        return String(
            this.configService.get<string>('STRIPE_PUBLISHABLE_KEY') ||
                this.configService.get<string>('STRIPE_EUR_PUBLISHABLE_KEY') ||
                '',
        ).trim();
    }

    private getPublishableKey(): string {
        return this.getPublicPublishableKey();
    }

    private getWebhookSecret(): string {
        return String(this.configService.get<string>('STRIPE_WEBHOOK_SECRET') || '').trim();
    }

    isConfigured(): boolean {
        return Boolean(this.getSecretKey());
    }

    normalizeStripeMethod(method: string): string {
        const m = String(method || '').trim().toLowerCase();
        if (m === 'mbway' || m === 'mb_way') return 'mb_way';
        if (m === 'bancontact') return 'bancontact';
        if (m === 'satispay') return 'satispay';
        if (m === 'eps') return 'eps';
        if (m === 'amazonpay' || m === 'amazon_pay') return 'amazon_pay';
        if (m === 'pix') return 'pix';
        if (['card_eur', 'stripe_card_eur', 'stripe_eur', 'card'].includes(m)) return 'card';
        return m;
    }

    normalizePortuguesePhone(phone: string): string | null {
        let digits = String(phone || '').replace(/\D/g, '');
        if (digits.startsWith('00351')) {
            digits = digits.substring(5);
        } else if (digits.startsWith('351') && digits.length > 9) {
            digits = digits.substring(3);
        }
        if (!/^9\d{8}$/.test(digits)) {
            return null;
        }
        return `+351${digits}`;
    }

    normalizeBrazilianTaxId(taxId: string): string | null {
        const digits = String(taxId || '').replace(/\D/g, '');
        if (digits.length === 11 || digits.length === 14) {
            return digits;
        }
        return null;
    }

    toFormEncoded(
        obj: unknown,
        prefix = '',
        params = new URLSearchParams(),
    ): URLSearchParams {
        if (obj === undefined || obj === null) return params;

        if (Array.isArray(obj)) {
            obj.forEach((val, idx) => {
                const key = prefix ? `${prefix}[${idx}]` : String(idx);
                if (val !== undefined && val !== null) {
                    if (typeof val === 'object') {
                        this.toFormEncoded(val, key, params);
                    } else {
                        params.append(key, String(val));
                    }
                }
            });
            return params;
        }

        if (typeof obj === 'object') {
            Object.entries(obj as Record<string, unknown>).forEach(([k, val]) => {
                if (val === undefined || val === null) return;
                const key = prefix ? `${prefix}[${k}]` : k;
                if (typeof val === 'object') {
                    this.toFormEncoded(val, key, params);
                } else {
                    params.append(key, String(val));
                }
            });
            return params;
        }

        if (prefix) {
            params.append(prefix, String(obj));
        }
        return params;
    }

    private getHeaders() {
        return {
            Authorization: `Bearer ${this.getSecretKey()}`,
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
        };
    }

    private buildPublicMetadata(params: {
        reference?: string;
        publicId?: string;
        customerName?: string;
        timestamp?: string;
    }) {
        const meta: Record<string, string> = {};
        if (params.reference) meta.reference = String(params.reference).trim().slice(0, 120);
        if (params.publicId) meta.public_id = String(params.publicId).trim().slice(0, 120);
        if (params.customerName) {
            meta.customer_name = String(params.customerName).trim().slice(0, 160);
        }
        meta.timestamp = params.timestamp || new Date().toISOString();
        return meta;
    }

    async createCheckoutSession(params: {
        amount: number;
        currency?: string;
        paymentMethod: string;
        reference: string;
        publicId?: string;
        productName?: string;
        productDescription?: string;
        customerEmail: string;
        customerName?: string;
        successUrl: string;
        cancelUrl: string;
    }) {
        const secretKey = this.getSecretKey();
        if (!secretKey) {
            throw new BadRequestException('STRIPE_SECRET_KEY não configurada no servidor.');
        }

        const stripeMethod = this.normalizeStripeMethod(params.paymentMethod);
        const allowedSessionMethods = [
            'card',
            'bancontact',
            'satispay',
            'eps',
            'amazon_pay',
        ];
        if (!allowedSessionMethods.includes(stripeMethod)) {
            throw new BadRequestException(
                `Método "${params.paymentMethod}" não suportado para Stripe Checkout Session.`,
            );
        }

        const numAmount = Number(params.amount);
        if (!Number.isFinite(numAmount) || numAmount < 0.5) {
            throw new BadRequestException(
                'O valor mínimo para pagamento na Stripe é 0.50 USD/EUR.',
            );
        }

        const cleanEmail = String(params.customerEmail || '').trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException(
                'E-mail válido do cliente é obrigatório para iniciar o pagamento.',
            );
        }

        const upperCurrency = String(params.currency || 'USD').trim().toUpperCase();
        const cleanCurrency = upperCurrency.toLowerCase();
        const amountCents = Math.round(numAmount * 100);
        const sessionMetadata = this.buildPublicMetadata({
            reference: params.reference,
            publicId: params.publicId,
            customerName: params.customerName,
        });

        const payload = {
            mode: 'payment',
            payment_method_types: [stripeMethod],
            customer_email: cleanEmail,
            client_reference_id: String(params.reference || params.publicId || ''),
            line_items: [
                {
                    price_data: {
                        currency: cleanCurrency,
                        unit_amount: amountCents,
                        product_data: {
                            name: String(params.productName || 'Torex Journal Subscription').slice(
                                0,
                                120,
                            ),
                            ...(params.productDescription
                                ? {
                                      description: String(params.productDescription).slice(0, 240),
                                  }
                                : {}),
                        },
                    },
                    quantity: 1,
                },
            ],
            metadata: sessionMetadata,
            payment_intent_data: {
                metadata: sessionMetadata,
            },
            success_url: params.successUrl,
            cancel_url: params.cancelUrl,
        };

        this.logger.log(
            `[Stripe] Creating Checkout Session (${stripeMethod}, ${upperCurrency}) for ref=${params.reference} (${numAmount.toFixed(2)} ${upperCurrency})`,
        );

        try {
            const formBody = this.toFormEncoded(payload).toString();
            const response = await axios.post(`${this.getBaseUrl()}/checkout/sessions`, formBody, {
                headers: this.getHeaders(),
                timeout: this.timeoutMs,
            });

            const data = response.data || {};
            const paymentIntentId =
                typeof data.payment_intent === 'string'
                    ? data.payment_intent
                    : data.payment_intent?.id || null;

            return {
                success: true,
                mode: 'redirect' as const,
                gateway: 'stripe' as const,
                sessionId: String(data.id),
                checkoutUrl: String(data.url || ''),
                paymentIntentId,
                amount: numAmount,
                amountCents,
                currency: upperCurrency,
                paymentMethod: stripeMethod,
                rawData: data,
            };
        } catch (error: any) {
            const stripeErr = error?.response?.data?.error;
            const errMsg =
                stripeErr?.message || error?.message || 'Erro ao criar sessão Stripe.';
            this.logger.error(
                `[Stripe] createCheckoutSession failed (${stripeMethod}, ref=${params.reference}): ${errMsg}`,
            );
            throw new BadRequestException(errMsg);
        }
    }

    async createCardPaymentIntent(params: {
        amount: number;
        currency?: string;
        reference: string;
        publicId?: string;
        productName?: string;
        customerEmail: string;
        customerName?: string;
    }) {
        const secretKey = this.getSecretKey();
        if (!secretKey) {
            throw new BadRequestException('STRIPE_SECRET_KEY não configurada no servidor.');
        }

        let upperCurrency = String(params.currency || 'USD').trim().toUpperCase();
        if (upperCurrency === 'KZ' || upperCurrency === 'KWANZA') upperCurrency = 'AOA';
        if (upperCurrency === 'R$' || upperCurrency === 'REAL') upperCurrency = 'BRL';
        if (!this.supportedCardCurrencies.includes(upperCurrency)) {
            throw new BadRequestException(
                `Moeda não suportada para pagamento com cartão Stripe: ${upperCurrency}.`,
            );
        }

        const numAmount = Number(params.amount);
        const minAmount = ['EUR', 'USD', 'BRL'].includes(upperCurrency) ? 0.5 : 1;
        if (!Number.isFinite(numAmount) || numAmount < minAmount) {
            throw new BadRequestException(
                `O valor mínimo para pagamento com cartão em ${upperCurrency} é ${minAmount.toFixed(2)}.`,
            );
        }

        const cleanEmail = String(params.customerEmail || '').trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException(
                'E-mail válido do cliente é obrigatório para iniciar o pagamento.',
            );
        }

        const amountCents = Math.round(numAmount * 100);
        const payload = {
            amount: amountCents,
            currency: upperCurrency.toLowerCase(),
            payment_method_types: ['card'],
            receipt_email: cleanEmail,
            description: `${String(params.productName || 'Torex Journal').slice(0, 120)} (${params.reference})`,
            metadata: this.buildPublicMetadata({
                reference: params.reference,
                publicId: params.publicId,
                customerName: params.customerName,
            }),
        };

        try {
            const formBody = this.toFormEncoded(payload).toString();
            const response = await axios.post(`${this.getBaseUrl()}/payment_intents`, formBody, {
                headers: this.getHeaders(),
                timeout: this.timeoutMs,
            });
            const data = response.data || {};
            return {
                success: true,
                mode: 'inline_elements' as const,
                gateway: 'stripe' as const,
                paymentIntentId: String(data.id),
                clientSecret: String(data.client_secret),
                publishableKey: this.getPublishableKey(),
                amount: numAmount,
                amountCents,
                currency: upperCurrency,
                paymentMethod: 'card',
                rawData: data,
            };
        } catch (error: any) {
            const stripeErr = error?.response?.data?.error;
            const errMsg =
                stripeErr?.message ||
                error?.message ||
                'Erro ao iniciar pagamento com cartão Stripe.';
            this.logger.error(`[Stripe] createCardPaymentIntent failed: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async createPixPaymentIntent(params: {
        amountBrl: number;
        reference: string;
        publicId?: string;
        productName?: string;
        customerEmail: string;
        customerName?: string;
        taxId: string;
        returnUrl?: string;
        expiresAfterSeconds?: number;
    }) {
        if (!this.getSecretKey()) {
            throw new BadRequestException('STRIPE_SECRET_KEY não configurada no servidor.');
        }

        const numAmount = Number(params.amountBrl);
        if (!Number.isFinite(numAmount) || numAmount < 0.5) {
            throw new BadRequestException(
                'O valor mínimo para pagamento via PIX em Real (BRL) é R$ 0,50.',
            );
        }

        const cleanEmail = String(params.customerEmail || '').trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException('E-mail válido do cliente é obrigatório para gerar o PIX.');
        }

        const cleanTaxId = this.normalizeBrazilianTaxId(params.taxId);
        if (!cleanTaxId) {
            throw new BadRequestException(
                'Para pagar com PIX, informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.',
            );
        }

        const cleanName = String(params.customerName || 'Cliente').trim() || 'Cliente';
        const amountCents = Math.round(numAmount * 100);
        const ttlSeconds = Math.max(60, Math.min(Number(params.expiresAfterSeconds) || 1800, 3600));

        const payload: Record<string, any> = {
            amount: amountCents,
            currency: 'brl',
            payment_method_types: ['pix'],
            payment_method_data: {
                type: 'pix',
                billing_details: {
                    name: cleanName,
                    email: cleanEmail,
                    tax_id: cleanTaxId,
                },
            },
            payment_method_options: {
                pix: {
                    expires_after_seconds: ttlSeconds,
                },
            },
            confirm: 'true',
            receipt_email: cleanEmail,
            description: `${String(params.productName || 'Torex Journal').slice(0, 120)} (${params.reference})`,
            metadata: this.buildPublicMetadata({
                reference: params.reference,
                publicId: params.publicId,
                customerName: cleanName,
            }),
        };
        if (params.returnUrl) {
            payload.return_url = String(params.returnUrl).trim();
        }

        this.logger.log(
            `[Stripe] Creating PaymentIntent PIX (BRL) for ref=${params.reference} (R$ ${numAmount.toFixed(2)})`,
        );

        try {
            const formBody = this.toFormEncoded(payload).toString();
            const response = await axios.post(`${this.getBaseUrl()}/payment_intents`, formBody, {
                headers: this.getHeaders(),
                timeout: this.timeoutMs,
            });

            const data = response.data || {};
            const pixAction = data.next_action?.pix_display_qr_code || {};
            const emvCode = String(pixAction.data || '').trim();
            let qrCodeDataUrl = String(
                pixAction.image_url_png || pixAction.image_url_svg || '',
            ).trim();

            if (!emvCode && !qrCodeDataUrl) {
                throw new BadRequestException(
                    'Stripe não retornou os dados do QR Code PIX para esta transação.',
                );
            }

            if (!qrCodeDataUrl && emvCode) {
                qrCodeDataUrl = await QRCode.toDataURL(emvCode, {
                    width: 280,
                    margin: 1,
                });
            }

            const expiresAtIso = pixAction.expires_at
                ? new Date(Number(pixAction.expires_at) * 1000).toISOString()
                : new Date(Date.now() + ttlSeconds * 1000).toISOString();

            return {
                success: true,
                mode: 'pix' as const,
                gateway: 'stripe' as const,
                transactionId: String(data.id),
                paymentIntentId: String(data.id),
                clientSecret: String(data.client_secret || ''),
                emvCode: emvCode || qrCodeDataUrl,
                qrCodeDataUrl,
                hostedInstructionsUrl: pixAction.hosted_instructions_url || null,
                expiresAt: expiresAtIso,
                amountBrl: numAmount,
                amountCents,
                currency: 'BRL',
                status: String(data.status || 'requires_action'),
                rawData: data,
            };
        } catch (error: any) {
            if (error instanceof BadRequestException) throw error;
            const stripeErr = error?.response?.data?.error;
            const errMsg =
                stripeErr?.message || error?.message || 'Erro ao iniciar pagamento PIX na Stripe.';
            this.logger.error(`[Stripe] createPixPaymentIntent failed: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async createMbWayPaymentIntent(params: {
        amountEur: number;
        phone: string;
        reference: string;
        publicId?: string;
        productName?: string;
        customerEmail: string;
        customerName?: string;
    }) {
        if (!this.getSecretKey()) {
            throw new BadRequestException('STRIPE_SECRET_KEY não configurada no servidor.');
        }

        const numAmount = Number(params.amountEur);
        if (!Number.isFinite(numAmount) || numAmount < 0.5) {
            throw new BadRequestException(
                'O valor mínimo para pagamento em Euro (EUR) na Stripe é €0.50.',
            );
        }

        const cleanEmail = String(params.customerEmail || '').trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException(
                'E-mail válido do cliente é obrigatório para iniciar o pagamento.',
            );
        }

        const normalizedPhone = this.normalizePortuguesePhone(params.phone);
        if (!normalizedPhone) {
            throw new BadRequestException(
                'Para pagar com MB WAY, informe um telemóvel de Portugal válido (9 dígitos a começar por 9).',
            );
        }

        const amountCents = Math.round(numAmount * 100);
        const payload = {
            amount: amountCents,
            currency: 'eur',
            payment_method_types: ['mb_way'],
            payment_method_data: {
                type: 'mb_way',
                billing_details: {
                    name: String(params.customerName || 'Cliente').slice(0, 200),
                    email: cleanEmail,
                    phone: normalizedPhone,
                },
            },
            confirm: 'true',
            receipt_email: cleanEmail,
            description: `${String(params.productName || 'Torex Journal').slice(0, 120)} (${params.reference})`,
            metadata: this.buildPublicMetadata({
                reference: params.reference,
                publicId: params.publicId,
                customerName: params.customerName,
            }),
        };

        this.logger.log(
            `[Stripe] Creating PaymentIntent MB WAY (Push App) for ref=${params.reference} (€${numAmount.toFixed(2)})`,
        );

        try {
            const formBody = this.toFormEncoded(payload).toString();
            const response = await axios.post(`${this.getBaseUrl()}/payment_intents`, formBody, {
                headers: this.getHeaders(),
                timeout: this.timeoutMs,
            });
            const data = response.data || {};
            return {
                success: true,
                mode: 'mb_way_push' as const,
                gateway: 'stripe' as const,
                paymentIntentId: String(data.id),
                status: String(data.status || 'requires_action'),
                amountEur: numAmount,
                amountCents,
                currency: 'EUR',
                paymentMethod: 'mb_way',
                phone: normalizedPhone,
                rawData: data,
            };
        } catch (error: any) {
            const stripeErr = error?.response?.data?.error;
            const errMsg =
                stripeErr?.message ||
                error?.message ||
                'Erro ao iniciar pagamento MB WAY na Stripe.';
            this.logger.error(`[Stripe] createMbWayPaymentIntent failed: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async createDirectRedirectPaymentIntent(params: {
        amount: number;
        currency?: string;
        paymentMethod: string;
        epsBank?: string | null;
        reference: string;
        publicId?: string;
        productName?: string;
        customerEmail: string;
        customerName?: string;
        returnUrl: string;
        cancelUrl?: string;
    }) {
        if (!this.getSecretKey()) {
            throw new BadRequestException('STRIPE_SECRET_KEY não configurada no servidor.');
        }

        const stripeMethod = this.normalizeStripeMethod(params.paymentMethod);
        if (!(STRIPE_EURO_REDIRECT_METHODS as readonly string[]).includes(stripeMethod)) {
            throw new BadRequestException(
                `Método "${params.paymentMethod}" não suportado para redirecionamento Stripe.`,
            );
        }

        const numAmount = Number(params.amount);
        if (!Number.isFinite(numAmount) || numAmount < 0.5) {
            throw new BadRequestException(
                'O valor mínimo para pagamento na Stripe é 0.50 EUR/USD.',
            );
        }

        const cleanEmail = String(params.customerEmail || '').trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new BadRequestException(
                'E-mail válido do cliente é obrigatório para iniciar o pagamento.',
            );
        }

        let cleanBank: string | null = null;
        if (stripeMethod === 'eps') {
            cleanBank = String(params.epsBank || '').trim().toLowerCase();
            if (!cleanBank || !EPS_BANKS.some((b) => b.code === cleanBank)) {
                throw new BadRequestException('Banco EPS inválido ou não selecionado.');
            }
        }

        const upperCurrency = String(params.currency || 'EUR').trim().toUpperCase();
        const cleanCurrency = upperCurrency.toLowerCase();
        const rawName = String(params.customerName || '').trim();
        const cleanName = rawName.length >= 3 ? rawName.slice(0, 200) : 'Torex Journal Customer';
        const amountCents = Math.round(numAmount * 100);

        const paymentMethodData: Record<string, any> = {
            type: stripeMethod,
            billing_details: {
                name: cleanName,
                email: cleanEmail,
            },
            ...(stripeMethod === 'eps' && cleanBank ? { eps: { bank: cleanBank } } : {}),
        };

        const payload = {
            amount: amountCents,
            currency: cleanCurrency,
            payment_method_types: [stripeMethod],
            payment_method_data: paymentMethodData,
            confirm: 'true',
            return_url: params.returnUrl,
            receipt_email: cleanEmail,
            description: `${String(params.productName || 'Torex Journal').slice(0, 120)} (${params.reference})`,
            metadata: this.buildPublicMetadata({
                reference: params.reference,
                publicId: params.publicId,
                customerName: cleanName,
            }),
        };

        this.logger.log(
            `[Stripe] Creating Direct Redirect PaymentIntent (${stripeMethod}${cleanBank ? ` | bank=${cleanBank}` : ''}) for ref=${params.reference} (${numAmount.toFixed(2)} ${upperCurrency})`,
        );

        try {
            const formBody = this.toFormEncoded(payload).toString();
            const response = await axios.post(`${this.getBaseUrl()}/payment_intents`, formBody, {
                headers: this.getHeaders(),
                timeout: this.timeoutMs,
            });
            const data = response.data || {};
            const redirectUrl = data.next_action?.redirect_to_url?.url || null;

            if (!redirectUrl && data.status !== 'succeeded') {
                return this.createCheckoutSession({
                    amount: numAmount,
                    currency: upperCurrency,
                    paymentMethod: stripeMethod,
                    reference: params.reference,
                    publicId: params.publicId,
                    productName: params.productName,
                    customerEmail: cleanEmail,
                    customerName: cleanName,
                    successUrl: params.returnUrl,
                    cancelUrl: params.cancelUrl || params.returnUrl,
                });
            }

            return {
                success: true,
                mode: 'redirect' as const,
                gateway: 'stripe' as const,
                sessionId: null as string | null,
                paymentIntentId: String(data.id),
                checkoutUrl: String(redirectUrl || params.returnUrl),
                epsBank: cleanBank,
                amount: numAmount,
                amountCents,
                currency: upperCurrency,
                paymentMethod: stripeMethod,
                rawData: data,
            };
        } catch (error: any) {
            const stripeErr = error?.response?.data?.error;
            const errMsg =
                stripeErr?.message ||
                error?.message ||
                `Erro ao iniciar pagamento ${stripeMethod.toUpperCase()} na Stripe.`;
            this.logger.error(
                `[Stripe] createDirectRedirectPaymentIntent failed (${stripeMethod}, ref=${params.reference}): ${errMsg}`,
            );
            throw new BadRequestException(errMsg);
        }
    }

    async retrieveCheckoutSession(sessionId: string) {
        if (!this.getSecretKey()) {
            return { success: false, status: 'PENDING', message: 'STRIPE_SECRET_KEY não configurada' };
        }
        try {
            const cleanId = encodeURIComponent(String(sessionId || '').trim());
            const response = await axios.get(
                `${this.getBaseUrl()}/checkout/sessions/${cleanId}?expand[]=payment_intent`,
                {
                    headers: {
                        Authorization: `Bearer ${this.getSecretKey()}`,
                        Accept: 'application/json',
                    },
                    timeout: this.timeoutMs,
                },
            );
            const data = response.data || {};
            const paid = data.payment_status === 'paid';
            const paymentIntentId =
                typeof data.payment_intent === 'string'
                    ? data.payment_intent
                    : data.payment_intent?.id || null;

            return {
                success: true,
                status: paid
                    ? ('APPROVED' as const)
                    : data.status === 'expired'
                      ? ('CANCELLED' as const)
                      : ('PENDING' as const),
                paymentStatus: data.payment_status,
                sessionStatus: data.status,
                amount: data.amount_total ? Number(data.amount_total) / 100 : 0,
                amountCents: data.amount_total || 0,
                currency: String(data.currency || 'usd').toUpperCase(),
                sessionId: String(data.id),
                paymentIntentId,
                reference: data.client_reference_id || data.metadata?.reference || null,
                data,
            };
        } catch (error: any) {
            return {
                success: false,
                status: 'PENDING' as const,
                message: error?.response?.data?.error?.message || error?.message,
            };
        }
    }

    async retrievePaymentIntent(paymentIntentId: string) {
        if (!this.getSecretKey()) {
            return { success: false, status: 'PENDING', message: 'STRIPE_SECRET_KEY não configurada' };
        }
        try {
            const cleanId = encodeURIComponent(String(paymentIntentId || '').trim());
            const response = await axios.get(`${this.getBaseUrl()}/payment_intents/${cleanId}`, {
                headers: {
                    Authorization: `Bearer ${this.getSecretKey()}`,
                    Accept: 'application/json',
                },
                timeout: this.timeoutMs,
            });
            const data = response.data || {};
            const st = String(data.status || '').toLowerCase();
            let normalizedStatus: 'APPROVED' | 'CANCELLED' | 'FAILED' | 'PENDING' = 'PENDING';
            if (st === 'succeeded') normalizedStatus = 'APPROVED';
            else if (st === 'canceled') normalizedStatus = 'CANCELLED';
            else if (st === 'requires_payment_method' && data.last_payment_error) {
                normalizedStatus = 'FAILED';
            }

            return {
                success: true,
                status: normalizedStatus,
                stripeStatus: st,
                failureReason: data.last_payment_error?.message || null,
                amount: (Number(data.amount_received || data.amount || 0)) / 100,
                amountCents: data.amount_received || data.amount || 0,
                currency: String(data.currency || 'usd').toUpperCase(),
                paymentIntentId: String(data.id),
                reference: data.metadata?.reference || null,
                data,
            };
        } catch (error: any) {
            return {
                success: false,
                status: 'PENDING' as const,
                message: error?.response?.data?.error?.message || error?.message,
            };
        }
    }

    verifyWebhookSignature(
        rawBody: string | Buffer,
        sigHeader?: string,
        toleranceSeconds = 300,
    ): StripeWebhookVerificationResult {
        const webhookSecret = this.getWebhookSecret();
        if (!webhookSecret) {
            return { valid: false, reason: 'missing_secret' };
        }
        if (!sigHeader || !rawBody) {
            return { valid: false, reason: 'missing_header' };
        }

        try {
            const rawString = Buffer.isBuffer(rawBody)
                ? rawBody.toString('utf8')
                : typeof rawBody === 'string'
                  ? rawBody
                  : JSON.stringify(rawBody);

            const parts = String(sigHeader)
                .split(',')
                .map((p) => p.trim());
            let timestamp: string | null = null;
            const signatures: string[] = [];

            for (const part of parts) {
                const eqIdx = part.indexOf('=');
                if (eqIdx === -1) continue;
                const k = part.slice(0, eqIdx).trim();
                const v = part.slice(eqIdx + 1).trim();
                if (k === 't') timestamp = v;
                else if (k === 'v1') signatures.push(v);
            }

            if (!timestamp || signatures.length === 0) {
                return { valid: false, reason: 'invalid_format' };
            }

            const tsNum = parseInt(timestamp, 10);
            if (!Number.isFinite(tsNum)) {
                return { valid: false, reason: 'invalid_format' };
            }

            const nowSec = Math.floor(Date.now() / 1000);
            if (toleranceSeconds > 0 && Math.abs(nowSec - tsNum) > toleranceSeconds) {
                return { valid: false, reason: 'expired_timestamp' };
            }

            const signedPayload = `${timestamp}.${rawString}`;
            const expectedSig = crypto
                .createHmac('sha256', webhookSecret)
                .update(signedPayload, 'utf8')
                .digest('hex');
            const expectedBuf = Buffer.from(expectedSig, 'hex');

            const matched = signatures.some((sig) => {
                try {
                    const sigBuf = Buffer.from(sig, 'hex');
                    return (
                        sigBuf.length === expectedBuf.length &&
                        crypto.timingSafeEqual(sigBuf, expectedBuf)
                    );
                } catch {
                    return false;
                }
            });

            return matched ? { valid: true } : { valid: false, reason: 'invalid_signature' };
        } catch {
            return { valid: false, reason: 'invalid_format' };
        }
    }
}
