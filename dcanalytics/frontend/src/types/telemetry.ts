export type SensorType = 'Temperature' | 'Humidity' | 'PowerUsage' | 'Load' | 'BatteryCharge' | 'CoolingStatus' | 'Voltage';

export type TelemetryPoint = {
  timestamp: string;
  value: number;
};
