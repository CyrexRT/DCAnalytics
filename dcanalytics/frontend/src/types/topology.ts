import type { Alert } from './alerts';
import type { RackHealth, RackHealthStatus, RackSnapshot } from './dashboard';

export type DataCenterId = 'dc-1' | 'dc-2';

export type DataCenterConfig = {
  id: DataCenterId;
  name: string;
  floors: number;
  hallsPerFloor: number;
  layout: 'square' | 'long';
};

export type OperationalRack = {
  id: string;
  sourceRackId: string;
  name: string;
  dataCenterId: DataCenterId;
  dataCenterName: string;
  floorId: string;
  floorName: string;
  hallId: string;
  hallName: string;
  status: RackHealthStatus;
  healthScore: number;
  temperature: number;
  humidity: number;
  powerKw: number;
  totalUnits: number;
  usedUnits: number;
  freeUnits: number;
  occupancyPercent: number;
  densityLabel: string;
  mainRisk: string;
  recommendation: string;
  doorOpen: boolean;
  backupPowerAvailable: boolean;
  activeAlerts: Alert[];
  lastUpdatedAt: string | null;
};

export type HallSummary = {
  id: string;
  name: string;
  dataCenterId: DataCenterId;
  floorId: string;
  racks: OperationalRack[];
  racksCount: number;
  attentionCount: number;
  criticalCount: number;
  averageTemperature: number;
  totalPowerKw: number;
  occupancyPercent: number;
};

export type ScopeSummary = {
  name: string;
  floorsCount: number;
  hallsCount: number;
  racksCount: number;
  criticalRacksCount: number;
  warningRacksCount: number;
  averageTemperature: number;
  totalPowerKw: number;
  averageOccupancyPercent: number;
};

export type FloorSummary = {
  name: string;
  hallsCount: number;
  racksCount: number;
  averageTemperature: number;
  totalPowerKw: number;
  problematicRacksCount: number;
};

export type AnalyticsPeriod = 'последние 10 минут' | 'день' | 'неделя' | 'месяц';
