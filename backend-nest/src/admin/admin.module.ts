import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminFinanceController } from './admin-finance.controller';
import { AdminCrmController } from './admin-crm.controller';
import { AdminCompanyController } from './admin-company.controller';
import { PublicContactController } from './admin-mail.controller';
import { AdminCouponsController } from './admin-coupons.controller';
import { AdminIntelligenceService } from './admin-intelligence.service';
import { AdminAuditService } from './admin-audit.service';
import { AdminFinanceService } from './admin-finance.service';
import { AdminCrmService } from './admin-crm.service';
import { AdminCompanyService } from './admin-company.service';
import { AdminAccountsService } from './admin-accounts.service';
import { AdminGoogleAuthService } from './admin-google-auth.service';
import { AdminMailService } from './admin-mail.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { UsersModule } from '../users/users.module';
import { PaymentModule } from '../payment/payment.module';
import { EmailModule } from '../email/email.module';
import { NetworkModule } from '../network/network.module';
import { Mt5Module } from '../mt5/mt5.module';
import { EconomicCalendarModule } from '../economic-calendar/economic-calendar.module';
import { AiModule } from '../ai/ai.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { JwtModule } from '@nestjs/jwt';
import { getAdminJwtSecret } from '../common/security/security.config';
import { Subscription } from '../payment/subscription.entity';
import { SubscriptionPlanConfig } from '../payment/subscription-plan.entity';
import { SubscriptionRenewalInvoice } from '../payment/subscription-renewal-invoice.entity';
import { PaymentEntity } from '../payment/payment.entity';
import { CryptoPaymentSession } from '../payment/crypto-payment-session.entity';
import { PixPaymentSession } from '../payment/pix-payment-session.entity';
import { FinancialLedgerEntryEntity } from '../payment/financial-ledger-entry.entity';
import { UserEntity } from '../users/user.entity';
import { FinanceMonthlySettingEntity } from './entities/finance-monthly-setting.entity';
import { AdminCrmActivityEntity } from './entities/admin-crm-activity.entity';
import { CompanyMemberEntity } from './entities/company-member.entity';
import { CompanyProfitAllocationEntity } from './entities/company-profit-allocation.entity';
import { CompanyExpenseEntity } from './entities/company-expense.entity';
import { CompanyMonthlyPayoutEntity } from './entities/company-monthly-payout.entity';
import { CompanyMonthlyLogEntity } from './entities/company-monthly-log.entity';
import { AdminAccountEntity } from './entities/admin-account.entity';
import { AdminInboundEmailEntity } from './entities/admin-inbound-email.entity';
import { EmailTrackingLogEntity } from '../analytics/entities/email-tracking-log.entity';
import { BroadcastNotificationEntity } from '../notifications/broadcast-notification.entity';

@Module({
    imports: [
        ConfigModule,
        TypeOrmModule.forFeature([
            Subscription,
            SubscriptionPlanConfig,
            SubscriptionRenewalInvoice,
            PaymentEntity,
            CryptoPaymentSession,
            PixPaymentSession,
            FinancialLedgerEntryEntity,
            UserEntity,
            FinanceMonthlySettingEntity,
            AdminCrmActivityEntity,
            CompanyMemberEntity,
            CompanyProfitAllocationEntity,
            CompanyExpenseEntity,
            CompanyMonthlyPayoutEntity,
            CompanyMonthlyLogEntity,
            AdminAccountEntity,
            AdminInboundEmailEntity,
            EmailTrackingLogEntity,
            BroadcastNotificationEntity,
        ]),
        UsersModule,
        PaymentModule,
        EmailModule,
        NotificationsModule,
        NetworkModule,
        Mt5Module,
        EconomicCalendarModule,
        AiModule,
        BullModule.registerQueue(
            { name: 'email-queue' },
            { name: 'mail-critical-auth' },
            { name: 'mail-transactional' },
            { name: 'mail-reports' },
            { name: 'mail-marketing' },
            { name: 'subscription-queue' },
            { name: 'push-queue' },
            { name: 'mt5-data' },
            { name: 'behavioral-analysis' },
            { name: 'trade-import' },
        ),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                secret: getAdminJwtSecret(configService),
                signOptions: { expiresIn: '12h' },
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [
        AdminController,
        AdminFinanceController,
        AdminCrmController,
        AdminCompanyController,
        AdminCouponsController,
        PublicContactController,
    ],
    providers: [
        AdminIntelligenceService,
        AdminAuditService,
        AdminFinanceService,
        AdminCrmService,
        AdminCompanyService,
        AdminAccountsService,
        AdminGoogleAuthService,
        AdminMailService,
    ],
    exports: [AdminAccountsService, AdminGoogleAuthService, AdminMailService, AdminAuditService],
})
export class AdminModule {}
