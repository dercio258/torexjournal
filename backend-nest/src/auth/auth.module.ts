import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersModule } from '../users/users.module';
import { AccountModule } from '../account/account.module';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { GoogleStrategy } from './google.strategy';
import { PasskeyService } from './passkey.service';
import { UserPasskeyEntity } from './user-passkey.entity';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../account/account.entity';
import { EmailModule } from '../email/email.module';
import { PaymentModule } from '../payment/payment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuditLogEntity } from './audit-log.entity';
import { AuditLogService } from './audit-log.service';
import { AdminModule } from '../admin/admin.module';
import { SessionEntity } from './session.entity';
import { UserDeviceEntity } from './user-device.entity';
import { getJwtSecret } from '../common/security/security.config';

@Module({
    imports: [
        UsersModule,
        AccountModule,
        PassportModule,
        TypeOrmModule.forFeature([
            AccountEntity,
            AuditLogEntity,
            SessionEntity,
            UserDeviceEntity,
            UserPasskeyEntity,
        ]),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                secret: getJwtSecret(configService),
                signOptions: { expiresIn: '24h' },
            }),
            inject: [ConfigService],
        }),
        EmailModule,
        PaymentModule,
        NotificationsModule,
        AnalyticsModule,
        AdminModule,
        ConfigModule,
    ],
    providers: [AuthService, JwtStrategy, GoogleStrategy, AuditLogService, PasskeyService],
    controllers: [AuthController],
    exports: [AuthService, AuditLogService, PasskeyService],
})
export class AuthModule {}
