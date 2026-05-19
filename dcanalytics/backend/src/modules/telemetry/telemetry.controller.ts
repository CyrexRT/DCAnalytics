import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { SensorType } from '@prisma/client';
import { CreateTelemetryDto } from './dto/create-telemetry.dto';
import { TelemetryProcessingService } from './telemetry-processing.service';
import { TelemetryService } from './telemetry.service';

@Controller('telemetry')
export class TelemetryController {
  constructor(
    private readonly telemetryProcessing: TelemetryProcessingService,
    private readonly telemetryService: TelemetryService,
  ) {}

  @Post()
  create(@Body() dto: CreateTelemetryDto) {
    return this.telemetryProcessing.process(dto);
  }

  @Get('history')
  history(
    @Query('deviceId') deviceId: string,
    @Query('sensorType') sensorType: SensorType,
    @Query('period') period = '1h',
  ) {
    return this.telemetryService.history(deviceId, sensorType, period);
  }
}
