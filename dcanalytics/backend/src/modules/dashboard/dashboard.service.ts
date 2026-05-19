import { Injectable } from '@nestjs/common';
import { AlertSeverity, DeviceType, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const rackIds = (await this.prisma.device.findMany({
      where: { type: DeviceType.Rack },
      select: { id: true },
    })).map((device) => device.id);

    const temperatures = await this.latestValues(rackIds, SensorType.Temperature);
    const powers = await this.latestValues(rackIds, SensorType.PowerUsage);
    const cooling = await this.latestValue('coolingunit-01', SensorType.CoolingStatus);
    const ups = await this.latestValue('ups-01', SensorType.BatteryCharge);
    const alerts = await this.prisma.alert.groupBy({
      by: ['severity'],
      where: { isResolved: false },
      _count: { _all: true },
    });

    const activeAlertsCount = alerts.reduce((sum, item) => sum + item._count._all, 0);
    const criticalAlertsCount = alerts.find((item) => item.severity === AlertSeverity.Critical)?._count._all ?? 0;
    const averageTemperature = temperatures.length ? this.round(temperatures.reduce((sum, item) => sum + item.value, 0) / temperatures.length) : 0;
    const maxTemperature = temperatures.length ? this.round(Math.max(...temperatures.map((item) => item.value))) : 0;
    const totalPowerKw = this.round(powers.reduce((sum, item) => sum + item.value, 0));

    return {
      averageTemperature,
      maxTemperature,
      totalPowerKw,
      activeAlertsCount,
      criticalAlertsCount,
      coolingStatus: cooling ? (cooling.value > 0 ? 'OK' : 'Failed') : 'Unknown',
      upsStatus: ups ? (ups.value > 40 ? 'OK' : ups.value > 20 ? 'Warning' : 'Critical') : 'Unknown',
    };
  }

  async racks() {
    const racks = await this.prisma.device.findMany({
      where: { type: DeviceType.Rack },
      orderBy: { name: 'asc' },
    });
    const rows = [];

    for (const rack of racks) {
      const [temperature, humidity, power, load] = await Promise.all([
        this.latestValue(rack.id, SensorType.Temperature),
        this.latestValue(rack.id, SensorType.Humidity),
        this.latestValue(rack.id, SensorType.PowerUsage),
        this.latestValue(rack.id, SensorType.Load),
      ]);
      rows.push({
        id: rack.id,
        name: rack.name,
        currentTemperature: this.round(temperature?.value ?? 0),
        currentHumidity: this.round(humidity?.value ?? 0),
        currentPowerKw: this.round(power?.value ?? 0),
        currentLoadPercent: this.round(load?.value ?? 0),
        status: rack.status,
        lastSeenAt: temperature?.timestamp ?? power?.timestamp ?? load?.timestamp ?? null,
      });
    }

    return rows;
  }

  private async latestValues(deviceIds: string[], sensorType: SensorType) {
    const values = [];
    for (const deviceId of deviceIds) {
      const latest = await this.latestValue(deviceId, sensorType);
      if (latest) values.push(latest);
    }
    return values;
  }

  private latestValue(deviceId: string, sensorType: SensorType) {
    return this.prisma.telemetryRecord.findFirst({
      where: { deviceId, sensorType },
      orderBy: { timestamp: 'desc' },
      select: { value: true, timestamp: true },
    });
  }

  private round(value: number) {
    return Math.round(value * 10) / 10;
  }
}
