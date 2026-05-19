import { SensorType } from '@prisma/client';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateTelemetryDto {
  @IsString()
  deviceId: string;

  @IsEnum(SensorType)
  sensorType: SensorType;

  @IsNumber()
  value: number;

  @IsString()
  unit: string;

  @IsOptional()
  @IsDateString()
  timestamp?: string;
}
