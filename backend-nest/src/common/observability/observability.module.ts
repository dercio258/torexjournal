import { Global, Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PinoLoggerService } from './pino-logger.service';
import { TelemetryService } from './telemetry.service';
import { ProductAnalyticsService } from './product-analytics.service';

@Global()
@Module({
    controllers: [HealthController],
    providers: [PinoLoggerService, TelemetryService, ProductAnalyticsService],
    exports: [PinoLoggerService, TelemetryService, ProductAnalyticsService],
})
export class ObservabilityModule {}
