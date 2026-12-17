import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from '../analytics/analytics.module';
import { UserEntity } from '../users/user.entity';
import { EmailProducerService } from './email-producer.service';
import { EmailProcessor } from './email.processor';
import { EmailService } from './email.service';
import { EmailUnsubscribeController } from './email-unsubscribe.controller';
import { EmailUnsubscribeService } from './email-unsubscribe.service';

@Module({
    imports: [
        BullModule.registerQueue({
            name: 'email-queue',
            defaultJobOptions: {
                attempts: 5,
                backoff: {
                    type: 'exponential',
                    delay: 5000,
                },
                removeOnComplete: 200,
                removeOnFail: 500,
            },
        }),
        TypeOrmModule.forFeature([UserEntity]),
        ConfigModule,
        AnalyticsModule,
    ],
    controllers: [EmailUnsubscribeController],
    providers: [
        EmailService,
        EmailUnsubscribeService,
        EmailProducerService,
        ...(process.env.MT5_DEDICATED_SERVER === 'true' ? [] : [EmailProcessor]),
    ],
    exports: [EmailService, EmailUnsubscribeService, EmailProducerService, BullModule],
})
export class EmailModule {}
