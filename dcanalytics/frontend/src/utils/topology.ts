import type { Alert } from '../types/alerts';
import type { RackHealth, RackHealthStatus, RackSnapshot } from '../types/dashboard';
import type { DataCenterConfig, DataCenterId, FloorSummary, HallSummary, OperationalRack, ScopeSummary } from '../types/topology';

export const DATA_CENTERS: DataCenterConfig[] = [
  { id: 'dc-1', name: 'ЦОД-1', floors: 3, hallsPerFloor: 4, layout: 'square' },
  { id: 'dc-2', name: 'ЦОД-2', floors: 2, hallsPerFloor: 12, layout: 'long' },
];

const TOTAL_UNITS = 42;

export function buildOperationalRacks(
  selectedDataCenterId: DataCenterId,
  selectedFloor: number,
  racks: RackSnapshot[],
  health: RackHealth[],
  alerts: Alert[],
  activeDemoRackIds: string[] = [],
  scopeScenarioAlerts = false,
) {
  const dataCenter = DATA_CENTERS.find((item) => item.id === selectedDataCenterId) ?? DATA_CENTERS[0];
  const baseRacks = racks.length ? racks : fallbackRacks();
  const healthById = new Map(health.map((item) => [item.rackId, item]));
  const halls: HallSummary[] = [];
  const hallCount = dataCenter.hallsPerFloor;
  const racksPerHall = dataCenter.id === 'dc-1' ? 6 : 4;

  for (let hallIndex = 1; hallIndex <= hallCount; hallIndex += 1) {
    const hallId = `${dataCenter.id}-f${selectedFloor}-h${hallIndex}`;
    const hallName = `Зал ${hallIndex}`;
    const hallRacks: OperationalRack[] = [];

    for (let rackIndex = 1; rackIndex <= racksPerHall; rackIndex += 1) {
      const seed = selectedFloor * 100 + hallIndex * 10 + rackIndex + (dataCenter.id === 'dc-2' ? 600 : 0);
      const demoRackId = `${hallId}-r${rackIndex}`;
      const base = baseRacks[(seed - 1) % baseRacks.length];
      const isScopedScenarioActive = scopeScenarioAlerts;
      const isActiveDemoRack = activeDemoRackIds.includes(demoRackId);
      const baseHealth = !isScopedScenarioActive || isActiveDemoRack ? healthById.get(base.id) : undefined;
      const usedUnits = seededUnits(seed);
      const occupancyPercent = Math.round((usedUnits / TOTAL_UNITS) * 100);
      const doorOpen = seed % 23 === 0;
      const backupPowerAvailable = seed % 19 !== 0;
      const activeAlerts = !isScopedScenarioActive || isActiveDemoRack ? alerts.filter((alert) => alert.deviceId === base.id) : [];
      const temperature = round((base.currentTemperature || 24) + offset(seed, -1.2, 1.8));
      const humidity = round((base.currentHumidity || 44) + offset(seed + 3, -4, 4));
      const powerKw = round(Math.max(1.4, (base.currentPowerKw || 4.8) + offset(seed + 7, -0.7, 1.2)));
      const score = scoreRack(baseHealth?.score ?? 96, usedUnits, doorOpen, backupPowerAvailable, activeAlerts.length);
      const status = statusFromScore(score);
      const mainRisk = selectRisk(baseHealth?.mainRisk ?? 'NONE', usedUnits, doorOpen, backupPowerAvailable, activeAlerts.length);

      hallRacks.push({
        id: demoRackId,
        sourceRackId: base.id,
        name: `${dataCenter.name}-${selectedFloor}.${hallIndex}.${String(rackIndex).padStart(2, '0')}`,
        dataCenterId: dataCenter.id,
        dataCenterName: dataCenter.name,
        floorId: `${dataCenter.id}-f${selectedFloor}`,
        floorName: `Этаж ${selectedFloor}`,
        hallId,
        hallName,
        status,
        healthScore: score,
        temperature,
        humidity,
        powerKw,
        totalUnits: TOTAL_UNITS,
        usedUnits,
        freeUnits: TOTAL_UNITS - usedUnits,
        occupancyPercent,
        densityLabel: densityLabel(usedUnits),
        mainRisk,
        recommendation: selectRecommendation(mainRisk, status),
        doorOpen,
        backupPowerAvailable,
        activeAlerts,
        lastUpdatedAt: base.lastSeenAt,
      });
    }

    halls.push(toHallSummary(hallId, hallName, dataCenter.id, selectedFloor, hallRacks));
  }

  return halls;
}

export function summarizeDataCenter(config: DataCenterConfig, currentFloorHalls: HallSummary[], allRacks: RackSnapshot[], health: RackHealth[]): ScopeSummary {
  const racksPerHall = config.id === 'dc-1' ? 6 : 4;
  const racksCount = config.floors * config.hallsPerFloor * racksPerHall;
  const currentRacks = currentFloorHalls.flatMap((hall) => hall.racks);
  const currentAverageTemp = average(currentRacks.map((rack) => rack.temperature));
  const currentPower = sum(currentRacks.map((rack) => rack.powerKw));
  const healthStatuses = health.map((item) => item.status);

  return {
    name: config.name,
    floorsCount: config.floors,
    hallsCount: config.floors * config.hallsPerFloor,
    racksCount,
    criticalRacksCount: Math.max(currentRacks.filter((rack) => rack.status === 'CRITICAL').length, healthStatuses.filter((status) => status === 'CRITICAL').length),
    warningRacksCount: Math.max(currentRacks.filter((rack) => rack.status === 'WARNING').length, healthStatuses.filter((status) => status === 'WARNING').length),
    averageTemperature: currentAverageTemp || average(allRacks.map((rack) => rack.currentTemperature)),
    totalPowerKw: currentPower || sum(allRacks.map((rack) => rack.currentPowerKw)),
    averageOccupancyPercent: average(currentRacks.map((rack) => rack.occupancyPercent)),
  };
}

export function summarizeFloor(name: string, halls: HallSummary[]): FloorSummary {
  const racks = halls.flatMap((hall) => hall.racks);
  return {
    name,
    hallsCount: halls.length,
    racksCount: racks.length,
    averageTemperature: average(racks.map((rack) => rack.temperature)),
    totalPowerKw: sum(racks.map((rack) => rack.powerKw)),
    problematicRacksCount: racks.filter((rack) => rack.status !== 'OK').length,
  };
}

function toHallSummary(id: string, name: string, dataCenterId: DataCenterId, floor: number, racks: OperationalRack[]): HallSummary {
  return {
    id,
    name,
    dataCenterId,
    floorId: `${dataCenterId}-f${floor}`,
    racks,
    racksCount: racks.length,
    attentionCount: racks.filter((rack) => rack.status !== 'OK').length,
    criticalCount: racks.filter((rack) => rack.status === 'CRITICAL').length,
    averageTemperature: average(racks.map((rack) => rack.temperature)),
    totalPowerKw: sum(racks.map((rack) => rack.powerKw)),
    occupancyPercent: average(racks.map((rack) => rack.occupancyPercent)),
  };
}

function scoreRack(baseScore: number, usedUnits: number, doorOpen: boolean, backupPowerAvailable: boolean, activeAlertsCount: number) {
  let score = baseScore;
  if (usedUnits >= 39) score -= 8;
  else if (usedUnits >= 33) score -= 4;
  if (doorOpen) score -= 7;
  if (!backupPowerAvailable) score -= 9;
  score -= activeAlertsCount * 3;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function statusFromScore(score: number): RackHealthStatus {
  if (score >= 85) return 'OK';
  if (score >= 65) return 'WARNING';
  return 'CRITICAL';
}

function selectRisk(baseRisk: string, usedUnits: number, doorOpen: boolean, backupPowerAvailable: boolean, activeAlertsCount: number) {
  if (!backupPowerAvailable) return 'BACKUP_POWER_UNAVAILABLE';
  if (doorOpen) return 'DOOR_OPEN';
  if (usedUnits >= 39) return 'RACK_OCCUPANCY_OVERLOAD';
  if (activeAlertsCount > 0) return 'ACTIVE_ALERTS';
  if (baseRisk !== 'NONE') return baseRisk;
  return 'NONE';
}

function selectRecommendation(risk: string, status: RackHealthStatus) {
  if (risk === 'BACKUP_POWER_UNAVAILABLE') return 'CHECK_BACKUP_POWER';
  if (risk === 'DOOR_OPEN') return 'CHECK_RACK_DOOR';
  if (risk === 'RACK_OCCUPANCY_OVERLOAD') return 'REDISTRIBUTE_UNITS';
  if (risk === 'TEMPERATURE_ABOVE_NORMAL') return 'CHECK_COOLING';
  if (risk === 'POWER_OVERLOAD') return 'CHECK_PDU_LOAD';
  if (risk === 'HUMIDITY_SPIKE') return 'CHECK_HUMIDITY_CONTROL';
  if (risk === 'SENSOR_OFFLINE') return 'CHECK_SENSOR_CONNECTION';
  if (status === 'WARNING') return 'REVIEW_ACTIVE_ALERTS';
  if (status === 'CRITICAL') return 'OPERATOR_ATTENTION_REQUIRED';
  return 'NO_ACTION_REQUIRED';
}

function densityLabel(usedUnits: number) {
  if (usedUnits <= 20) return 'низкая плотность';
  if (usedUnits <= 32) return 'нормальная плотность';
  if (usedUnits <= 38) return 'высокая плотность';
  return 'перегруженная стойка';
}

function seededUnits(seed: number) {
  return 12 + ((seed * 17 + 11) % 31);
}

function offset(seed: number, min: number, max: number) {
  const value = ((seed * 9301 + 49297) % 233280) / 233280;
  return min + value * (max - min);
}

function sum(values: number[]) {
  return round(values.reduce((total, value) => total + value, 0));
}

function average(values: number[]) {
  return values.length ? round(values.reduce((total, value) => total + value, 0) / values.length) : 0;
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function fallbackRacks(): RackSnapshot[] {
  return Array.from({ length: 12 }, (_, index) => ({
    id: `rack-${String(index + 1).padStart(2, '0')}`,
    name: `Rack-${String(index + 1).padStart(2, '0')}`,
    currentTemperature: 24,
    currentHumidity: 44,
    currentPowerKw: 4.8,
    currentLoadPercent: 55,
    status: 'Normal',
    lastSeenAt: null,
  }));
}
