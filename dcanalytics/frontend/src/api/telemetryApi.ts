import { apiRequest } from './client';
import type { SensorType, TelemetryPoint } from '../types/telemetry';

export const telemetryApi = {
  history: (deviceId: string, sensorType: SensorType, period = '1h') =>
    apiRequest<TelemetryPoint[]>(`/telemetry/history?deviceId=${deviceId}&sensorType=${sensorType}&period=${period}`),
};
