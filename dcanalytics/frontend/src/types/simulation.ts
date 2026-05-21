export type SimulationState = {
  id: number;
  isRunning: boolean;
  activeScenario: string | null;
  scenarioTargetRackId: string | null;
  telemetryIntervalSeconds: number;
  lastGeneratedAt: string | null;
};

export type ActiveSimulationScenario = {
  type: string;
  rackIds: string[];
  demoRackIds?: string[];
  step: number;
};
