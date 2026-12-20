import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertEntity } from './alert.entity';
import { AlertsService } from './alerts.service';
import { AlertsController } from './alerts.controller';
import { ScoringService } from './scoring.service';
import { RiskGuardrailsService } from './risk-guardrails.service';
import { PaymentModule } from '../payment/payment.module';
import { EconomicEvent } from '../economic-calendar/entities/economic-event.entity';
import { TradeEntity } from '../mt5/trade.entity';
import { AccountEntity } from '../account/account.entity';
import { TradeNoteEntity } from '../dashboard/journal-notes.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            AlertEntity,
            EconomicEvent,
            TradeEntity,
            AccountEntity,
            TradeNoteEntity,
        ]),
        forwardRef(() => PaymentModule),
    ],
    providers: [AlertsService, ScoringService, RiskGuardrailsService],
    controllers: [AlertsController],
    exports: [AlertsService, ScoringService, RiskGuardrailsService],
})
export class AlertsModule { }
