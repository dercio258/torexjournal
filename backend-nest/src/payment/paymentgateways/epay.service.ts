import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';

export type EPayFailureCode =
    | 'customer_cancelled'
    | 'customer_timeout'
    | 'insufficient_funds'
    | 'pin_incorrect'
    | 'customer_declined'
    | 'duplicate_attempt'
    | 'wallet_not_registered'
    | 'wallet_restricted'
    | 'invalid_phone'
    | 'amount_over_limit'
    | 'operator_declined'
    | 'operator_error'
    | 'operator_unavailable'
    | 'unknown';

export const EPAY_FAILURE_MESSAGES: Record<EPayFailureCode, string> = {
    customer_cancelled:
        'Cancelou o pagamento no seu telemóvel. Pode tentar novamente quando quiser.',
    customer_timeout:
        'O tempo para confirmar o PIN no telemóvel expirou. Tente novamente e confirme a notificação USSD.',
    insufficient_funds:
        'Saldo insuficiente na sua carteira móvel para concluir este pagamento.',
    pin_incorrect:
        'O PIN introduzido está incorreto. Tente novamente com o PIN correto da sua carteira.',
    customer_declined:
        'Pagamento recusado na carteira (verifique o saldo, o PIN ou a confirmação no telemóvel).',
    duplicate_attempt:
        'Já existe uma tentativa recente com este número. Aguarde 60 segundos antes de tentar novamente.',
    wallet_not_registered:
        'Este número de telefone não tem uma carteira móvel ativa para o método selecionado.',
    wallet_restricted:
        'A conta da carteira móvel tem uma restrição ativa na operadora. Contacte a operadora ou use outro método.',
    invalid_phone:
        'O número de telefone informado é inválido. Verifique os 9 dígitos e tente novamente.',
    amount_over_limit:
        'O valor ultrapassa o limite permitido pela sua carteira móvel. Use outro método (ex: Cartão) ou ajuste o limite.',
    operator_declined:
        'A transação foi recusada pela operadora móvel. Tente novamente ou escolha outro método.',
    operator_error:
        'Ocorreu um erro temporário no sistema da operadora móvel. Tente novamente em instantes.',
    operator_unavailable:
        'A operadora móvel não respondeu a tempo. Tente novamente dentro de alguns instantes.',
    unknown:
        'O pagamento não pôde ser concluído por um motivo não especificado pela operadora.',
};

export interface EPayFailureInfo {
    failureCode: string | null;
    failureCause: string | null;
    failureMessage: string | null;
}

export function resolveEPayFailureInfo(payload: any): EPayFailureInfo {
    if (!payload || typeof payload !== 'object') {
        return { failureCode: null, failureCause: null, failureMessage: null };
    }
    const data =
        payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const rawCode = String(data?.failure_code || payload?.failure_code || '')
        .trim()
        .toLowerCase();
    const failureCode = rawCode || null;
    const rawCause = String(data?.failure_cause || payload?.failure_cause || '').trim();
    const failureCause = rawCause || null;
    const rawMessage = String(
        data?.failure_message ||
            data?.failure_reason ||
            payload?.failure_message ||
            payload?.failure_reason ||
            data?.reason ||
            data?.message ||
            '',
    ).trim();
    const mappedMessage =
        failureCode && failureCode in EPAY_FAILURE_MESSAGES
            ? EPAY_FAILURE_MESSAGES[failureCode as EPayFailureCode]
            : null;
    return {
        failureCode,
        failureCause,
        failureMessage: mappedMessage || rawMessage || null,
    };
}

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
    checkoutUrl: null;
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
    failureCode?: string | null;
    failureCause?: string | null;
    failureMessage?: string | null;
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
        const configured = this.configService.get<string>('EPAY_LOCAL_API_URL');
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
            this.configService.get<string>('EPAY_LOCAL_PORT') ||
                this.configService.get<string>('EPAY_PORT') ||
                3009,
        );
        const port =
            Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535
                ? rawPort
                : 3009;
        return `http://localhost:${port}`;
    }

    private getApiSecretKey(): string {
        return String(
            this.configService.get<string>('EPAY_API_SECRET_KEY') ||
                this.configService.get<string>('API_SECRET_KEY') ||
                'ratixpay_secret_2026',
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

    private getCallbackUrl(override?: string): string | undefined {
        const explicit = String(
            this.configService.get<string>('EPAY_CALLBACK_URL') || '',
        ).trim();
        const candidateOverride = String(override || '').trim();
        const backendBase = String(
            this.configService.get<string>('BACKEND_PUBLIC_URL') ||
                this.configService.get<string>('BACKEND_URL') ||
                this.configService.get<string>('API_URL') ||
                '',
        )
            .trim()
            .replace(/\/+$/, '');
        const derived = backendBase ? `${backendBase}/api/webhook/epay` : '';

        for (const url of [explicit, candidateOverride, derived]) {
            if (url && url.startsWith('https://')) {
                return url;
            }
        }
        return undefined;
    }

    private getReturnUrl(override?: string): string | undefined {
        const explicit = String(
            this.configService.get<string>('EPAY_RETURN_URL') || '',
        ).trim();
        const candidateOverride = String(override || '').trim();
        const frontendBase = String(
            this.configService.get<string>('FRONTEND_URL') || '',
        )
            .trim()
            .replace(/\/+$/, '');
        const derived = frontendBase ? `${frontendBase}/subscription/success` : '';

        for (const url of [explicit, candidateOverride, derived]) {
            if (url && url.startsWith('https://')) {
                return url;
            }
        }
        return undefined;
    }

    isConfigured(): boolean {
        return Boolean(
            this.getLocalApiUrl() || this.getStoreSecretKey() || this.getApiKey(),
        );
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

        const callbackUrl = this.getCallbackUrl(params.callbackUrl);
        const returnUrl = this.getReturnUrl(params.returnUrl);
        const customerName =
            String(params.customerName || '').trim() || 'Cliente Torex Journal';
        const customerEmail = String(params.customerEmail || '').trim();

        // 1. Primary path: local Playwright microservice (backend-nest/src/payment/paymentgateways/epay)
        const localApiUrl = this.getLocalApiUrl();
        if (localApiUrl) {
            try {
                const localEndpoint = `${localApiUrl}/api/v1/checkout`;
                const secretKey = this.getApiSecretKey();
                const payload: Record<string, any> = {
                    amount: safeAmount,
                    currency,
                    description,
                    external_reference: params.reference,
                    payment_type: paymentType,
                    method: params.method,
                    buyer_name: customerName,
                    buyer_phone: formattedPhone,
                    buyer_email: customerEmail,
                    customer_name: customerName,
                    customer_phone: formattedPhone,
                    customer_email: customerEmail,
                    ...(callbackUrl ? { callback_url: callbackUrl } : {}),
                    ...(returnUrl ? { return_url: returnUrl } : {}),
                };

                const response = await axios.post(localEndpoint, payload, {
                    headers: {
                        Authorization: `Bearer ${secretKey}`,
                        'x-api-key': secretKey,
                        'Idempotency-Key': params.reference,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    timeout: 45000,
                });

                if (response.status === 200 || response.status === 201) {
                    const resData = response.data || {};
                    const {
                        checkout_url: _omitCheckoutUrl,
                        payment_url: _omitPaymentUrl,
                        ...sanitizedResData
                    } = resData;
                    const paymentId = String(
                        resData.payment_id || resData.transaction_id || params.reference,
                    );
                    const txId = String(
                        resData.transaction_id || resData.payment_id || params.reference,
                    );
                    this.logger.log(
                        `[ePay] Local Playwright checkout submitted (ref=${params.reference}, paymentId=${paymentId}, txId=${txId})`,
                    );
                    return {
                        success: true,
                        paymentId,
                        transactionId: txId,
                        channel: 'local_playwright',
                        paymentType,
                        amountMzn: safeAmount,
                        checkoutUrl: null,
                        message:
                            resData.message ||
                            'Pagamento iniciado com sucesso. Por favor, confirme a notificação no seu telemóvel.',
                        rawData: sanitizedResData,
                    };
                }
            } catch (localErr: any) {
                this.logger.warn(
                    `[ePay] Local Playwright microservice unavailable/failed (${localErr?.message || localErr}). Falling back to direct ePay API.`,
                );
            }
        }

        // 2. Direct Fallback: official ePay REST API
        const apiKey = this.getStoreSecretKey() || this.getApiKey();
        if (!apiKey) {
            throw new BadRequestException(
                'Gateway ePay indisponível no momento (microserviço local offline e EPAY_SECRET_KEY / EPAY_API_KEY não configurada).',
            );
        }

        try {
            const directUrl = `${this.getDirectApiUrl()}/payments`;
            const directPayload: Record<string, any> = {
                amount: safeAmount,
                currency,
                description,
                external_reference: params.reference,
                customer_email: customerEmail,
                payment_type: paymentType,
                customer_phone: formattedPhone,
            };
            if (callbackUrl) {
                directPayload.callback_url = callbackUrl;
            }
            if (returnUrl) {
                directPayload.return_url = returnUrl;
            }

            const directRes = await axios.post(directUrl, directPayload, {
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Idempotency-Key': params.reference,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                timeout: 15000,
            });

            const paymentObj = directRes.data?.data || directRes.data || {};
            const {
                checkout_url: _omitDirectCheckoutUrl,
                payment_url: _omitDirectPaymentUrl,
                ...sanitizedPaymentObj
            } = paymentObj;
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
                checkoutUrl: null,
                message:
                    'Pagamento iniciado com sucesso. Por favor, confirme a notificação no seu telemóvel.',
                rawData: sanitizedPaymentObj,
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
            const failureInfo = resolveEPayFailureInfo(payload);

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
                failureCode: failureInfo.failureCode,
                failureCause: failureInfo.failureCause,
                failureMessage: failureInfo.failureMessage,
                message: isFailed ? (failureInfo.failureMessage || undefined) : undefined,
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
