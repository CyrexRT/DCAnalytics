import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiAnalyticsModule } from './modules/ai-analytics/ai-analytics.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DevicesModule } from './modules/devices/devices.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SimulationModule } from './modules/simulation/simulation.module';
import { TelemetryModule } from './modules/telemetry/telemetry.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AiAnalyticsModule,
    DevicesModule,
    TelemetryModule,
    AlertsModule,
    DashboardModule,
    ReportsModule,
    SimulationModule,
  ],
})
export class AppModule {}
