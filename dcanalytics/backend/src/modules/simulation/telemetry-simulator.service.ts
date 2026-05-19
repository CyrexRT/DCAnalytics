import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { TelemetryProcessingService } from '../telemetry/telemetry-processing.service';

type Scenario = 'overheat-rack' | 'cooling-failure' | 'power-drop' | 'high-humidity' | 'sensor-offline' | 'ups-failover';
const OFFLINE_SENSOR_TIMEOUT_MS = 5_000;
const UPS_FAILOVER_DEPLETED_STEP = 6;

@Injectable()
export class TelemetrySimulatorService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private scenarioStep = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly telemetry: TelemetryProcessingService,
    private readonly alerts: AlertsService,
  ) {}

  async onModuleInit() {
    await this.ensureState();
    const state = await this.status();
    if (state.isRunning) {
      this.schedule(state.telemetryIntervalSeconds);
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async status() {
    return this.ensureState();
  }

  async start() {
    const state = await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { isRunning: true },
    });
    this.schedule(state.telemetryIntervalSeconds);
    await this.generateTick();
    return this.status();
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    return this.prisma.simulationState.update({
      where: { id: 1 },
      data: { isRunning: false },
    });
  }

  async reset() {
    const wasRunning = (await this.ensureState()).isRunning;
    this.scenarioStep = 0;
    await this.alerts.resolveAll();
    await this.prisma.device.updateMany({ data: { status: DeviceStatus.Normal } });
    const state = await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { activeScenario: null, scenarioTargetRackId: null, isRunning: wasRunning },
    });
    if (wasRunning) {
      this.schedule(state.telemetryIntervalSeconds);
      await this.generateTick();
    }
    return this.status();
  }

  async activateScenario(activeScenario: Scenario, rackId?: string) {
    this.scenarioStep = 0;
    const state = await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { activeScenario, scenarioTargetRackId: rackId ?? null, isRunning: true },
    });
    this.schedule(state.telemetryIntervalSeconds);
    await this.generateTick();
    return this.status();
  }

  private async generateTick() {
    const state = await this.ensureState();
    if (!state.isRunning) return;

    this.scenarioStep += 1;
    const now = new Date();
    const racks = await this.prisma.device.findMany({
      where: { type: 'Rack' },
      orderBy: { name: 'asc' },
    });

    for (const rack of racks) {
      if (state.activeScenario === 'sensor-offline' && rack.id === state.scenarioTargetRackId) {
        await this.checkOfflineRack(rack.id);
        continue;
      }
      if (state.activeScenario === 'ups-failover' && rack.id === state.scenarioTargetRackId) {
        const rackIsDown = await this.handleUpsFailover(rack.id);
        if (rackIsDown) continue;
      }

      const temperature = this.rackTemperature(rack.id, state.activeScenario as Scenario | null, state.scenarioTargetRackId);
      const humidity = this.rackHumidity(state.activeScenario as Scenario | null);
      await this.emit(rack.id, SensorType.Temperature, temperature, 'C', now);
      await this.emit(rack.id, SensorType.Humidity, humidity, '%', now);
      await this.emit(rack.id, SensorType.PowerUsage, this.rackPowerUsage(rack.id, state.activeScenario as Scenario | null, state.scenarioTargetRackId), 'kW', now);
      await this.emit(rack.id, SensorType.Load, this.random(24, 83), '%', now);
    }

    await this.emit('coolingunit-01', SensorType.CoolingStatus, state.activeScenario === 'cooling-failure' ? 0 : 1, 'status', now);
    await this.emit('ups-01', SensorType.BatteryCharge, this.upsBattery(state.activeScenario as Scenario | null), '%', now);
    await this.emit('powerunit-01', SensorType.Voltage, this.voltage(state.activeScenario as Scenario | null), 'V', now);

    await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { lastGeneratedAt: now },
    });
  }

  private async checkOfflineRack(rackId: string) {
    const last = await this.prisma.telemetryRecord.findFirst({
      where: { deviceId: rackId },
      orderBy: { timestamp: 'desc' },
      select: { timestamp: true },
    });
    if (!last || Date.now() - last.timestamp.getTime() > OFFLINE_SENSOR_TIMEOUT_MS) {
      await this.telemetry.markOffline(rackId, 'Sensor offline: no telemetry for more than 5 seconds');
    }
  }

  private async handleUpsFailover(rackId: string) {
    if (this.scenarioStep >= UPS_FAILOVER_DEPLETED_STEP) {
      await this.alerts.resolveByDedupe(`${rackId}:ups-failover`);
      await this.telemetry.markOffline(rackId, 'UPS depleted: Rack-07 lost power and went offline');
      return true;
    }

    await this.alerts.createActiveAlert({
      deviceId: rackId,
      sensorType: null,
      severity: AlertSeverity.Warning,
      message: 'Main rack power lost; UPS is carrying the load',
      dedupeKey: `${rackId}:ups-failover`,
    });
    await this.prisma.device.update({ where: { id: rackId }, data: { status: DeviceStatus.Warning } });
    return false;
  }

  private rackTemperature(rackId: string, scenario: Scenario | null, targetRackId: string | null) {
    if (scenario === 'overheat-rack' && rackId === targetRackId) {
      return [27, 30.5, 33, 36, 39][Math.min(this.scenarioStep - 1, 4)];
    }
    if (scenario === 'cooling-failure' && ['rack-02', 'rack-03', 'rack-06', 'rack-07'].includes(rackId)) {
      return Math.min(38, 27 + this.scenarioStep * 2.2);
    }
    return this.random(22, 27);
  }

  private rackPowerUsage(rackId: string, scenario: Scenario | null, targetRackId: string | null) {
    if (scenario === 'ups-failover' && rackId === targetRackId) {
      return Math.max(0, 2.2 - this.scenarioStep * 0.35);
    }
    return this.random(2.4, 7.8);
  }

  private rackHumidity(scenario: Scenario | null) {
    if (scenario === 'high-humidity') {
      return Math.min(82, 58 + this.scenarioStep * 4);
    }
    return this.random(35, 55);
  }

  private upsBattery(scenario: Scenario | null) {
    if (scenario === 'power-drop') {
      return Math.max(12, 82 - this.scenarioStep * 12);
    }
    if (scenario === 'ups-failover') {
      return Math.max(0, 65 - this.scenarioStep * 14);
    }
    return this.random(82, 100);
  }

  private voltage(scenario: Scenario | null) {
    if (scenario === 'power-drop') {
      return Math.max(188, 218 - this.scenarioStep * 7);
    }
    return this.random(220, 230);
  }

  private emit(deviceId: string, sensorType: SensorType, value: number, unit: string, timestamp: Date) {
    return this.telemetry.process({
      deviceId,
      sensorType,
      value: Math.round(value * 10) / 10,
      unit,
      timestamp: timestamp.toISOString(),
    });
  }

  private schedule(intervalSeconds: number) {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => void this.generateTick(), intervalSeconds * 1000);
  }

  private ensureState() {
    return this.prisma.simulationState.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, isRunning: false, telemetryIntervalSeconds: 1 },
    });
  }

  private random(min: number, max: number) {
    return min + Math.random() * (max - min);
  }
}
