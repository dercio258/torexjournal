import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';

export interface EPayCreatePaymentParams {
    amountMzn: number;
    currency?: string;
    reference: string;
    phoneNumber: string;
    method: 'mpesa' | 'emola';
    customerName?: string;
    customerEmail?: string;
    description?: string;
    returnUrl?: string;
    callbackUrl?: string;
}

export interface EPayCreatePaymentResult {
    success: boolean;
    paymentId: string;
    transactionId: string;
    channel: 'local_playwright' | 'direct_api';
    paymentType: 'M' | 'E';
    amountMzn: number;
    message: string;
    rawData?: Record<string, any> | null;
}

export interface EPayStatusResult {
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
    message?: string;
    data?: Record<string, any> | null;
}

export interface EPayWebhookVerificationResult {
    valid: boolean;
    reason?:
        | 'missing_secret'
        | 'missing_headers'
        | 'invalid_format'
        | 'expired_timestamp'
        | 'invalid_signature';
}

@Injectable()
export class EPayService {
    private readonly logger = new Logger(EPayService.name);

    constructor(private readonly configService: ConfigService) {}

    private getLocalApiUrl(): string {
        return String(
            this.configService.get<string>('EPAY_LOCAL_API_URL') || 'http://localhost:3005',
        )
            .trim()
            .replace(/\/+$/, '');
    }

    private getApiSecretKey(): string {
        return String(
            this.configService.get<string>('EPAY_API_SECRET_KEY') || 'ratixpay_secret_2026',
        ).trim();
    }

    private getDirectApiUrl(): string {
        return String(
            this.configService.get<string>('EPAY_BASE_URL') || 'https://checkout.epay.co.mz/api/v1',
        )
            .trim()
            .replace(/\/+$/, '');
    }

    private getApiKey(): string {
        return String(this.configService.get<string>('EPAY_API_KEY') || '').trim();
    }

    private getStoreSecretKey(): string {
        return String(
            this.configService.get<string>('EPAY_SECRET_KEY') ||
                this.configService.get<string>('EPAY_API_KEY') ||
                '',
        ).trim();
    }

    private getWebhookSecret(): string {
        return String(
            this.configService.get<string>('EPAY_WEBHOOK_SECRET') ||
                this.getStoreSecretKey() ||
                '',
        ).trim();
    }

    isConfigured(): boolean {
        return Boolean(this.getLocalApiUrl() || this.getApiKey());
    }

    /**
     * Normaliza o telefone para Moçambique (9 dígitos: 84/85/86/87/82/83XXXXXXX)
     */
    formatPhone(phone: string): string {
        if (!phone) return '';
        let clean = String(phone).replace(/\D/g, '');
        if (clean.startsWith('00258') && clean.length > 9) {
            clean = clean.substring(5);
        } else if (clean.startsWith('258') && clean.length > 9) {
            clean = clean.substring(3);
        }
        if (clean.startsWith('0') && clean.length > 9) {
            clean = clean.substring(1);
        }
        return clean;
    }

    async createPayment(params: EPayCreatePaymentParams): Promise<EPayCreatePaymentResult> {
        const formattedPhone = this.formatPhone(params.phoneNumber);
        if (!/^8[2-7]\d{7}$/.test(formattedPhone)) {
            throw new BadRequestException(
                `Número ${params.method.toUpperCase()} inválido. Informe 9 dígitos válidos de Moçambique (ex: 84XXXXXXX / 86XXXXXXX).`,
            );
        }

        const paymentType: 'M' | 'E' = params.method === 'emola' ? 'E' : 'M';
        const safeAmount = Math.max(1, Math.round(Number(params.amountMzn) || 1));
        const currency = String(params.currency || 'MZN').toUpperCase();
        const description =
            params.description || `Torex Journal - Ref: ${params.reference}`;

        this.logger.log(
            `[ePay] Initiating ${params.method.toUpperCase()} (${paymentType}) payment for ref=${params.reference} (${safeAmount} ${currency})`,
        );

        // 1. Primary path: local Playwright microservice (backend-nest/src/payment/paymentgateways/epay)
        const localApiUrl = this.getLocalApiUrl();
        if (localApiUrl) {
            try {
                const localEndpoint = `${localApiUrl}/api/v1/checkout`;
                const payload = {
                    amount: safeAmount,
                    currency,
                    description,
                    external_reference: params.reference,
                    buyer_name: params.customerName || 'Cliente Torex Journal',
                    buyer_phone: formattedPhone,
                    buyer_email: (params.customerEmail || '').trim(),
                    payment_type: paymentType,
                };

                const response = await axios.post(localEndpoint, payload, {
                    headers: {
                        Authorization: `Bearer ${this.getApiSecretKey()}`,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    timeout: 45000,
                });

                if (response.status === 200 || response.status === 201) {
                    const resData = response.data || {};
                    const txId = String(
                        resData.transaction_id || resData.payment_id || params.reference,
                    );
                    this.logger.log(
                        `[ePay] Local Playwright checkout submitted (ref=${params.reference}, txId=${txId})`,
                    );
                    return {
                        success: true,
                        paymentId: txId,
                        transactionId: txId,
                        channel: 'local_playwright',
                        paymentType,
                        amountMzn: safeAmount,
                        message:
                            resData.message ||
                            'Pagamento iniciado com sucesso. Por favor, confirme a notificação no seu telemóvel.',
                        rawData: resData,
                    };
                }
            } catch (localErr: any) {
                this.logger.warn(
                    `[ePay] Local Playwright microservice unavailable/failed (${localErr?.message || localErr}). Falling back to direct ePay API.`,
                );
            }
        }

        // 2. Direct Fallback: official ePay REST API
        const apiKey = this.getApiKey();
        if (!apiKey) {
            throw new BadRequestException(
                'Gateway ePay indisponível no momento (microserviço local offline e EPAY_API_KEY não configurada).',
            );
        }

        try {
            const directUrl = `${this.getDirectApiUrl()}/payments`;
            const directPayload: Record<string, any> = {
                amount: safeAmount,
                currency,
                description,
                external_reference: params.reference,
                customer_email: (params.customerEmail || '').trim(),
                payment_type: paymentType,
                customer_phone: formattedPhone,
            };
            if (params.callbackUrl && params.callbackUrl.startsWith('https://')) {
                directPayload.callback_url = params.callbackUrl;
            }
            if (params.returnUrl && params.returnUrl.startsWith('https://')) {
                directPayload.return_url = params.returnUrl;
            }

            const directRes = await axios.post(directUrl, directPayload, {
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                timeout: 15000,
            });

            const paymentObj = directRes.data?.data || directRes.data || {};
            const paymentId = String(
                paymentObj.id || paymentObj.payment_id || params.reference,
            );

            this.logger.log(
                `[ePay] Direct API payment created (ref=${params.reference}, id=${paymentId})`,
            );

            return {
                success: true,
                paymentId,
                transactionId: paymentId,
                channel: 'direct_api',
                paymentType,
                amountMzn: safeAmount,
                message:
                    'Pagamento iniciado com sucesso. Por favor, confirme a notificação no seu telemóvel.',
                rawData: paymentObj,
            };
        } catch (directErr: any) {
            const errMsg =
                directErr?.response?.data?.message ||
                directErr?.message ||
                'Falha ao processar pagamento móvel via ePay.';
            this.logger.error(`[ePay] Direct API failure: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async checkStatus(paymentId: string): Promise<EPayStatusResult> {
        const cleanId = String(paymentId || '').trim();
        if (!cleanId) {
            return {
                success: false,
                status: 'UNKNOWN',
                rawStatus: 'unknown',
                isPaid: false,
                isFailed: false,
                isPending: true,
                message: 'ID de pagamento não fornecido',
            };
        }

        const authKey = this.getStoreSecretKey() || this.getApiKey();
        if (!authKey) {
            return {
                success: false,
                status: 'PENDING',
                rawStatus: 'pending',
                isPaid: false,
                isFailed: false,
                isPending: true,
                message: 'EPAY_API_KEY não configurada para consulta remota.',
            };
        }

        try {
            const url = `${this.getDirectApiUrl()}/payments/${encodeURIComponent(cleanId)}`;
            const response = await axios.get(url, {
                headers: {
                    Authorization: `Bearer ${authKey}`,
                    Accept: 'application/json',
                },
                timeout: 12000,
                validateStatus: (st) => (st >= 200 && st < 300) || st === 404,
            });

            if (response.status === 404) {
                return {
                    success: false,
                    status: 'NOT_FOUND',
                    rawStatus: 'not_found',
                    isPaid: false,
                    isFailed: false,
                    isPending: true,
                    message: 'Pagamento não encontrado na ePay.',
                };
            }

            const payload = response.data?.data || response.data || {};
            const rawStatus = String(payload.status || '').toLowerCase().trim();
            const isPaid = ['paid', 'pago', 'completed', 'approved', 'success', 'aprovado'].includes(
                rawStatus,
            );
            const isFailed = [
                'failed',
                'falhou',
                'canceled',
                'cancelled',
                'rejected',
                'expired',
                'cancelado',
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
                data: payload,
            };
        } catch (err: any) {
            this.logger.warn(
                `[ePay] Status check failed for ${cleanId}: ${err?.message || err}`,
            );
            return {
                success: false,
                status: 'ERROR',
                rawStatus: 'error',
                isPaid: false,
                isFailed: false,
                isPending: true,
                message: err?.message || 'Erro ao consultar status na ePay',
            };
        }
    }

    verifySignature(
        headers: Record<string, any>,
        rawBody: string | Buffer,
    ): EPayWebhookVerificationResult {
        try {
            const bodyStr =
                typeof rawBody === 'string'
                    ? rawBody
                    : rawBody
                      ? rawBody.toString('utf8')
                      : '';

            const lowerHeaders: Record<string, string> = {};
            for (const [k, v] of Object.entries(headers || {})) {
                if (typeof v === 'string') lowerHeaders[k.toLowerCase()] = v;
            }

            const epaySigHeader = lowerHeaders['x-epay-signature'];
            if (epaySigHeader) {
                const parts: Record<string, string> = {};
                epaySigHeader.split(',').forEach((part) => {
                    const eqIdx = part.indexOf('=');
                    if (eqIdx === -1) return;
                    const k = part.slice(0, eqIdx).trim();
                    const v = part.slice(eqIdx + 1).trim();
                    if (k && v) parts[k] = v;
                });

                const timestamp = parseInt(parts.t || '', 10);
                const receivedSig = parts.v1;

                if (!timestamp || !receivedSig) {
                    return { valid: false, reason: 'invalid_format' };
                }

                const nowSeconds = Math.floor(Date.now() / 1000);
                if (Math.abs(nowSeconds - timestamp) > 300) {
                    return { valid: false, reason: 'expired_timestamp' };
                }

                const secret = this.getWebhookSecret();
                if (!secret) {
                    return { valid: false, reason: 'missing_secret' };
                }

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
            }

            const educavelSig = lowerHeaders['x-educavelpay-signature'];
            if (educavelSig) {
                const secret = this.getStoreSecretKey() || this.getApiKey();
                if (!secret) {
                    return { valid: false, reason: 'missing_secret' };
                }

                const expected = crypto
                    .createHmac('sha256', secret)
                    .update(bodyStr)
                    .digest('hex');

                const rxBuf = Buffer.from(educavelSig, 'utf8');
                const expBuf = Buffer.from(expected, 'utf8');
                if (rxBuf.length !== expBuf.length || !crypto.timingSafeEqual(rxBuf, expBuf)) {
                    return { valid: false, reason: 'invalid_signature' };
                }
                return { valid: true };
            }

            return { valid: false, reason: 'missing_headers' };
        } catch {
            return { valid: false, reason: 'invalid_format' };
        }
    }

    isPaymentApproved(payload: any): boolean {
        if (!payload) return false;
        if (payload.event === 'payment.paid') return true;
        const data = payload.data || payload;
        const status = String(data.status || '').toLowerCase().trim();
        return ['paid', 'completed', 'approved', 'success', 'pago', 'aprovado'].includes(status);
    }

    isPaymentFailed(payload: any): boolean {
        if (!payload) return false;
        if (payload.event === 'payment.failed') return true;
        const data = payload.data || payload;
        const status = String(data.status || '').toLowerCase().trim();
        return [
            'failed',
            'canceled',
            'cancelled',
            'rejected',
            'expired',
            'falhou',
            'cancelado',
        ].includes(status);
    }

    isRefundApproved(payload: any): boolean {
        if (!payload) return false;
        return payload.event === 'refund.approved' || payload.event === 'payment.refunded';
    }
}
