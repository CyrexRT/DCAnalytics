import { PrismaClient, DeviceStatus, DeviceType, SensorType } from '@prisma/client';

const prisma = new PrismaClient();

const rackSensors = [
  { type: SensorType.Temperature, unit: 'C', warningThreshold: 30, criticalThreshold: 35 },
  { type: SensorType.Humidity, unit: '%', warningThreshold: 65, criticalThreshold: 75 },
  { type: SensorType.PowerUsage, unit: 'kW', warningThreshold: 8, criticalThreshold: 10 },
  { type: SensorType.Load, unit: '%', warningThreshold: 85, criticalThreshold: 95 },
];

async function upsertDevice(id: string, name: string, type: DeviceType, location: string) {
  return prisma.device.upsert({
    where: { id },
    update: { name, type, location, status: DeviceStatus.Normal },
    create: { id, name, type, location, status: DeviceStatus.Normal },
  });
}

async function upsertSensor(deviceId: string, sensor: { type: SensorType; unit: string; warningThreshold: number; criticalThreshold: number }) {
  await prisma.sensor.upsert({
    where: { deviceId_type: { deviceId, type: sensor.type } },
    update: sensor,
    create: { deviceId, ...sensor },
  });
}

async function main() {
  for (let i = 1; i <= 12; i += 1) {
    const suffix = String(i).padStart(2, '0');
    const id = `rack-${suffix}`;
    await upsertDevice(id, `Rack-${suffix}`, DeviceType.Rack, `Hall A / Row ${Math.ceil(i / 4)}`);
    for (const sensor of rackSensors) {
      await upsertSensor(id, sensor);
    }
  }

  await upsertDevice('ups-01', 'UPS-01', DeviceType.UPS, 'Power Room');
  await upsertSensor('ups-01', { type: SensorType.BatteryCharge, unit: '%', warningThreshold: 40, criticalThreshold: 20 });

  await upsertDevice('coolingunit-01', 'CoolingUnit-01', DeviceType.CoolingUnit, 'Cooling Zone A');
  await upsertSensor('coolingunit-01', { type: SensorType.CoolingStatus, unit: 'status', warningThreshold: 1, criticalThreshold: 0 });

  await upsertDevice('powerunit-01', 'PowerUnit-01', DeviceType.PowerUnit, 'Power Room');
  await upsertSensor('powerunit-01', { type: SensorType.Voltage, unit: 'V', warningThreshold: 210, criticalThreshold: 200 });

  await prisma.simulationState.upsert({
    where: { id: 1 },
    update: { telemetryIntervalSeconds: 1 },
    create: { id: 1, isRunning: false, telemetryIntervalSeconds: 1 },
  });

  console.log('DCAnalytics seed completed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
