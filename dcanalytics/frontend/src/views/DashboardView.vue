<template>
  <main class="dashboard">
    <header class="topbar">
      <div>
        <h1>DCAnalytics</h1>
        <p>Data Center Monitoring & Analytics</p>
      </div>
      <div class="topbar-actions">
        <span :class="{ running: simulation?.isRunning }">{{ simulation?.isRunning ? 'Simulation running' : 'Simulation stopped' }}</span>
        <button @click="refresh" :disabled="loading">{{ loading ? 'Refreshing' : 'Refresh' }}</button>
      </div>
    </header>

    <section class="kpi-grid">
      <KpiCard label="Average Temperature" :value="`${summary?.averageTemperature ?? 0} C`" hint="Across all racks" />
      <KpiCard label="Max Temperature" :value="`${summary?.maxTemperature ?? 0} C`" hint="Hottest rack" :tone="temperatureTone" />
      <KpiCard label="Total Power Usage" :value="`${summary?.totalPowerKw ?? 0} kW`" hint="Rack power draw" />
      <KpiCard label="Active Alerts" :value="summary?.activeAlertsCount ?? 0" :hint="`${summary?.criticalAlertsCount ?? 0} critical`" :tone="alertTone" />
      <KpiCard label="Cooling Status" :value="summary?.coolingStatus ?? 'Unknown'" hint="CoolingUnit-01" :tone="summary?.coolingStatus === 'OK' ? 'normal' : 'critical'" />
      <KpiCard label="UPS Status" :value="summary?.upsStatus ?? 'Unknown'" hint="UPS-01 battery" :tone="summary?.upsStatus === 'OK' ? 'normal' : 'warning'" />
    </section>

    <section class="chart-grid">
      <ChartCard title="Temperature over time" subtitle="Rack-03 Temperature" :labels="temperatureLabels" :values="temperatureValues" color="#38bdf8" />
      <ChartCard title="Power usage over time" subtitle="Rack-03 PowerUsage" :labels="powerLabels" :values="powerValues" color="#22c55e" />
      <ChartCard title="Humidity over time" subtitle="Rack-03 Humidity" :labels="humidityLabels" :values="humidityValues" color="#f59e0b" />
      <ChartCard title="Alerts by severity" subtitle="Active alert distribution" :labels="alertLabels" :values="alertValues" color="#ef4444" type="bar" />
    </section>

    <section class="content-grid">
      <RackHeatmap :racks="racks" />
      <AlertsPanel :alerts="alerts" @resolve="resolveAlert" />
    </section>

    <SimulationPanel
      :state="simulation"
      @start="runAction(simulationApi.start)"
      @stop="runAction(simulationApi.stop)"
      @reset="runAction(simulationApi.reset)"
      @overheat="runAction(() => simulationApi.overheatRack('rack-03'))"
      @cooling="runAction(simulationApi.coolingFailure)"
      @power="runAction(simulationApi.powerDrop)"
      @humidity="runAction(simulationApi.highHumidity)"
      @offline="runAction(() => simulationApi.sensorOffline('rack-07'))"
      @ups-failover="runAction(() => simulationApi.upsFailover('rack-07'))"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { alertsApi } from '../api/alertsApi';
import { dashboardApi } from '../api/dashboardApi';
import { simulationApi } from '../api/simulationApi';
import { telemetryApi } from '../api/telemetryApi';
import AlertsPanel from '../components/AlertsPanel.vue';
import ChartCard from '../components/ChartCard.vue';
import KpiCard from '../components/KpiCard.vue';
import RackHeatmap from '../components/RackHeatmap.vue';
import SimulationPanel from '../components/SimulationPanel.vue';
import type { Alert } from '../types/alerts';
import type { DashboardSummary, RackSnapshot } from '../types/dashboard';
import type { SimulationState } from '../types/simulation';
import type { TelemetryPoint } from '../types/telemetry';

const summary = ref<DashboardSummary | null>(null);
const racks = ref<RackSnapshot[]>([]);
const alerts = ref<Alert[]>([]);
const simulation = ref<SimulationState | null>(null);
const temperatureHistory = ref<TelemetryPoint[]>([]);
const powerHistory = ref<TelemetryPoint[]>([]);
const humidityHistory = ref<TelemetryPoint[]>([]);
const loading = ref(false);
let timer: number | undefined;

const temperatureTone = computed(() => (summary.value?.maxTemperature ?? 0) >= 35 ? 'critical' : (summary.value?.maxTemperature ?? 0) >= 30 ? 'warning' : 'normal');
const alertTone = computed(() => (summary.value?.criticalAlertsCount ?? 0) > 0 ? 'critical' : (summary.value?.activeAlertsCount ?? 0) > 0 ? 'warning' : 'normal');
const temperatureLabels = computed(() => labels(temperatureHistory.value));
const powerLabels = computed(() => labels(powerHistory.value));
const humidityLabels = computed(() => labels(humidityHistory.value));
const temperatureValues = computed(() => values(temperatureHistory.value));
const powerValues = computed(() => values(powerHistory.value));
const humidityValues = computed(() => values(humidityHistory.value));
const alertLabels = computed(() => ['Info', 'Warning', 'Critical']);
const alertValues = computed(() => [
  alerts.value.filter((alert) => alert.severity === 'Info').length,
  alerts.value.filter((alert) => alert.severity === 'Warning').length,
  alerts.value.filter((alert) => alert.severity === 'Critical').length,
]);

async function refresh() {
  loading.value = true;
  try {
    const [nextSummary, nextRacks, nextAlerts, nextSimulation, temp, power, humidity] = await Promise.all([
      dashboardApi.summary(),
      dashboardApi.racks(),
      alertsApi.active(),
      simulationApi.status(),
      telemetryApi.history('rack-03', 'Temperature'),
      telemetryApi.history('rack-03', 'PowerUsage'),
      telemetryApi.history('rack-03', 'Humidity'),
    ]);
    summary.value = nextSummary;
    racks.value = nextRacks;
    alerts.value = nextAlerts;
    simulation.value = nextSimulation;
    temperatureHistory.value = temp;
    powerHistory.value = power;
    humidityHistory.value = humidity;
  } finally {
    loading.value = false;
  }
}

async function runAction(action: () => Promise<SimulationState>) {
  simulation.value = await action();
  await refresh();
}

async function resolveAlert(id: string) {
  await alertsApi.resolve(id);
  await refresh();
}

function labels(points: TelemetryPoint[]) {
  return points.map((point) => new Date(point.timestamp).toLocaleTimeString());
}

function values(points: TelemetryPoint[]) {
  return points.map((point) => point.value);
}

onMounted(() => {
  void refresh();
  timer = window.setInterval(refresh, 1_000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
});
</script>
