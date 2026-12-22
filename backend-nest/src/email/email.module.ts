import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from '../analytics/analytics.module';
import { EmailSuppressionEntity } from '../mail-center/entities/email-suppression.entity';
import { MailLogEntity } from '../mail-center/entities/mail-log.entity';
import { UserEntity } from '../users/user.entity';
import { EmailProducerService } from './email-producer.service';
import {
    CriticalAuthMailProcessor,
    MarketingMailProcessor,
    ReportsMailProcessor,
    TransactionalMailProcessor,
} from './email-priority.processors';
import { EmailProcessor } from './email.processor';
import { EmailService } from './email.service';
import { EmailSuppressionService } from './email-suppression.service';
import { EmailUnsubscribeController } from './email-unsubscribe.controller';
import { EmailUnsubscribeService } from './email-unsubscribe.service';

const defaultMailJobOptions = {
    attempts: 5,
    backoff: {
        type: 'exponential' as const,
        delay: 5000,
    },
    removeOnComplete: 200,
    removeOnFail: 500,
};

@Module({
    imports: [
        BullModule.registerQueue(
            { name: 'email-queue', defaultJobOptions: defaultMailJobOptions },
            {
                name: 'mail-critical-auth',
                defaultJobOptions: {
                    ...defaultMailJobOptions,
                    attempts: 6,
                    backoff: { type: 'exponential', delay: 2000 },
                    removeOnComplete: 500,
                },
            },
            {
                name: 'mail-transactional',
                defaultJobOptions: defaultMailJobOptions,
            },
            {
                name: 'mail-reports',
                defaultJobOptions: {
                    ...defaultMailJobOptions,
                    attempts: 4,
                    backoff: { type: 'exponential', delay: 10000 },
                },
            },
            {
                name: 'mail-marketing',
                defaultJobOptions: {
                    ...defaultMailJobOptions,
                    attempts: 3,
                    backoff: { type: 'exponential', delay: 15000 },
                },
            },
        ),
        TypeOrmModule.forFeature([UserEntity, MailLogEntity, EmailSuppressionEntity]),
        ConfigModule,
        AnalyticsModule,
    ],
    controllers: [EmailUnsubscribeController],
    providers: [
        EmailService,
        EmailSuppressionService,
        EmailUnsubscribeService,
        EmailProducerService,
        ...(process.env.MT5_DEDICATED_SERVER === 'true'
            ? []
            : [
                  EmailProcessor,
                  CriticalAuthMailProcessor,
                  TransactionalMailProcessor,
                  ReportsMailProcessor,
                  MarketingMailProcessor,
              ]),
    ],
    exports: [
        EmailService,
        EmailSuppressionService,
        EmailUnsubscribeService,
        EmailProducerService,
        BullModule,
    ],
})
export class EmailModule {}
