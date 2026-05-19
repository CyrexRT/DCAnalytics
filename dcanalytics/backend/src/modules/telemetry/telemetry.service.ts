import { BadRequestException, Injectable } from '@nestjs/common';
import { SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TelemetryService {
  constructor(private readonly prisma: PrismaService) {}

  async history(deviceId: string, sensorType: SensorType, period: string) {
    if (!deviceId || !sensorType) {
      throw new BadRequestException('deviceId and sensorType are required');
    }

    const since = new Date(Date.now() - this.periodToMs(period));
    const records = await this.prisma.telemetryRecord.findMany({
      where: { deviceId, sensorType, timestamp: { gte: since } },
      orderBy: { timestamp: 'asc' },
      take: 500,
      select: { timestamp: true, value: true },
    });

    return records.map((record) => ({
      timestamp: record.timestamp,
      value: record.value,
    }));
  }

  private periodToMs(period: string) {
    const match = period.match(/^(\d+)(m|h|d)$/);
    if (!match) {
      return 60 * 60 * 1000;
    }

    const amount = Number(match[1]);
    const unit = match[2];
    if (unit === 'm') return amount * 60 * 1000;
    if (unit === 'h') return amount * 60 * 60 * 1000;
    return amount * 24 * 60 * 60 * 1000;
  }
}
