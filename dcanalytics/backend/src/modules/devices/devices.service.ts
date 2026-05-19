import { Injectable } from '@nestjs/common';
import { DeviceStatus, DeviceType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  findRacks() {
    return this.prisma.device.findMany({
      where: { type: DeviceType.Rack },
      orderBy: { name: 'asc' },
    });
  }

  updateStatus(deviceId: string, status: DeviceStatus) {
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { status },
    });
  }
}
