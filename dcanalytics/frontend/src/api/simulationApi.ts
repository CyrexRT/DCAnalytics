import { apiRequest } from './client';
import type { SimulationState } from '../types/simulation';

type ScenarioTargets = {
  rackIds: string[];
  demoRackIds: string[];
};

export const simulationApi = {
  status: () => apiRequest<SimulationState>('/simulation/status'),
  start: () => apiRequest<SimulationState>('/simulation/start', { method: 'POST' }),
  stop: () => apiRequest<SimulationState>('/simulation/stop', { method: 'POST' }),
  reset: () => apiRequest<SimulationState>('/simulation/reset', { method: 'POST' }),
  normalOperation: () => apiRequest<SimulationState>('/simulation/scenarios/normal-operation', { method: 'POST' }),
  overheatRack: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/overheat-rack', { method: 'POST', body: JSON.stringify(targets) }),
  coolingFailure: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/cooling-failure', { method: 'POST', body: JSON.stringify(targets) }),
  powerDrop: () => apiRequest<SimulationState>('/simulation/scenarios/power-drop', { method: 'POST' }),
  powerOverload: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/power-overload', { method: 'POST', body: JSON.stringify(targets) }),
  highHumidity: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/high-humidity', { method: 'POST', body: JSON.stringify(targets) }),
  sensorOffline: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/sensor-offline', { method: 'POST', body: JSON.stringify(targets) }),
  upsFailover: (targets: ScenarioTargets) => apiRequest<SimulationState>('/simulation/scenarios/ups-failover', { method: 'POST', body: JSON.stringify(targets) }),
};
