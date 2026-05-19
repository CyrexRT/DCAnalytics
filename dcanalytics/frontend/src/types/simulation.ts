export type SimulationState = {
  id: number;
  isRunning: boolean;
  activeScenario: string | null;
  scenarioTargetRackId: string | null;
  telemetryIntervalSeconds: number;
  lastGeneratedAt: string | null;
};
