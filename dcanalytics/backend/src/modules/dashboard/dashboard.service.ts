import { Injectable } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, DeviceType, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type RackHealthStatus = 'OK' | 'WARNING' | 'CRITICAL';
type RackHealth = {
  rackId: string;
  rackName: string;
  score: number;
  status: RackHealthStatus;
  mainRisk: string;
  reasons: string[];
  recommendation: string;
};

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

  async healthOverview() {
    const racks = await this.prisma.device.findMany({
      where: { type: DeviceType.Rack },
      include: { sensors: true },
      orderBy: { name: 'asc' },
    });

    const rows: RackHealth[] = [];
    for (const rack of racks) {
      const [temperature, humidity, power, activeAlerts] = await Promise.all([
        this.latestValue(rack.id, SensorType.Temperature),
        this.latestValue(rack.id, SensorType.Humidity),
        this.latestValue(rack.id, SensorType.PowerUsage),
        this.prisma.alert.findMany({
          where: { deviceId: rack.id, isResolved: false },
          select: { severity: true, dedupeKey: true, sensorType: true },
        }),
      ]);

      const temperatureSensor = rack.sensors.find((sensor) => sensor.type === SensorType.Temperature);
      const humiditySensor = rack.sensors.find((sensor) => sensor.type === SensorType.Humidity);
      const powerSensor = rack.sensors.find((sensor) => sensor.type === SensorType.PowerUsage);
      const offlineSensors = rack.status === DeviceStatus.Offline || activeAlerts.some((alert) => alert.dedupeKey.endsWith(':offline')) ? 1 : 0;

      rows.push(this.calculateRackHealth({
        rackId: rack.id,
        rackName: rack.name,
        rackStatus: rack.status,
        temperature: temperature?.value ?? null,
        humidity: humidity?.value ?? null,
        power: power?.value ?? null,
        temperatureWarning: temperatureSensor?.warningThreshold ?? 30,
        temperatureCritical: temperatureSensor?.criticalThreshold ?? 35,
        humidityWarning: humiditySensor?.warningThreshold ?? 65,
        humidityCritical: humiditySensor?.criticalThreshold ?? 75,
        powerWarning: powerSensor?.warningThreshold ?? 8,
        powerCritical: powerSensor?.criticalThreshold ?? 10,
        warningAlerts: activeAlerts.filter((alert) => alert.severity === AlertSeverity.Warning).length,
        criticalAlerts: activeAlerts.filter((alert) => alert.severity === AlertSeverity.Critical).length,
        offlineSensors,
      }));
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

  private calculateRackHealth(input: {
    rackId: string;
    rackName: string;
    rackStatus: DeviceStatus;
    temperature: number | null;
    humidity: number | null;
    power: number | null;
    temperatureWarning: number;
    temperatureCritical: number;
    humidityWarning: number;
    humidityCritical: number;
    powerWarning: number;
    powerCritical: number;
    warningAlerts: number;
    criticalAlerts: number;
    offlineSensors: number;
  }): RackHealth {
    let score = 100;
    const reasons: string[] = [];

    score -= this.thresholdPenalty(input.temperature, input.temperatureWarning, input.temperatureCritical, 14, 28, 'TEMPERATURE_WARNING', 'TEMPERATURE_CRITICAL', reasons);
    score -= this.thresholdPenalty(input.humidity, input.humidityWarning, input.humidityCritical, 10, 20, 'HUMIDITY_WARNING', 'HUMIDITY_CRITICAL', reasons);
    score -= this.thresholdPenalty(input.power, input.powerWarning, input.powerCritical, 12, 24, 'POWER_WARNING', 'POWER_CRITICAL', reasons);
    score -= input.warningAlerts * 5;
    score -= input.criticalAlerts * 12;
    score -= input.offlineSensors * 30;

    if (input.warningAlerts > 0) reasons.push('ACTIVE_WARNINGS');
    if (input.criticalAlerts > 0) reasons.push('ACTIVE_CRITICAL_ALERTS');
    if (input.offlineSensors > 0 || input.rackStatus === DeviceStatus.Offline) reasons.push('OFFLINE_SENSOR');

    const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));
    const status: RackHealthStatus = normalizedScore < 55 || input.criticalAlerts > 0 || input.offlineSensors > 0
      ? 'CRITICAL'
      : normalizedScore < 80 || input.warningAlerts > 0
        ? 'WARNING'
        : 'OK';
    const uniqueReasons = [...new Set(reasons)];
    const mainRisk = this.mainRisk(uniqueReasons);

    return {
      rackId: input.rackId,
      rackName: input.rackName,
      score: normalizedScore,
      status,
      mainRisk,
      reasons: uniqueReasons.length ? uniqueReasons : ['NO_SIGNIFICANT_RISK'],
      recommendation: this.recommendation(mainRisk, status),
    };
  }

  private thresholdPenalty(
    value: number | null,
    warning: number,
    critical: number,
    warningPenalty: number,
    criticalPenalty: number,
    warningReason: string,
    criticalReason: string,
    reasons: string[],
  ) {
    if (value === null) {
      reasons.push('MISSING_TELEMETRY');
      return 8;
    }
    if (value >= critical) {
      reasons.push(criticalReason);
      return criticalPenalty;
    }
    if (value >= warning) {
      reasons.push(warningReason);
      return warningPenalty;
    }
    return 0;
  }

  private mainRisk(reasons: string[]) {
    if (reasons.includes('OFFLINE_SENSOR') || reasons.includes('MISSING_TELEMETRY')) return 'SENSOR_OFFLINE';
    if (reasons.includes('TEMPERATURE_CRITICAL') || reasons.includes('TEMPERATURE_WARNING')) return 'TEMPERATURE_ABOVE_NORMAL';
    if (reasons.includes('POWER_CRITICAL') || reasons.includes('POWER_WARNING')) return 'POWER_OVERLOAD';
    if (reasons.includes('HUMIDITY_CRITICAL') || reasons.includes('HUMIDITY_WARNING')) return 'HUMIDITY_SPIKE';
    if (reasons.includes('ACTIVE_CRITICAL_ALERTS') || reasons.includes('ACTIVE_WARNINGS')) return 'ACTIVE_ALERTS';
    return 'NONE';
  }

  private recommendation(mainRisk: string, status: RackHealthStatus) {
    if (mainRisk === 'TEMPERATURE_ABOVE_NORMAL') return 'CHECK_COOLING';
    if (mainRisk === 'POWER_OVERLOAD') return 'CHECK_PDU_LOAD';
    if (mainRisk === 'HUMIDITY_SPIKE') return 'CHECK_HUMIDITY_CONTROL';
    if (mainRisk === 'SENSOR_OFFLINE') return 'CHECK_SENSOR_CONNECTION';
    if (status === 'CRITICAL') return 'OPERATOR_ATTENTION_REQUIRED';
    if (status === 'WARNING') return 'REVIEW_ACTIVE_ALERTS';
    return 'NO_ACTION_REQUIRED';
  }

  private round(value: number) {
    return Math.round(value * 10) / 10;
  }
}
