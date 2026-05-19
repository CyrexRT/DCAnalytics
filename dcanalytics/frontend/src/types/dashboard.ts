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
