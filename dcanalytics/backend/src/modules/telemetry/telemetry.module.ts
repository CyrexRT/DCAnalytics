import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { TelemetryController } from './telemetry.controller';
import { TelemetryProcessingService } from './telemetry-processing.service';
import { TelemetryService } from './telemetry.service';

@Module({
  imports: [AlertsModule],
  controllers: [TelemetryController],
  providers: [TelemetryService, TelemetryProcessingService],
  exports: [TelemetryProcessingService, TelemetryService],
})
export class TelemetryModule {}
