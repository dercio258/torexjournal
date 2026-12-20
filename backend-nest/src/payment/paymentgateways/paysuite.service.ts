import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';

export interface PaySuiteCreatePaymentParams {
    amountMzn: number;
    currency?: string;
    reference: string;
    phoneNumber: string;
    method: 'mpesa' | 'emola';
    customerName?: string;
    customerEmail?: string;
    description?: string;
    paymentLinkUrl?: string;
    callbackUrl?: string;
}

export interface PaySuiteCreatePaymentResult {
    success: boolean;
    paymentId: string;
    transactionId: string;
    channel: 'paysuite_playwright';
    paymentType: 'M' | 'E';
    amountMzn: number;
    checkoutUrl: null;
    message: string;
    rawData?: Record<string, any> | null;
}

export interface PaySuiteStatusResult {
    success: boolean;
    status: string;
    rawStatus: string;
    isPaid: boolean;
    isFailed: boolean;
    isPending: boolean;
    amount?: number;
    currency?: string;
    externalReference?: string;
    paymentType?: string;
    failureCode?: string | null;
    failureMessage?: string | null;
    message?: string;
    data?: Record<string, any> | null;
}

export interface PaySuiteWebhookVerificationResult {
    valid: boolean;
    reason?:
        | 'missing_secret'
        | 'missing_headers'
        | 'invalid_format'
        | 'expired_timestamp'
        | 'invalid_signature';
}

export function sanitizePaySuitePayerName(raw?: string | null): string {
    const cleaned = String(raw || '')
        .normalize('NFC')
        .replace(/[^\p{L}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
    return cleaned.length >= 2 ? cleaned : 'Cliente Torex';
}

@Injectable()
export class PaySuiteService {
    private readonly logger = new Logger(PaySuiteService.name);

    constructor(private readonly configService: ConfigService) {}

    private getLocalApiUrl(): string {
        const configured = this.configService.get<string>('PAYSUITE_LOCAL_API_URL');
        if (configured !== undefined && configured !== null) {
            const trimmed = String(configured).trim().replace(/\/+$/, '');
            if (
                !trimmed ||
                trimmed.toLowerCase() === 'disabled' ||
                trimmed.toLowerCase() === 'false'
            ) {
                return '';
            }
            return trimmed;
        }
        const rawPort = Number(
            this.configService.get<string>('PAYSUITE_LOCAL_PORT') || 3010,
        );
        const port =
            Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535
                ? rawPort
                : 3010;
        return `http://localhost:${port}`;
    }

    private getApiSecretKey(): string {
        return String(
            this.configService.get<string>('PAYSUITE_API_SECRET_KEY') ||
                this.configService.get<string>('API_SECRET_KEY') ||
                '',
        ).trim();
    }

    private getPaymentLinkUrl(override?: string): string {
        return String(
            override ||
                this.configService.get<string>('PAYSUITE_PAYMENT_LINK_URL') ||
                'https://paysuite.tech/l/xawkeo6mgiik',
        ).trim();
    }

    private getInternalCallbackUrl(override?: string): string {
        const explicit = String(
            override || this.configService.get<string>('PAYSUITE_CALLBACK_URL') || '',
        ).trim();
        if (explicit) return explicit;
        const port = Number(this.configService.get<string>('PORT') || 3000) || 3000;
        return `http://127.0.0.1:${port}/api/webhook/paysuite`;
    }

    isConfigured(): boolean {
        return Boolean(this.getLocalApiUrl() && this.getPaymentLinkUrl());
    }

    isPrimaryForMobile(): boolean {
        if (!this.isConfigured()) return false;
        const mobileGw = String(
            this.configService.get<string>('MOBILE_PAYMENT_GATEWAY') || '',
        )
            .trim()
            .toLowerCase();
        const enabledFlag = String(
            this.configService.get<string>('PAYSUITE_ENABLED') || '',
        )
            .trim()
            .toLowerCase();
        return mobileGw === 'paysuite' || enabledFlag === 'true' || enabledFlag === '1';
    }

    formatPhone(phone: string): string {
        if (!phone) return '';
        let clean = String(phone).replace(/\D/g, '');
        if (clean.startsWith('00258') && clean.length > 9) {
            clean = clean.slice(5);
        } else if (clean.startsWith('258') && clean.length > 9) {
            clean = clean.slice(3);
        }
        if (clean.startsWith('0') && clean.length > 9) {
            clean = clean.slice(1);
        }
        return clean;
    }

    async createPayment(
        params: PaySuiteCreatePaymentParams,
    ): Promise<PaySuiteCreatePaymentResult> {
        const formattedPhone = this.formatPhone(params.phoneNumber);
        const prefixRegex =
            params.method === 'emola' ? /^8[67]\d{7}$/ : /^8[45]\d{7}$/;
        if (!prefixRegex.test(formattedPhone)) {
            throw new BadRequestException(
                params.method === 'emola'
                    ? 'Número E-Mola inválido. Informe 9 dígitos iniciando por 86 ou 87.'
                    : 'Número M-Pesa inválido. Informe 9 dígitos iniciando por 84 ou 85.',
            );
        }

        const localApiUrl = this.getLocalApiUrl();
        if (!localApiUrl) {
            throw new BadRequestException(
                'Serviço PaySuite Playwright indisponível no momento.',
            );
        }

        const safeAmount = Math.max(1, Number(Number(params.amountMzn || 1).toFixed(2)));
        const paymentType: 'M' | 'E' = params.method === 'emola' ? 'E' : 'M';
        const buyerName = sanitizePaySuitePayerName(params.customerName);
        const buyerEmail =
            String(params.customerEmail || '').trim().includes('@')
                ? String(params.customerEmail).trim()
                : 'billing@torexjournal.com';
        const secretKey = this.getApiSecretKey();
        const paymentLinkUrl = this.getPaymentLinkUrl(params.paymentLinkUrl);
        const callbackUrl = this.getInternalCallbackUrl(params.callbackUrl);

        this.logger.log(
            `[PaySuite] Initiating ${params.method.toUpperCase()} payment via permanent link for ref=${params.reference} (${safeAmount} MZN)`,
        );

        try {
            const response = await axios.post(
                `${localApiUrl}/api/v1/checkout`,
                {
                    amount: safeAmount,
                    currency: String(params.currency || 'MZN').toUpperCase(),
                    method: params.method,
                    payment_type: paymentType,
                    external_reference: params.reference,
                    buyer_name: buyerName,
                    buyer_email: buyerEmail,
                    billing_phone: formattedPhone,
                    payment_link_url: paymentLinkUrl,
                    callback_url: callbackUrl,
                    description:
                        params.description || `Torex Journal - Ref: ${params.reference}`,
                },
                {
                    headers: {
                        ...(secretKey
                            ? {
                                  Authorization: `Bearer ${secretKey}`,
                                  'x-api-key': secretKey,
                              }
                            : {}),
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    timeout: 65000,
                },
            );

            const resData = response.data || {};
            const {
                checkout_url: _omitCheckoutUrl,
                payment_url: _omitPaymentUrl,
                ...sanitizedResData
            } = resData;
            const checkoutId = String(
                resData.checkout_id ||
                    resData.transaction_id ||
                    resData.payment_id ||
                    params.reference,
            );

            return {
                success: true,
                paymentId: checkoutId,
                transactionId: checkoutId,
                channel: 'paysuite_playwright',
                paymentType,
                amountMzn: safeAmount,
                checkoutUrl: null,
                message:
                    resData.message ||
                    'Pedido enviado para o seu telemóvel. Confirme o PIN para concluir.',
                rawData: sanitizedResData,
            };
        } catch (err: any) {
            const errMsg =
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                err?.message ||
                'Falha ao iniciar pagamento via PaySuite.';
            this.logger.error(`[PaySuite] Checkout initiation failed: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async checkStatus(checkoutId: string): Promise<PaySuiteStatusResult> {
        const cleanId = String(checkoutId || '').trim();
        const localApiUrl = this.getLocalApiUrl();
        if (!cleanId || !localApiUrl) {
            return {
                success: false,
                status: 'PENDING',
                rawStatus: 'pending',
                isPaid: false,
                isFailed: false,
                isPending: true,
            };
        }

        const secretKey = this.getApiSecretKey();
        try {
            const response = await axios.get(
                `${localApiUrl}/api/v1/status/${encodeURIComponent(cleanId)}`,
                {
                    headers: {
                        ...(secretKey
                            ? {
                                  Authorization: `Bearer ${secretKey}`,
                                  'x-api-key': secretKey,
                              }
                            : {}),
                        Accept: 'application/json',
                    },
                    timeout: 15000,
                    validateStatus: (st) => (st >= 200 && st < 300) || st === 404,
                },
            );

            if (response.status === 404) {
                return {
                    success: false,
                    status: 'NOT_FOUND',
                    rawStatus: 'not_found',
                    isPaid: false,
                    isFailed: false,
                    isPending: true,
                };
            }

            const payload = response.data || {};
            const rawStatus = String(payload.status || '').trim().toLowerCase();
            const isPaid = ['paid', 'completed', 'approved', 'success'].includes(
                rawStatus,
            );
            const isFailed = [
                'failed',
                'timeout',
                'cancelled',
                'canceled',
                'expired',
                'rejected',
            ].includes(rawStatus);

            return {
                success: true,
                status: rawStatus.toUpperCase(),
                rawStatus,
                isPaid,
                isFailed,
                isPending: !isPaid && !isFailed,
                amount: payload.amount !== undefined ? Number(payload.amount) : undefined,
                currency: payload.currency,
                externalReference: payload.external_reference,
                paymentType: payload.payment_type,
                failureCode: payload.failure_code || null,
                failureMessage: payload.failure_message || null,
                message: isFailed ? payload.failure_message || undefined : undefined,
                data: payload,
            };
        } catch (err: any) {
            this.logger.warn(
                `[PaySuite] Status check failed for ${cleanId}: ${err?.message || err}`,
            );
            return {
                success: false,
                status: 'ERROR',
                rawStatus: 'error',
                isPaid: false,
                isFailed: false,
                isPending: true,
                message: err?.message || 'Erro ao consultar status na PaySuite',
            };
        }
    }

    verifyInternalSignature(
        headers: Record<string, any>,
        rawBody: string | Buffer,
    ): PaySuiteWebhookVerificationResult {
        try {
            const secret = this.getApiSecretKey();
            if (!secret) {
                return { valid: false, reason: 'missing_secret' };
            }
            const lowerHeaders: Record<string, string> = {};
            for (const [k, v] of Object.entries(headers || {})) {
                if (typeof v === 'string') lowerHeaders[k.toLowerCase()] = v;
            }
            const header = lowerHeaders['x-paysuite-internal-signature'];
            if (!header) {
                return { valid: false, reason: 'missing_headers' };
            }

            const parts: Record<string, string> = {};
            header.split(',').forEach((part) => {
                const idx = part.indexOf('=');
                if (idx === -1) return;
                const k = part.slice(0, idx).trim();
                const v = part.slice(idx + 1).trim();
                if (k && v) parts[k] = v;
            });

            const timestamp = parseInt(parts.t || '', 10);
            const receivedSig = parts.v1;
            if (!timestamp || !receivedSig) {
                return { valid: false, reason: 'invalid_format' };
            }
            const nowSec = Math.floor(Date.now() / 1000);
            if (Math.abs(nowSec - timestamp) > 300) {
                return { valid: false, reason: 'expired_timestamp' };
            }

            const bodyStr =
                typeof rawBody === 'string'
                    ? rawBody
                    : rawBody
                      ? rawBody.toString('utf8')
                      : '';
            const expected = crypto
                .createHmac('sha256', secret)
                .update(`${timestamp}.${bodyStr}`)
                .digest('hex');

            const rxBuf = Buffer.from(receivedSig, 'utf8');
            const expBuf = Buffer.from(expected, 'utf8');
            if (rxBuf.length !== expBuf.length || !crypto.timingSafeEqual(rxBuf, expBuf)) {
                return { valid: false, reason: 'invalid_signature' };
            }
            return { valid: true };
        } catch {
            return { valid: false, reason: 'invalid_format' };
        }
    }
}
