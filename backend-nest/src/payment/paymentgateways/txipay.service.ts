import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';

export interface TxiPayCreatePaymentParams {
    amountMzn: number;
    reference: string;
    phoneNumber: string;
    method: 'mpesa' | 'emola';
    customerName?: string;
    metadata?: Record<string, any>;
    idempotencyKey?: string;
}

export interface TxiPayCreatePaymentResult {
    success: boolean;
    paymentId: string;
    transactionId: string;
    channel: 'txipay_api';
    paymentType: 'M' | 'E';
    amountMzn: number;
    status: string;
    checkoutUrl: null;
    message: string;
    rawData?: Record<string, any> | null;
}

export interface TxiPayStatusResult {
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

export interface TxiPayWebhookVerificationResult {
    valid: boolean;
    reason?:
        | 'missing_secret'
        | 'missing_headers'
        | 'invalid_format'
        | 'expired_timestamp'
        | 'invalid_signature';
}

const MAX_METADATA_KEYS = 50;
const MAX_METADATA_DEPTH = 3;
const MAX_METADATA_BYTES = 16 * 1024;
const WEBHOOK_REPLAY_WINDOW_SEC = 300;

export function sanitizeTxiPayCustomerName(raw?: string | null): string {
    const cleaned = String(raw || '')
        .normalize('NFC')
        .replace(/[^\p{L}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
    return cleaned.length >= 2 ? cleaned : 'Cliente Torex';
}

function clampMetadataValue(value: any, depth: number): any {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return value;
    }
    if (depth >= MAX_METADATA_DEPTH) {
        return undefined;
    }
    if (Array.isArray(value)) {
        const items = value
            .map((item) => clampMetadataValue(item, depth + 1))
            .filter((item) => item !== undefined);
        return items;
    }
    if (typeof value === 'object') {
        const out: Record<string, any> = {};
        let count = 0;
        for (const [k, v] of Object.entries(value)) {
            if (count >= MAX_METADATA_KEYS) break;
            const clamped = clampMetadataValue(v, depth + 1);
            if (clamped !== undefined) {
                out[k] = clamped;
                count++;
            }
        }
        return out;
    }
    return String(value);
}

export function sanitizeTxiPayMetadata(
    meta?: Record<string, any>,
): Record<string, any> | undefined {
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
        return undefined;
    }
    const clamped = clampMetadataValue(meta, 0);
    if (!clamped || typeof clamped !== 'object' || Object.keys(clamped).length === 0) {
        return undefined;
    }

    const keys = Object.keys(clamped);
    let serialized = JSON.stringify(clamped);
    if (Buffer.byteLength(serialized, 'utf8') <= MAX_METADATA_BYTES) {
        return clamped;
    }

    // Trim keys from the end until serialized metadata fits within 16 KB
    const trimmed: Record<string, any> = {};
    for (const key of keys) {
        trimmed[key] = clamped[key];
        serialized = JSON.stringify(trimmed);
        if (Buffer.byteLength(serialized, 'utf8') > MAX_METADATA_BYTES) {
            delete trimmed[key];
            break;
        }
    }
    return Object.keys(trimmed).length > 0 ? trimmed : undefined;
}

@Injectable()
export class TxiPayService {
    private readonly logger = new Logger(TxiPayService.name);

    constructor(private readonly configService: ConfigService) {}

    private getBaseUrl(): string {
        const raw = String(this.configService.get<string>('TXIPAY_BASE_URL') || '').trim();
        if (!raw) return '';
        return raw.replace(/\/+$/, '').replace(/\/v1$/i, '');
    }

    private getApiKey(): string {
        return String(this.configService.get<string>('TXIPAY_API_KEY') || '').trim();
    }

    private getWebhookSecret(): string {
        return String(this.configService.get<string>('TXIPAY_WEBHOOK_SECRET') || '').trim();
    }

    isConfigured(): boolean {
        return Boolean(this.getBaseUrl() && this.getApiKey());
    }

    isPrimaryForMobile(): boolean {
        if (!this.isConfigured()) return false;
        const enabledFlag = String(this.configService.get<string>('TXIPAY_ENABLED') || '')
            .trim()
            .toLowerCase();
        if (enabledFlag === 'false' || enabledFlag === '0') {
            return false;
        }
        const mobileGw = String(this.configService.get<string>('MOBILE_PAYMENT_GATEWAY') || '')
            .trim()
            .toLowerCase();
        if (mobileGw && mobileGw !== 'txipay') {
            return false;
        }
        return true;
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

    private logRateLimitHeaders(headers?: Record<string, any>): void {
        if (!headers) return;
        const limit = headers['x-ratelimit-limit'] ?? headers['X-RateLimit-Limit'];
        const remaining = headers['x-ratelimit-remaining'] ?? headers['X-RateLimit-Remaining'];
        const reset = headers['x-ratelimit-reset'] ?? headers['X-RateLimit-Reset'];
        if (limit !== undefined || remaining !== undefined) {
            this.logger.debug(
                `[TxiPay] RateLimit limit=${limit ?? '?'} remaining=${remaining ?? '?'} reset=${reset ?? '?'}`,
            );
        }
    }

    private computeRetryDelayMs(headers: Record<string, any> | undefined, attempt: number): number {
        const rawRetryAfter = headers?.['retry-after'] ?? headers?.['Retry-After'];
        if (rawRetryAfter !== undefined && rawRetryAfter !== null && rawRetryAfter !== '') {
            const asNum = Number(rawRetryAfter);
            if (Number.isFinite(asNum) && asNum > 0) {
                return Math.min(10_000, Math.max(500, Math.round(asNum * 1000)));
            }
            const parsedDate = Date.parse(String(rawRetryAfter));
            if (Number.isFinite(parsedDate)) {
                return Math.min(10_000, Math.max(500, parsedDate - Date.now()));
            }
        }
        return Math.min(10_000, 1000 * 2 ** attempt);
    }

    private async requestWithRetry<T>(
        fn: () => Promise<T>,
        maxRetries = 2,
    ): Promise<T> {
        let attempt = 0;
        while (true) {
            try {
                const result: any = await fn();
                this.logRateLimitHeaders(result?.headers);
                return result;
            } catch (err: any) {
                const status = err?.response?.status;
                this.logRateLimitHeaders(err?.response?.headers);
                if (status === 429 && attempt < maxRetries) {
                    const delayMs = this.computeRetryDelayMs(err?.response?.headers, attempt);
                    this.logger.warn(
                        `[TxiPay] HTTP 429 received. Retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries}).`,
                    );
                    await new Promise((resolve) => setTimeout(resolve, delayMs));
                    attempt++;
                    continue;
                }
                throw err;
            }
        }
    }

    async createPayment(
        params: TxiPayCreatePaymentParams,
    ): Promise<TxiPayCreatePaymentResult> {
        const formattedPhone = this.formatPhone(params.phoneNumber);
        const prefixRegex =
            params.method === 'emola' ? /^8[678]\d{7}$/ : /^8[45]\d{7}$/;
        if (!prefixRegex.test(formattedPhone)) {
            throw new BadRequestException(
                params.method === 'emola'
                    ? 'Número E-Mola inválido. Informe 9 dígitos iniciando por 86, 87 ou 88.'
                    : 'Número M-Pesa inválido. Informe 9 dígitos iniciando por 84 ou 85.',
            );
        }

        if (!this.isConfigured()) {
            throw new BadRequestException('Gateway TxiPay indisponível no momento.');
        }

        const baseUrl = this.getBaseUrl();
        const apiKey = this.getApiKey();
        const safeAmountNum = Math.max(1, Number(Number(params.amountMzn || 1).toFixed(2)));
        const amountStr = safeAmountNum.toFixed(2);
        const paymentType: 'M' | 'E' = params.method === 'emola' ? 'E' : 'M';
        const customerName = sanitizeTxiPayCustomerName(params.customerName);
        const sanitizedMetadata = sanitizeTxiPayMetadata(params.metadata);
        const idempotencyKey = (params.idempotencyKey || '').trim() || crypto.randomUUID();

        const payload: Record<string, any> = {
            method: params.method,
            amount: amountStr,
            customer_name: customerName,
            customer_phone: formattedPhone,
            external_reference: params.reference,
            ...(sanitizedMetadata ? { metadata: sanitizedMetadata } : {}),
        };

        this.logger.log(
            `[TxiPay] Initiating ${params.method.toUpperCase()} payment for ref=${params.reference} (${amountStr} MZN)`,
        );

        try {
            const response = await this.requestWithRetry(() =>
                axios.post(`${baseUrl}/v1/payments`, payload, {
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'Idempotency-Key': idempotencyKey,
                    },
                    timeout: 30_000,
                }),
            );

            const paymentObj = response?.data?.data || response?.data || {};
            const paymentId = String(paymentObj.id || params.reference);
            const rawStatus = String(paymentObj.status || 'awaiting_pin')
                .trim()
                .toLowerCase();

            return {
                success: true,
                paymentId,
                transactionId: paymentId,
                channel: 'txipay_api',
                paymentType,
                amountMzn: safeAmountNum,
                status: rawStatus,
                checkoutUrl: null,
                message: 'Pedido enviado para o seu telemóvel. Confirme o PIN para concluir.',
                rawData: paymentObj,
            };
        } catch (err: any) {
            const errMsg =
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                err?.message ||
                'Falha ao iniciar pagamento via TxiPay.';
            this.logger.error(`[TxiPay] Payment initiation failed: ${errMsg}`);
            throw new BadRequestException(errMsg);
        }
    }

    async checkStatus(paymentId: string): Promise<TxiPayStatusResult> {
        const cleanId = String(paymentId || '').trim();
        if (!cleanId || !this.isConfigured()) {
            return {
                success: false,
                status: 'PENDING',
                rawStatus: 'pending',
                isPaid: false,
                isFailed: false,
                isPending: true,
            };
        }

        const baseUrl = this.getBaseUrl();
        const apiKey = this.getApiKey();

        try {
            const response = await this.requestWithRetry(() =>
                axios.get(
                    `${baseUrl}/v1/payments/${encodeURIComponent(cleanId)}?sync=true`,
                    {
                        headers: {
                            Authorization: `Bearer ${apiKey}`,
                            Accept: 'application/json',
                        },
                        timeout: 15_000,
                        validateStatus: (st) => (st >= 200 && st < 300) || st === 404,
                    },
                ),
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

            const payload = response.data?.data || response.data || {};
            const rawStatus = String(payload.status || '').trim().toLowerCase();
            const isPaid = rawStatus === 'paid';
            const isFailed = [
                'failed',
                'timeout',
                'cancelled',
                'canceled',
                'expired',
                'rejected',
            ].includes(rawStatus);
            const amount =
                payload.amount !== undefined
                    ? Number(payload.amount)
                    : payload.amount_minor !== undefined
                      ? Number(payload.amount_minor) / 100
                      : undefined;
            const failureCode =
                rawStatus === 'timeout'
                    ? 'customer_timeout'
                    : payload.failure_code || null;
            const failureMessage =
                payload.failure_message ||
                payload.error ||
                (rawStatus === 'timeout'
                    ? 'O tempo limite de confirmação da transação expirou.'
                    : null);

            return {
                success: true,
                status: rawStatus.toUpperCase(),
                rawStatus,
                isPaid,
                isFailed,
                isPending: !isPaid && !isFailed,
                amount,
                currency: payload.currency,
                externalReference: payload.external_reference,
                paymentType: payload.method || payload.payment_type,
                failureCode,
                failureMessage,
                message: isFailed ? failureMessage || undefined : undefined,
                data: payload,
            };
        } catch (err: any) {
            this.logger.warn(
                `[TxiPay] Status check failed for ${cleanId}: ${err?.message || err}`,
            );
            return {
                success: false,
                status: 'ERROR',
                rawStatus: 'error',
                isPaid: false,
                isFailed: false,
                isPending: true,
                message: err?.message || 'Erro ao consultar status na TxiPay',
            };
        }
    }

    verifyWebhookSignature(
        headers: Record<string, any>,
        rawBody: string | Buffer,
    ): TxiPayWebhookVerificationResult {
        try {
            const secret = this.getWebhookSecret();
            if (!secret) {
                return { valid: false, reason: 'missing_secret' };
            }

            const lowerHeaders: Record<string, string> = {};
            for (const [k, v] of Object.entries(headers || {})) {
                if (typeof v === 'string') {
                    lowerHeaders[k.toLowerCase()] = v;
                }
            }

            const signatureHeader = lowerHeaders['x-txipay-signature'];
            if (!signatureHeader) {
                return { valid: false, reason: 'missing_headers' };
            }

            const parts: Record<string, string> = {};
            for (const segment of signatureHeader.split(',')) {
                const idx = segment.indexOf('=');
                if (idx === -1) continue;
                const k = segment.slice(0, idx).trim();
                const v = segment.slice(idx + 1).trim();
                if (k && v) {
                    parts[k] = v;
                }
            }

            const rawTs = parts.t || '';
            const receivedSig = parts.v1 || '';
            if (
                !/^\d+$/.test(rawTs) ||
                !/^[a-f0-9]+$/i.test(receivedSig) ||
                receivedSig.length % 2 !== 0
            ) {
                return { valid: false, reason: 'invalid_format' };
            }

            const timestamp = Number.parseInt(rawTs, 10);
            const nowSec = Math.floor(Date.now() / 1000);
            if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > WEBHOOK_REPLAY_WINDOW_SEC) {
                return { valid: false, reason: 'expired_timestamp' };
            }

            const bodyStr = Buffer.isBuffer(rawBody)
                ? rawBody.toString('utf8')
                : String(rawBody || '');
            const expected = crypto
                .createHmac('sha256', secret)
                .update(`${rawTs}.${bodyStr}`)
                .digest('hex');

            const rxBuf = Buffer.from(receivedSig, 'hex');
            const expBuf = Buffer.from(expected, 'hex');
            if (rxBuf.length !== expBuf.length || !crypto.timingSafeEqual(rxBuf, expBuf)) {
                return { valid: false, reason: 'invalid_signature' };
            }

            return { valid: true };
        } catch {
            return { valid: false, reason: 'invalid_format' };
        }
    }
}
