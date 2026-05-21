export type ReportPeriod = 'last10m' | 'day' | 'week' | 'month';
export type ReportScope = 'all' | 'dc1' | 'dc2' | 'currentFloor' | 'currentHall' | 'currentRack';
export type ReportRackStatus = 'OK' | 'WARNING' | 'CRITICAL';

export type ReportPoint = {
  label: string;
  value: number;
};

export type ProblematicRackReport = {
  rackName: string;
  dataCenterName: string;
  floorName: string;
  hallName: string;
  healthScore: number;
  status: ReportRackStatus;
  temperature: number;
  humidity: number;
  powerUsage: number;
  usedUnits: number;
  totalUnits: number;
  occupancyPercent: number;
  mainRisk: string;
  recommendation: string;
};

export type ReportAnalytics = {
  period: ReportPeriod;
  scope: ReportScope;
  generatedAt: string;
  infrastructureSummary: {
    totalDataCenters: number;
    totalFloors: number;
    totalHalls: number;
    totalRacks: number;
    totalUnits: number;
    usedUnits: number;
    freeUnits: number;
    averageOccupancyPercent: number;
  };
  healthSummary: {
    normalRacksCount: number;
    warningRacksCount: number;
    criticalRacksCount: number;
    averageHealthScore: number;
    worstHealthScore: number;
  };
  temperatureSummary: {
    averageTemperature: number;
    peakTemperature: number;
    minTemperature: number;
    overheatedRacksCount: number;
  };
  humiditySummary: {
    averageHumidity: number;
    peakHumidity: number;
    humidityWarningsCount: number;
  };
  powerSummary: {
    totalPowerUsage: number;
    peakPowerUsage: number;
    averagePowerPerRack: number;
    overloadedRacksCount: number;
  };
  incidentSummary: {
    activeAlertsCount: number;
    criticalAlertsCount: number;
    warningAlertsCount: number;
    resolvedAlertsCount: number;
  };
  problemAreas: {
    mostProblematicDataCenter: string;
    mostProblematicFloor: string;
    mostProblematicHall: string;
    mostProblematicRack: string;
  };
  analytics: {
    mainRisks: string[];
    recommendations: string[];
    problematicRacks: ProblematicRackReport[];
  };
  chartData: {
    temperatureTrend: ReportPoint[];
    powerTrend: ReportPoint[];
    alertsBySeverity: ReportPoint[];
    rackStatusDistribution: ReportPoint[];
    occupancyTrend: ReportPoint[];
  };
};
