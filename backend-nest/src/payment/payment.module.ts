import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { PaymentService } from './payment.service';
import { SubscriptionService } from './subscription.service';
import { PaymentController } from './payment.controller';
import { SubscriptionController } from './subscription.controller';
import { PaymentsController } from './payments.controller';
import { PaymentEntity } from './payment.entity';
import { Subscription } from './subscription.entity';
import { SubscriptionPlanConfig } from './subscription-plan.entity';
import { CryptoPaymentSession } from './crypto-payment-session.entity';
import { PixPaymentSession } from './pix-payment-session.entity';
import { SubscriptionRenewalInvoice } from './subscription-renewal-invoice.entity';
import { FinanceExchangeRateEntity } from './finance-exchange-rate.entity';
import { FinancialLedgerEntryEntity } from './financial-ledger-entry.entity';
import { FinancialLedgerService } from './financial-ledger.service';
import { DiscountCouponEntity } from './entities/discount-coupon.entity';
import { CouponRedemptionEntity } from './entities/coupon-redemption.entity';
import { CouponService } from './coupon.service';
import { ExchangeRateService } from './exchange-rate.service';
import { NowPaymentsService } from './paymentgateways/nowpayment';
import { EPayService } from './paymentgateways/epay.service';
import { PaySuiteService } from './paymentgateways/paysuite.service';
import { StripeService } from './paymentgateways/stripe.service';
import { DebitoPayService } from './paymentgateways/debitopay.service';
import { CheckoutGeoIpService } from './checkout-geoip.service';
import { UsersModule } from '../users/users.module';
import { AccountEntity } from '../account/account.entity';
import { ConfigModule } from '@nestjs/config';
import { AlertsModule } from '../alerts/alerts.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UserEntity } from '../users/user.entity';

import { PlanPermissionService } from './plan-permission.service';
import { SubscriptionProcessor } from './subscription.processor';
import { WebhookController } from './webhook.controller';
import { EmailModule } from '../email/email.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { PlanGuard } from './plan.guard';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            PaymentEntity,
            AccountEntity,
            Subscription,
            SubscriptionPlanConfig,
            CryptoPaymentSession,
            PixPaymentSession,
            SubscriptionRenewalInvoice,
            FinanceExchangeRateEntity,
            FinancialLedgerEntryEntity,
            DiscountCouponEntity,
            CouponRedemptionEntity,
            UserEntity,
        ]),
        BullModule.registerQueue(
            {
                name: 'subscription-queue',
                defaultJobOptions: {
                    removeOnComplete: 200,
                    removeOnFail: 500,
                },
            },
            { name: 'email-queue' },
        ),
        UsersModule,
        ConfigModule,
        forwardRef(() => AlertsModule),
        forwardRef(() => NotificationsModule),
        EmailModule,
        AnalyticsModule
    ],
    providers: [
        PaymentService,
        NowPaymentsService,
        EPayService,
        PaySuiteService,
        StripeService,
        DebitoPayService,
        CheckoutGeoIpService,
        ExchangeRateService,
        FinancialLedgerService,
        CouponService,
        SubscriptionService,
        PlanPermissionService,
        ...(process.env.MT5_DEDICATED_SERVER === 'true' ? [] : [SubscriptionProcessor]),
        PlanGuard,
    ],
    controllers: [PaymentController, SubscriptionController, PaymentsController, WebhookController],
    exports: [
        SubscriptionService,
        PlanPermissionService,
        PlanGuard,
        NowPaymentsService,
        EPayService,
        PaySuiteService,
        StripeService,
        DebitoPayService,
        CheckoutGeoIpService,
        ExchangeRateService,
        FinancialLedgerService,
        CouponService,
    ],
})
export class PaymentModule { }
