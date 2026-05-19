import { apiRequest } from './client';
import type { SimulationState } from '../types/simulation';

export const simulationApi = {
  status: () => apiRequest<SimulationState>('/simulation/status'),
  start: () => apiRequest<SimulationState>('/simulation/start', { method: 'POST' }),
  stop: () => apiRequest<SimulationState>('/simulation/stop', { method: 'POST' }),
  reset: () => apiRequest<SimulationState>('/simulation/reset', { method: 'POST' }),
  overheatRack: (rackId: string) => apiRequest<SimulationState>('/simulation/scenarios/overheat-rack', { method: 'POST', body: JSON.stringify({ rackId }) }),
  coolingFailure: () => apiRequest<SimulationState>('/simulation/scenarios/cooling-failure', { method: 'POST' }),
  powerDrop: () => apiRequest<SimulationState>('/simulation/scenarios/power-drop', { method: 'POST' }),
  highHumidity: () => apiRequest<SimulationState>('/simulation/scenarios/high-humidity', { method: 'POST' }),
  sensorOffline: (rackId: string) => apiRequest<SimulationState>('/simulation/scenarios/sensor-offline', { method: 'POST', body: JSON.stringify({ rackId }) }),
  upsFailover: (rackId: string) => apiRequest<SimulationState>('/simulation/scenarios/ups-failover', { method: 'POST', body: JSON.stringify({ rackId }) }),
};
