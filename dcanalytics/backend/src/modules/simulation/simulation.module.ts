import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { TelemetryModule } from '../telemetry/telemetry.module';
import { SimulationController } from './simulation.controller';
import { TelemetrySimulatorService } from './telemetry-simulator.service';

@Module({
  imports: [AlertsModule, TelemetryModule],
  controllers: [SimulationController],
  providers: [TelemetrySimulatorService],
})
export class SimulationModule {}
