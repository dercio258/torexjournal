import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from '../admin/admin.module';
import { getAdminJwtSecret } from '../common/security/security.config';
import { SecurityModule } from '../common/security/security.module';
import { EmailModule } from '../email/email.module';
import {
    EmailSuppressionEntity,
    MailAccountEntity,
    MailAccountPermissionEntity,
    MailAttachmentEntity,
    MailLogEntity,
    MailMessageEntity,
    MailQuickReplyEntity,
    MailThreadEntity,
} from './entities';
import { ImapSyncService } from './imap-sync.service';
import { MailAccountsService } from './mail-accounts.service';
import { MailCenterController } from './mail-center.controller';
import { MailCenterService } from './mail-center.service';
import { MailSchemaBootstrapService } from './mail-schema-bootstrap.service';
import { MailSmtpService } from './mail-smtp.service';
import { MailGateway } from './mail.gateway';

@Module({
    imports: [
        ConfigModule,
        SecurityModule,
        EmailModule,
        AdminModule,
        TypeOrmModule.forFeature([
            MailAccountEntity,
            MailAccountPermissionEntity,
            MailThreadEntity,
            MailMessageEntity,
            MailAttachmentEntity,
            MailLogEntity,
            EmailSuppressionEntity,
            MailQuickReplyEntity,
        ]),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                secret: getAdminJwtSecret(configService),
                signOptions: { expiresIn: '12h' },
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [MailCenterController],
    providers: [
        MailSchemaBootstrapService,
        MailAccountsService,
        MailSmtpService,
        ImapSyncService,
        MailCenterService,
        MailGateway,
    ],
    exports: [
        MailAccountsService,
        MailSmtpService,
        ImapSyncService,
        MailCenterService,
    ],
})
export class MailCenterModule {}
