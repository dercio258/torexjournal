import {
    Controller,
    Post,
    Body,
    Logger,
    Req,
    Headers,
    BadRequestException,
    UnauthorizedException,
    Optional,
    Inject,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SubscriptionService } from './subscription.service';
import { NowPaymentsService } from './paymentgateways/nowpayment';
import { TxiPayService } from './paymentgateways/txipay.service';
import { StripeService } from './paymentgateways/stripe.service';
import { DebitoPayService } from './paymentgateways/debitopay.service';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { timingSafeEqualStr } from '../common/security/security.config';
import { RedisSecurityService } from '../common/security/redis-security.service';

const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60 * 1000; // +/- 5 minutes
const WEBHOOK_DEDUP_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

@Controller(['webhook', 'webhooks'])
export class WebhookController {
    private readonly logger = new Logger(WebhookController.name);

    constructor(
        private readonly subscriptionService: SubscriptionService,
        private readonly configService: ConfigService,
        @Optional() private readonly redisSecurity?: RedisSecurityService,
        @Optional() private readonly nowPaymentsService?: NowPaymentsService,
        @Optional() private readonly stripeService?: StripeService,
        @Optional() private readonly debitoPayService?: DebitoPayService,
        @Optional()
        @Inject('LEGACY_EPAY_SERVICE')
        private readonly ePayService?: {
            verifySignature: (
                headers: Record<string, any>,
                rawBody: any,
            ) => { valid: boolean; reason?: string };
        },
        @Optional() private readonly txiPayService?: TxiPayService,
    ) {}

    private verifySignature(req: any, signature: string) {
        const secret = this.configService.get<string>('WEBHOOK_SECRET', '');
        const isProd = this.configService.get<string>('NODE_ENV') === 'production';

        if (!secret) {
            if (isProd) {
                this.logger.error('CRITICAL: WEBHOOK_SECRET is not configured in production.');
                throw new UnauthorizedException('Webhook signature verification not configured');
            }
            this.logger.warn(
                'Webhook secret is not configured in non-production. Skipping signature verification.',
            );
            return;
        }

        if (!signature) {
            this.logger.error('Missing signature for webhook verification');
            throw new BadRequestException('Missing x-webhook-signature header');
        }

        const rawBody = req.rawBody;
        if (!rawBody) {
            this.logger.error(
                'rawBody not available in request. Make sure rawBody support is enabled in NestJS app setup.',
            );
            throw new BadRequestException('Raw body not available');
        }

        const hash = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
        const normalizedSig = signature.replace(/^sha256=/i, '').trim();
        if (!timingSafeEqualStr(hash, normalizedSig)) {
            this.logger.error('Invalid signature on webhook');
            throw new UnauthorizedException('Invalid signature');
        }
        this.logger.log('Signature verified successfully.');
    }

    private verifyReplayTimestamp(rawTimestamp?: string) {
        if (!rawTimestamp) return;
        const trimmed = String(rawTimestamp).trim();
        let tsMs: number;
        if (/^\d{10}$/.test(trimmed)) {
            tsMs = Number(trimmed) * 1000;
        } else if (/^\d{13}$/.test(trimmed)) {
            tsMs = Number(trimmed);
        } else {
            tsMs = Date.parse(trimmed);
        }

        if (!Number.isFinite(tsMs)) {
            throw new BadRequestException('Invalid webhook timestamp');
        }
        const skew = Math.abs(Date.now() - tsMs);
        if (skew > WEBHOOK_REPLAY_WINDOW_MS) {
            this.logger.warn(`Rejected stale/replayed webhook (skew=${Math.round(skew / 1000)}s)`);
            throw new UnauthorizedException('Expired webhook timestamp');
        }
    }

    private computeEventDedupKey(req: any, body: Record<string, any>): string {
        const explicitId =
            body?.event_id ||
            body?.eventId ||
            body?.webhook_id ||
            body?.transaction_id ||
            body?.transactionId ||
            (body?.reference && body?.status
                ? `${String(body.reference).trim()}:${String(body.status).trim().toUpperCase()}`
                : null);

        const material = explicitId
            ? `id:${String(explicitId).slice(0, 160)}`
            : `raw:${Buffer.isBuffer(req?.rawBody) ? req.rawBody.toString('utf8') : JSON.stringify(body || {})}`;

        const hash = crypto.createHash('sha256').update(material).digest('hex');
        return `webhook_dedup:${hash}`;
    }

    private async executeWithDedup(
        dedupKey: string | null,
        handler: () => Promise<void>,
        duplicateLog?: string,
    ): Promise<{ success: true; duplicate?: boolean }> {
        if (dedupKey && this.redisSecurity) {
            const firstSeen = await this.redisSecurity.setIfAbsent(
                dedupKey,
                '1',
                WEBHOOK_DEDUP_TTL_MS,
            );
            if (!firstSeen) {
                this.logger.log(
                    duplicateLog || `Duplicate payment webhook ignored safely (${dedupKey.slice(0, 28)}...)`,
                );
                return { success: true, duplicate: true };
            }
        }

        try {
            await handler();
            return { success: true };
        } catch (err) {
            if (dedupKey && this.redisSecurity) {
                await this.redisSecurity.deleteKey(dedupKey).catch(() => {});
            }
            throw err;
        }
    }

    @Post()
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleWebhook(
        @Req() req: any,
        @Body() body: Record<string, any>,
        @Headers('x-webhook-signature') signature: string,
        @Headers('x-webhook-timestamp') webhookTs?: string,
        @Headers('x-timestamp') altTs?: string,
    ) {
        this.logger.log('Received payment webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid webhook payload');
        }

        // 1. Verify HMAC-SHA256 signature BEFORE trusting payload
        this.verifySignature(req, signature);

        // 2. Enforce anti-replay timestamp window (+/- 5 min) if gateway provides timestamp header
        this.verifyReplayTimestamp(webhookTs || altTs);

        // 3. Atomic Event-ID idempotency lock via Redis (releases on transient failure so retries succeed)
        const dedupKey = this.redisSecurity ? this.computeEventDedupKey(req, body) : null;
        return this.executeWithDedup(dedupKey, () =>
            this.subscriptionService.processPaymentWebhook(body),
        );
    }

    @Post('nowpayments')
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleNowPaymentsWebhook(
        @Body() body: Record<string, any>,
        @Headers('x-nowpayments-sig') signature?: string,
    ) {
        this.logger.log('Received NOWPayments IPN webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid NOWPayments IPN payload');
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        if (!this.nowPaymentsService) {
            throw new UnauthorizedException('NOWPayments gateway service unavailable');
        }
        const verification = this.nowPaymentsService.verifyIpnSignature(body, signature);

        if (!verification.valid) {
            if (verification.reason === 'missing_secret') {
                if (isProd) {
                    this.logger.error(
                        'CRITICAL: NOWPAYMENTS_IPN_SECRET is not configured in production. Rejecting IPN.',
                    );
                    throw new UnauthorizedException('NOWPayments IPN signature verification not configured');
                }
                this.logger.warn(
                    'NOWPAYMENTS_IPN_SECRET not set in non-production. Proceeding ONLY via server-to-server NOWPayments API verification.',
                );
            } else {
                this.logger.error(
                    `Rejected NOWPayments IPN webhook (${verification.reason || 'invalid_signature'}).`,
                );
                throw new UnauthorizedException('Invalid NOWPayments IPN signature');
            }
        } else {
            this.logger.log('NOWPayments IPN HMAC-SHA512 signature verified.');
        }

        const paymentId = String(body.payment_id || '').trim();
        const paymentStatus = String(body.payment_status || '').trim().toLowerCase();
        const dedupKey =
            this.redisSecurity && paymentId && paymentStatus
                ? `nowpayments_ipn_dedup:${crypto
                      .createHash('sha256')
                      .update(`np:${paymentId}:${paymentStatus}:${String(body.actually_paid ?? '')}`)
                      .digest('hex')}`
                : null;

        return this.executeWithDedup(
            dedupKey,
            () => this.subscriptionService.processNowPaymentsWebhook(body),
            `Duplicate NOWPayments IPN ignored safely (payment_id=${paymentId}, status=${paymentStatus})`,
        );
    }

    @Post('epay')
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleEpayWebhook(
        @Req() req: any,
        @Body() body: Record<string, any>,
        @Headers() headers: Record<string, any>,
    ) {
        this.logger.log('Received ePay webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid ePay webhook payload');
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        const rawBody = req?.rawBody || JSON.stringify(body);
        if (this.ePayService) {
            const verification = this.ePayService.verifySignature(headers || {}, rawBody);
            if (!verification.valid) {
                if (verification.reason === 'missing_secret') {
                    if (isProd) {
                        this.logger.error(
                            'CRITICAL: EPAY_WEBHOOK_SECRET is not configured in production. Rejecting webhook.',
                        );
                        throw new UnauthorizedException('ePay webhook signature verification not configured');
                    }
                    this.logger.warn(
                        'EPAY_WEBHOOK_SECRET not set in non-production. Proceeding with ePay webhook.',
                    );
                } else {
                    this.logger.error(
                        `Rejected ePay webhook (${verification.reason || 'invalid_signature'}).`,
                    );
                    throw new UnauthorizedException('Invalid ePay webhook signature');
                }
            } else {
                this.logger.log('ePay HMAC-SHA256 webhook signature verified.');
            }
        }

        const dataObj = body?.data && typeof body.data === 'object' ? body.data : body;
        const externalRef = String(
            dataObj?.external_reference ||
                body?.external_reference ||
                dataObj?.reference ||
                body?.reference ||
                dataObj?.payment_id ||
                dataObj?.id ||
                '',
        ).trim();
        const eventStatus = String(
            body?.event || dataObj?.status || body?.status || 'unknown',
        )
            .trim()
            .toLowerCase();
        const deliveryId = String(
            headers?.['x-epay-delivery'] ||
                headers?.['X-Epay-Delivery'] ||
                body?.id ||
                '',
        ).trim();

        const dedupSeed = deliveryId
            ? `epay_delivery:${deliveryId}`
            : externalRef && eventStatus
              ? `epay:${externalRef}:${eventStatus}`
              : '';
        const dedupKey =
            this.redisSecurity && dedupSeed
                ? `epay_webhook_dedup:${crypto
                      .createHash('sha256')
                      .update(dedupSeed)
                      .digest('hex')}`
                : null;

        return this.executeWithDedup(
            dedupKey,
            () => this.subscriptionService.processEpayWebhook(body),
            `Duplicate ePay webhook ignored safely (${externalRef}:${eventStatus})`,
        );
    }

    @Post('stripe')
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleStripeWebhook(
        @Req() req: any,
        @Body() body: Record<string, any>,
        @Headers('stripe-signature') stripeSignature?: string,
    ) {
        this.logger.log('Received Stripe webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid Stripe webhook payload');
        }

        if (!this.stripeService) {
            throw new UnauthorizedException('Stripe gateway service unavailable');
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        const rawBody = req?.rawBody || JSON.stringify(body);
        const verification = this.stripeService.verifyWebhookSignature(rawBody, stripeSignature);

        if (!verification.valid) {
            if (verification.reason === 'missing_secret') {
                if (isProd) {
                    this.logger.error(
                        'CRITICAL: STRIPE_WEBHOOK_SECRET is not configured in production. Rejecting webhook.',
                    );
                    throw new UnauthorizedException('Stripe webhook signature verification not configured');
                }
                this.logger.warn(
                    'STRIPE_WEBHOOK_SECRET not set in non-production. Proceeding via server-to-server Stripe API verification.',
                );
            } else {
                this.logger.error(
                    `Rejected Stripe webhook (${verification.reason || 'invalid_signature'}).`,
                );
                throw new UnauthorizedException('Invalid Stripe webhook signature');
            }
        } else {
            this.logger.log('Stripe webhook HMAC-SHA256 signature verified.');
        }

        const eventId = String(body?.id || '').trim();
        const eventType = String(body?.type || '').trim().toLowerCase();
        const dedupKey =
            this.redisSecurity && eventId
                ? `stripe_webhook_dedup:${crypto
                      .createHash('sha256')
                      .update(`stripe:${eventId}:${eventType}`)
                      .digest('hex')}`
                : null;

        return this.executeWithDedup(
            dedupKey,
            () => this.subscriptionService.processStripeWebhook(body),
            `Duplicate Stripe webhook ignored safely (${eventId}:${eventType})`,
        );
    }

    @Post('debito-pay')
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleDebitoPayWebhook(
        @Req() req: any,
        @Body() body: Record<string, any>,
        @Headers('x-webhook-signature') signature?: string,
        @Headers('x-webhook-timestamp') webhookTs?: string,
        @Headers('x-timestamp') altTs?: string,
    ) {
        this.logger.log('Received Debito Pay webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid Debito Pay webhook payload');
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        const rawBody = req?.rawBody || JSON.stringify(body);
        if (this.debitoPayService) {
            const verification = this.debitoPayService.verifyWebhookSignature(rawBody, signature);
            if (!verification.valid) {
                if (verification.reason === 'missing_secret') {
                    if (isProd) {
                        this.logger.error(
                            'CRITICAL: DEBITO_PAY_WEBHOOK_SECRET is not configured in production.',
                        );
                        throw new UnauthorizedException('Debito Pay webhook verification not configured');
                    }
                    this.logger.warn(
                        'DEBITO_PAY_WEBHOOK_SECRET not configured in non-production. Proceeding via check-status verification.',
                    );
                } else {
                    this.logger.error(
                        `Rejected Debito Pay webhook (${verification.reason || 'invalid_signature'}).`,
                    );
                    throw new UnauthorizedException('Invalid Debito Pay webhook signature');
                }
            }
        } else {
            this.verifySignature(req, signature || '');
        }

        this.verifyReplayTimestamp(webhookTs || altTs || body?.timestamp);

        const paymentId = String(body?.data?.payment_id || body?.payment_id || '').trim();
        const eventName = String(
            body?.data?.status || body?.event || body?.status || '',
        )
            .trim()
            .toLowerCase();
        const dedupKey = this.redisSecurity
            ? `debito_webhook_dedup:${crypto
                  .createHash('sha256')
                  .update(
                      paymentId && eventName
                          ? `debito:${paymentId}:${eventName}`
                          : this.computeEventDedupKey(req, body),
                  )
                  .digest('hex')}`
            : null;

        return this.executeWithDedup(
            dedupKey,
            () => this.subscriptionService.processPaymentWebhook(body),
            `Duplicate Debito Pay webhook ignored safely (${paymentId}:${eventName})`,
        );
    }

    @Post('txipay')
    @Throttle({ default: { limit: 120, ttl: 60000 } })
    async handleTxiPayWebhook(
        @Req() req: any,
        @Body() body: Record<string, any>,
    ) {
        this.logger.log('Received TxiPay webhook.');

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new BadRequestException('Invalid TxiPay webhook payload');
        }

        if (!this.txiPayService) {
            throw new UnauthorizedException('TxiPay gateway service unavailable');
        }

        const isProd = this.configService.get<string>('NODE_ENV') === 'production';
        const rawBody = req?.rawBody !== undefined ? req.rawBody : JSON.stringify(body);
        const verification = this.txiPayService.verifyWebhookSignature(
            req?.headers || {},
            rawBody,
        );
        if (!verification.valid) {
            if (verification.reason === 'missing_secret' && !isProd) {
                this.logger.warn(
                    'TXIPAY_WEBHOOK_SECRET not configured in non-production. Proceeding with TxiPay webhook.',
                );
            } else if (verification.reason === 'missing_secret' && isProd) {
                this.logger.error(
                    'CRITICAL: TXIPAY_WEBHOOK_SECRET is not configured in production. Rejecting webhook.',
                );
                throw new UnauthorizedException(
                    'TxiPay webhook signature verification not configured',
                );
            } else {
                this.logger.error(
                    `Rejected TxiPay webhook (${verification.reason || 'invalid_signature'}).`,
                );
                throw new UnauthorizedException('Invalid TxiPay webhook signature');
            }
        } else {
            this.logger.log('TxiPay HMAC-SHA256 webhook signature verified.');
        }

        const headers = req?.headers || {};
        const findHeader = (name: string): string => {
            const lower = name.toLowerCase();
            for (const [k, v] of Object.entries(headers)) {
                if (k.toLowerCase() === lower && typeof v === 'string') {
                    return v.trim();
                }
            }
            return '';
        };
        const eventHeader = findHeader('x-txipay-event');
        const deliveryId = findHeader('x-txipay-delivery-id');

        const dataObj = body?.data && typeof body.data === 'object' ? body.data : body;
        const paymentId = String(dataObj?.id || body?.payment_id || body?.id || '').trim();
        const eventName = String(
            eventHeader || body?.event || dataObj?.status || body?.status || '',
        )
            .trim()
            .toLowerCase();

        const dedupSeed = paymentId
            ? `txipay:${paymentId}:${eventName}`
            : deliveryId
              ? `txipay_delivery:${deliveryId}`
              : this.computeEventDedupKey(req, body);
        const dedupKey = this.redisSecurity
            ? `txipay_webhook_dedup:${crypto
                  .createHash('sha256')
                  .update(dedupSeed)
                  .digest('hex')}`
            : null;

        return this.executeWithDedup(
            dedupKey,
            () => this.subscriptionService.processTxiPayWebhook(body, eventHeader || undefined),
            `Duplicate TxiPay webhook ignored safely (${paymentId || deliveryId}:${eventName})`,
        );
    }
}
