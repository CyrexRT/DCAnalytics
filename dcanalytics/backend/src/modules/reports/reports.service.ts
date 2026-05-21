import { Injectable } from '@nestjs/common';
import { AlertSeverity, DeviceStatus, DeviceType, SensorType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type ReportPeriod = 'last10m' | 'day' | 'week' | 'month';
export type ReportScope = 'all' | 'dc1' | 'dc2' | 'currentFloor' | 'currentHall' | 'currentRack';

export type ReportAnalyticsQuery = {
  period?: ReportPeriod;
  scope?: ReportScope;
  dataCenterId?: string;
  floorId?: string;
  hallId?: string;
  rackName?: string;
};

type RackHealthStatus = 'OK' | 'WARNING' | 'CRITICAL';

type ReportRack = {
  rackName: string;
  dataCenterName: string;
  floorName: string;
  hallName: string;
  healthScore: number;
  status: RackHealthStatus;
  temperature: number;
  humidity: number;
  powerUsage: number;
  usedUnits: number;
  totalUnits: number;
  occupancyPercent: number;
  mainRisk: string;
  recommendation: string;
};

const DATA_CENTERS = [
  { id: 'dc-1', apiScope: 'dc1', name: 'ЦОД-1', floors: 3, hallsPerFloor: 4, racksPerHall: 6 },
  { id: 'dc-2', apiScope: 'dc2', name: 'ЦОД-2', floors: 2, hallsPerFloor: 12, racksPerHall: 4 },
] as const;

const TOTAL_UNITS = 42;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async analytics(query: ReportAnalyticsQuery) {
    const period = this.normalizePeriod(query.period);
    const scope = this.normalizeScope(query.scope);
    const [sourceRacks, activeAlerts, resolvedAlertsCount] = await Promise.all([
      this.currentRackMetrics(),
      this.prisma.alert.findMany({ where: { isResolved: false } }),
      this.prisma.alert.count({ where: { isResolved: true } }),
    ]);
    const reportRacks = this.buildReportRacks(sourceRacks, period);
    const scopedRacks = this.filterByScope(reportRacks, scope, query);
    const racks = scopedRacks.length ? scopedRacks : reportRacks;
    const incidentCounts = this.periodIncidentCounts(period, racks, activeAlerts, resolvedAlertsCount);
    const problematicRacks = [...racks]
      .sort((a, b) => a.healthScore - b.healthScore || b.temperature - a.temperature)
      .slice(0, 8);
    const activeAlertsCount = incidentCounts.active;
    const criticalAlertsCount = incidentCounts.critical;
    const warningAlertsCount = incidentCounts.warning;
    const normalRacksCount = racks.filter((rack) => rack.status === 'OK').length;
    const warningRacksCount = racks.filter((rack) => rack.status === 'WARNING').length;
    const criticalRacksCount = racks.filter((rack) => rack.status === 'CRITICAL').length;
    const totalPowerUsage = this.sum(racks.map((rack) => rack.powerUsage));
    const usedUnits = this.sum(racks.map((rack) => rack.usedUnits));
    const totalUnits = racks.length * TOTAL_UNITS;
    const averageOccupancyPercent = this.average(racks.map((rack) => rack.occupancyPercent));
    const averageHealthScore = this.average(racks.map((rack) => rack.healthScore));
    const averageTemperature = this.average(racks.map((rack) => rack.temperature));
    const peakTemperature = Math.max(...racks.map((rack) => rack.temperature));
    const minTemperature = Math.min(...racks.map((rack) => rack.temperature));
    const averageHumidity = this.average(racks.map((rack) => rack.humidity));
    const peakHumidity = Math.max(...racks.map((rack) => rack.humidity));
    const peakPowerUsage = Math.max(...racks.map((rack) => rack.powerUsage));

    return {
      period,
      scope,
      generatedAt: new Date().toISOString(),
      infrastructureSummary: {
        totalDataCenters: new Set(racks.map((rack) => rack.dataCenterName)).size,
        totalFloors: new Set(racks.map((rack) => `${rack.dataCenterName}:${rack.floorName}`)).size,
        totalHalls: new Set(racks.map((rack) => `${rack.dataCenterName}:${rack.floorName}:${rack.hallName}`)).size,
        totalRacks: racks.length,
        totalUnits,
        usedUnits,
        freeUnits: totalUnits - usedUnits,
        averageOccupancyPercent,
      },
      healthSummary: {
        normalRacksCount,
        warningRacksCount,
        criticalRacksCount,
        averageHealthScore,
        worstHealthScore: Math.min(...racks.map((rack) => rack.healthScore)),
      },
      temperatureSummary: {
        averageTemperature,
        peakTemperature,
        minTemperature,
        overheatedRacksCount: racks.filter((rack) => rack.temperature >= 30).length,
      },
      humiditySummary: {
        averageHumidity,
        peakHumidity,
        humidityWarningsCount: racks.filter((rack) => rack.humidity >= 65).length,
      },
      powerSummary: {
        totalPowerUsage,
        peakPowerUsage,
        averagePowerPerRack: this.round(totalPowerUsage / racks.length),
        overloadedRacksCount: racks.filter((rack) => rack.powerUsage >= 8).length,
      },
      incidentSummary: {
        activeAlertsCount,
        criticalAlertsCount,
        warningAlertsCount,
        resolvedAlertsCount: incidentCounts.resolved,
      },
      problemAreas: this.problemAreas(problematicRacks),
      analytics: {
        mainRisks: this.mainRisks(racks, activeAlertsCount),
        recommendations: this.recommendations(racks),
        problematicRacks,
      },
      chartData: {
        temperatureTrend: this.trend(period, averageTemperature, peakTemperature, 0.9),
        powerTrend: this.trend(period, this.round(totalPowerUsage / 8), peakPowerUsage * 1.6, 1.4),
        alertsBySeverity: [
          { label: 'Инфо', value: incidentCounts.info },
          { label: 'Предупреждение', value: warningAlertsCount },
          { label: 'Критично', value: criticalAlertsCount },
        ],
        rackStatusDistribution: [
          { label: 'Норма', value: normalRacksCount },
          { label: 'Предупреждение', value: warningRacksCount },
          { label: 'Критично', value: criticalRacksCount },
        ],
        occupancyTrend: this.trend(period, averageOccupancyPercent, averageOccupancyPercent + 7, 1.1),
      },
    };
  }

  private async currentRackMetrics() {
    const racks = await this.prisma.device.findMany({
      where: { type: DeviceType.Rack },
      include: { sensors: true },
      orderBy: { name: 'asc' },
    });

    return Promise.all(racks.map(async (rack) => {
      const [temperature, humidity, power, alerts] = await Promise.all([
        this.latestValue(rack.id, SensorType.Temperature),
        this.latestValue(rack.id, SensorType.Humidity),
        this.latestValue(rack.id, SensorType.PowerUsage),
        this.prisma.alert.findMany({ where: { deviceId: rack.id, isResolved: false } }),
      ]);
      const score = this.healthScore(
        rack.status,
        temperature?.value ?? 24,
        humidity?.value ?? 44,
        power?.value ?? 4.8,
        alerts.filter((alert) => alert.severity === AlertSeverity.Warning).length,
        alerts.filter((alert) => alert.severity === AlertSeverity.Critical).length,
      );
      return {
        id: rack.id,
        temperature: this.round(temperature?.value ?? 24),
        humidity: this.round(humidity?.value ?? 44),
        powerUsage: this.round(power?.value ?? 4.8),
        healthScore: score,
        baseStatus: this.statusFromScore(score),
        activeAlertsCount: alerts.length,
      };
    }));
  }

  private buildReportRacks(sourceRacks: Awaited<ReturnType<ReportsService['currentRackMetrics']>>, period: ReportPeriod) {
    const baseRacks = sourceRacks.length ? sourceRacks : Array.from({ length: 12 }, (_, index) => ({
      id: `rack-${index + 1}`,
      temperature: 24,
      humidity: 44,
      powerUsage: 4.8,
      healthScore: 96,
      baseStatus: 'OK' as RackHealthStatus,
      activeAlertsCount: 0,
    }));
    const rows: ReportRack[] = [];

    for (const dataCenter of DATA_CENTERS) {
      for (let floor = 1; floor <= dataCenter.floors; floor += 1) {
        for (let hall = 1; hall <= dataCenter.hallsPerFloor; hall += 1) {
          for (let rack = 1; rack <= dataCenter.racksPerHall; rack += 1) {
            const seed = floor * 100 + hall * 10 + rack + (dataCenter.id === 'dc-2' ? 600 : 0);
            const base = baseRacks[(seed - 1) % baseRacks.length];
            const periodLoad = this.periodLoadProfile(period, seed);
            const usedUnits = Math.max(8, Math.min(TOTAL_UNITS, 12 + ((seed * 17 + 11) % 31) + periodLoad.unitsDelta));
            const occupancyPercent = Math.round((usedUnits / TOTAL_UNITS) * 100);
            const temperature = this.round(base.temperature + this.offset(seed, -1.2, 1.8) + periodLoad.temperatureDelta);
            const humidity = this.round(base.humidity + this.offset(seed + 3, -4, 4) + periodLoad.humidityDelta);
            const powerUsage = this.round(Math.max(1.4, base.powerUsage + this.offset(seed + 7, -0.7, 1.2) + periodLoad.powerDelta));
            const periodPenalty = period === 'last10m' ? 0 : period === 'day' ? 2 : period === 'week' ? 4 : 6;
            const score = Math.max(0, Math.min(100, base.healthScore - periodPenalty - (usedUnits >= 39 ? 8 : usedUnits >= 33 ? 4 : 0)));
            const status = this.statusFromScore(score);
            const mainRisk = this.mainRisk(status, temperature, humidity, powerUsage, usedUnits, base.activeAlertsCount);
            rows.push({
              rackName: `${dataCenter.name}-${floor}.${hall}.${String(rack).padStart(2, '0')}`,
              dataCenterName: dataCenter.name,
              floorName: `Этаж ${floor}`,
              hallName: `Зал ${hall}`,
              healthScore: score,
              status,
              temperature,
              humidity,
              powerUsage,
              usedUnits,
              totalUnits: TOTAL_UNITS,
              occupancyPercent,
              mainRisk,
              recommendation: this.recommendation(mainRisk, status),
            });
          }
        }
      }
    }

    return rows;
  }

  private filterByScope(racks: ReportRack[], scope: ReportScope, query: ReportAnalyticsQuery) {
    if (scope === 'all') return racks;
    const dataCenterName = scope === 'dc1' ? 'ЦОД-1' : scope === 'dc2' ? 'ЦОД-2' : this.dataCenterName(query.dataCenterId);
    return racks.filter((rack) => {
      if (rack.dataCenterName !== dataCenterName) return false;
      if (scope === 'currentFloor') return rack.floorName === this.floorName(query.floorId);
      if (scope === 'currentHall') return rack.floorName === this.floorName(query.floorId) && rack.hallName === this.hallName(query.hallId);
      if (scope === 'currentRack') return rack.floorName === this.floorName(query.floorId) && rack.hallName === this.hallName(query.hallId) && rack.rackName === query.rackName;
      return true;
    });
  }

  private problemAreas(problematicRacks: ReportRack[]) {
    const worst = problematicRacks[0];
    return {
      mostProblematicDataCenter: worst?.dataCenterName ?? 'Нет данных',
      mostProblematicFloor: worst?.floorName ?? 'Нет данных',
      mostProblematicHall: worst?.hallName ?? 'Нет данных',
      mostProblematicRack: worst?.rackName ?? 'Нет данных',
    };
  }

  private mainRisks(racks: ReportRack[], activeAlertsCount: number) {
    const risks = [];
    const hot = racks.filter((rack) => rack.temperature >= 30).length;
    const overloaded = racks.filter((rack) => rack.powerUsage >= 8).length;
    const dense = racks.filter((rack) => rack.occupancyPercent >= 86).length;
    if (hot) risks.push(`${hot} стоек работают в зоне повышенной температуры, требуется контроль охлаждения.`);
    if (overloaded) risks.push(`${overloaded} стоек приближаются к пределам нагрузки по питанию.`);
    if (dense) risks.push(`${dense} стоек имеют высокую занятость 42U и ограниченный резерв для размещения.`);
    if (activeAlertsCount) risks.push(`В системе есть активные инциденты: ${activeAlertsCount}.`);
    if (!risks.length) risks.push('Критичных отклонений по выбранной области не выявлено.');
    return risks;
  }

  private recommendations(racks: ReportRack[]) {
    const recommendations = [
      'Проверить стойки с минимальным индексом состояния и подтвердить отсутствие локальных перегревов.',
      'Сверить нагрузку PDU для стоек с повышенным энергопотреблением.',
      'Оставить резерв свободных U в наиболее заполненных стойках для аварийного перемещения оборудования.',
    ];
    if (racks.some((rack) => rack.humidity >= 65)) recommendations.push('Проверить контур поддержания влажности в проблемных залах.');
    return recommendations;
  }

  private trend(period: ReportPeriod, base: number, peak: number, amplitude: number) {
    const count = period === 'last10m' ? 10 : period === 'day' ? 24 : period === 'week' ? 7 : 30;
    const labels = Array.from({ length: count }, (_, index) => this.trendLabel(period, index, count));
    return labels.map((label, index) => {
      const position = index / Math.max(1, count - 1);
      const wave = Math.sin(position * Math.PI * (period === 'month' ? 6 : period === 'week' ? 3 : 1.6));
      const dayLoad = period === 'day' && index >= 9 && index <= 18 ? amplitude * 0.65 : 0;
      const weekLoad = period === 'week' && index >= 1 && index <= 3 ? amplitude * 0.7 : 0;
      const value = base + wave * amplitude + dayLoad + weekLoad + (index === Math.floor(count * 0.72) ? (peak - base) * 0.18 : 0);
      return { label, value: this.round(Math.max(0, value)) };
    });
  }

  private trendLabel(period: ReportPeriod, index: number, count: number) {
    if (period === 'last10m') return `-${count - index} мин`;
    if (period === 'day') return `${String(index).padStart(2, '0')}:00`;
    if (period === 'week') return ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][index % 7];
    return `${index + 1}`;
  }

  private latestValue(deviceId: string, sensorType: SensorType) {
    return this.prisma.telemetryRecord.findFirst({
      where: { deviceId, sensorType },
      orderBy: { timestamp: 'desc' },
      select: { value: true },
    });
  }

  private healthScore(status: DeviceStatus, temperature: number, humidity: number, power: number, warningAlerts: number, criticalAlerts: number) {
    let score = 100;
    if (temperature >= 35) score -= 28;
    else if (temperature >= 30) score -= 14;
    if (humidity >= 75) score -= 20;
    else if (humidity >= 65) score -= 10;
    if (power >= 10) score -= 24;
    else if (power >= 8) score -= 12;
    if (status === DeviceStatus.Offline) score -= 30;
    score -= warningAlerts * 5 + criticalAlerts * 12;
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  private statusFromScore(score: number): RackHealthStatus {
    if (score >= 85) return 'OK';
    if (score >= 65) return 'WARNING';
    return 'CRITICAL';
  }

  private mainRisk(status: RackHealthStatus, temperature: number, humidity: number, power: number, usedUnits: number, alerts: number) {
    if (temperature >= 30) return 'TEMPERATURE_ABOVE_NORMAL';
    if (power >= 8) return 'POWER_OVERLOAD';
    if (humidity >= 65) return 'HUMIDITY_SPIKE';
    if (usedUnits >= 39) return 'RACK_OCCUPANCY_OVERLOAD';
    if (alerts > 0) return 'ACTIVE_ALERTS';
    if (status !== 'OK') return 'OPERATOR_ATTENTION_REQUIRED';
    return 'NONE';
  }

  private recommendation(risk: string, status: RackHealthStatus) {
    if (risk === 'TEMPERATURE_ABOVE_NORMAL') return 'Проверить охлаждение в зоне стойки';
    if (risk === 'POWER_OVERLOAD') return 'Проверить нагрузку на PDU';
    if (risk === 'HUMIDITY_SPIKE') return 'Проверить контур влажности';
    if (risk === 'RACK_OCCUPANCY_OVERLOAD') return 'Перераспределить оборудование по стойкам';
    if (status === 'CRITICAL') return 'Требуется внимание оператора';
    if (status === 'WARNING') return 'Проверить активные предупреждения';
    return 'Действия не требуются';
  }

  private normalizePeriod(period?: string): ReportPeriod {
    return period === 'day' || period === 'week' || period === 'month' ? period : 'last10m';
  }

  private normalizeScope(scope?: string): ReportScope {
    return scope === 'dc1' || scope === 'dc2' || scope === 'currentFloor' || scope === 'currentHall' || scope === 'currentRack' ? scope : 'all';
  }

  private dataCenterName(id?: string) {
    return id === 'dc-2' ? 'ЦОД-2' : 'ЦОД-1';
  }

  private floorName(id?: string) {
    const match = id?.match(/f(\d+)/);
    return `Этаж ${match?.[1] ?? '1'}`;
  }

  private hallName(id?: string) {
    const match = id?.match(/h(\d+)/);
    return `Зал ${match?.[1] ?? '1'}`;
  }

  private mockResolvedAlerts(period: ReportPeriod, activeAlertsCount: number) {
    const factor = period === 'last10m' ? 1 : period === 'day' ? 3 : period === 'week' ? 11 : 31;
    return activeAlertsCount + factor;
  }

  private periodLoadProfile(period: ReportPeriod, seed: number) {
    if (period === 'last10m') {
      return { temperatureDelta: 0, humidityDelta: 0, powerDelta: 0, unitsDelta: 0 };
    }

    const periodFactor = period === 'day' ? 1 : period === 'week' ? 1.8 : 2.4;
    const hotZone = seed % 13 === 0 || seed % 17 === 0;
    const powerZone = seed % 11 === 0;
    const humidityZone = seed % 19 === 0;

    return {
      temperatureDelta: this.round((hotZone ? 2.8 : 0.6) * periodFactor + this.offset(seed + 41, -0.4, 0.8)),
      humidityDelta: this.round((humidityZone ? 8 : 1.4) * periodFactor + this.offset(seed + 43, -1.2, 1.6)),
      powerDelta: this.round((powerZone ? 1.7 : 0.35) * periodFactor + this.offset(seed + 47, -0.2, 0.35)),
      unitsDelta: period === 'day' ? 0 : period === 'week' ? (seed % 5 === 0 ? 1 : 0) : (seed % 4 === 0 ? 2 : 1),
    };
  }

  private periodIncidentCounts(
    period: ReportPeriod,
    racks: ReportRack[],
    activeAlerts: { severity: AlertSeverity }[],
    resolvedAlertsCount: number,
  ) {
    if (period === 'last10m') {
      const warning = activeAlerts.filter((alert) => alert.severity === AlertSeverity.Warning).length;
      const critical = activeAlerts.filter((alert) => alert.severity === AlertSeverity.Critical).length;
      const info = activeAlerts.filter((alert) => alert.severity === AlertSeverity.Info).length;
      return {
        info,
        warning,
        critical,
        active: activeAlerts.length,
        resolved: resolvedAlertsCount || this.mockResolvedAlerts(period, activeAlerts.length),
      };
    }

    const factor = period === 'day' ? 1 : period === 'week' ? 4 : 12;
    const criticalRacks = racks.filter((rack) => rack.status === 'CRITICAL').length;
    const warningRacks = racks.filter((rack) => rack.status === 'WARNING').length;
    const hotRacks = racks.filter((rack) => rack.temperature >= 30).length;
    const overloadedRacks = racks.filter((rack) => rack.powerUsage >= 8).length;
    const critical = Math.max(1, Math.round((criticalRacks + overloadedRacks * 0.35) * factor));
    const warning = Math.max(3, Math.round((warningRacks + hotRacks * 0.55) * factor));
    const info = Math.max(2, Math.round(racks.length * 0.04 * factor));

    return {
      info,
      warning,
      critical,
      active: Math.max(1, Math.round((critical + warning) / (period === 'day' ? 5 : period === 'week' ? 10 : 18))),
      resolved: resolvedAlertsCount + info + warning + critical,
    };
  }

  private offset(seed: number, min: number, max: number) {
    const value = ((seed * 9301 + 49297) % 233280) / 233280;
    return min + value * (max - min);
  }

  private sum(values: number[]) {
    return this.round(values.reduce((total, value) => total + value, 0));
  }

  private average(values: number[]) {
    return values.length ? this.round(values.reduce((total, value) => total + value, 0) / values.length) : 0;
  }

  private round(value: number) {
    return Math.round(value * 10) / 10;
  }
}
