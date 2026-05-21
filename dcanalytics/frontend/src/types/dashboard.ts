export type DeviceStatus = 'Normal' | 'Warning' | 'Critical' | 'Offline';

export type DashboardSummary = {
  averageTemperature: number;
  maxTemperature: number;
  totalPowerKw: number;
  activeAlertsCount: number;
  criticalAlertsCount: number;
  coolingStatus: string;
  upsStatus: string;
};

export type RackHealthStatus = 'OK' | 'WARNING' | 'CRITICAL';

export type RackHealth = {
  rackId: string;
  rackName: string;
  score: number;
  status: RackHealthStatus;
  mainRisk: string;
  reasons: string[];
  recommendation: string;
  usedUnits?: number;
  freeUnits?: number;
  totalUnits?: number;
  occupancyPercent?: number;
  density?: string;
  doorOpen?: boolean;
  backupPowerAvailable?: boolean;
};

export type RackSnapshot = {
  id: string;
  name: string;
  currentTemperature: number;
  currentHumidity: number;
  currentPowerKw: number;
  currentLoadPercent: number;
  status: DeviceStatus;
  lastSeenAt: string | null;
};
