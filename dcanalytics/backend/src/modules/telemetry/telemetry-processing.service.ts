import { Injectable, NotFoundException } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { CreateTelemetryDto } from './dto/create-telemetry.dto';

@Injectable()
export class TelemetryProcessingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alertsService: AlertsService,
  ) {}

  async process(dto: CreateTelemetryDto) {
    const device = await this.prisma.device.findUnique({
      where: { id: dto.deviceId },
      include: { sensors: true },
    });
    if (!device) {
      throw new NotFoundException(`Device ${dto.deviceId} not found`);
    }

    const sensor = device.sensors.find((item) => item.type === dto.sensorType);
    const timestamp = dto.timestamp ? new Date(dto.timestamp) : new Date();
    const record = await this.prisma.telemetryRecord.create({
      data: {
        deviceId: dto.deviceId,
        sensorId: sensor?.id,
        sensorType: dto.sensorType,
        value: dto.value,
        unit: dto.unit,
        timestamp,
      },
    });

    const severity = sensor ? this.evaluateSeverity(dto.sensorType, dto.value, sensor.warningThreshold, sensor.criticalThreshold) : null;
    if (severity) {
      await this.alertsService.createActiveAlert({
        deviceId: dto.deviceId,
        sensorType: dto.sensorType,
        severity,
        message: this.buildMessage(device.name, dto.sensorType, dto.value, dto.unit, severity),
      });
    } else {
      await this.alertsService.resolveByDedupe(`${dto.deviceId}:${dto.sensorType}`);
    }

    await this.refreshDeviceStatus(dto.deviceId);
    return record;
  }

  async markOffline(deviceId: string, message = 'Sensor offline') {
    await this.alertsService.createActiveAlert({
      deviceId,
      sensorType: null,
      severity: AlertSeverity.Critical,
      message,
      dedupeKey: `${deviceId}:offline`,
    });
    await this.prisma.device.update({ where: { id: deviceId }, data: { status: DeviceStatus.Offline } });
  }

  async refreshDeviceStatus(deviceId: string) {
    const activeAlerts = await this.prisma.alert.findMany({
      where: { deviceId, isResolved: false },
      select: { severity: true, dedupeKey: true },
    });

    let status: DeviceStatus = DeviceStatus.Normal;
    if (activeAlerts.some((alert) => alert.dedupeKey.endsWith(':offline'))) {
      status = DeviceStatus.Offline;
    } else if (activeAlerts.some((alert) => alert.severity === AlertSeverity.Critical)) {
      status = DeviceStatus.Critical;
    } else if (activeAlerts.some((alert) => alert.severity === AlertSeverity.Warning)) {
      status = DeviceStatus.Warning;
    }

    await this.prisma.device.update({ where: { id: deviceId }, data: { status } });
  }

  private evaluateSeverity(sensorType: SensorType, value: number, warning: number, critical: number) {
    if (sensorType === SensorType.CoolingStatus) {
      return value <= critical ? AlertSeverity.Critical : null;
    }

    if (sensorType === SensorType.BatteryCharge || sensorType === SensorType.Voltage) {
      if (value <= critical) return AlertSeverity.Critical;
      if (value <= warning) return AlertSeverity.Warning;
      return null;
    }

    if (value >= critical) return AlertSeverity.Critical;
    if (value >= warning) return AlertSeverity.Warning;
    return null;
  }

  private buildMessage(deviceName: string, sensorType: SensorType, value: number, unit: string, severity: AlertSeverity) {
    const rounded = Number.isInteger(value) ? value : value.toFixed(1);
    const severityLabel = severity === AlertSeverity.Critical ? 'Критический порог' : 'Порог предупреждения';
    const sensorLabel = this.sensorLabel(sensorType);
    return `${severityLabel} на ${deviceName}: ${sensorLabel} ${rounded} ${unit}`;
  }

  private sensorLabel(sensorType: SensorType) {
    const labels: Record<SensorType, string> = {
      Temperature: 'температура',
      Humidity: 'влажность',
      PowerUsage: 'потребление питания',
      Load: 'нагрузка',
      BatteryCharge: 'заряд ИБП',
      CoolingStatus: 'статус охлаждения',
      Voltage: 'напряжение',
    };
    return labels[sensorType];
  }
}
