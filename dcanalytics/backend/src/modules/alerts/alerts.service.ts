import { Injectable, NotFoundException } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type AlertInput = {
  deviceId: string;
  sensorType: SensorType | null;
  severity: AlertSeverity;
  message: string;
  dedupeKey?: string;
};

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  active() {
    return this.prisma.alert.findMany({
      where: { isResolved: false },
      include: { device: { select: { id: true, name: true } } },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createActiveAlert(input: AlertInput) {
    const dedupeKey = input.dedupeKey ?? `${input.deviceId}:${input.sensorType}`;
    const existing = await this.prisma.alert.findFirst({
      where: { dedupeKey, isResolved: false },
    });

    if (existing) {
      if (existing.severity !== input.severity || existing.message !== input.message) {
        return this.prisma.alert.update({
          where: { id: existing.id },
          data: { severity: input.severity, message: input.message },
        });
      }
      return existing;
    }

    return this.prisma.alert.create({
      data: {
        deviceId: input.deviceId,
        sensorType: input.sensorType,
        severity: input.severity,
        message: input.message,
        dedupeKey,
      },
    });
  }

  async resolve(id: string) {
    const alert = await this.prisma.alert.findUnique({ where: { id } });
    if (!alert) {
      throw new NotFoundException(`Alert ${id} not found`);
    }

    const resolved = await this.prisma.alert.update({
      where: { id },
      data: { isResolved: true, resolvedAt: new Date() },
    });
    await this.refreshDeviceStatus(alert.deviceId);
    return resolved;
  }

  resolveByDedupe(dedupeKey: string) {
    return this.prisma.alert.updateMany({
      where: { dedupeKey, isResolved: false },
      data: { isResolved: true, resolvedAt: new Date() },
    });
  }

  async resolveAll() {
    await this.prisma.alert.updateMany({
      where: { isResolved: false },
      data: { isResolved: true, resolvedAt: new Date() },
    });
  }

  private async refreshDeviceStatus(deviceId: string) {
    const active = await this.prisma.alert.findMany({
      where: { deviceId, isResolved: false },
      select: { severity: true, dedupeKey: true },
    });
    const status = active.some((alert) => alert.dedupeKey.endsWith(':offline'))
      ? DeviceStatus.Offline
      : active.some((alert) => alert.severity === AlertSeverity.Critical)
        ? DeviceStatus.Critical
        : active.some((alert) => alert.severity === AlertSeverity.Warning)
          ? DeviceStatus.Warning
          : DeviceStatus.Normal;
    await this.prisma.device.update({ where: { id: deviceId }, data: { status } });
  }
}
