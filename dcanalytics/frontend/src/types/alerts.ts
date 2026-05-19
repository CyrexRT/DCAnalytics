import type { SensorType } from './telemetry';

export type AlertSeverity = 'Info' | 'Warning' | 'Critical';

export type Alert = {
  id: string;
  deviceId: string;
  sensorType: SensorType | null;
  severity: AlertSeverity;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
  isResolved: boolean;
  device?: {
    id: string;
    name: string;
  };
};
