import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { TelemetryProcessingService } from '../telemetry/telemetry-processing.service';

type Scenario = 'normal-operation' | 'overheat-rack' | 'cooling-failure' | 'power-drop' | 'power-overload' | 'high-humidity' | 'sensor-offline' | 'ups-failover';
type ActiveScenario = {
  type: Exclude<Scenario, 'normal-operation'>;
  rackIds: string[];
  demoRackIds?: string[];
  step: number;
};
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
      data: { isRunning: true, telemetryIntervalSeconds: 1 },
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

  async reset(forceRunning = false) {
    const wasRunning = (await this.ensureState()).isRunning;
    this.scenarioStep = 0;
    await this.alerts.resolveAll();
    await this.prisma.device.updateMany({ data: { status: DeviceStatus.Normal } });
    const state = await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { activeScenario: null, scenarioTargetRackId: null, isRunning: forceRunning || wasRunning, telemetryIntervalSeconds: 1 },
    });
    if (state.isRunning) {
      this.schedule(state.telemetryIntervalSeconds);
      await this.generateTick();
    }
    return this.status();
  }

  async activateScenario(activeScenario: Scenario, rackIds: string[] = [], demoRackIds: string[] = []) {
    if (activeScenario === 'normal-operation') {
      return this.reset(true);
    }
    const currentState = await this.ensureState();
    const activeScenarios = this.activeScenarios(currentState.activeScenario, currentState.scenarioTargetRackId);
    const scenarioIndex = activeScenarios.findIndex((scenario) => scenario.type === activeScenario);
    const nextScenario: ActiveScenario = { type: activeScenario, rackIds, demoRackIds, step: 0 };
    const nextScenarios = scenarioIndex >= 0
      ? activeScenarios.map((scenario, index) => index === scenarioIndex ? nextScenario : scenario)
      : [...activeScenarios, nextScenario];
    const state = await this.prisma.simulationState.update({
      where: { id: 1 },
      data: {
        activeScenario: this.serializeActiveScenarios(nextScenarios),
        scenarioTargetRackId: null,
        isRunning: true,
        telemetryIntervalSeconds: 1,
      },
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
    const activeScenarios = this.activeScenarios(state.activeScenario, state.scenarioTargetRackId)
      .map((scenario) => ({ ...scenario, step: scenario.step + 1 }));
    const racks = await this.prisma.device.findMany({
      where: { type: 'Rack' },
      orderBy: { name: 'asc' },
    });

    for (const rack of racks) {
      const offlineScenario = this.scenarioForRack(activeScenarios, 'sensor-offline', rack.id);
      if (offlineScenario) {
        await this.checkOfflineRack(rack.id);
        continue;
      }
      const upsScenario = this.scenarioForRack(activeScenarios, 'ups-failover', rack.id);
      if (upsScenario) {
        const rackIsDown = await this.handleUpsFailover(rack.id, upsScenario.step);
        if (rackIsDown) continue;
      }

      const temperature = this.rackTemperature(rack.id, activeScenarios);
      const humidity = this.rackHumidity(rack.id, activeScenarios);
      await this.emit(rack.id, SensorType.Temperature, temperature, 'C', now);
      await this.emit(rack.id, SensorType.Humidity, humidity, '%', now);
      await this.emit(rack.id, SensorType.PowerUsage, this.rackPowerUsage(rack.id, activeScenarios), 'kW', now);
      await this.emit(rack.id, SensorType.Load, this.random(24, 83), '%', now);
    }

    await this.emit('coolingunit-01', SensorType.CoolingStatus, this.hasScenario(activeScenarios, 'cooling-failure') ? 0 : 1, 'status', now);
    await this.emit('ups-01', SensorType.BatteryCharge, this.upsBattery(activeScenarios), '%', now);
    await this.emit('powerunit-01', SensorType.Voltage, this.voltage(activeScenarios), 'V', now);

    await this.prisma.simulationState.update({
      where: { id: 1 },
      data: { lastGeneratedAt: now, activeScenario: this.serializeActiveScenarios(activeScenarios) },
    });
  }

  private async checkOfflineRack(rackId: string) {
    const last = await this.prisma.telemetryRecord.findFirst({
      where: { deviceId: rackId },
      orderBy: { timestamp: 'desc' },
      select: { timestamp: true },
    });
    if (!last || Date.now() - last.timestamp.getTime() > OFFLINE_SENSOR_TIMEOUT_MS) {
      await this.telemetry.markOffline(rackId, 'Датчик offline: нет телеметрии более 5 секунд');
    }
  }

  private async handleUpsFailover(rackId: string, step: number) {
    if (step >= UPS_FAILOVER_DEPLETED_STEP) {
      await this.alerts.resolveByDedupe(`${rackId}:ups-failover`);
      await this.telemetry.markOffline(rackId, 'ИБП разряжен: стойка потеряла питание и ушла offline');
      return true;
    }

    await this.alerts.createActiveAlert({
      deviceId: rackId,
      sensorType: null,
      severity: AlertSeverity.Warning,
      message: 'Основное питание стойки потеряно, нагрузку держит ИБП',
      dedupeKey: `${rackId}:ups-failover`,
    });
    await this.prisma.device.update({ where: { id: rackId }, data: { status: DeviceStatus.Warning } });
    return false;
  }

  private rackTemperature(rackId: string, activeScenarios: ActiveScenario[]) {
    const overheat = this.scenarioForRack(activeScenarios, 'overheat-rack', rackId);
    if (overheat) {
      return [27, 30.5, 33, 36, 39][Math.min(overheat.step - 1, 4)];
    }
    const cooling = this.scenarioForRack(activeScenarios, 'cooling-failure', rackId);
    if (cooling) {
      return Math.min(38, 27 + cooling.step * 2.2);
    }
    return this.random(22, 27);
  }

  private rackPowerUsage(rackId: string, activeScenarios: ActiveScenario[]) {
    const ups = this.scenarioForRack(activeScenarios, 'ups-failover', rackId);
    if (ups) {
      return Math.max(0, 2.2 - ups.step * 0.35);
    }
    const overload = this.scenarioForRack(activeScenarios, 'power-overload', rackId);
    if (overload) {
      return Math.min(11.8, 7.8 + overload.step * 0.9);
    }
    return this.random(2.4, 7.8);
  }

  private rackHumidity(rackId: string, activeScenarios: ActiveScenario[]) {
    const humidity = this.scenarioForRack(activeScenarios, 'high-humidity', rackId);
    if (humidity) {
      return Math.min(82, 58 + humidity.step * 4);
    }
    return this.random(35, 55);
  }

  private upsBattery(activeScenarios: ActiveScenario[]) {
    const powerDrop = activeScenarios.find((scenario) => scenario.type === 'power-drop');
    if (powerDrop) {
      return Math.max(12, 82 - powerDrop.step * 12);
    }
    const ups = activeScenarios.find((scenario) => scenario.type === 'ups-failover');
    if (ups) {
      return Math.max(0, 65 - ups.step * 14);
    }
    return this.random(82, 100);
  }

  private voltage(activeScenarios: ActiveScenario[]) {
    const powerDrop = activeScenarios.find((scenario) => scenario.type === 'power-drop');
    if (powerDrop) {
      return Math.max(188, 218 - powerDrop.step * 7);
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

  private targetRackIds(value: string | null) {
    return value?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  }

  private isTargetRack(rackId: string, targetRackIds: string[], fallbackRackIds: string[] = []) {
    const ids = targetRackIds.length ? targetRackIds : fallbackRackIds;
    return ids.includes(rackId);
  }

  private activeScenarios(value: string | null, legacyRackIds: string | null): ActiveScenario[] {
    if (!value) return [];
    try {
      const parsed = JSON.parse(value) as ActiveScenario[];
      if (Array.isArray(parsed)) {
        return parsed.filter((scenario) => scenario.type && Array.isArray(scenario.rackIds));
      }
    } catch {
      return [{ type: value as ActiveScenario['type'], rackIds: this.targetRackIds(legacyRackIds), step: this.scenarioStep }];
    }
    return [];
  }

  private serializeActiveScenarios(activeScenarios: ActiveScenario[]) {
    return activeScenarios.length ? JSON.stringify(activeScenarios) : null;
  }

  private scenarioForRack(activeScenarios: ActiveScenario[], type: ActiveScenario['type'], rackId: string) {
    return activeScenarios.find((scenario) => scenario.type === type && this.isTargetRack(rackId, scenario.rackIds));
  }

  private hasScenario(activeScenarios: ActiveScenario[], type: ActiveScenario['type']) {
    return activeScenarios.some((scenario) => scenario.type === type);
  }

  private ensureState() {
    return this.prisma.simulationState.upsert({
      where: { id: 1 },
      update: { telemetryIntervalSeconds: 1 },
      create: { id: 1, isRunning: false, telemetryIntervalSeconds: 1 },
    });
  }

  private random(min: number, max: number) {
    return min + Math.random() * (max - min);
  }
}
